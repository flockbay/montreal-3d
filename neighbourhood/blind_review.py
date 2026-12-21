"""Render alternative municipal layouts. Only working cameras can choose a drawing."""

import argparse
import gzip
import json
import subprocess
import time
from hashlib import sha256
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import block_architect, kit_public

ROOT = Path(__file__).resolve().parents[1]
RENDER = ROOT / "street/avenue-angles.cjs"


def load(p):
    return json.loads(p.read_bytes())


def save(p, data):
    p.write_text(json.dumps(data, ensure_ascii=False, allow_nan=False, indent=2) + "\n")


def working(rows):
    held = {r["reserved"]["id"] for r in rows if r["reserved"]}
    public = {}
    for r in rows:
        ids = [v["id"] for v in r["views"]]
        if r["id"] in public or held.intersection(ids) or len(ids) != len(set(ids)):
            raise ValueError("Duplicate sample or camera leakage")
        public[r["id"]] = {key: r[key] for key in ("width", "height", "views")}
    return public


def compile_mesh(r, plan):
    m = block_architect.construct(plan, r["width"])
    data = kit_public.drawing(r, r["id"], r["width"], m)
    if any(min(b[3:6]) <= 0 for b in data["boxes"]):
        raise ValueError("Nonpositive geometry")
    json.dumps(data, allow_nan=False)
    return data


def edges(img):
    gray = cv.cvtColor(img, cv.COLOR_BGR2GRAY)
    return cv.Canny(cv.GaussianBlur(gray, (5, 5), 1), 33, 83, L2gradient=True) > 0


def agreement_scores(photo, render, width, height):
    # Compare both directions, away from the silhouette shared by all guesses.
    scale = 480 / (width + 8)
    w = int(width * scale / 2) - 3
    grade = photo.shape[0] - 44
    region = np.s_[
        max(3, round(grade - (height + 3.6) * scale) + 4) : grade - 3, 240 - w : 240 + w
    ]
    a, b = edges(photo)[region], edges(render)[region]
    if a.sum() < 32:
        return None, None
    if not b.any():
        return 0.0, 0.0

    def agreement(src, dst):
        dist = cv.distanceTransform((~dst).astype("uint8"), cv.DIST_L2, 3)[src]
        return float(np.exp(-0.5 * (dist / 2.5) ** 2).mean())

    precision, recall = agreement(b, a), agreement(a, b)
    return round(2 * precision * recall / max(precision + recall, 1e-9), 5), round(
        precision, 5
    )


def score(photo, render, width, height):
    return agreement_scores(photo, render, width, height)[0]


def choose(scores, support):
    # A change needs a typical gain and more than one independent camera.
    gains = [0.0]
    for index, candidate in enumerate(scores[1:], 1):
        delta = [
            b - a
            for a, b in zip(scores[0], candidate, strict=True)
            if a is not None and b is not None
        ]
        gain = float(np.median(delta)) if len(delta) >= 2 else 0
        precision_delta = [
            b - a
            for a, b in zip(support[0], support[index], strict=True)
            if a is not None and b is not None
        ]
        if len(precision_delta) < 2 or np.median(precision_delta) < 0:
            gain = 0
        gains.append(
            gain if gain > 0.005 and sum(x > 0 for x in delta) > len(delta) / 2 else 0
        )
    return int(np.argmax(gains))


def render(folder, rows, meshes, held=False):
    cameras = {}
    for r in rows:
        views = ([r["reserved"]] if r["reserved"] else []) if held else r["views"]
        cameras[r["id"]] = {
            "a": r["a"],
            "b": r["b"],
            "width": r["width"],
            "eyes": {v["id"]: [v["x"], v["h"], v["z"]] for v in views},
        }
    photograph(folder, cameras, meshes)


def photograph(folder, cameras, meshes):
    district = folder / "preview/district"
    district.mkdir(parents=True, exist_ok=True)
    (district / "facades.bin").write_bytes(
        gzip.compress(json.dumps(meshes, allow_nan=False).encode(), mtime=0)
    )
    streets = district / "district.bin"
    if not streets.exists():
        streets.symlink_to(kit_public.PUBLIC / "district/district.bin")
    save(folder / "cameras.json", cameras)
    subprocess.run(["node", str(RENDER), str(folder.resolve()), "--cohort"], check=True)


def photo_score(folder, r, v):
    name = f"{r['id']}-{v['id']}.jpg"
    image = cv.imread(str(folder / "angles" / name))
    photo = cv.imread(str(ROOT / v["tall"]))
    if image is None or photo is None or photo.shape != image.shape:
        raise ValueError(name)
    return agreement_scores(photo, image, r["width"], r["height"])


def infer(folder, rows):
    from neighbourhood.blind_architect import infer as architect

    start = time.monotonic()
    cv.setNumThreads(1)
    plans = {}
    for key, r in working(rows).items():
        proposal = architect(r)
        if not set(proposal["evidence"]).issubset({v["id"] for v in r["views"]}):
            raise ValueError("Unexpected source")
        plans[key] = proposal
    save(folder / "plans.json", plans)
    print(
        len(plans), "plans", round(time.monotonic() - start, 2), "seconds", flush=True
    )


def fit(folder, rows):
    working(rows)
    plans = load(folder / "plans.json")
    cases = {k: [p["plan"], *p["alternatives"]] for k, p in plans.items()}
    n = max(map(len, cases.values()))
    results = {k: [] for k in cases}
    for index in range(n):
        target = folder / f"choice{index}"
        meshes = []
        for r in rows:
            k = r["id"]
            options = cases[k]
            meshes.append(
                compile_mesh(r, options[index if index < len(options) else 0])
            )
        render(target, rows, meshes)
        for r in rows:
            if index < len(cases[r["id"]]):
                results[r["id"]].append([photo_score(target, r, v) for v in r["views"]])
    selected = {}
    for k, measurements in results.items():
        scores = [[x for x, _ in vs] for vs in measurements]
        support = [[y for _, y in vs] for vs in measurements]
        best = choose(scores, support)
        selected[k] = {
            "evidence": plans[k]["evidence"],
            "proposalNotes": plans[k]["notes"],
            "proposalConfidence": plans[k]["confidence"],
        }
        selected[k].update(
            plan=cases[k][best],
            choice=best,
            workingScores=scores,
            workingSupport=support,
        )
    save(folder / "selected.json", selected)
    print(
        "Changed",
        sum(bool(r["choice"]) for r in selected.values()),
        "layouts",
        flush=True,
    )


def evaluate(folder, rows, reviewed):
    working(rows)
    selected = folder / "selected.json"
    frozen = sha256(selected.read_bytes()).hexdigest()
    metrics = {r["id"]: {} for r in rows}
    for name in ["plans", "selected"] + (["reviewed"] if reviewed else []):
        if name == "reviewed":
            names = {r["name"] for r in rows}
            meshes = [
                d
                for d in json.loads(gzip.decompress(reviewed.read_bytes()))
                if d["name"] in names
            ]
            if {d["name"] for d in meshes} != names:
                raise ValueError("Incomplete reference")
        else:
            data = load(folder / f"{name}.json")
            meshes = [compile_mesh(r, data[r["id"]]["plan"]) for r in rows]
        target = folder / name
        render(target, rows, meshes, True)
        for r in rows:
            metrics[r["id"]][name] = (
                photo_score(target, r, r["reserved"])[0] if r["reserved"] else None
            )
    if frozen != sha256(selected.read_bytes()).hexdigest():
        raise ValueError("Choices changed during evaluation")
    save(folder / "scores.json", {"frozen": frozen, "rows": metrics})


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("stage", choices=["infer", "fit", "evaluate"])
    parser.add_argument("--reference", type=Path)
    args = parser.parse_args()
    rows = load(args.folder / "input.json")
    if args.stage == "evaluate":
        evaluate(args.folder, rows, args.reference)
    elif args.stage == "infer":
        infer(args.folder, rows)
    else:
        fit(args.folder, rows)
