"""Municipal views for component fitting across Villeray."""

import itertools
import json
import math
import os
from functools import lru_cache
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import block_architect_report as report
from neighbourhood.block_architect_report import cal
from neighbourhood.block_grade import ROOT, local, projection, read

DIST = report.WORK / "district"


@lru_cache
def files():
    return cal.inventory() | {p.stem: p for p in (DIST / "images").glob("*.json")}


@lru_cache
def targets(source):
    return read(ROOT / f"runs/blocks-{source}/targets.json")


def inventory(index):
    face = targets("dense")[index]
    working_ids = {k for r in targets("dense") for k in r["candidate_ids"]}
    options = [k for k in face["candidate_ids"] if k in files()]
    reserve = []
    for source in ("audit", "check"):
        row = targets(source)[index]
        if row["address"] != face["address"]:
            raise ValueError("Inconsistent target")
        reserve.extend(
            k for k in row["candidate_ids"] if k in files() and k not in working_ids
        )
    return face, options, reserve


def camera(face, key):
    position, _ = projection.camera(read(files()[key]))
    x, z, y = local(np.array([position]), face)[0]
    return {"id": key, "pose": [x, y, z]}


def pair(face, options, reserve):
    width = math.dist(face["a"], face["b"])

    def angle(key):
        x, _, z = camera(face, key)["pose"]
        return math.degrees(math.atan2(x - width / 2, z))

    def priority(pair):
        a, b = map(angle, pair)
        return abs(a) + abs(abs(b - a) - 28) + abs(b) * 0.15

    if set(options) & set(reserve):
        raise ValueError("Reserved cameras overlap working views")
    if not reserve:
        return
    for left, right in sorted(itertools.permutations(options, 2), key=priority):
        if abs(angle(left) - angle(right)) < 14 or abs(angle(right)) > 50:
            continue
        vs = [camera(face, k) for k in (left, right)]
        offsets, _, edges, _ = cal.calibrate(face, vs, None, files())
        if 1 not in offsets or edges[0][-1] < 8:
            continue
        for i, v in enumerate(vs):
            v.update(
                shift=[d * width * 100 / cal.W for d in offsets[i]],
                label=["Reference", "Side"][i],
                registered=True,
            )
        return {
            "name": face["address"],
            "face": face,
            "width": width,
            "height": face["h"],
            "views": vs,
            "reserved": min(reserve, key=lambda k: abs(angle(k))),
            "matches": edges[0][-1],
        }


def crop(row):
    return [0, -400, 4 * round(max(1200, 400 + 100 * row["width"]) / 4), 1360]


def save(key, row):
    job = (None, {"house": {"width": row["width"]}}, row["face"], None, None, files())
    for i, v in enumerate(row["views"]):
        im = report.photo(job, v, crop(row))
        if not cv.imwrite(str(DIST / f"{key}-{i}.jpg"), im, [1, 94]):
            raise OSError(key)


def working(key, row):
    loaded = []
    for i, view in enumerate(row["views"]):
        src = DIST / f"{key}-{i}.jpg"
        image = cv.imread(str(src)) if src.exists() else None
        if image is None or list(image.shape[:2]) != crop(row)[2:][::-1]:
            raise ValueError(f"Missing or invalid crop {src}")
        loaded.append({**view, "image": image})
    return loaded


def examples():
    return read(Path(__file__).with_suffix(".json"))


def validate(rows):
    from neighbourhood.block_avenue import check_split

    for k, r in rows.items():
        if (
            r["name"] != r["face"]["address"]
            or len(r["views"]) != 2
            or not all(v["registered"] for v in r["views"])
            or len({v["id"] for v in r["views"]}) != 2
        ):
            raise ValueError(f"Invalid working views for {k}")
        if r["width"] != math.dist(r["face"]["a"], r["face"]["b"]):
            raise ValueError(f"Width mismatch at {k}")
    check_split(
        {k: [v["id"] for v in r["views"]] for k, r in rows.items()},
        {k: r["reserved"] for k, r in rows.items()},
    )


def slab(row, marks):
    """Triangulate outer corners from both views, accepting a rectangular deck only."""
    corners = [dict(v, pixels=p) for v, p in zip(row["views"], marks, strict=True)]
    l, r, y, z = report.arch.fit_deck(corners)
    predictions = [
        [
            coord
            for x in (l, r)
            for coord in report.arch.project(x, y, z, v["pose"], v["shift"])
        ]
        for v in corners
    ]
    err = np.linalg.norm((np.array(predictions) - marks).reshape(-1, 2), axis=1)
    if not (0.45 <= z <= 3 and 1 <= (r - l) / 100 <= row["width"] and np.max(err) < 10):
        return None
    return {
        "span": round((r - l) / 100, 2),
        "projection": round(z, 2),
        "floor": round((860 - y) / 100, 2),
        "deck": [round(l), round(r), round(y), round(z, 2), "plain"],
        "residual": round(float(err.max()), 1),
    }


def bay(row, marks):
    """Glazed bay in wall plane. Report largest disagreement after registration."""
    boxes = np.array(
        [
            np.subtract(p, v["shift"] * 2)
            for v, p in zip(row["views"], marks, strict=True)
        ]
    )
    err = np.abs(np.subtract(*boxes)).max()
    a, b, c, d = boxes.mean(axis=0)
    if err >= 12 or not (0.45 <= (c - a) / 100 <= 3 and (d - b) / 100 >= 3):
        return None
    return {
        "span": round((c - a) / 100, 2),
        "height": round((d - b) / 100, 2),
        "opening": [round(x) for x in (a, b, c, d)],
        "disagreement": round(float(err), 1),
    }


def glazing(row, marks):
    out = bay(row, marks["bay"])
    if out is None:
        raise ValueError(row["name"])
    _, top, _, bottom = out["opening"]
    if "blocks" in marks:
        cols, n = marks["blocks"]
        out.update(
            columns=[cols] * n,
            levels=np.linspace(0, 1, n + 1).tolist(),
            material="glass-block",
        )
    else:
        bars = np.array(
            [
                np.array(points) - v["shift"][1]
                for points, v in zip(marks["crossbars"], row["views"], strict=True)
            ]
        )
        if np.max(np.abs(bars[0] - bars[1])) > 12:
            raise ValueError("Inconsistent glazing divisions")
        levels = [0, *((bars.mean(axis=0) - top) / (bottom - top)).tolist(), 1]
        if len(levels) - 1 != len(marks["divisions"]) or min(np.diff(levels)) <= 0:
            raise ValueError("Invalid pane layout")
        out.update(columns=marks["divisions"], levels=levels, material="framed")
    return out


def library():
    """Derive reusable dimensions from direct two-view marks in the wall frame.

    X and Y are centimetres from the architectural drawing origin. Slab
    projection, span and height are metres. Residuals are in rectified pixels.
    The reserved photographs do not contribute to these measurements.
    """
    marks = read(Path(__file__).with_name("kit_district_marks.json"))
    rows = examples()
    validate(rows)
    result = {}
    for k, m in marks.items():
        row = rows[k]
        parts = [slab(row, p) for p in m.get("slabs", [])]
        if None in parts:
            raise ValueError("Cannot reproduce slab at " + row["name"])
        result[k] = {
            "form": m["form"],
            "note": m["note"],
            "slabs": parts,
            "name": row["name"],
            "working": [v["id"] for v in row["views"]],
        }
        if "bay" in m:
            result[k]["bay"] = glazing(row, m)
    return result


def decorate_bay(model, plan, width, part):
    """Scale a measured pattern into a stairwell opening, keeping the wall cut."""
    rect = part["opening"]
    options = [o[1:] for o in plan["openings"] if o[0] == "stair"]
    if not options:
        raise ValueError("Missing stairwell opening")
    left, top, right, bottom = min(options, key=lambda r: math.dist(r, rect))
    blocks = part["material"] == "glass-block"
    boxes = model["boxes"]

    def inside(box):
        x, y, z = box[:3]
        return (
            left <= 200 + 100 * (width / 2 - x) <= right
            and top <= 860 - 100 * y <= bottom
            and -0.13 <= z <= 0
            and box[3] <= (right - left) / 100
        )

    boxes[:] = [b for b in boxes if not inside(b)]

    def box(x, y, w, h, z, d, color):
        if min(w, h) <= 0:
            raise ValueError("Bay too small for divisions")
        boxes.append(
            [
                width / 2 - (x - 200) / 100,
                (860 - y) / 100,
                z,
                w / 100,
                h / 100,
                d,
                color,
            ]
        )

    box(
        (left + right) / 2,
        (top + bottom) / 2,
        right - left,
        bottom - top,
        -0.09,
        0.08,
        "#888778" if blocks else "#27292d",
    )
    levels = [top + (bottom - top) * t for t in part["levels"]]
    gap = 1.7 if blocks else 6
    for i, ((a, b), n) in enumerate(
        zip(itertools.pairwise(levels), part["columns"], strict=True)
    ):
        w = (right - left) / n
        for j in range(n):
            tint = (
                ("#97a298", "#a1aca4", "#8f9a90")[(i * 2 + j) % 3]
                if blocks
                else ("#405169" if n == 1 else "#55677c")
            )
            box(
                left + w * (j + 0.5),
                (a + b) / 2,
                w - gap,
                b - a - gap,
                -0.03,
                0.04,
                tint,
            )
    return model


if __name__ == "__main__":
    os.umask(0o077)
    DIST.mkdir(parents=True, exist_ok=True)
    rows = examples()
    validate(rows)
    for key, row in rows.items():
        save(key, row)
    (DIST / "source.json").write_text(json.dumps(rows, indent=2, allow_nan=False))
    (DIST / "parts.json").write_text(json.dumps(library(), indent=2, allow_nan=False))
