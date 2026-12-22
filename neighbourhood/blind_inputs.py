"""Project anonymous elevations from municipal district edges and raw VdM panoramas."""

import argparse
import hashlib
import json
import math
import re
from collections import defaultdict
from pathlib import Path

import cv2 as cv
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
DISTRICT = ROOT / "runs/district/public/district.json"
VDM = "401411729320080"


def fronts(buildings, street, first, last):
    rows = {}
    for roof in buildings:
        for face in roof["faces"]:
            name = face["address"]
            number, _, road = name.partition(" ")
            match = re.match(r"\d+", number)
            if road != street or not match or not first <= int(match.group()) <= last:
                continue
            key = (name, roof["id"])
            a, b = face["a"], face["b"]
            width = math.dist(a, b)
            if width > rows.get(key, {}).get("width", 0):
                rows[key] = {
                    "name": name,
                    "roof": roof["id"],
                    "a": a,
                    "b": b,
                    "height": roof["h"],
                    "width": width,
                }
    return [dict(id=f"f{i:03d}", **rows[k]) for i, k in enumerate(sorted(rows))]


def allowed(registered, street, faces):
    def entries(rows):
        return sorted((r["name"], r["roof"]) for r in rows)

    targets = registered["targets"]
    if registered["street"] != street or entries(targets) != entries(faces):
        raise ValueError("Registration differs from mapped fronts")
    ids = {key for target in targets for key in target["cameras"]}
    if (
        not ids
        or ids != set(registered["ids"])
        or ids.intersection(registered["cached"])
    ):
        raise ValueError("Invalid or previously cached camera in registration")
    return ids


def metadata_files(folders, ids):
    seen = set()
    for folder in folders:
        for path in sorted(folder.glob("*.json")):
            key = path.stem
            if ids is not None and key not in ids:
                continue
            if key not in seen and path.with_suffix(".jpg").is_file():
                seen.add(key)
                yield path
    if ids is not None and seen != ids:
        raise ValueError(f"Missing registered cameras: {sorted(ids - seen)}")


def inventory(folders, ids=None):
    from neighbourhood.block_projection import camera, solved

    poses, paths = {}, {}
    for path in metadata_files(folders, ids):
        key = path.stem
        meta = json.loads(path.read_bytes())
        known = solved(meta)
        if not known and ids is not None:
            raise ValueError(path)
        # A flat photo without a place can still borrow one from its drive.
        if not known and meta["camera_type"] == "spherical":
            continue
        creator = json.loads(meta["creator"])
        if str(meta["id"]) != key or (ids is not None and str(creator["id"]) != VDM):
            raise ValueError(path)
        if known:
            poses[key] = camera(meta)[0]
        paths[key] = path
    return poses, paths


def candidates(face, poses, steep=1.5):
    a, b = np.array([face["a"], face["b"]])
    dx, dy = (a - b) / face["width"]
    rows = []
    for key, pose in poses.items():
        u, v = pose[:2] - (a + b) / 2
        x, z = float(u * dx + v * dy), float(v * dx - u * dy)
        if 3 < z < 24 and abs(x) < steep * z and math.hypot(x, z) <= 30:
            rows.append({"id": key, "x": x, "z": z, "h": pose[2]})
    return sorted(rows, key=lambda p: (abs(p["x"] / p["z"]) + p["z"] * 0.012, p["id"]))


def split(faces, poses):
    """Give sparse fronts priority and keep each reserved camera out of all fits."""
    groups = [candidates(f, poses) for f in faces]
    reserved = set()
    for group in sorted(groups, key=len):
        if not group:
            raise ValueError("No cameras facing a mapped wall")
        if any(v["id"] in reserved for v in group[:4]):
            continue
        for v in group:
            trial = reserved | {v["id"]}
            if all(
                sum(p["id"] not in trial for p in g) >= min(len(g) - 1, 2)
                for g in groups
            ):
                reserved = trial
                break
    result = []
    for face, group in zip(faces, groups, strict=True):
        check = next((p for p in group if p["id"] in reserved), None)
        work = [p for p in group if p["id"] not in reserved]
        if not check or not work:
            raise ValueError(f"Insufficient cameras for {face['id']}")
        result.append((work[:6], check))
    return result


def grid(face):
    a, b = np.array([face["a"], face["b"]])
    scale = 480 / (face["width"] + 8)
    x = (np.arange(480) / scale - 4) / face["width"]
    return b + (a - b) * x[:, None], (476 - np.arange(520))[:, None] / scale


def digest(path):
    return {
        "path": str(path.relative_to(ROOT)),
        "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
    }


def inventory_digest(paths):
    return {key: digest(path) for key, path in sorted(paths.items())}


def build(street, first, last, out, folders, registration=None):
    from neighbourhood import block_projection as projection

    faces = fronts(json.loads(DISTRICT.read_bytes())["buildings"], street, first, last)
    if not faces:
        raise ValueError("No matching district edges")
    ids = None
    if registration:
        registered = json.loads(registration.read_bytes())
        ids = allowed(registered, street, faces)
        if registered["sources"]["district.json"] != digest(DISTRICT)["sha256"]:
            raise ValueError("District differs from registration")
    poses, paths = inventory(folders, ids)
    jobs = defaultdict(list)
    for face, (work, check) in zip(faces, split(faces, poses), strict=True):
        face.update(views=work, reserved=check)
        for view in [*work, check]:
            role = "reserved" if view is check else "working"
            jobs[view["id"]].append((face, view, role))
    print(len(faces), "fronts,", len(jobs), "cameras", flush=True)
    for folder in ("working", "reserved"):
        (out / folder).mkdir(parents=True, exist_ok=True)
    records = {}
    for key, batch in sorted(jobs.items()):
        src = paths[key]
        jpg = src.with_suffix(".jpg")
        meta = json.loads(src.read_bytes())
        pose, heading = projection.camera(meta)
        tilt = projection.camera_rotation(meta)
        image = cv.imread(str(jpg))
        if image is None:
            raise ValueError(jpg)
        role = batch[0][2]
        records[key] = {
            "role": role,
            "metadata": digest(src),
            "jpeg": digest(jpg),
            "captured_at": meta["captured_at"],
            "sequence": meta["sequence"],
        }
        for face, view, use in batch:
            if role != use:
                raise ValueError("Camera split violated")
            xy, z = grid(face)
            u, v = projection.project(xy, z, pose, heading)
            crop = projection.sample(
                image,
                *projection.source_uv(
                    np.broadcast_to(u, v.shape).astype("f"), v.astype("f"), tilt
                ),
            )
            for field, part in (("path", crop[160:]), ("tall", crop)):
                dest = out / role / f"{face['id']}-{key}-{field}.jpg"
                if not cv.imwrite(str(dest), part):
                    raise OSError(dest)
                view[field] = str(dest.relative_to(ROOT))
        del image
    provenance = {
        "district": digest(DISTRICT),
        "street": street,
        "first": first,
        "last": last,
        "cameras": records,
        "inventory": inventory_digest(paths),
    }
    if registration:
        provenance["registration"] = digest(registration)
    (out / "sources.json").write_text(json.dumps(provenance, indent=2))
    (out / "input.json").write_text(json.dumps(faces, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--street", required=True)
    parser.add_argument("--first", type=int, required=True)
    parser.add_argument("--last", type=int, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--images", type=Path, action="append", default=[])
    parser.add_argument("--registration", type=Path)
    args = parser.parse_args()
    if args.registration and not args.images:
        parser.error("Registered runs require --images")
    sources = (
        [] if args.registration else sorted((ROOT / "runs").glob("blocks*/images"))
    )
    build(
        args.street,
        args.first,
        args.last,
        args.out.resolve(),
        sources + [p.resolve() for p in args.images],
        args.registration.resolve() if args.registration else None,
    )
