"""Estimate the orientation of a downward camera from nearby working panoramas."""

import argparse
import json
from pathlib import Path

import numpy as np

from neighbourhood.blind_inputs import digest
from neighbourhood.blind_planes import project, verified


def consensus(poses):
    """Choose a measured orientation near the centre of a coherent travelling group."""
    if len(poses) < 3:
        return None
    headings = np.array([v[0] for v in poses.values()])
    down = np.stack([v[1][:, 1] for v in poses.values()])
    yaw = np.abs((headings[:, None] - headings + 180) % 360 - 180)
    tilt = np.degrees(np.arccos(np.clip(down @ down.T, -1, 1)))
    agreement = ((yaw < 10) & (tilt < 8)).sum(axis=1)
    medoid = int(np.argmin(np.median(yaw + tilt, axis=1)))
    if agreement[medoid] >= max(3, len(poses) * 0.75):
        return list(poses)[medoid]
    return None


def assignments(rows, cameras):
    ids = {v["id"] for r in rows for v in r["views"]}
    held = {r["reserved"]["id"] for r in rows if r.get("reserved")}
    if held & ids or any(cameras[k]["role"] != "working" for k in ids):
        raise ValueError("Reserved camera in orientation fit")
    return sorted(ids)


def correct(source, dest):
    from neighbourhood.block_projection import camera_rotation

    if source == dest or source in dest.parents:
        raise ValueError("Choose a separate destination")
    rows = json.loads((source / "input.json").read_bytes())
    manifest = json.loads((source / "sources.json").read_bytes())
    cameras = manifest["cameras"]
    meta = {
        k: json.loads(verified(cameras[k]["metadata"]).read_bytes())
        for k in assignments(rows, cameras)
    }
    pilots = {k: m for k, m in meta.items() if m["model"] == "Pilot Era"}
    rotations = {k: camera_rotation(m) for k, m in pilots.items()}
    dest.mkdir(parents=True, exist_ok=True)
    replaced = {}
    unresolved = []
    for key, m in pilots.items():
        if rotations[key][2, 2] <= 0.95:
            continue
        neighbours = {
            k: (float(item["computed_compass_angle"]), rotations[k])
            for k, item in pilots.items()
            if item["sequence"]
            and item["sequence"] == m["sequence"]
            and rotations[k][2, 2] < 0.9
            and abs(int(item["captured_at"]) - int(m["captured_at"])) <= 5000
        }
        donor = consensus(neighbours)
        if donor is None:
            unresolved.append(key)
            continue
        copied = {
            **m,
            **{
                f: meta[donor][f]
                for f in ("computed_rotation", "computed_compass_angle")
            },
        }
        path = dest / f"{key}.json"
        path.write_text(json.dumps(copied))
        record = cameras[key]
        replaced[key] = {"from": donor, "original": record["metadata"]}
        record["metadata"] = digest(path)
    affected = [
        {**r, "views": [v for v in r["views"] if v["id"] in replaced], "reserved": None}
        for r in rows
    ]
    project(affected, cameras, dest)
    manifest.update(
        orientations=replaced,
        unresolved=unresolved,
        source=digest(source / "input.json"),
    )
    (dest / "input.json").write_text(json.dumps(rows, indent=2))
    (dest / "sources.json").write_text(json.dumps(manifest, indent=2))
    print(
        len(replaced),
        "reoriented cameras,",
        sum(len(r["views"]) for r in affected),
        "working crops,",
        len(unresolved),
        "unresolved",
    )


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("source", type=Path)
    args.add_argument("dest", type=Path)
    params = args.parse_args()
    correct(params.source.resolve(), params.dest.resolve())
