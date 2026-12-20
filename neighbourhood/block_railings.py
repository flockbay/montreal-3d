"""Trace short ironwork fragments in wide municipal views and fit stair runs."""

import argparse
import json
from hashlib import sha256
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import block_assembly as base
from neighbourhood import block_projection as project

PAD, TOP, PPM = 3.5, 6.5, 56
OUT = base.OUT / "rails"


def wide(group, target, key, top=TOP):
    folder = base.ROOT / f"runs/blocks-{group}/images"
    meta = base.read(folder / (key + ".json"))
    pose, heading = project.camera(meta)
    a, b = np.array([target["a"], target["b"]])
    w = np.linalg.norm(a - b)
    x = (np.arange(round((w + 2 * PAD) * PPM)) / PPM - PAD) / w
    y = top - np.arange(round(top * PPM))[:, None] / PPM
    u, v = project.project(b + (a - b) * x[:, None], y, pose, heading)
    uv = project.source_uv(
        np.broadcast_to(u, v.shape).astype("f"),
        v.astype("f"),
        project.camera_rotation(meta),
    )
    return project.sample(cv.imread(str(folder / (key + ".jpg"))), *uv)


def screen(camera, x, y, z):
    cx, cy, d = camera
    return PPM * (PAD + (d * x - cx * z) / (d - z)), PPM * (
        TOP - (d * y - cy * z) / (d - z)
    )


def fragments(gray):
    enhanced = cv.createCLAHE(clipLimit=3, tileGridSize=(12, 8)).apply(gray)
    lines = cv.createLineSegmentDetector(cv.LSD_REFINE_STD, 1.0).detect(enhanced)[0]
    masks = np.zeros((2, *gray.shape), np.float32)
    if lines is None:
        return masks
    for x, y, u, v in lines.reshape(-1, 4):
        dx, dy = u - x, v - y
        length = np.hypot(dx, dy)
        if length < 7 or not 0.24 * abs(dy) < abs(dx) < 2.7 * abs(dy):
            continue
        mask = masks[int(dx * dy > 0)]
        cv.line(
            mask,
            (round(x), round(y)),
            (round(u), round(v)),
            min(1.0, float(length / 14)),
            3,
        )
    for mask in masks:
        cv.dilate(mask, np.ones((5, 5), np.uint8), dst=mask)
        cv.GaussianBlur(mask, (15, 15), 3, dst=mask)
    return masks


def leg(kind, p, t, edge, second=False):
    side, start, rise, span, _radius, straight, depth, end = p
    if kind == "curve":
        return base.path(t, *p, edge)
    z = depth - edge * span / 2
    if kind == "straight":
        return start + side * straight * t, rise * (1 - t), z + 0 * t
    if kind != "landing":
        raise ValueError(kind)
    bottom = depth + span / 2
    n = np.maximum(2, np.rint(rise / 0.175))
    upper = np.clip(np.rint(n * straight / (straight + end - bottom)), 1, n - 1)
    mid = rise * (1 - upper / n)
    if second:
        return (
            start + side * (straight + span * (edge + 1) / 2) + 0 * t,
            mid * (1 - t),
            bottom + (end - bottom) * t,
        )
    return start + side * straight * t, rise - (rise - mid) * t, z + 0 * t


def mesh(kind, params):
    p = np.array(params)
    _, _, rise, span, _, straight, depth, end = p
    n = round(rise / 0.175)
    counts = [n]
    if kind == "landing":
        first = min(
            n - 1, max(1, round(n * straight / (straight + end - depth - span / 2)))
        )
        counts = [first, n - first]
    runs = []
    for j, k in enumerate(counts):
        t = np.linspace(0, 1, k + 1)
        runs.append(
            np.stack([leg(kind, p, t, e, j > 0) for e in [1, -1]], axis=0).transpose(
                2, 0, 1
            )
        )
    return np.concatenate(runs).round(5).tolist()


def shapes_for_side(shapes, j, side, deck, width, setback, span):
    mid, rise, size, d = deck
    z = d / 2
    x = mid + side * size / 2
    room = (x if side < 0 else width - x) - 0.03

    def add(kind, radius, straight, end, length):
        if 0.82 * rise <= length <= 1.55 * rise:
            shapes[kind].append((j, side, x, rise, span, radius, straight, z, end))

    for run in np.arange(0.9 * rise, room, 0.22):
        add("straight", 0, run, z + span / 2, run)
    for end in np.arange(setback - 0.08, 2.59, -0.42):
        for run in (0.06, 0.46, 0.86, 1.26, 1.66, 2.06):
            for radius in (0.78, 1.14, 1.50):
                if (
                    radius > span / 2
                    and run + radius + span / 2 <= room
                    and end > z + radius
                ):
                    add(
                        "curve",
                        radius,
                        run,
                        end,
                        run + radius * (np.pi / 2 - 1) + end - z,
                    )
            if run >= 0.8 and run + span <= room and end >= z + span / 2 + 0.85:
                add("landing", 0, run, end, run + end - z - span / 2)


def choices(decks, width, setback, span):
    shapes = {"straight": [], "curve": [], "landing": []}
    for j, deck in enumerate(decks):
        if deck[3] >= span + 0.06:
            for side in [-1, 1]:
                shapes_for_side(shapes, j, side, deck, width, setback, span)
    return {k: np.array(v) for k, v in shapes.items() if v}


def rail_score(camera, fields, x, y, z, offset):
    a, b = screen(camera, x, y + offset, z)
    dx, dy = np.gradient(a, axis=1), np.gradient(b, axis=1)
    right = dx * dy > 0

    def band(height):
        row = (b - height * PPM * camera[2] / (camera[2] - z)).astype("f")
        return np.where(
            right,
            cv.remap(fields[1], a.astype("f"), row, 1),
            cv.remap(fields[0], a.astype("f"), row, 1),
        )

    evidence = (
        np.maximum(band(0), band(-0.13)) + np.maximum(band(0.91), band(1.05))
    ) * 0.5
    return 0.6 * evidence.mean(1) + 0.4 * evidence[:, :12].mean(1)


def support(kind, params, views, offset=0):
    # Project each edge separately. A turn can reverse the apparent slope on screen.
    t = np.linspace(0.025, 0.95, 30)[None, :]
    parts = []
    for second in [False, True] if kind == "landing" else [False]:
        edges = []
        for edge in [1, -1]:
            x, y, z = leg(kind, params.T[:, :, None], t, edge, second)
            scores = []
            for camera, fields in views:
                scores.append(rail_score(camera, fields, x, y, z, offset))
            edges.append(np.array(scores).T)
        parts.append(0.6 * np.maximum(*edges) + 0.4 * np.minimum(*edges))
    return np.mean(parts, axis=0)


def landings(wall, case, views):
    w, h = wall["width"], wall["height"]
    p = case["box"]
    x = (p["x"] + p["w"] / 2) * w
    top = (1 - p["y"]) * h
    floor = case["deck"][1]
    decks = np.array(
        [
            (x + shift, y, size, depth)
            for shift in np.arange(-1.2, 1.21, 0.3)
            for y in np.arange(floor - 0.8, floor + 0.51, 0.06)
            for size in [2.1, 2.8, 3.5, 4.2]
            for depth in [1.22, 1.52, 1.82]
            if max(x + shift - case["bounds"][0], case["bounds"][1] - x - shift) + 0.05
            < size / 2
            and size / 2 < x + shift < w - size / 2
            and 1.84 < top - y < 2.85
            and y >= 2.8
        ]
    )
    if not len(decks):
        return decks, None
    scores = base.deck_scores(views, wall, decks)
    rank = (
        scores.mean(1) - 0.04 * abs(decks[:, 1] - floor) - 0.015 * abs(decks[:, 0] - x)
    )
    # Cover both edges of the landing even when only the middle of the slab is visible.
    picked = []
    for side in (-1, 1):
        used = set()
        for j in np.argsort(-rank):
            a, b, c, _d = decks[j]
            cell = (round((a + side * c / 2) / 0.25), round(b / 0.32))
            if cell in used:
                continue
            used.add(cell)
            if j not in picked:
                picked.append(j)
            if len(used) == 18:
                break
    return decks[picked], scores[picked]


def fit(wall, case, views, wide_views):
    decks, slab = landings(wall, case, views)
    return fit_decks(wall, decks, slab, case["flight"][3], wide_views)


def fit_decks(wall, decks, slab, span, wide_views, bonus=None):
    candidates = choices(decks, wall["width"], wall["setback"], span)
    winners = []
    for kind, rows in candidates.items():
        params = rows[:, 1:]
        score = support(kind, params, wide_views)
        strength = np.sort(score, axis=1)[:, -3:].mean(1)
        quality = slab[rows[:, 0].astype(int)].mean(1)
        rank = 0.60 * strength + 0.40 * score.mean(1) + 0.12 * quality
        if bonus is not None:
            rank += bonus[rows[:, 0].astype(int)]
        for side in [-1, 1]:
            subset = np.flatnonzero(params[:, 0] == side)
            if not len(subset):
                continue
            k = subset[rank[subset].argmax()]
            idx = int(rows[k, 0])
            control = np.mean(
                [
                    support(kind, params[k : k + 1], wide_views, off)[0]
                    for off in [-0.6, 0.6]
                ],
                axis=0,
            )
            winners.append(
                {
                    "kind": kind,
                    "flight": params[k].tolist(),
                    "rank": float(rank[k]),
                    "scores": score[k].tolist(),
                    "control": control.tolist(),
                    "slab": slab[idx].tolist(),
                    "deck": decks[idx].tolist(),
                }
            )
    return sorted(winners, key=lambda c: -c["rank"])


def anchor(box, openings, width, height):
    def distance(p):
        return width * abs(p["x"] + p["w"] / 2 - box["x"] - box["w"] / 2)

    doors = [
        p
        for p in openings
        if p["kind"] == "door"
        and p.get("support", 0) >= 2
        and height * abs(p["y"] - box["y"]) <= 0.38
        and distance(p) <= 2.1
    ]
    return min(doors, key=distance, default=box)


def entrance(case, openings, width, height):
    box = anchor(case["box"], openings, width, height)
    doors = [
        p
        for p in openings
        if p == box
        or (
            p["kind"] == "door"
            and p.get("support", 0) >= 2
            and abs(p["y"] - box["y"]) * height < 0.35
            and abs(p["x"] - box["x"]) * width < 1.65
        )
    ]
    bounds = [
        min(p["x"] for p in doors) * width,
        max(p["x"] + p["w"] for p in doors) * width,
    ]
    return dict(case, box=box, doors=doors, bounds=bounds)


def clearance(window, door, width):
    # A strip of frame can belong to both detections. Preserve the outer jamb.
    if (
        window["kind"] != "window"
        or window["y"] >= door["y"] + door["h"]
        or door["y"] >= window["y"] + window["h"]
    ):
        return window
    left = window["x"] < door["x"]
    overlap = (
        window["x"] + window["w"] - door["x"]
        if left
        else door["x"] + door["w"] - window["x"]
    )
    if 0 < overlap * width <= 0.14:
        trim = overlap + 0.06 / width
        if (window["w"] - trim) * width >= 0.4:
            return dict(
                window, x=window["x"] + (0 if left else trim), w=window["w"] - trim
            )
    return window


def connect(row, case, wall):
    revised = base.apply(row, case, wall)
    if case["status"] == "accepted":
        for i, p in enumerate(revised["openings"]):
            if p in case["doors"]:
                revised["openings"][i] = dict(
                    p, h=1 - p["y"] - case["deck"][1] / wall["height"]
                )
        for door in revised["openings"]:
            if (
                door["kind"] == "door"
                and abs((1 - door["y"] - door["h"]) * wall["height"] - case["deck"][1])
                < 0.001
            ):
                revised["openings"] = [
                    clearance(p, door, wall["width"]) for p in revised["openings"]
                ]
    return revised


def accept(options):
    if not options:
        return False
    best = options[0]
    rival = max(
        (a["rank"] for a in options if a["flight"][0] != best["flight"][0]), default=0.0
    )
    return bool(
        best["rank"] - rival > 0.04
        and np.count_nonzero(np.array(best["scores"]) > 0.14) >= 2
        and np.count_nonzero(np.array(best["slab"]) > 0.2) >= 2
        and np.mean(best["scores"]) - np.mean(best["control"]) > 0.02
    )


def contrast(wall, rows, centre):
    views = base.images(wall, rows, centre)
    clahe = cv.createCLAHE(clipLimit=3, tileGridSize=(10, 10))
    for row in rows:
        key = row["id"]
        if key not in views:
            continue
        im = clahe.apply(cv.imread(str(base.ROOT / row["file"]), 0))
        camera, _, angles = views[key]
        views[key] = (
            camera,
            base.field(im, cv.imread(str(base.ROOT / row["mask"]), 0)),
            angles,
        )
    return views


def verified(raw, digest):
    if sha256(raw).hexdigest() != digest:
        raise ValueError("Frozen entrance files changed")
    return json.loads(raw)


def independent(groups):
    prior = set()
    for rows in groups:
        keys = {r["id"] for r in rows}
        if keys & prior:
            raise ValueError("Repeated survey camera")
        prior.update(keys)


def save(path, record):
    raw = json.dumps(record, allow_nan=False, ensure_ascii=False, indent=2).encode()
    path.write_bytes(raw)
    return sha256(raw).hexdigest()


def photo_rows(group):
    return base.read(base.ROOT / f"runs/blocks-{group}/crops.json")


def targets(group):
    return {
        r["address"]: r
        for r in base.read(base.ROOT / f"runs/blocks-{group}/targets.json")
    }


def training_views(wall, rows, name, target):
    views = contrast(wall, [r for r in rows if r["address"] == name], 0.5)
    wide_views = [
        (
            camera,
            fragments(cv.cvtColor(wide("dense", target, k), cv.COLOR_BGR2GRAY)),
        )
        for k, (camera, _, _) in views.items()
    ]

    return views, wide_views


def choose_bay(options):
    ranked = sorted(options, key=lambda r: -r["rank"])
    if not accept(ranked):
        return None
    best = ranked[0]
    if any(
        best["rank"] - r["rank"] <= 0.04 and r["box"] != best["box"] for r in ranked[1:]
    ):
        return None
    return best


def compete():
    """Run a separate prediction on walls skipped due to multiple candidate bays."""
    cases = frozen(OUT, "cases")
    rows = photo_rows("dense")
    dense = targets("dense")
    walls = base.scene("dense")
    refs = base.references()
    result = {}
    for row in frozen(OUT, "model")["observations"]:
        name = row["address"]
        if cases[name]["status"] != "ambiguous bays":
            continue
        wall = walls[name]
        w, h = wall["width"], wall["height"]
        views, wide_views = training_views(wall, rows, name, dense[name])
        near = base.closest(refs, w, h, set(wall["cameras"]))
        options = []
        seen = []
        if len(near) == 3 and len(views) >= 2:
            for candidate in base.bays(row["openings"], w, h, wall["setback"]):
                case = entrance({"box": candidate}, row["openings"], w, h)
                if case["box"] in seen:
                    continue
                seen.append(case["box"])
                prior = base.fit(wall, views, case["box"], near)
                if prior:
                    for opt in fit(wall, {**case, **prior}, views, wide_views):
                        options.append(dict(opt, box=case["box"]))
        winner = choose_bay(options)
        result[name] = {"selected": winner, "candidates": options, "views": list(views)}
    save(OUT / "competition.json", result)


def competition_score():
    labels = base.read(Path(__file__).with_name("block_railings_marks.json"))
    cases = base.read(OUT / "competition.json")
    if cases.keys() != labels.keys() or cases.keys() & marks().keys():
        raise ValueError("Invalid evaluation split")
    counts = {
        "buildings": len(cases),
        "agreed": 0,
        "wrong": 0,
        "unverified": 0,
        "deferred": 0,
    }
    for name, case in cases.items():
        choice = case["selected"]
        if choice is None:
            counts["deferred"] += 1
        elif labels[name] is None:
            counts["unverified"] += 1
        else:
            side = "left" if choice["flight"][0] < 0 else "right"
            counts["agreed" if labels[name] == side else "wrong"] += 1
    return counts


def freeze(folder, pilot=False):
    folder.mkdir(parents=True, exist_ok=True)
    digest = base.read(base.OUT / "study-hashes.json")
    cases = verified((base.OUT / "study-cases.json").read_bytes(), digest["cases"])
    data = verified((base.OUT / "study-model.json").read_bytes(), digest["model"])
    rows = photo_rows("dense")
    independent([rows, photo_rows("check"), photo_rows("audit")])
    dense = targets("dense")
    walls = base.scene("dense")
    subset = None
    if pilot:
        subset = {
            n
            for n, label in marks().items()
            if label in ("left", "right") and cases[n]["status"] != "accepted"
        }
    result = []
    details = {}
    for row in data["observations"]:
        name = row["address"]
        if subset is not None and name not in subset:
            continue
        prior = cases[name]
        status = prior["status"]
        report = {"status": status}
        if status == "uncertain":
            wall = walls[name]
            case = entrance(prior, row["openings"], wall["width"], wall["height"])
            views, wide_views = training_views(wall, rows, name, dense[name])
            options = fit(wall, case, views, wide_views)
            report.update(alternatives=options, views=list(views))
            if accept(options):
                update = {**case, **options[0], "status": "accepted"}
                row = connect(row, update, wall)
                row["shape"] = update["kind"]
                row["steps"] = mesh(row["shape"], row["flight"])
                report["status"] = "added"
                report["doors"] = len(case["doors"])
            print(name, report["status"], row.get("shape", ""), flush=True)
        details[name] = report
        result.append(row)
    hashes = {
        "model": save(folder / "model.json", dict(data, observations=result)),
        "cases": save(folder / "cases.json", details),
        "baseline": digest["model"],
    }
    save(folder / "hashes.json", hashes)


def marks():

    return base.read(Path(__file__).with_name("block_assembly_marks.json"))


def frozen(folder, key):
    manifest = base.read(folder / "hashes.json")
    return verified((folder / (key + ".json")).read_bytes(), manifest[key])


def compare(kind, params, views):
    if not views:
        return []
    p = np.array([params])
    scores = support(kind, p, views)[0]
    shifted = np.mean([support(kind, p, views, off)[0] for off in [-0.6, 0.6]], axis=0)
    return [
        {"score": round(float(a), 4), "delta": round(float(a - b), 4)}
        for a, b in zip(scores, shifted, strict=True)
    ]


def photograph(im, key, camera, row):
    import base64

    ok, jpg = cv.imencode(".jpg", im, [cv.IMWRITE_JPEG_QUALITY, 90])
    if not ok:
        raise ValueError("Unreadable survey view")
    outline = []
    if "flight" in row:
        steps = np.array(row.get("steps") or mesh("curve", row["flight"]))
        for i, (x, y, z) in enumerate(steps.transpose(1, 2, 0)):
            if i == 0 and row.get("shape") == "landing":
                k = np.flatnonzero(np.diff(y) == 0)[0]
                x = np.insert(x, k + 1, x[k + 1])
                y = np.insert(y, k + 1, y[k])
                z = np.insert(z, k + 1, z[k])
            for dy in (0, 0.99):
                a, b = screen(camera, x, y + dy, z)
                outline.append(np.column_stack([a, b]).round(1).tolist())
    return {
        "image": "data:image/jpeg;base64," + base64.b64encode(jpg).decode(),
        "camera": key,
        "width": im.shape[1],
        "height": im.shape[0],
        "outline": outline,
    }


def review(folder):
    cases = frozen(folder, "cases")
    rows = frozen(folder, "model")["observations"]
    names = [
        r["address"]
        for r in rows
        if cases[r["address"]]["status"] in ("added", "accepted", "uncertain")
    ]
    labels = marks()
    photos = {n: [] for n in names}
    report = {}
    groups = ["dense", "check", "audit"]
    independent([photo_rows(g) for g in groups])
    for group in groups:
        walls = base.scene(group)
        records = targets(group)
        raw = photo_rows(group)
        for row in rows:
            n = row["address"]
            if n not in photos:
                continue
            c = cases[n]
            wall = walls[n]
            if group == "dense":
                report[n] = {
                    "status": c["status"],
                    "side": ("left" if row["flight"][0] < 0 else "right")
                    if "flight" in row
                    else None,
                    "marked": labels.get(n),
                }
                ids = c.get("views", [])
                opts = c.get("alternatives", [])
                key = (
                    ids[int(np.argmax(opts[0]["scores"]))]
                    if opts
                    else next(r["id"] for r in raw if r["address"] == n)
                )
                photos[n].append(
                    photograph(
                        wide(group, records[n], key), key, wall["cameras"][key], row
                    )
                )
                continue
            views = []
            keys = []
            for r in raw:
                key = r["id"]
                if (
                    r["address"] != n
                    or r["cosine"] < 0.55
                    or wall["cameras"][key][2] < 6
                ):
                    continue
                camera = wall["cameras"][key]
                im = wide(group, records[n], key)
                photos[n].append(photograph(im, key, camera, row))
                views.append((camera, fragments(cv.cvtColor(im, cv.COLOR_BGR2GRAY))))
                keys.append(key)
            if "flight" in row:
                scores = compare(row.get("shape", "curve"), row["flight"], views)
                report[n][group] = dict(zip(keys, scores, strict=True))
    save(folder / "evaluation.json", report)
    save(
        folder / "photos.json",
        {n: {"photos": p, "summary": report[n]} for n, p in photos.items()},
    )


if __name__ == "__main__":
    cv.setNumThreads(1)
    parser = argparse.ArgumentParser()
    parser.add_argument("--pilot", action="store_true")
    parser.add_argument("--review", action="store_true")
    parser.add_argument("--compete", action="store_true")
    args = parser.parse_args()
    folder = OUT / "pilot" if args.pilot else OUT
    if args.compete:
        compete()
        print(competition_score())
    elif args.review:
        review(folder)
    else:
        freeze(folder, args.pilot)
