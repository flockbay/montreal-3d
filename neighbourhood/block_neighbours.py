"""Test whether a camera projected a distinctive wall onto a nearby frontage."""

import argparse
import json
from collections import defaultdict

import numpy as np

from neighbourhood import block_projection as walls
from neighbourhood import block_projection_street as streets
from neighbourhood.block_projection_fit import correspondences, detect
from neighbourhood.block_targets import ROOT


def axis(row):
    v = np.subtract(row["a"], row["b"])
    return v / np.linalg.norm(v)


def distance(row, other):
    return (np.subtract(other["a"], row["a"]) + np.subtract(other["b"], row["b"])) / 2


def offset(row, other):
    return float(distance(row, other) @ axis(row))


def neighbours(wall, rows):
    for other in rows:
        if other["street"] != wall["street"] or other["address"] == wall["address"]:
            continue
        if axis(wall) @ axis(other) < 0.94 or abs(offset(wall, other)) > 30:
            continue
        if abs(distance(wall, other) @ np.array([-axis(wall)[1], axis(wall)[0]])) > 5:
            continue
        yield other


def descriptors(work):
    features = defaultdict(list)
    for row in json.loads((work / "crops.json").read_bytes()):
        if row["building"] > 0.2 and row["cosine"] > 0.35:
            features[row["address"]].append((row["id"], detect(row)))
    return features


def check(early, late):
    rows = json.loads((early / "targets.json").read_bytes())
    first = descriptors(early)
    second = descriptors(late)
    evidence = []
    for wall in rows:
        name = wall["address"]
        for other in neighbours(wall, rows):
            for a, x in first[name]:
                for b, y in second[other["address"]]:
                    if a == b:
                        raise ValueError("Shared panorama")
                    pts = correspondences(x, y)
                    if pts is None:
                        continue
                    dx = offset(wall, other) + np.median(pts[:, 1, 0] - pts[:, 0, 0])
                    evidence.append(
                        {
                            "address": name,
                            "street": wall["street"],
                            "other": other["address"],
                            "ids": [a, b],
                            "points": len(pts),
                            "dx": round(float(dx), 3),
                        }
                    )
    return evidence


def estimate(rows, observations):
    # Each civic range votes once even if several overlapping photos see it.
    walls = {r["address"]: r for r in rows}
    groups = defaultdict(lambda: defaultdict(list))
    for hit in observations:
        row = walls[hit["address"]]
        groups[row["street"]][hit["address"]].append(-hit["dx"] * axis(row))
    shifts = {}
    for street, evidence in groups.items():
        if len(evidence) < 6:
            continue
        votes = np.array([np.median(group, axis=0) for group in evidence.values()])
        shift = np.median(votes, axis=0)
        close = np.linalg.norm(votes - shift, axis=1) < 5
        if 5 < np.linalg.norm(shift) < 30 and np.mean(close) >= 0.65:
            shifts[street] = shift.tolist()
    return shifts


def drift(rows, observations, street):
    """Fit along-street drift from well-separated matched façades."""
    fixed = np.array(estimate(rows, observations)[street])
    direction = fixed / np.linalg.norm(fixed)
    walls = {r["address"]: r for r in rows}
    groups = defaultdict(list)
    for hit in observations:
        if hit["street"] != street:
            continue
        wall = walls[hit["address"]]
        groups[hit["address"]].append(-hit["dx"] * axis(wall) @ direction)
    stations = []
    for name, group in groups.items():
        wall = walls[name]
        centre = np.mean([wall["a"], wall["b"]], axis=0)
        stations.append((centre @ direction, np.median(group)))
    slopes = [
        (v - u) / (y - x) for x, u in stations for y, v in stations if y - x >= 40
    ]
    rate = np.clip(np.median(slopes), -0.1, 0.1) if slopes else 0
    base = np.median([u - x * rate for x, u in stations])
    bounds = np.min(stations, axis=0)[0], np.max(stations, axis=0)[0]

    def predict(position):
        return direction * (base + rate * np.clip(position @ direction, *bounds))

    return predict


def aligned(batch, evidence, frames, mode):
    """Express a later visit in an earlier visit's frame without changing any metadata."""
    street = batch[0]["street"]
    if any(r["street"] != street for r in batch) or mode not in (
        "static",
        "shift",
        "drift",
    ):
        raise ValueError("Expected one street and a supported alignment mode")
    hits = [h for h in evidence if h["street"] == street]
    fixed = np.zeros(2) if mode == "static" else np.array(estimate(batch, hits)[street])
    trend = drift(batch, hits, street) if mode == "drift" else None
    shifts = {}
    cameras = {}
    for frame in frames:
        origin = np.array(walls.camera(frame)[0])
        correction = trend(origin[:2] + fixed) if trend else fixed
        shifts[frame["id"]] = [*correction, 0, 0]
        cameras[frame["id"]] = origin + np.array([*correction, 0])
    return shifts, streets.views(batch, cameras)


def project(late, street, evidence, mode, destination):
    batch = [
        r
        for r in json.loads((late / "targets.json").read_bytes())
        if r["street"] == street
    ]
    frames = walls.segment(late, batch, False)
    shifts, choices = aligned(batch, evidence, frames, mode)
    destination.mkdir()
    for sub in ["images", "visibility", "level-visibility"]:
        (destination / sub).symlink_to(late / sub, target_is_directory=True)
    (destination / "targets.json").write_text(json.dumps(batch, ensure_ascii=False))
    (destination / "shifts.json").write_text(json.dumps(shifts))
    walls.run(destination, False, shifts, candidates=choices)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--street")
    args = parser.parse_args()
    late = ROOT / "runs/blocks-newer"
    file = late / "adjacent.json"
    if not args.street:
        evidence = check(ROOT / "runs/blocks-older", late)
        file.write_text(json.dumps(evidence, indent=2, ensure_ascii=False) + "\n")
        print(len(evidence), len({r["address"] for r in evidence}))
    else:
        evidence = json.loads(file.read_bytes())
        rows = json.loads((late / "targets.json").read_bytes())
        if args.street not in estimate(rows, evidence):
            parser.error("Insufficient agreement for a street correction")
        for mode in ["static", "shift", "drift"]:
            project(
                late, args.street, evidence, mode, ROOT / "runs" / ("blocks-" + mode)
            )
