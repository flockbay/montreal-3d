"""Private review sheets of the complete local panorama inventory, ordered along the street."""

from collections import defaultdict
import json
import math

import cv2 as cv
import numpy as np

from neighbourhood import block_architect_report as report
from neighbourhood.avenue_review import WORK
from neighbourhood.block_grade import projection, local, read

OUT = WORK / "angles"


def photos():
    files = report.cal.inventory()
    for folder in [
        report.WORK,
        report.ROOT / "runs/blocks-level",
        report.ROOT / "runs/pano-full",
    ]:
        for p in sorted(folder.glob("**/images/*.json")):
            if p.stem in files or not p.with_suffix(".jpg").is_file():
                continue
            meta = read(p)
            if meta.get("camera_type") == "spherical" and "computed_rotation" in meta:
                files[p.stem] = p
    return files


def checks():
    return {
        k: r["reserved"]
        for k, r in read(report.ROOT / "neighbourhood/block_avenue.json").items()
    }


def measurements(name, plan, observed):
    """Measure camera slopes relative to the neighbouring window centre."""
    job = next(j for j in report.cal.inputs() if j[2]["address"] == name)
    marks = observed["marks"]
    files = photos()
    if checks().get(name[:4], job[4]["id"] if job[4] else None) in marks:
        raise ValueError("Reserved camera in wall fit")
    u = (plan["wall"][2] - 200) / 100 + observed["landmarkOffset"]
    views = []
    for camera, (x1, x2) in marks.items():
        pose, _ = projection.camera(read(files[camera]))
        x, d, _ = local(np.array([pose]), job[2])[0]
        if d <= 0:
            raise ValueError("Camera behind wall")
        views.append([(x - u) / d, (x2 - x1) / 100])
    return {"neighbour": observed["neighbour"], "views": views}


def catalogue():
    records = {}
    jobs = list(report.cal.inputs())
    cameras = {k: projection.camera(read(p))[0] for k, p in photos().items()}
    reserved = checks()
    for _, _, face, views, audit, _ in jobs:
        width = math.dist(face["a"], face["b"])
        positions = local(np.array(list(cameras.values())), face)
        inventory = {}
        check = reserved.get(face["address"][:4], audit["id"] if audit else None)
        for k, (x, d, h) in zip(cameras, positions):
            # Angular width expressed in pixels of an 8000 px panorama.
            pixels = (
                round(
                    8000 * (math.atan2(width - x, d) + math.atan2(x, d)) / (2 * math.pi)
                )
                if d > 0
                else 0
            )
            if d <= 0:
                reason = "behind"
            elif d > 24:
                reason = "outside street"
            elif pixels < 64:
                reason = "under 64 px"
            else:
                reason = "check" if k == check else "review"
            inventory[k] = dict(
                position=round(x - width / 2, 2), width=pixels, role=reason
            )
        order = sorted(
            (k for k, r in inventory.items() if r["role"] == "review"),
            key=lambda k: inventory[k]["position"],
        )
        records[face["address"][:4]] = dict(
            total=len(cameras),
            inventory=inventory,
            review=order,
            check=check,
            calibration=[v["id"] for v in views],
        )
    return records


def projections(key, row):
    for camera in row["review"]:
        yield camera, OUT / f"{key}-{camera}.jpg"
    camera = row["check"]
    yield camera, WORK / "audit/check" / f"{key}-{camera}.jpg"


def sheets():
    records = catalogue()
    OUT.mkdir(exist_ok=True)
    (WORK / "audit/check").mkdir(parents=True, exist_ok=True)
    requests = defaultdict(list)
    for job in report.cal.inputs():
        key = job[2]["address"][:4]
        row = records[key]
        for camera, target in projections(key, row):
            requests[camera].append((target, job))
    files = photos()
    for camera, batch in requests.items():
        src = files[camera]
        meta = read(src)
        pose, heading = projection.camera(meta)
        full = cv.imread(str(src.with_suffix(".jpg")))
        if full is None:
            raise ValueError(camera)
        for target, job in batch:
            face = job[2]
            width = math.dist(face["a"], face["b"])
            # Include both adjoining walls and the ground beyond the stoop.
            scale = 480 / (width + 8)
            x = (np.arange(480) / scale - 4) / width
            xy = np.array(face["b"]) + np.subtract(face["a"], face["b"]) * x[:, None]
            z = (316 - np.arange(360)) / scale
            u, v = projection.project(xy, z[:, None], pose, heading)
            image = projection.sample(
                full,
                *projection.source_uv(
                    np.broadcast_to(u, v.shape).astype("f"),
                    v.astype("f"),
                    projection.camera_rotation(meta),
                ),
            )
            if not cv.imwrite(str(target), image):
                raise OSError(camera)
    for key, record in records.items():
        ids = record["review"]
        grid = np.zeros((384 * math.ceil(len(ids) / 4), 1920, 3), "uint8")
        for i, camera in enumerate(ids):
            im = cv.imread(str(OUT / f"{key}-{camera}.jpg"))
            x, y = 480 * (i % 4), 384 * (i // 4)
            grid[y : y + 360, x : x + 480] = im
            caption = (
                f'{i+1}   {record["inventory"][camera]["position"]:+.1f} m   {camera}'
            )
            cv.putText(
                grid,
                caption,
                (x + 8, y + 378),
                cv.FONT_HERSHEY_SIMPLEX,
                0.54,
                (255, 255, 255),
                1,
                cv.LINE_AA,
            )
        if not cv.imwrite(str(OUT / f"{key}.jpg"), grid):
            raise OSError(key)
    (OUT / "inventory.json").write_text(json.dumps(records))
    print(
        len(records),
        "fronts,",
        len(requests),
        "unique cameras,",
        sum(len(r["review"]) for r in records.values()),
        "crops",
    )


if __name__ == "__main__":
    sheets()
