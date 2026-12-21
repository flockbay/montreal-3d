"""Level downward-facing Pilot Era panoramas using line directions and two working photos."""

import math

import cv2 as cv
import numpy as np

from neighbourhood import block_projection as pp
from neighbourhood import kit_crop
from neighbourhood import kit_district as dk


def orientation(normals, lengths, bearing):
    # The optical axis of the roof-mounted survey rig points towards the hood.
    pitch, roll = np.mgrid[46:70:1.0, -23:24:1.0] * np.pi / 180
    angles = np.stack(
        [np.sin(roll) * np.cos(pitch), np.cos(roll) * np.cos(pitch), np.sin(pitch)],
        axis=-1,
    ).reshape(-1, 3)
    strengths = lengths @ np.exp(-(((normals @ angles.T) / 0.022) ** 2))
    down = angles[strengths.argmax()]
    for tol in [0.02, 0.012, 0.006]:
        weight = lengths * np.exp(-(((normals @ down) / tol) ** 2))
        down = np.linalg.eigh(normals.T @ (weight[:, None] * normals))[1][:, 0]
        if down[1] < 0:
            down *= -1
    right = np.cross(down, [0, 0, 1])
    right /= np.linalg.norm(right)
    tilt = np.column_stack([right, down, np.cross(right, down)]).astype("f")
    a = np.radians(
        np.arange(
            round(np.degrees(bearing)) - 25, round(np.degrees(bearing)) + 25, 0.25
        )
    )
    horizontal = np.column_stack([np.cos(a), np.zeros(len(a)), -np.sin(a)])
    scores = lengths @ np.exp(-(((normals @ tilt @ horizontal.T) / 0.015) ** 2))
    return tilt, float(a[scores.argmax()])


def plane(crop, pose, step=1):
    left, top, w, h = crop
    cx, cy, _ = pose
    return np.meshgrid(
        np.arange(0, w, step) + left - 200 - 100 * cx,
        np.arange(0, h, step) + top - 860 + 100 * cy,
    )


def sample(im, tilt, angle, x, y, f):
    ray = np.stack(
        [
            x * np.cos(angle) + f * np.sin(angle),
            y,
            f * np.cos(angle) - x * np.sin(angle),
        ],
        axis=-1,
    ).astype("f")
    vx, vy, vz = cv.transform(ray, np.asarray(tilt, dtype="f")).transpose(2, 0, 1)
    return pp.sample(
        im,
        (0.5 + np.arctan2(vx, vz) / (2 * np.pi)) % 1,
        0.5 + np.arctan2(vy, np.hypot(vx, vz)) / np.pi,
    )


def feature(image):
    im = cv.GaussianBlur(image.astype("f"), (5, 5), 1.15)
    delta = im - cv.GaussianBlur(im, (13, 13), 3.5)
    return np.clip(delta / (3 + cv.blur(abs(delta), (7, 7))), -2.0, 2.0)


def placement(votes, depths):
    if not votes.size:
        return
    joint = votes.mean(axis=1)
    i, j, l = np.unravel_index(joint.argmax(), joint.shape)
    if joint[i, j, l] < 0.18 or min(votes[i, :, j, l]) < 0.11:
        return
    # Independent peaks at another depth or wall position make the pose ambiguous.
    alternative = joint.copy()
    alternative[
        max(0, i - 5) : i + 6, max(0, j - 10) : j + 11, max(0, l - 16) : l + 17
    ] = 0
    margin = joint[i, j, l] - alternative.max()
    if margin < 0.012:
        return
    return {
        "distance": float(depths[i]),
        "offset": [int(l * 5 - 500), int(j * 5 - 200)],
        "votes": votes[i, :, j, l].astype(float).round(3).tolist(),
        "margin": round(float(margin), 3),
    }


def level(gray, bearing):
    try:
        normals, lengths = pp.line_planes(gray)
    except ValueError:
        return
    return orientation(normals, lengths, bearing)


def align(row, cid):
    if cid in {v["id"] for v in row["views"]}:
        raise ValueError("Working photograph cannot score a drawing")
    src = dk.files().get(cid)
    if src is None or not src.with_suffix(".jpg").exists():
        return
    meta = dk.read(src)
    if meta.get("model") != "Pilot Era":
        return
    gray = cv.imread(str(src.with_suffix(".jpg")), cv.IMREAD_GRAYSCALE)
    if gray is None:
        return
    face = row["face"]
    dx, dy = np.subtract(face["a"], face["b"])
    bearing = math.atan2(dy, dx) - math.radians(float(meta["computed_compass_angle"]))
    rotation = level(gray, bearing)
    if rotation is None:
        return
    tilt, angle = rotation
    cx, cy, dist = dk.camera(face, cid)["pose"]
    if dist <= 4:
        return
    width = dk.crop(row)[2]
    work = []
    x, y = np.meshgrid(np.arange(-100, width + 100, 5), np.arange(350, 1210, 5))
    for v in kit_crop.expand(row):
        source = cv.cvtColor(v["image"], cv.COLOR_BGR2GRAY)
        image = cv.remap(
            source,
            np.float32(x + v["shift"][0]),
            np.float32(y + v["shift"][1]),
            cv.INTER_LINEAR,
        )
        work.append(feature(image))
    scores = []
    depths = np.arange(max(7, round(dist * 0.5)), round(dist + 3), 0.25)
    x, y = plane([-600, -250, width + 1200, 1260], (cx, cy, dist), 5)
    for d in depths:
        test = feature(sample(gray, tilt, angle, x, y, d * 100))
        scores.append([cv.matchTemplate(test, v, cv.TM_CCORR_NORMED) for v in work])
    fit = placement(np.array(scores), depths)
    if not fit:
        return
    sx, sy = fit["offset"]
    return {
        "id": cid,
        "pose": [float(cx - sx / 100), cy + sy / 100, fit["distance"]],
        "shift": [0, 0],
        "registered": True,
        "label": "Levelled check",
        "pilot": fit | {"tilt": tilt.tolist(), "angle": angle},
    }


def photo(view, crop):
    src = dk.files()[view["id"]]
    im = cv.imread(str(src.with_suffix(".jpg")))
    dist = view["pose"][2]
    x, y = plane(crop, view["pose"])
    return sample(im, view["pilot"]["tilt"], view["pilot"]["angle"], x, y, dist * 100)
