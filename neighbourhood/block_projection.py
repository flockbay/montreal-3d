"""Project district wall segments into municipal spherical photos."""

import argparse
import json
from datetime import UTC, datetime
from pathlib import Path

import cv2 as cv
import numpy as np
from pyproj import Transformer

from neighbourhood import area
from row import city_panorama as city

ROOT = Path(__file__).resolve().parents[1]
MTM = Transformer.from_crs(4326, 2950, always_xy=True)


def project(xy, z, pose, heading):
    x, y = np.moveaxis(xy - pose[:2], -1, 0)
    u = (0.5 + np.arctan2(x, -y) / (2 * np.pi) - heading / 360) % 1
    v = 0.5 - np.arctan2(z - pose[2], np.hypot(x, y)) / np.pi
    return u, v


def grid(row, pose, heading):
    a, b = np.array([row["a"], row["b"]])
    width = np.linalg.norm(a - b)
    height = row["h"]
    scale = 640 / max(height, width)
    w, h = max(2, round(width * scale)), max(2, round(height * scale))
    # In the district's east/south frame the outward normal is (dz,-dx).
    # An observer outside the wall sees b on their left.
    x = (np.arange(w) + 0.5) / w
    z = (1 - (np.arange(h) + 0.5) / h) * height
    xy = b + (a - b) * x[:, None]
    u, v = project(xy, z[:, None], pose, heading)
    return np.broadcast_to(u, v.shape).astype("f"), v.astype("f")


def sample(im, u, v):
    return cv.remap(
        im,
        u * im.shape[1] - 0.5,
        v * im.shape[0] - 0.5,
        cv.INTER_LINEAR,
        borderMode=cv.BORDER_WRAP,
    )


def labels(field, u, v):
    # The city segmentation cache covers only the central 90 degrees of elevation.
    x = (u * field.shape[1]).astype(int) % field.shape[1]
    y = np.floor((v * 2 - 0.5) * field.shape[0]).astype(int)
    scores = field[y.clip(0, field.shape[0] - 1), x]
    valid = (y >= 0) & (y < field.shape[0]) & (scores.max(-1) > 102)
    return ((scores.argmax(-1) + 1) * valid).astype("uint8")


def camera_rotation(meta):
    """Transform a level camera ray into the tilted panorama's local frame."""
    rot = cv.Rodrigues(np.array(json.loads(meta["computed_rotation"]), dtype=float))[0]
    angle = np.radians(float(meta["computed_compass_angle"]))
    c, s = np.cos(angle), np.sin(angle)
    level = np.array([[c, -s, 0], [0, 0, -1], [s, c, 0]])
    return (rot @ level.T).astype("f")


def source_uv(u, v, tilt):
    az = (u - 0.5) * (2 * np.pi)
    el = (v - 0.5) * np.pi
    x, y, z = cv.transform(
        np.stack([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)], -1),
        tilt,
    ).transpose(2, 0, 1)
    return (0.5 + np.arctan2(x, z) / (2 * np.pi)) % 1, 0.5 + np.arcsin(
        y.clip(-1, 1)
    ) / np.pi


def lens(rays, meta, size=None):
    """Where camera rays land on a flat photo, as pixels, with NaN outside its field of view.

    The focal length is a share of the longer side, followed by two radial distortion terms.
    """
    focal, k1, k2 = json.loads(meta["camera_parameters"])
    w, h = size or (int(meta["width"]), int(meta["height"]))
    x, y, z = np.moveaxis(rays, -1, 0)
    ahead = z > 0.05
    x, y = (np.where(ahead, v / np.where(ahead, z, 1), np.nan) for v in (x, y))
    r = np.hypot(x, y)
    if meta["camera_type"] == "fisheye":
        bent = np.arctan(r)
        bend = np.where(r > 0, bent / np.where(r > 0, r, 1), 1) * (1 + k1 * bent**2 + k2 * bent**4)
        grows = 1 + 3 * k1 * bent**2 + 5 * k2 * bent**4 > 0
    else:
        bend = 1 + k1 * r**2 + k2 * r**4
        # Past its turning point the lens model folds back into the picture.
        grows = 1 + 3 * k1 * r**2 + 5 * k2 * r**4 > 0
    px, py = (np.where(grows, focal * bend * v * max(w, h), np.nan) + (n - 1) / 2 for v, n in ((x, w), (y, h)))
    inside = (px >= 0) & (px <= w - 1) & (py >= 0) & (py <= h - 1)
    return np.where(inside, px, np.nan), np.where(inside, py, np.nan)


def look(image, u, v, meta):
    """Sample level directions from a spherical or flat photo. Unseen directions are black."""
    u, v = np.broadcast_to(u, v.shape).astype("f"), v.astype("f")
    tilt = camera_rotation(meta)
    if meta["camera_type"] == "spherical":
        return sample(image, *source_uv(u, v, tilt))
    az, el = (u - 0.5) * (2 * np.pi), (v - 0.5) * np.pi
    rays = np.stack([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)], -1)
    px, py = lens(rays @ tilt.T, meta, image.shape[1::-1])
    px, py = (np.nan_to_num(p, nan=-9).astype("f") for p in (px, py))
    return cv.remap(image, px, py, cv.INTER_LINEAR, borderMode=cv.BORDER_CONSTANT)


def solved(meta):
    """Whether Mapillary knows where the camera stood and looked, and its lens."""
    rotation = json.loads(meta.get("computed_rotation") or "[]")
    if meta["camera_type"] == "spherical":
        return bool(rotation)
    # An unsolved camera is listed as level and due north.
    turned = len(rotation) == 3 and max(abs(rotation[1]), abs(rotation[2])) > 1e-6
    return turned and len(json.loads(meta.get("camera_parameters") or "[]")) == 3


def vertical_rotation(normals, lengths):
    # Every upright line and the camera centre define a plane containing gravity.
    pitch, roll = np.mgrid[30:70:1.5, -30:30:1.5] * np.pi / 180
    candidates = np.stack(
        [np.sin(roll) * np.cos(pitch), np.cos(roll) * np.cos(pitch), np.sin(pitch)],
        axis=-1,
    ).reshape(-1, 3)
    scores = np.exp(-(((normals @ candidates.T) / 0.035) ** 2))
    down = candidates[np.argmax(lengths @ scores)]
    for scale in (0.05, 0.025, 0.012):
        weights = lengths * np.exp(-(((normals @ down) / scale) ** 2))
        down = np.linalg.eigh(normals.T @ (weights[:, None] * normals))[1][:, 0]
        if down[1] < 0:
            down = -down
    right = np.cross(down, [0, 0, 1])
    right /= np.linalg.norm(right)
    return np.column_stack([right, down, np.cross(right, down)]).astype("f")


def line_planes(image):
    # Perspective cube faces allow straight line detection across the pano seam.
    y, x = np.mgrid[-1:1:512j, -1:1:512j].astype("f")
    detector = cv.createLineSegmentDetector()
    planes = []
    sizes = []
    for forward in np.concatenate([np.eye(3), -np.eye(3)]):
        right = np.cross([0, 1, 0] if forward[1] == 0 else [0, 0, 1], forward)
        down = np.cross(forward, right)
        rays = x[:, :, None] * right + y[:, :, None] * down + forward
        u = (0.5 + np.arctan2(rays[:, :, 0], rays[:, :, 2]) / (2 * np.pi)) % 1
        v = (
            0.5
            + np.arctan2(rays[:, :, 1], np.hypot(rays[:, :, 0], rays[:, :, 2])) / np.pi
        )
        face = sample(image, u.astype("f"), v.astype("f"))
        detected = detector.detect(face)[0]
        if detected is None:
            continue
        ends = detected.reshape(-1, 2, 2) / 255.5 - 1
        vectors = ends @ np.array([right, down]) + forward
        vectors /= np.linalg.norm(vectors, axis=2)[:, :, None]
        normals = np.cross(vectors[:, 0], vectors[:, 1])
        lengths = np.linalg.norm(normals, axis=1)
        keep = lengths > 0.07
        planes.extend(normals[keep] / lengths[keep, None])
        sizes.extend(lengths[keep])
    if len(sizes) < 25:
        raise ValueError("Insufficient edges to estimate camera tilt")
    return np.array(planes), np.array(sizes)


def gravity(image):
    return vertical_rotation(*line_planes(image))


def camera(meta):
    if not solved(meta):
        raise ValueError("Unsolved camera")
    east, north = MTM.transform(meta["lon"], meta["lat"])
    # Spring and summer bike collections have a whole-second timestamp.
    year = datetime.fromtimestamp(int(meta["captured_at"]) / 1000, UTC).year
    bike = year == 2024 and int(meta["captured_at"]) % 1000 == 0
    # Volunteers ride with an action camera above the helmet, measured against the city's own photos.
    helmet = meta.get("make") in ("GoPro", "Insta360")
    height = 1.65 if bike else 2.1 if helmet else 2.4
    dx, dy = meta.get("shift", (0, 0))
    x, y = area.local(east, north)
    return [x + dx, y + dy, height + meta.get("rise", 0)], float(
        meta["computed_compass_angle"]
    )


def render(row, pose, heading, image, field, path, tilt, leveled):
    a, b = np.array([row["a"], row["b"]])
    width = np.linalg.norm(a - b)
    dx, dy = (b - a) / width
    delta = pose[:2] - (a + b) / 2
    distance = np.linalg.norm(delta)
    depth = float(delta @ [dy, -dx])
    if depth <= 2:
        return None
    cosine = depth / distance
    u, v = grid(row, pose, heading)
    uv = source_uv(u, v, tilt)
    pixels = sample(image, *uv)
    mask = labels(field, *((u, v) if leveled else uv))
    building = float(np.mean(mask == 1))
    score = (
        (0.04 + 0.96 * building) * cosine**3 * min(1, 16 / distance) * min(1, depth / 7)
    )
    path.parent.mkdir(exist_ok=True, parents=True)
    if not cv.imwrite(
        str(path), pixels, [cv.IMWRITE_JPEG_QUALITY, 95]
    ) or not cv.imwrite(str(path.with_suffix(".png")), mask):
        raise OSError(path)
    return {
        "address": row["address"],
        "file": str(path.relative_to(ROOT)),
        "mask": str(path.with_suffix(".png").relative_to(ROOT)),
        "score": round(score, 5),
        "building": round(building, 4),
        "cosine": round(cosine, 4),
        "distance": round(distance, 3),
        "width": round(width, 3),
        "h": row["h"],
    }


def segment(work, rows, refine):
    keys = {key for row in rows for key in row["candidate_ids"]}
    images = work / "images"
    frames = []
    for key in sorted(keys):
        if not (images / (key + ".jpg")).exists():
            continue
        meta = json.loads((images / (key + ".json")).read_bytes())
        if meta["camera_type"] == "spherical":
            meta["tilt"] = camera_rotation(meta)
            if refine and meta["model"] == "Pilot Era" and meta["tilt"][2, 2] > 0.95:
                # The pilot fleet mounted this camera facing down toward the hood.
                # Some pose records nonetheless imply a level optical axis.
                meta["tilt"] = gravity(
                    cv.imread(
                        str(images / (key + ".jpg")), cv.IMREAD_REDUCED_GRAYSCALE_4
                    )
                )
            frames.append(meta)
    for leveled in [False, True]:
        folder = work / "level" if leveled else images
        cache = work / ("level-visibility" if leveled else "visibility")
        cache.mkdir(exist_ok=True)
        if not (cache / "ade").exists():
            (cache / "ade").symlink_to(
                ROOT / "runs/city-only/ade", target_is_directory=True
            )
        todo = []
        for meta in frames:
            key = meta["id"]
            tilt = meta["tilt"]
            if (tilt[2, 2] < 0.95) != leveled or (cache / (key + ".npy")).exists():
                continue
            if leveled:
                folder.mkdir(exist_ok=True)
                image = cv.imread(
                    str(images / (key + ".jpg")), cv.IMREAD_REDUCED_COLOR_2
                )
                h, w = image.shape[:2]
                y, x = np.mgrid[:h, :w].astype("f")
                photo = sample(image, *source_uv((x + 0.5) / w, (y + 0.5) / h, tilt))
                if not cv.imwrite(str(folder / (key + ".jpg")), photo):
                    raise OSError(key)
                del image, photo, x, y
            todo.append({"key": key})
        if todo:
            city.segment(folder, todo, cache)
    return frames


def run(work, refine, shifts=None, name=None, candidates=None):
    rows = json.loads((work / "targets.json").read_bytes())
    result = []
    frames = segment(work, rows, refine)
    if candidates is not None:
        for row, ids in zip(rows, candidates, strict=True):
            row["candidate_ids"] = ids
    name = name or ("refined" if refine else "calibrated")
    for meta in frames:
        key = meta["id"]
        tilt = meta["tilt"]
        leveled = tilt[2, 2] < 0.95
        fieldpath = (
            work / ("level-visibility" if leveled else "visibility") / (key + ".npy")
        )
        pose, heading = camera(meta)
        if shifts is not None and key in shifts:
            dx, dy, dz, theta = shifts[key]
            pose = np.array(pose) + [dx, dy, dz]
            heading += np.degrees(theta)
        image = cv.imread(str(work / "images" / (key + ".jpg")))
        field = np.load(fieldpath)
        for i, row in enumerate(rows):
            if key in row["candidate_ids"]:
                entry = render(
                    row,
                    pose,
                    heading,
                    image,
                    field,
                    work / name / str(i) / (key + ".jpg"),
                    tilt,
                    leveled,
                )
                if entry:
                    result.append({"id": key, **entry})
    result.sort(key=lambda x: (x["address"], -x["score"]))
    print(len(result), "crops", len({x["address"] for x in result}), "addresses")
    temp = work / (name + ".tmp")
    temp.write_text(json.dumps(result, indent=2, ensure_ascii=False))
    temp.replace(work / (name + ".json" if refine else "crops.json"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--work", type=Path, default=ROOT / "runs/blocks")
    parser.add_argument("--refine", action="store_true")
    cv.setNumThreads(2)
    args = parser.parse_args()
    run(args.work.resolve(), args.refine)
