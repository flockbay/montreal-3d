"""Fit the apparent line of a straight stair flight parallel to a surveyed wall."""

import json
import math
from collections import defaultdict
from itertools import combinations
from statistics import median

import cv2 as cv
import numpy as np

from neighbourhood import block_flights as flights
from neighbourhood import block_projection as projection
from neighbourhood.block_targets import ROOT


def scene(group):
    work = ROOT / "runs" / ("blocks-" + group)
    scenes = {}
    for row in json.loads((work / "targets.json").read_bytes()):
        width = math.dist(row["a"], row["b"])
        ux, uy = np.subtract(row["a"], row["b"]) / width
        cameras = {}
        for key in row["candidate_ids"]:
            pose, _ = projection.camera(
                json.loads((work / "images" / (key + ".json")).read_bytes())
            )
            x, y = np.subtract(pose[:2], row["b"])
            cameras[key] = (float(x * ux + y * uy), pose[2], float(y * ux - x * uy))
        scenes[row["address"]] = {
            "width": width,
            "height": row["h"],
            "setback": row["setback"],
            "cameras": cameras,
        }
    return scenes


def endpoints(hit, wall):
    return [
        (hit[k][0] * wall["width"], (1 - hit[k][1]) * wall["height"])
        for k in ("top", "bottom")
    ]


def fit(hits, wall):
    if len(hits) < 3 or len({r["id"] for r in hits}) != len(hits):
        return None
    if len({r["rise"] for r in hits}) > 1:
        return None
    if any(r["cue"] != "pickets" for r in hits):
        return None
    segments = [endpoints(hit, wall) for hit in hits]
    slope = median((x - u) / (y - v) for ((x, y), (u, v)) in segments)
    # In the rectified view x = slope * height + intercept. A depth z closer
    # to the camera shifts the intercept by z times the camera's lateral ratio.
    observations = []
    for hit, segment in zip(hits, segments, strict=True):
        intercept = median(x - slope * y for x, y in segment)
        x, h, d = wall["cameras"][hit["id"]]
        observations.append((intercept, (x - slope * h - intercept) / d))
    slopes = [
        (b - a) / (p - q)
        for (a, p), (b, q) in combinations(observations, 2)
        if abs(p - q) > 0.35
    ]
    if len(slopes) < 2:
        return None
    depth = median(slopes)
    mid = median(a + p * depth for a, p in observations)
    residual = median(abs(a + p * depth - mid) for a, p in observations)
    if not 0.2 < depth < wall["setback"] or residual > 0.35:
        return None
    elevations = []
    for hit, segment in zip(hits, segments, strict=True):
        _, h, d = wall["cameras"][hit["id"]]
        elevations.append(segment[0][1] + (h - segment[0][1]) * depth / d)
    return {
        "high": float(np.quantile(elevations, 0.8)),
        "slope": slope,
        "depth": depth,
        "intercept": mid,
        "flat": median(a for a, _ in observations),
        "residual": residual,
        "support": len(hits),
        "rise": hits[0]["rise"],
        "ids": [r["id"] for r in hits],
    }


def reconstruct(group):
    walls = scene(group)
    groups = defaultdict(list)
    for hit in json.loads((flights.WORK / (group + ".json")).read_bytes()):
        groups[hit["address"]].append(hit)
    return {
        name: model
        for name, hits in groups.items()
        if (model := fit(hits, walls[name]))
    }


def error(model, wall, observed, flat=False):
    if observed["id"] in model["ids"]:
        raise ValueError("Cannot validate on a camera used for fitting")
    x, h, d = wall["cameras"][observed["id"]]
    slope = model["slope"]
    predicted = (
        model["flat"]
        if flat
        else (d * model["intercept"] - model["depth"] * (x - slope * h))
        / (d - model["depth"])
    )
    return median(
        abs(u - slope * y - predicted) / math.hypot(1, slope)
        for u, y in endpoints(observed, wall)
    )


def project(camera, x, y, depth):
    cx, cy, d = camera
    if depth >= d:
        raise ValueError("Flight must be between camera and wall")
    return (d * x - cx * depth) / (d - depth), (d * y - cy * depth) / (d - depth)


def landing(model, wall, rows):
    # Probe the horizontal slab extending away from the high end of the stair.
    heights = np.arange(
        max(2.5, model["high"] - 0.24),
        min(wall["height"] - 0.8, model["high"] + 1.25),
        0.025,
    )
    if not len(heights):
        return None
    x = model["slope"] * heights + model["intercept"]
    line = x[:, None] + np.sign(model["slope"]) * np.linspace(0.15, 1.65, 36)
    scores = []
    used = set()
    for row in rows:
        if row["id"] in used or row["cosine"] < 0.48 or row["building"] < 0.28:
            continue
        used.add(row["id"])
        im = cv.imread(str(ROOT / row["file"]), 0)
        mask = cv.imread(str(ROOT / row["mask"]), 0)
        h, w = im.shape
        u, v = project(
            wall["cameras"][row["id"]], line, heights[:, None], model["depth"]
        )
        a = (u * w / wall["width"] - 0.5).astype("f")
        b = np.broadcast_to((1 - v / wall["height"]) * h - 0.5, a.shape).astype("f")
        edge = np.abs(cv.Sobel(im, cv.CV_32F, 0, 1)) / 4
        edge = cv.GaussianBlur(np.minimum(edge, 80) * (mask == 1), (3, 11), 0, sigmaY=2)
        response = cv.remap(edge, a, b, cv.INTER_LINEAR).mean(axis=1)
        scores.append(response / max(5.0, float(response.mean())))
    if len(used) < 3:
        return None
    mean = np.median(scores, axis=0)
    peak = int(mean.argmax())
    if mean[peak] <= 1:
        return None
    return {
        "x": float(x[peak]),
        "y": float(heights[peak]),
        "views": len(used),
        "strength": float(mean[peak]),
    }


def support(gray, mask, wall, row, entry, flat=False):
    """Fraction of the top two metres of rise near an edge within 12 degrees."""
    model = entry["fit"]
    slab = entry["landing"]
    slope = model["slope"]
    y = slab["y"] - np.linspace(0.1, 2, 80)[:, None]
    x = slope * y + (model["flat"] if flat else model["intercept"])
    # Search across the stringer. Outside the crop and masked areas give no support.
    offset = np.linspace(-0.18, 0.18, 25) / math.hypot(1, slope)
    u, v = project(
        wall["cameras"][row["id"]],
        x + offset,
        y - slope * offset,
        0 if flat else model["depth"],
    )
    h, w = gray.shape
    a = (u * w / wall["width"] - 0.5).astype("f")
    b = ((1 - v / wall["height"]) * h - 0.5).astype("f")
    blurred = cv.GaussianBlur(gray, (5, 5), 1)
    dx = cv.Sobel(blurred, cv.CV_32F, 1, 0)
    dy = cv.Sobel(blurred, cv.CV_32F, 0, 1)
    along = abs(slope * dx - dy)
    normal = abs(dx + slope * dy)
    edges = (
        (along < math.tan(math.radians(12)) * normal)
        & (normal > 65 * math.hypot(1, slope))
        & (mask == 1)
    )
    band = cv.remap(edges.astype("uint8"), a, b, cv.INTER_NEAREST)
    return float(band.any(axis=1).mean())


def edge_checks(rows, walls, report, group):
    for row in rows:
        name = row["address"]
        if name not in report or not report[name]["landing"]:
            continue
        entry = report[name]
        if row["id"] in entry["fit"]["ids"]:
            continue
        im = cv.imread(str(ROOT / row["file"]), 0)
        mask = cv.imread(str(ROOT / row["mask"]), 0)
        entry["edges"].append(
            {
                "group": group,
                "camera": row["id"],
                "flat": support(im, mask, walls[name], row, entry, flat=True),
                "depth": support(im, mask, walls[name], row, entry),
            }
        )


def point_errors(wall, mark, entry):
    """Distances on the rectified wall. Both estimates share the slab height."""
    model = entry["fit"]
    slab = entry["landing"]
    u, v = mark["point"]
    target = (u * wall["width"], (1 - v) * wall["height"])
    cam = wall["cameras"][mark["camera"]]
    actual = project(cam, slab["x"], slab["y"], model["depth"])
    flat = (model["slope"] * slab["y"] + model["flat"], slab["y"])
    return {
        "camera": mark["camera"],
        "flat": math.dist(flat, target),
        "depth": math.dist(actual, target),
    }


def comparison(marks=None):
    # The marks identify where the outside stringer meets the top of the deck
    # on the highest ranked crop in each split. Null denotes an unclear joint.
    if marks is None:
        marks = json.loads(
            (ROOT / "neighbourhood/block_landing_marks.json").read_bytes()
        )
    rows = json.loads((ROOT / "runs/blocks-dense/crops.json").read_bytes())
    used = {row["id"] for row in rows}
    if used & {m["camera"] for m in marks}:
        raise ValueError("Shared panorama in landing marks and fitting images")
    walls = scene("dense")
    report = {}
    for name, model in reconstruct("dense").items():
        crops = [r for r in rows if r["address"] == name]
        report[name] = {
            "fit": model,
            "landing": landing(model, walls[name], crops),
            "lines": [],
            "points": [],
            "edges": [],
        }
    edge_checks(rows, walls, report, "dense")
    for group in ["check", "audit"]:
        walls = scene(group)
        reserved = json.loads((ROOT / f"runs/blocks-{group}/crops.json").read_bytes())
        cameras = {r["id"] for r in reserved}
        if cameras & used:
            raise ValueError("Shared panoramas between evaluation splits or fit")
        used.update(cameras)
        edge_checks(reserved, walls, report, group)
        hits = json.loads((flights.WORK / (group + ".json")).read_bytes())
        for hit in hits:
            name = hit["address"]
            if hit["id"] not in cameras:
                raise ValueError("Unexpected panorama in detection file")
            if name in report:
                model = report[name]["fit"]
                report[name]["lines"].append(
                    {
                        "camera": hit["id"],
                        "group": group,
                        "agrees": model["rise"] == hit["rise"],
                        "flat": error(model, walls[name], hit, flat=True),
                        "depth": error(model, walls[name], hit),
                    }
                )
        for mark in marks:
            key = mark["camera"]
            name = mark["address"]
            if key in cameras and mark["point"] is not None and report[name]["landing"]:
                report[name]["points"].append(
                    {"group": group, **point_errors(walls[name], mark, report[name])}
                )
    if any(m["camera"] not in used for m in marks):
        raise ValueError("Unknown camera in landing marks")
    return report


if __name__ == "__main__":
    report = comparison()
    (flights.WORK / "depth.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n"
    )
    for name, entry in report.items():
        print(name, "depth", round(entry["fit"]["depth"], 2), "slab", entry["landing"])
        for field in ("lines", "points"):
            for row in entry[field]:
                print(
                    row["group"],
                    field,
                    round(row["flat"], 3),
                    round(row["depth"], 3),
                    row.get("agrees", ""),
                )
