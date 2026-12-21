"""Render comparisons offline from the original panorama files and saved camera poses."""

import base64
import json
import os
import subprocess
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch
from neighbourhood import block_calibration as cal
from neighbourhood.block_grade import ROOT, projection, read

WORK = ROOT / "runs/assemblies/architect"


def photo(job, v, crop):
    _, c, f, _, _, files = job
    src = files[v["id"]]
    meta = read(src)
    pose, heading = projection.camera(meta)
    x0, y0, w, h = crop
    x = (np.arange(w) + x0 - 200) / 100
    xy = (
        np.array(f["b"])
        + np.subtract(f["a"], f["b"]) * x[:, None] / c["house"]["width"]
    )
    z = (860 - y0 - np.arange(h)) / 100
    u, r = projection.project(xy, z[:, None], pose, heading)
    full = cv.imread(str(src.with_suffix(".jpg")))
    return projection.sample(
        full,
        *projection.source_uv(
            np.broadcast_to(u, r.shape).astype("f"),
            r.astype("f"),
            projection.camera_rotation(meta),
        ),
    )


def cameras(job, plan, reg):
    _, c, f, vs, a, _ = job
    w = c["house"]["width"]
    if reg["ids"] != [v["id"] for v in vs] or reg["audit"] != a["id"]:
        raise ValueError(f["address"])
    for i in plan["views"] + ([-1] if reg["check"] else []):
        v = a if i == -1 else vs[i]
        shift = reg["check"] if i == -1 else reg["shifts"][str(i)]
        offset = [p * w * 100 / cal.W for p in shift]
        yield {
            "id": v["id"],
            "pose": v["pose"],
            "shift": offset,
            "label": "Check angle"
            if i == -1
            else "Reference"
            if i == 0
            else "View " + str(i + 1),
        }


def previous(prior):
    info = prior["planes"]
    return prior["models"][1 if info["checked"] and not info["pilot"] else 2]


def support(row, m, image, view):
    """Share of sampled jamb pixels near a vertical contrast edge on the check view."""
    blur = cv.GaussianBlur(image, (5, 5), 1.2)
    dx = cv.Sobel(blur, cv.CV_32F, 1, 0)
    dy = cv.Sobel(blur, cv.CV_32F, 0, 1)
    edges = (cv.Canny(blur, 35, 75) > 0) & (abs(dx) > abs(dy) * 1.5)
    nearby = cv.dilate(edges.astype("uint8"), np.ones((1, 13), "uint8"))
    x0, y0, w, h = row["crop"]
    samples = []
    for p in m["panels"]:
        if p["kind"] not in ("window", "door"):
            continue
        a, b, c, d = arch.rectangle(p, row["width"])
        depth = 0 if m.get("drawn") else p.get("plane", 0.13)
        for u in [a, c]:
            for f in np.linspace(0.1, 0.9, 31):
                x, y = arch.project(
                    u, b + (d - b) * f, depth, view["pose"], view["shift"]
                )
                j, i = round(x - x0), round(y - y0)
                if 0 <= i < h and 0 <= j < w:
                    samples.append(nearby[i, j])
    return round(float(np.mean(samples)), 4) if samples else None


def audit(rows=None):
    scores = {}
    for row in rows if rows is not None else comparisons(Path.home() / "Downloads"):
        view = row["views"][-1]
        if view["label"] != "Check angle":
            continue
        image = cv.imdecode(
            np.frombuffer(base64.b64decode(view["photo"].split(",")[1]), np.uint8),
            cv.IMREAD_GRAYSCALE,
        )
        scores[row["name"][:4]] = [support(row, m, image, view) for m in row["models"]]
    return scores


def comparisons(dest, keys=None):
    WORK.mkdir(exist_ok=True, parents=True, mode=0o700)
    plans = arch.plans()
    baseline = json.JSONDecoder().raw_decode(
        (dest / "Montreal3D-Shape.html").read_text().split("const data = ", 1)[1]
    )[0]
    prev = {r["name"]: r for r in baseline}
    jobs = {j[2]["address"][:4]: j for j in cal.inputs()}
    regs = read(cal.CACHE / "street.json")
    rows = []
    for key, plan in plans.items():
        if keys is not None and key not in keys:
            continue
        job = jobs[key]
        name = job[2]["address"]
        prior = prev[name]
        width = prior["width"]
        m = arch.construct(plan, width)
        crop = plan.get("crop", [0, -20, 1120, 980])
        views = []
        for v in cameras(job, plan, regs[name]):
            path = WORK / (
                key + "-" + v["id"] + "-" + "_".join(map(str, crop)) + ".jpg"
            )
            if not path.exists():
                cv.imwrite(str(path), photo(job, v, crop))
            v["photo"] = (
                "data:image/jpeg;base64," + base64.b64encode(path.read_bytes()).decode()
            )
            views.append(v)
        rows.append(
            {
                "name": name,
                "width": width,
                "height": prior["height"],
                "color": prior["color"],
                "models": [previous(prior), m],
                "crop": crop,
                "views": views,
                "note": plan["note"],
            }
        )
    return rows


def gallery(dest):
    rows = comparisons(dest)
    scores = audit(rows)
    print(scores, np.mean(list(scores.values()), axis=0))
    for row in rows:
        row["score"] = scores.get(row["name"][:4])
    write_gallery(rows, dest / "Montreal3D-Architect.html")


def write_gallery(rows, target):
    script = """
    import {bundle} from "./street/entrance-study.mjs";
    import {readFileSync} from "node:fs";
    process.stdout.write(bundle(JSON.parse(readFileSync(0,"utf8")),"architect-study.html"))
    """
    markup = subprocess.check_output(
        ["node", "--input-type=module", "-e", script],
        input=json.dumps(rows, allow_nan=False).encode(),
        cwd=ROOT,
    )
    target.write_bytes(markup)
    target.chmod(0o600)
    print(target, len(rows), len(markup))


if __name__ == "__main__":
    os.umask(0o077)
    WORK.mkdir(exist_ok=True, parents=True)
    gallery(Path.home() / "Downloads")
