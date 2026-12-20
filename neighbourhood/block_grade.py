"""Joint street-grade and entry measurements in the municipal wall coordinate system."""

import hashlib
from pathlib import Path

import cv2 as cv
import laspy
import numpy as np

from neighbourhood import block_projection as projection
from neighbourhood.block_visual import OUT, ROOT, STREET, read

WORK = OUT / "terrain"
LAS = ROOT / "runs/lidar/drolet.las"
EAST, NORTH = 295300, 5045000
TOP, BOTTOM = 2.45, -2.0


def local(points, face):
    b = np.array(face["b"])
    t = np.array(face["a"]) - b
    t = t / np.linalg.norm(t)
    return np.column_stack(
        [(points[:, :2] - b) @ np.array([t, [-t[1], t[0]]]).T, points[:, 2:]]
    )


def ground_cloud(faces):
    xy = np.array([r[k] for r in faces for k in ("a", "b")])
    lo, hi = xy.min(0) - 15, xy.max(0) + 15
    key = hashlib.sha256(str((LAS.stat().st_mtime_ns, lo, hi)).encode()).hexdigest()[
        :14
    ]
    cache = WORK / f"ground-{key}.npy"
    if cache.exists():
        return np.load(cache)
    chunks = []
    with laspy.open(LAS) as reader:
        if reader.header.parse_crs().to_epsg() != 2950:
            raise ValueError("Unexpected survey CRS")
        for pts in reader.chunk_iterator(500000):
            x = np.asarray(pts.x) - EAST
            y = NORTH - np.asarray(pts.y)
            code = np.asarray(pts.classification)
            keep = (
                (x >= lo[0]) & (x <= hi[0]) & (y >= lo[1]) & (y <= hi[1]) & (code == 2)
            )
            chunks.append(
                np.column_stack(
                    [x[keep], y[keep], np.asarray(pts.z)[keep], code[keep]]
                ).astype("f")
            )
    cloud = np.concatenate(chunks)
    np.save(cache, cloud)
    return cloud


def sample(points, center, z):
    mask = (
        (points[:, 3] == 2)
        & (abs(points[:, 0] - center) < 1.12)
        & (abs(points[:, 1] - z) < 0.66)
    )
    h = points[mask, 2]
    return (
        float(np.median(h))
        if len(h) >= 3 and np.median(abs(h - np.median(h))) < 0.12
        else None,
        len(h),
    )


def elevation(projected, z, cy, distance):
    return projected + (cy - projected) * z / distance


def extended(view, width, pixels=660, top=TOP):
    work = (ROOT / view["file"]).parents[2]
    dst = (
        WORK
        / "crops"
        / work.name
        / Path(view["file"]).parent.name
        / Path(view["file"]).name
    )
    if top != TOP or pixels != 660:
        dst = dst.with_name(f"{pixels}-{top}-" + dst.name)
    if dst.exists():
        return cv.imread(str(dst))
    dst.parent.mkdir(parents=True, exist_ok=True)
    key = work / "images" / view["id"]
    row = read(work / "targets.json")[int(dst.parent.name)]
    meta = read(key.with_suffix(".json"))
    pose, heading = projection.camera(meta)
    pano = cv.imread(str(key.with_suffix(".jpg")))
    if pano is None:
        raise FileNotFoundError(key)
    a, b = np.array(row["a"]), np.array(row["b"])
    coords = b + (a - b) * (np.arange(pixels) + 0.5)[:, None] / pixels
    yy = (
        top - (np.arange(round((top - BOTTOM) * pixels / width)) + 0.5) * width / pixels
    )
    u, v = projection.project(coords, yy[:, None], pose, heading)
    uv = projection.source_uv(
        np.broadcast_to(u, v.shape).astype("f"),
        v.astype("f"),
        projection.camera_rotation(meta),
    )
    crop = projection.sample(pano, *uv)
    if not cv.imwrite(str(dst), crop, [cv.IMWRITE_JPEG_QUALITY, 96]):
        raise OSError(dst)
    return cv.imread(str(dst))


def cases():
    return read(OUT / "pilot/inputs.json") + read(OUT / STREET / "inputs.json")


def prepare():
    WORK.mkdir(exist_ok=True)
    items = cases()
    names = {c["house"]["name"] for c in items}
    ground_cloud(
        [
            r
            for r in read(ROOT / "runs/blocks-dense/targets.json")
            if r["address"] in names
        ]
    )
    for i, c in enumerate(items):
        h = c["house"]
        views = c["views"]["dense"] + c["views"]["check"]
        for v in views:
            extended(v, h["width"])
        print(i, h["name"], flush=True)


if __name__ == "__main__":
    prepare()


def step_fit(images, cameras, width, center, opening, depth):
    """Seek a shared run of repeated horizontal edges in at least two cameras."""
    if len(images) < 2:
        return None
    rises = np.arange(0.145, 0.206, 0.01)
    heads = np.arange(0.31, 1.511, 0.02)
    top, riser = np.meshgrid(heads, rises)
    scores = []
    for image, (x, y, d) in zip(images, cameras, strict=True):
        scale = image.shape[1] / width
        grey = cv.cvtColor(image, cv.COLOR_BGR2GRAY).astype("f")
        edge = np.abs(cv.Sobel(cv.GaussianBlur(grey, (3, 3), 0.75), cv.CV_32F, 0, 1))
        columns = []
        for j in range(8):
            z = depth + j * 0.278
            l, r = [
                round((u * d - x * z) / (d - z) * scale)
                for u in (center - 0.35 * opening, center + 0.35 * opening)
            ]
            if min(r, image.shape[1]) - max(l, 0) < 0.6 * (r - l):
                columns.append(np.zeros_like(top))
                continue
            signal = np.clip(edge[:, max(0, l) : r], 0, 85).mean(1)
            signal = cv.GaussianBlur(signal[:, None], (1, 9), 1.8).ravel()
            v = (TOP - ((top - j * riser) * d - y * z) / (d - z)) * scale

            def at(k, v=v, signal=signal):
                return np.interp(v + k, np.arange(len(signal)), signal, left=0, right=0)

            columns.append(
                np.clip(
                    (at(0) - 0.40 * (at(0.106 * scale) + at(-0.106 * scale))) / 29, 0, 1
                )
            )
        scores.append(np.array(columns))
    support = np.sort(scores, axis=0)[-2:].mean(0)
    options = []
    for n in range(2, 9):
        vote = support[:n]
        merit = (
            (vote - 0.33).sum(0) / np.sqrt(n)
            + 0.24 * vote.min(0)
            - abs(riser - 0.175) * 2
        )
        merit[(top - riser * n < -0.08) | (top - riser * n > 0.8)] = -100
        k = np.unravel_index(merit.argmax(), top.shape)
        per_view = np.array(scores)[:, :n, k[0], k[1]].mean(1)
        if (per_view > 0.34).sum() >= 2 and vote[:, k[0], k[1]].min() > 0.15:
            options.append(
                {
                    "steps": n,
                    "riser": round(float(riser[k]), 3),
                    "top": round(float(top[k]), 3),
                    "strength": round(float(merit[k]), 3),
                }
            )
    return max(options, key=lambda t: t["strength"], default=None)


def profile(points, center, toe, walk):
    """Estimate the rise from the sidewalk to the bottom step using ground returns."""
    walk = max(walk + 0.68, toe + 0.85)
    values = []
    for z in [toe, walk]:
        h, n = sample(points, center, z)
        if h is None:
            return None
        values.append((h, n))
    (a, na), (b, nb) = values
    if abs(a - b) > 0.48:
        return None
    return {
        "toe": round(toe, 3),
        "walk": round(walk, 3),
        "path": round(a, 3),
        "sidewalk": round(b, 3),
        "support": [na, nb],
        "slope": round(a - b, 3),
    }


def face_points(cloud, face):
    inside = np.max(abs(cloud[:, :2] - np.array(face["b"])), axis=1) < (
        face["setback"] + 15 + np.linalg.norm(np.subtract(face["a"], face["b"]))
    )
    return local(cloud[inside], face)


def measure(case, plan, marks, setback=None):
    """Read deck lip and path contact in a 440px wall crop starting at TOP."""
    count, index, lip, base, check, lip2, base2, _ = marks
    if count is None:
        return None
    views = case["views"]["dense"] + case["views"]["check"]
    if views[index]["id"] == views[check]["id"]:
        raise ValueError("Check camera reused")
    width = case["house"]["width"]
    depth = plan["porch"]["depth"]
    toe = depth + (count - 1) * 0.278
    _, cy, d = views[index]["pose"]
    top = elevation(TOP - lip * width / 440, depth, cy, d)
    bottom = elevation(TOP - base * width / 440, toe, cy, d)
    if bottom >= top:
        raise ValueError("Inverted entrance marks")
    # Regularise the riser estimate against one nominal rise of evidence.
    rise = float(np.clip((top - bottom + 0.175) / (count + 1), 0.145, 0.205))
    _, cy, d = views[check]["pose"]

    def error(deck, foot, end, start=depth):
        a = (deck * d - cy * start) / (d - start)
        b = (foot * d - cy * end) / (d - end)
        return round(abs((a - b) * 440 / width - (base2 - lip2)), 2)

    old = plan["floors"][0]
    before = None
    if old is not None:
        n = max(1, int(old / 0.175 + 0.5))
        end = depth + (n - 1) * 0.278
        start = depth
        if setback is not None:
            end = min(setback, 0.93 + 0.295 * (n - 1))
            start = max(min(0.93, end * 0.33), end - (n - 1) * 0.31)
        before = error(old, 0, end, start)
    return {
        "steps": count,
        "top": round(top, 3),
        "riser": round(rise, 3),
        "before": before,
        "error": error(top, top - count * rise, toe),
    }


def entrance(house, plan, fit, profile):
    from copy import deepcopy

    from neighbourhood.block_inspection import build

    trial = deepcopy(plan)
    grade = fit["top"] - fit["steps"] * fit["riser"]
    trial["floors"][0] = fit["top"]
    trial["porch"].update(steps=fit["steps"], grade=grade)
    model = build(house["width"], trial)
    terrain(model, house["width"], profile)
    return model


def terrain(model, width, profile):
    """Register the surveyed sidewalk datum to the photo-derived stair contact."""
    import math

    deck = model["porch"]
    ground = deck["grade"]
    street = ground - profile["slope"]
    toe, walk = profile["toe"], profile["walk"]
    if abs(toe - deck["toe"]) > 0.002 or walk <= toe:
        raise ValueError("Path misses stairs")
    model["terrain"] = {**profile, "street": street}
    path = deck["entry"]
    half = min(path, width - path, deck["opening"] / 2 + 0.13)

    def strip(left, right, z0, z1, y0, y1, color):
        if right - left < 0.015:
            return
        angle = math.atan2(y1 - y0, z1 - z0)
        thickness = 0.12
        model["boxes"].append(
            [
                width / 2 - (left + right) / 2,
                (y0 + y1) / 2 - thickness / 2 * math.cos(angle),
                (z0 + z1) / 2 + thickness / 2 * math.sin(angle),
                right - left,
                thickness,
                math.hypot(z1 - z0, y1 - y0),
                color,
                angle,
            ]
        )

    garage = model.get("garage")
    if garage:
        x = garage["center"]
        size = garage["width"]
        a, b = x - size / 2, x + size / 2
        strip(a, b, 0, walk, garage["base"], street, "#94918d")
        strip(0, a, 0, toe, ground, ground, "#8b8b73")
        strip(b, width, 0, toe, ground, ground, "#8b8b73")
        half = deck["opening"] / 2
        edge = b if x < path else a
        for i in range(48):
            dz = walk / 48
            z = (i + 0.5) * dz
            top = ground + (street - ground) * max(0, (z - toe) / (walk - toe))
            base = garage["base"] + (street - garage["base"]) * z / walk
            model["boxes"].append(
                [
                    width / 2 - edge,
                    (top + base) / 2,
                    z,
                    0.08,
                    top - base + 0.04,
                    dz + 0.001,
                    "#b2a893",
                    0,
                ]
            )
    else:
        strip(0, width, 0, toe, ground, ground, "#8b8b73")
    strip(
        b if garage and x < path else 0,
        path - half,
        toe,
        walk,
        ground,
        street,
        "#839063",
    )
    strip(
        path + half,
        a if garage and x > path else width,
        toe,
        walk,
        ground,
        street,
        "#839063",
    )
    strip(path - half, path + half, toe, walk, ground, street, "#bfb7a8")
    if model.get("flight"):
        run = model["flight"]
        base = run[-1][0][2]
        landing = float(np.interp(base, [toe, walk], [ground, street]))
        top = run[0][0][1]
        for pair in run:
            for point in pair:
                point[1] += landing * (1 - point[1] / top)


def trace(deck, camera, width):
    """Reproject each tread nose and the path contact into the original wall crop."""
    x, y, d = camera
    lines = []
    count = deck["steps"]
    tread = (deck["toe"] - deck["depth"]) / (count - 1)
    for i in range(count + 1):
        z = deck["depth"] + min(i, count - 1) * tread
        h = deck["height"] - i * deck["riser"]
        v = 660 / width * (TOP - (h * d - y * z) / (d - z))
        lines.append(
            [
                [(u * d - x * z) / (d - z) * 660 / width, v]
                for u in (
                    deck["entry"] - deck["opening"] / 2,
                    deck["entry"] + deck["opening"] / 2,
                )
            ]
        )
    return lines
