"""Read frozen proposals with independent municipal photographs. No model fitting."""

import base64
import json
import math
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path
from statistics import median

import cv2 as cv
import numpy as np

from neighbourhood.block_assembly import OUT, PILOT, ROOT, images, read, scene, stairs
from neighbourhood.block_door_evidence import expose
from neighbourhood.block_landmarks import associate, reference


def assess(marks, prediction):
    pairs = associate(marks, [(i, x, y) for i, (_, x, y) in enumerate(prediction)], 0.6)
    matches = [
        (m, prediction[i]) for m, i in zip(marks, pairs, strict=True) if i is not None
    ]
    return {
        "found": sum(a[0] == b[0] == "door" for a, b in matches),
        "missed": sum(m[0] == "door" for m in marks)
        - sum(a[0] == b[0] == "door" for a, b in matches),
        "wrong": sum(a[0] == "window" and b[0] == "door" for a, b in matches),
        "unverified": sum(p[0] == "door" for p in prediction)
        - sum(b[0] == "door" for a, b in matches),
        "distances": [
            math.dist(a[1:], b[1:]) for a, b in matches if a[0] == b[0] == "door"
        ],
    }


def summary(rows, marks, i):
    totals = Counter()
    distances = []
    for row in rows:
        name = row["name"]
        if name not in marks or not row["models"][0]["panels"]:
            continue
        boxes = [
            (p["kind"], row["width"] / 2 - p["u"], p["y"])
            for p in row["models"][i]["panels"]
            if p["kind"] != "balcony"
        ]
        result = assess(reference(marks[name], row["width"], row["height"]), boxes)
        distances.extend(result.pop("distances"))
        totals.update(result)
        totals["walls"] += 1
    return {
        **totals,
        "median_matched_m": round(median(distances), 3) if distances else None,
    }


def compare():
    rows = read(OUT / "rendered.json")
    labels = read(Path(__file__).with_name("block_assembly_marks.json"))
    marks = {
        r["address"]: r
        for key in ("opening", "transfer")
        for r in read(Path(__file__).with_name(f"block_{key}_marks.json"))
    }
    report = {
        k: summary(rows, marks, i)
        for i, k in enumerate(("municipal", "local", "drolet"))
    }
    audit = scene("audit")
    photos = defaultdict(list)
    for r in read(ROOT / "runs/blocks-audit/crops.json"):
        photos[r["address"]].append(r)
    for key in ("study", "study-fixed"):
        hashes = read(OUT / f"{key}-hashes.json")
        file = OUT / f"{key}-cases.json"
        if sha256(file.read_bytes()).hexdigest() != hashes["cases"]:
            raise ValueError("Changed predictions")
        metrics = {}
        for n, c in read(file).items():
            if c["status"] != "accepted":
                continue
            flight = c["flight"]
            side = "left" if flight[0] < 0 else "right"
            v = images(audit[n], photos[n], c["deck"][0] / audit[n]["width"])
            evidence = []
            if v:
                shifts = np.array([flight, flight])
                shifts[1, 2] -= 0.68
                values = stairs(v, audit[n], shifts)
                evidence = (values[0] - values[1]).round(4).tolist()
            metrics[n] = {
                "pilot": n in PILOT,
                "side": side,
                "visual": labels.get(n),
                "audit_delta": evidence,
            }
        report[key] = metrics
    return report


def photos():
    # The control uses the dense view because a tree obscures the check image.
    selected = {
        PILOT[0]: ("check", "2797607760420050"),
        PILOT[1]: ("check", "2797607760420050"),
        PILOT[2]: ("dense", "869395278700198"),
        "7443–7445 avenue De Chateaubriand": ("audit", "364468303416345"),
        "7473–7475 avenue De Chateaubriand": ("check", "1811280386364942"),
    }
    result = {}
    for name, (group, camera) in selected.items():
        row = next(
            r
            for r in read(ROOT / f"runs/blocks-{group}/crops.json")
            if r["address"] == name and r["id"] == camera
        )
        im = expose(cv.imread(row["file"]), cv.imread(row["mask"], 0))
        ok, jpg = cv.imencode(".jpg", im, [cv.IMWRITE_JPEG_QUALITY, 91])
        if not ok:
            raise ValueError(name)
        result[name] = {
            "camera": camera,
            "image": "data:image/jpeg;base64," + base64.b64encode(jpg).decode(),
        }
    (OUT / "photos.json").write_text(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    report = compare()
    print(report)
    (OUT / "evaluation.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2)
    )
    photos()
