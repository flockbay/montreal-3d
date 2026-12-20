"""Fit a connected upper entrance to municipal views with a Drolet shape prior.

Coordinates in metres, x right in the photo, y up, z toward the street.
Only the three development cases are inspected before the full prediction.
"""

import argparse
import json
from collections import defaultdict
from hashlib import sha256
from itertools import product
from statistics import median

import cv2 as cv
import numpy as np

from neighbourhood.block_flight_depth import scene
from neighbourhood.block_landmarks import ROOT, WORK, read

OUT = ROOT / "runs/assemblies"
PILOT = [
    n + " avenue De Chateaubriand" for n in ("7397–7401", "7403–7405", "7458–7460")
]


def references():
    pairs = read(ROOT / "runs/pairing/index.json")["rows"]
    designs = read(ROOT / "runs/entries/block/trial/designs.json")
    parts = {r["id"]: r for r in read(ROOT / "runs/sampling/site/odd.json")}
    blocks = {
        b["span"]: b
        for b in read(ROOT / "runs/entries/block/trial/block.json")["buildings"]
    }
    result = []
    for lot, row in pairs.items():
        ref = row.get("reference")
        if not ref:
            continue
        i = str(int(lot.split("-")[1]))
        detail = designs[i]
        pieces = {parts[k]["kind"]: parts[k]["size"] for k in ref["components"]}
        if (
            not blocks[i]["height"]
            or not all(k in pieces for k in ("Stairs", "Balcony"))
            or not detail.get("flight_width")
        ):
            continue
        doors = [
            b
            for k, b in detail.get("measured", {}).items()
            if k.startswith("door")
            and b.get("sources")
            and b.get("checks")
            and 2.8 < b["dimensions"][1] < 4.8
        ]
        if not doors:
            continue
        result.append(
            {
                "lot": lot,
                "views": row["candidates"],
                "width": ref["bounds"][1] - ref["bounds"][0],
                "height": blocks[i]["height"],
                "span": detail["flight_width"],
                "flight": detail["flight"],
                "deck": pieces["Balcony"][0],
                "depth": pieces["Balcony"][2],
                "rise": median(b["dimensions"][1] for b in doors),
                "door": median(b["dimensions"][3] for b in doors),
                "evidence": [
                    {k: b[k] for k in ("sources", "checks", "agreement")} for b in doors
                ],
            }
        )
    return result


def closest(refs, w, h, used):
    eligible = [r for r in refs if not used.intersection(r["views"])]
    return sorted(eligible, key=lambda r: abs(r["width"] - w) + abs(r["height"] - h))[
        :3
    ]


def bays(openings, w, h, setback):
    if setback < 3.1:
        return []
    visible = [
        p for p in openings if p["kind"] != "balcony" and p.get("support", 0) >= 2
    ]
    ground = [
        p for p in visible if p["kind"] == "door" and (1 - p["y"] - p["h"]) * h < 1.85
    ]
    result = []
    for p in visible:
        x = (p["x"] + p["w"] / 2) * w
        if not (
            4.98 < (1 - p["y"]) * h < 7.15
            and 0.55 < p["w"] * w < 1.85
            and p["h"] * h > 1.22
        ):
            continue
        if not any(
            abs((g["x"] + g["w"] / 2) * w - x) < 0.86 and g["y"] > p["y"] + 0.19
            for g in ground
        ):
            continue
        if not any(abs(o["y"] - p["y"]) * h < 0.85 and o != p for o in visible):
            continue
        result.append(p)
    return result


def path(t, side, start, rise, span, radius, straight, depth, end=4.3, edge=0):
    # Tangent quarter turn from the open side of the landing toward the sidewalk.
    arc = straight + radius * np.pi / 2
    length = arc + end - depth - radius
    s = t * length
    theta = np.minimum(np.maximum(s - straight, 0) / radius, np.pi / 2)
    x = start + side * (
        np.minimum(s, straight) + (radius + edge * span / 2) * np.sin(theta)
    )
    z = (
        depth
        + radius
        - (radius + edge * span / 2) * np.cos(theta)
        + np.maximum(0, s - arc)
    )
    return x, rise * (1 - t), z


def accept(scores, opposite):
    return bool(
        len(scores) >= 2
        and np.sum(np.array(scores) > 0.25) >= 2
        and np.median(np.subtract(scores, opposite)) > 0.035
    )


def field(gray, visible):
    gray = cv.GaussianBlur(gray.astype("f"), (5, 5), 1.1)
    x = cv.Sobel(gray, cv.CV_32F, 1, 0)
    y = cv.Sobel(gray, cv.CV_32F, 0, 1)
    scale = (visible == 1) / np.maximum(x * x + y * y, 110**2)
    return cv.GaussianBlur(
        np.stack([x * x * scale, x * y * scale, y * y * scale], -1).astype("f"),
        (13, 13),
        2.4,
    )


def score(image, x, y):
    # The structure tensor measures gradient energy normal to the projected curve.
    dx = np.gradient(x, axis=1)
    dy = np.gradient(y, axis=1)
    xx, xy, yy = cv.remap(
        image, x.astype("f"), y.astype("f"), cv.INTER_LINEAR
    ).transpose(2, 0, 1)
    return ((xx * dy**2 - 2 * xy * dx * dy + yy * dx**2) / (dx**2 + dy**2 + 1e-6)).mean(
        axis=1
    )


def images(wall, rows, centre):
    result = {}
    for row in sorted(rows, key=lambda r: -r["score"]):
        camera = wall["cameras"][row["id"]]
        if row["building"] < 0.36 or row["cosine"] < 0.55 or camera[2] < 6:
            continue
        if any(abs(camera[0] - pos[0]) < 1.5 for pos, _, _ in result.values()):
            continue
        im = cv.imread(str(ROOT / row["file"]), 0)
        mask = cv.imread(str(ROOT / row["mask"]), 0)
        result[row["id"]] = (camera, field(im, mask), inclines(im, mask, centre))
        if len(result) == 5:
            break
    return result


def projected(views, wall, x, y, z):
    result = []
    for (cx, cy, d), im, _ in views.values():
        u = (d * x - cx * z) / (d - z)
        v = (d * y - cy * z) / (d - z)
        a, b = np.broadcast_arrays(
            u * im.shape[1] / wall["width"], (1 - v / wall["height"]) * im.shape[0]
        )
        result.append(score(im, a, b))
    return np.array(result).T


def deck_scores(views, wall, decks):
    x, y, width, depth = decks.T[:, :, None]
    t = np.linspace(-0.5, 0.5, 50)[None, :]
    x = x + t * width
    slab = np.maximum.reduce(
        [projected(views, wall, x, y + off, depth) for off in (0, -0.105, -0.20)]
    )
    rail = np.maximum.reduce(
        [projected(views, wall, x, y + off, depth) for off in (0.9, 1, 1.1)]
    )
    return 0.6 * slab + 0.4 * rail


def stairs(views, wall, params):
    side, start, rise, span, radius, straight, depth, end = params.T[:, :, None]
    t = np.linspace(0.02, 0.96, 66)[None, :]
    edges = []
    for edge in (-1, 1):
        x, y, z = path(t, side, start, rise, span, radius, straight, depth, end, edge)
        lower = np.maximum.reduce(
            [projected(views, wall, x, y + off, z) for off in (-0.19, -0.08, 0.035)]
        )
        upper = np.maximum.reduce(
            [projected(views, wall, x, y + off, z) for off in (0.82, 0.95, 1.08)]
        )
        edges.append(0.6 * lower + 0.4 * upper)
    return (edges[0] + edges[1]) / 2


def prior(refs, feature):
    return median(r[feature] for r in refs)


def clears(case, w):
    mid, _, size, _ = case["deck"]
    box = case["box"]
    return (
        abs(mid - (box["x"] + box["w"] / 2) * w) + box["w"] * w / 2 + 0.04 <= size / 2
    )


def fit(wall, views, p, refs):
    w, h = wall["width"], wall["height"]
    x = (p["x"] + p["w"] / 2) * w
    head = (1 - p["y"]) * h
    span = prior(refs, "span")
    widths = np.clip(prior(refs, "deck") + np.array([-0.45, 0, 0.45]), 2.2, 3.75)
    depths = np.clip(prior(refs, "depth") + np.array([-0.45, -0.2, 0.05]), 1.2, 2)
    floor = np.mean([head - prior(refs, "door"), prior(refs, "rise")])
    decks = np.array(
        [
            (x + shift, y, size, depth)
            for shift, y, size, depth in product(
                (-0.38, 0, 0.38),
                np.arange(floor - 0.42, floor + 0.46, 0.04),
                widths,
                depths,
            )
            if abs(shift) + p["w"] * w / 2 + 0.04 <= size / 2
            and 1.85 < head - y < 2.68
            and x + shift > size / 2
            and x + shift + size / 2 < w
            and y >= 2.8
        ]
    )
    if not len(decks):
        return
    ds = deck_scores(views, wall, decks)
    grade = np.mean(ds, axis=1) - 0.03 * abs(decks[:, 1] - floor) + 0.025 * decks[:, 2]
    chosen = []
    for j in np.argsort(-grade):
        if all(np.linalg.norm(decks[j] - decks[k]) > 0.24 for k in chosen):
            chosen.append(j)
        if len(chosen) >= 12:
            break
    choices = []
    for j in chosen:
        mid, y, size, d = decks[j]
        for radius, straight, end in product(
            (0.83, 1.07, 1.31),
            (0.05, 0.38, 0.73),
            np.arange(3.0, min(wall["setback"] - 0.1, 5.2), 0.3),
        ):
            length = straight + radius * np.pi / 2 + end - d / 2 - radius
            if not 0.88 * y < length < 1.39 * y or end <= d / 2 + radius:
                continue
            for side in (-1, 1):
                start = mid + side * size / 2
                endx = start + side * (straight + radius + span / 2)
                if 0.05 < endx < w - 0.05:
                    choices.append(
                        (j, side, start, y, span, radius, straight, d / 2, end)
                    )
    if not choices:
        return
    idx, *_ = np.array(choices).T
    idx = idx.astype(int)
    params = np.array(choices)[:, 1:]
    ss = stairs(views, wall, params)
    inclined = np.array([v for _, _, v in views.values()]).T
    votes = np.minimum(inclined, 0.25).sum(1)
    rank = ss.mean(1) + 0.3 * grade[idx] + 0.18 * votes[(params[:, 0] > 0).astype(int)]
    best = int(np.argmax(rank))
    j = idx[best]
    side = params[best, 0]
    other = np.where(params[:, 0] != side)[0]
    rival = ss[other[np.argmax(rank[other])]] if len(other) else np.zeros(len(views))
    # A control stair at the same position but at the wrong height tests clutter.
    control = params[[best]].copy()
    control[0, 2] -= 0.68
    wrong = stairs(views, wall, control)[0]
    return {
        "inclined": inclined.round(4).tolist(),
        "deck": decks[j].tolist(),
        "flight": params[best].tolist(),
        "views": list(views),
        "slab": ds[j].round(4).tolist(),
        "scores": ss[best].round(4).tolist(),
        "opposite": rival.round(4).tolist(),
        "control": wrong.round(4).tolist(),
    }


def fixed():
    return [
        {
            "lot": None,
            "span": 1.0,
            "deck": 3.0,
            "depth": 1.42,
            "rise": 4.0,
            "door": 2.15,
        }
    ]


def experiment(pilot, generic=False):
    walls = scene("dense")
    rows = defaultdict(list)
    for c in read(ROOT / "runs/blocks-dense/crops.json"):
        rows[c["address"]].append(c)
    refs = references()
    cases = {}
    for row in read(WORK / "threshold-restricted.json")["observations"]:
        name = row["address"]
        if pilot and name not in PILOT:
            continue
        wall = walls[name]
        w, h = wall["width"], wall["height"]
        candidates = bays(row["openings"], w, h, wall["setback"])
        case = cases[name] = {
            "status": "no supported bay",
            "candidates": len(candidates),
        }
        if len(candidates) != 1:
            if candidates:
                case["status"] = "ambiguous bays"
            continue
        case["status"] = "insufficient views or space"
        near = closest(refs, w, h, {r["id"] for r in rows[name]})
        if generic:
            near = fixed()
        elif len(near) < 3:
            continue
        p = candidates[0]
        views = images(wall, rows[name], p["x"] + p["w"] / 2)
        if len(views) < 2:
            continue
        fitment = fit(wall, views, p, near)
        if not fitment:
            continue
        case.update(fitment, box=p, refs=[r["lot"] for r in near], status="proposal")
        print(
            name,
            np.round(fitment["deck"], 2),
            np.round(fitment["flight"], 2),
            *(
                round(np.mean(fitment[k]), 3)
                for k in ("slab", "scores", "opposite", "control")
            ),
            flush=True,
        )
    return cases


def inclines(gray, mask, centre):
    h, w = gray.shape
    segments = cv.createLineSegmentDetector().detect(gray)[0]
    if segments is None:
        return [0, 0]
    x, y, u, v = segments.reshape(-1, 4).T
    dx, dy = u - x, v - y
    mid = (x + u) / 2
    high = (y + v) / 2
    slope = dx / (dy + 0.0001)
    length = np.hypot(dx, dy)
    keep = (
        (high > 0.35 * h)
        & (high < 0.85 * h)
        & (length > 0.04 * w)
        & (abs(slope) > 0.32)
        & (abs(slope) < 1.9)
        & (mask[high.astype(int), mid.astype(int)] == 1)
    )
    return [
        float(
            length[
                keep & (side * slope > 0) & (side * (mid - w * centre) > 0.06 * w)
            ].sum()
            / w
        )
        for side in (-1, 1)
    ]


def check_split(train, test):
    if {r["id"] for r in train} & {r["id"] for r in test}:
        raise ValueError("Shared survey image")


def supported(case):
    side = 0 if case["flight"][0] < 0 else 1
    scores = np.array(case["scores"])
    rails = np.array(case["inclined"][side])
    return (
        accept(rails, case["inclined"][1 - side])
        and np.sum((np.array(case["slab"]) > 0.24) & (rails > 0.15) & (scores > 0.06))
        >= 2
        and np.mean(scores) > np.mean(case["control"])
    )


def apply(row, case, wall):
    if case["status"] != "accepted":
        return row
    mid, y, size, _depth = case["deck"]
    w, h = wall["width"], wall["height"]
    bottom = 1 - y / h
    revised = []
    for p in row["openings"]:
        if p == case["box"]:
            p = {**p, "kind": "door", "h": bottom - p["y"]}
        if (
            p["kind"] == "balcony"
            and (1 - p["y"] - p["h"]) * h < 2.12
            and any(
                o["kind"] == "door"
                and (1 - o["y"] - o["h"]) * h < 2.12
                and abs((p["x"] + p["w"] / 2 - o["x"] - o["w"] / 2) * w)
                < (p["w"] * w + max(1.18, o["w"] * w + 0.32)) / 2
                for o in row["openings"]
            )
        ):
            # The ground stair already has a platform. A second rail would block access.
            continue
        if (
            p["kind"] == "balcony"
            and abs((p["y"] + p["h"] - bottom) * h) < 0.86
            and abs((p["x"] + p["w"] / 2) * w - mid) < (size + p["w"] * w) * 0.5
        ):
            continue
        revised.append(p)
    revised.append(
        {
            "kind": "balcony",
            "x": (mid - size / 2) / w,
            "y": bottom - 1 / h,
            "w": size / w,
            "h": 1 / h,
        }
    )
    return {**row, "openings": revised, "flight": case["flight"]}


def freeze(pilot, generic=False):
    cv.setNumThreads(1)
    OUT.mkdir(exist_ok=True)
    check_split(
        read(ROOT / "runs/blocks-dense/crops.json"),
        read(ROOT / "runs/blocks-audit/crops.json"),
    )
    source = read(WORK / "threshold-restricted.json")
    walls = scene("dense")
    cases = experiment(pilot, generic)
    result = []
    for row in source["observations"]:
        name = row["address"]
        if name not in cases:
            continue
        case = cases[name]
        if case["status"] == "proposal":
            case["status"] = (
                "accepted"
                if supported(case) and clears(case, walls[name]["width"])
                else "uncertain"
            )
        result.append(apply(row, case, walls[name]))
    prefix = ("development" if pilot else "study") + ("-fixed" if generic else "")

    def save(label, obj):
        path = OUT / (prefix + "-" + label + ".json")
        path.write_text(
            json.dumps(obj, ensure_ascii=False, allow_nan=False, indent=2) + "\n"
        )
        return sha256(path.read_bytes()).hexdigest()

    hashes = {
        k: sha256((WORK / f"{k}.json").read_bytes()).hexdigest()
        for k in ("trial", "threshold-restricted")
    }
    hashes["model"] = save("model", {**source, "observations": result})
    hashes["cases"] = save("cases", cases)
    hashes["references"] = save("references", fixed() if generic else references())
    save("hashes", hashes)
    print(prefix, len(result), [r["address"] for r in result if "flight" in r])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--pilot", action="store_true")
    parser.add_argument("--fixed", action="store_true")
    args = parser.parse_args()
    freeze(args.pilot, args.fixed)
