"""Check a tilted Pilot Era survey against plumb lines and the mapped street axis."""

import argparse
import json
from collections import defaultdict
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import block_projection as walls
from neighbourhood.block_projection_fit import yaw


def consensus(directions):
    """Preserve small changes in the mount, replace outliers only with a majority."""
    if len(directions) < 3:
        return None
    down = np.asarray(directions)
    centre = np.median(down, axis=0)
    if np.linalg.norm(centre) < 0.5:
        return None
    centre /= np.linalg.norm(centre)
    near = (down @ centre) > np.cos(np.radians(8))
    if near.sum() < max(3, len(near) // 2 + 1):
        return None
    centre = np.median(down[near], axis=0)
    centre /= np.linalg.norm(centre)
    return np.where(near[:, None], down, centre)


def basis(down):
    right = np.cross(down, [0, 0, 1])
    right /= np.linalg.norm(right)
    return np.column_stack([right, down, np.cross(right, down)])


def orientation(meta, down, heading):
    """Encode the experimental orientation for the spherical projection reader."""
    c, s = np.cos(np.radians(heading)), np.sin(np.radians(heading))
    level = np.array([[c, -s, 0], [0, 0, -1], [s, c, 0]])
    vector = cv.Rodrigues(basis(down) @ level)[0].ravel()
    return {
        **meta,
        "computed_compass_angle": float(heading),
        "computed_rotation": json.dumps(vector.tolist()),
    }


def estimate(work, rows):
    groups = defaultdict(list)
    for key in sorted({key for r in rows for key in r["candidate_ids"]}):
        meta = json.loads((work / "images" / (key + ".json")).read_bytes())
        if meta["model"] == "Pilot Era" and meta["sequence"]:
            groups[meta["sequence"]].append(meta)
    result = {}
    for frames in groups.values():
        planes = []
        for meta in frames:
            image = cv.imread(
                str(work / "images" / (meta["id"] + ".jpg")),
                cv.IMREAD_REDUCED_GRAYSCALE_4,
            )
            planes.append(walls.line_planes(image))
        down = consensus([walls.vertical_rotation(*p)[:, 1] for p in planes])
        if down is None:
            continue
        for meta, (normals, lengths), vector in zip(frames, planes, down, strict=True):
            key = meta["id"]
            lines = np.array(
                [np.subtract(r["a"], r["b"]) for r in rows if key in r["candidate_ids"]]
            )
            bearing = np.median(np.degrees(np.arctan2(lines[:, 0], -lines[:, 1])) % 180)
            seed = float(
                meta["compass_angle"]
                if meta.get("compass_angle") is not None
                else meta["computed_compass_angle"]
            )
            heading = yaw(normals @ basis(vector), lengths, bearing, seed)
            result[key] = {"down": vector.tolist(), "heading": float(heading)}
    return result


def project(source, dest, street):
    rows = [
        r
        for r in json.loads((source / "targets.json").read_bytes())
        if r["street"] == street
    ]
    offsets = estimate(source, rows)
    if not offsets:
        raise ValueError("No consistent tilted sequence")
    dest.mkdir()
    images = dest / "images"
    images.mkdir()
    (dest / "orientations.json").write_text(json.dumps(offsets, indent=2))
    (dest / "targets.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2))
    for key in {k for r in rows for k in r["candidate_ids"]}:
        meta = json.loads((source / "images" / (key + ".json")).read_bytes())
        if key in offsets:
            meta = orientation(meta, **offsets[key])
        (images / (key + ".json")).write_text(json.dumps(meta))
        (images / (key + ".jpg")).symlink_to(
            (source / "images" / (key + ".jpg")).resolve()
        )
    walls.run(dest, False)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("dest", type=Path)
    parser.add_argument("street")
    args = parser.parse_args()
    cv.setNumThreads(2)
    project(args.source.resolve(), args.dest.resolve(), args.street)
