"""Project other front wall segments with the cameras assigned to the longest one."""

import argparse
import json
import math
from collections import defaultdict
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood.blind_inputs import DISTRICT, ROOT, digest, grid


def frame(row):
    a, b = np.array([row["a"], row["b"]])
    x, y = (a - b) / row["width"]
    return (a + b) / 2, np.array([[x, -y], [y, x]])


def segments(row, faces):
    _, basis = frame(row)
    seen = {(tuple(row["a"]), tuple(row["b"]))}
    for face in faces:
        a, b = face["a"], face["b"]
        pair = (tuple(a), tuple(b))
        if face["address"] != row["name"] or pair in seen or a == b:
            continue
        width = math.dist(a, b)
        tangent = np.subtract(a, b) / width
        if tangent @ basis[:, 0] < math.cos(math.radians(30)):
            continue
        seen.add(pair)
        yield {
            "id": f"{row['id']}p{len(seen) - 1}",
            "parent": row["id"],
            "a": a,
            "b": b,
            "width": width,
            **{k: row[k] for k in ("roof", "height", "name")},
        }


def extend(rows, buildings):
    roofs = {b["id"]: b["faces"] for b in buildings}
    result = list(rows)
    rejected = []
    for row in rows:
        origin, basis = frame(row)
        for face in segments(row, roofs[row["roof"]]):
            centre, axes = frame(face)
            face.update(views=[], reserved=None)
            for eye in row["views"] + ([row["reserved"]] if row["reserved"] else []):
                position = origin + basis @ [eye["x"], eye["z"]]
                x, z = axes.T @ (position - centre)
                if z <= 0.3:
                    # The renderer places the eye 21 cm forward with an 8 cm near plane.
                    rejected.append(
                        {"face": face["id"], "camera": eye["id"], "z": float(z)}
                    )
                    continue
                view = {"id": eye["id"], "x": float(x), "z": float(z), "h": eye["h"]}
                if eye is row["reserved"]:
                    face["reserved"] = view
                else:
                    face["views"].append(view)
            if face["views"]:
                result.append(face)
    return result, rejected


def verified(record):
    path = ROOT / record["path"]
    if digest(path) != record:
        raise ValueError(f"Source changed: {path}")
    return path


def project(extras, cameras, dest):
    from neighbourhood import block_projection as projection

    jobs = defaultdict(list)
    for face in extras:
        for eye in face["views"] + ([face["reserved"]] if face["reserved"] else []):
            role = "reserved" if eye is face["reserved"] else "working"
            if cameras[eye["id"]]["role"] != role:
                raise ValueError("Camera assignment changed")
            jobs[eye["id"]].append((face, eye))
    for key, batch in jobs.items():
        record = cameras[key]
        meta = json.loads(verified(record["metadata"]).read_bytes())
        pose, heading = projection.camera(meta)
        tilt = projection.camera_rotation(meta)
        image = cv.imread(str(verified(record["jpeg"])))
        if image is None:
            raise ValueError(key)
        folder = dest / record["role"]
        folder.mkdir(exist_ok=True)
        for face, eye in batch:
            centre, axes = frame(face)
            if not np.allclose(axes.T @ (pose[:2] - centre), [eye["x"], eye["z"]]):
                raise ValueError("Camera pose differs from source")
            xy, z = grid(face)
            u, v = projection.project(xy, z, pose, heading)
            crop = projection.sample(
                image,
                *projection.source_uv(
                    np.broadcast_to(u, v.shape).astype("f"), v.astype("f"), tilt
                ),
            )
            for field, part in (("path", crop[160:]), ("tall", crop)):
                path = folder / f"{face['id']}-{key}-{field}.jpg"
                if not cv.imwrite(str(path), part):
                    raise OSError(path)
                eye[field] = str(path.relative_to(ROOT))
        del image


def build(source, dest):
    if dest == source or source in dest.parents:
        raise ValueError("Choose a separate output folder")
    manifest = json.loads((source / "sources.json").read_bytes())
    if verified(manifest["district"]) != DISTRICT:
        raise ValueError("Unexpected district map")
    rows = json.loads((source / "input.json").read_bytes())
    data, rejected = extend(rows, json.loads(DISTRICT.read_bytes())["buildings"])
    extras = data[len(rows) :]
    dest.mkdir(parents=True, exist_ok=True)
    project(extras, manifest["cameras"], dest)
    manifest.update(master=digest(source / "input.json"), rejected=rejected)
    (dest / "sources.json").write_text(json.dumps(manifest, indent=2))
    (dest / "input.json").write_text(json.dumps(data, indent=2))
    print(
        len(rows),
        "primary,",
        len(extras),
        "secondary,",
        len(rejected),
        "rejected views",
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("dest", type=Path)
    args = parser.parse_args()
    build(args.source.resolve(), args.dest.resolve())
