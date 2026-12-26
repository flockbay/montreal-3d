"""Measure how far a drive's recorded positions sit from the street, using city building heights.

Each candidate position predicts where roofs should meet the sky. The offset that fits a whole
stretch of a drive best is the correction. Only the city's elevation grids, building outlines
and the panoramas themselves are used.
"""

import json
import math
import os
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache

import cv2 as cv
import numpy as np
import rasterio

from neighbourhood import area
from neighbourhood import block_projection as projection
from neighbourhood.blind_inputs import DISTRICT

STEP = 0.5  # degrees
AZIMUTHS = np.arange(0, 360, 1.0)
ELEVATIONS = np.arange(75, -1, -STEP)
REACH = np.arange(3, 60, 0.5)
ALONG = np.arange(-12, 12.5, 0.5)
ACROSS = np.arange(-3, 3.5, 1.0)
TURN = np.arange(-6, 7, 2.0)
BAND = 8  # rows above and below the predicted roofline
WINDOW = 7  # frames sharing one offset
SUPPORT = 0.012
LEND = 15000  # milliseconds between a photo and the one it borrows from


def workers(usual):
    """Processes that may run at once. WORKERS=<n> lowers it on a busy machine."""
    return min(usual, int(os.environ.get("WORKERS", usual)))


@lru_cache(1)
def corner():
    """Where the elevation grids of the area begin, in metres from the middle of its map."""
    with rasterio.open(area.DATA / "surface.tif") as grid:
        return area.local(grid.transform.c, grid.transform.f)


def rooftops(surface, ground, buildings):
    """Height above ground on building outlines, zero elsewhere, one metre a cell."""
    height = np.where((surface > -1000) & (ground > -1000), surface - ground, 0)
    inside = np.zeros(height.shape, "uint8")
    for b in buildings:
        rings = [np.round(np.array(r) - corner()).astype("int32") for r in b["rings"]]
        cv.fillPoly(inside, rings, 1)
    return np.where(inside > 0, np.clip(height, 0, 60), 0).astype("f")


def skyline(roofs, position, eye=2.4):
    """Elevation in degrees of the highest roof seen in each direction."""
    angle = np.radians(AZIMUTHS)[:, None]
    left, top = corner()
    x = position[0] + np.sin(angle) * REACH - left
    y = position[1] - np.cos(angle) * REACH - top
    column = np.clip(x.astype(int), 0, roofs.shape[1] - 1)
    row = np.clip(y.astype(int), 0, roofs.shape[0] - 1)
    slope = (roofs.ravel()[row * roofs.shape[1] + column] - eye) * (1 / REACH)
    return np.degrees(np.arctan(slope.max(axis=1)))


def sky(image, meta):
    """Which directions show open sky, as azimuth columns by elevation rows."""
    heading = float(meta["computed_compass_angle"])
    u = ((0.5 + AZIMUTHS / 360 - heading / 360) % 1)[None]
    v = (0.5 - ELEVATIONS / 180)[:, None]
    shape = (len(ELEVATIONS), len(AZIMUTHS))
    size = (1440, 720) if meta["camera_type"] == "spherical" else (960, 540)
    small = cv.resize(image, size, interpolation=cv.INTER_AREA)
    view = projection.look(small, np.broadcast_to(u, shape), np.broadcast_to(v, shape), meta)
    view = cv.medianBlur(view, 3)
    blue, green, red = (view[..., i].astype("f") for i in range(3))
    bright = view.max(axis=-1) > 0.62 * np.percentile(view[: shape[0] // 2].max(axis=-1), 90)
    return (bright & (blue >= red - 6) & (blue >= green - 8)).astype("f")


def summed(mask):
    """Open sky added up from the zenith down, so any band of rows takes one subtraction."""
    return np.vstack([np.zeros((1, mask.shape[1]), "f"), np.cumsum(mask, axis=0)])


def agreement(total, line):
    """Open sky just above the predicted roofs and none just below; trees cancel out.

    `total` comes from `summed`. `line` may hold several rooflines, one a row.
    """
    rows, columns = total.shape[0] - 1, total.shape[1]
    row = np.round((ELEVATIONS[0] - line) / STEP).astype(int)
    seen = (line > 4) & (line < 65)
    at = np.clip(row, BAND, rows - BAND) * columns + np.arange(columns)
    flat = total.ravel()
    middle, band = flat[at], BAND * columns
    open_sky = (2 * middle - flat[at - band] - flat[at + band]) / BAND
    return (open_sky * seen).sum(axis=-1) / columns


def scores(roofs, meta, mask, travel):
    """Fit of every candidate offset for one panorama: along, across, turn."""
    (x, y, _), _ = projection.camera(meta)
    side = np.array([-travel[1], travel[0]])
    total = summed(mask)
    turned = (np.arange(len(AZIMUTHS)) + np.round(TURN).astype(int)[:, None]) % len(AZIMUTHS)
    result = np.zeros((len(ALONG), len(ACROSS), len(TURN)), "f")
    for i, a in enumerate(ALONG):
        for j, c in enumerate(ACROSS):
            line = skyline(roofs, np.array([x, y]) + a * travel + c * side)
            result[i, j] = agreement(total, line[turned])
    return result


def heading_of(frames, i):
    """Unit direction of travel around frame i, or None when the vehicle stands still."""
    near = frames[max(0, i - 2) : i + 3]
    move = np.array(near[-1]["at"]) - near[0]["at"]
    length = math.hypot(*move)
    return move / length if length > 4 else None


def rig(meta):
    """What keeps one drive apart from another. Mapillary cuts a drive of flat photos into many sequences."""
    if meta["camera_type"] == "spherical":
        return meta.get("sequence")
    return meta["creator"], meta["width"], meta["height"], meta.get("model")


def lent(records):
    """Give an unsolved flat photo the direction and lens of the nearest solved one of its drive."""
    groups = defaultdict(list)
    for key, m in records.items():
        if m["camera_type"] != "spherical":
            groups[rig(m)].append((int(m["captured_at"]), key))
    result = dict(records)
    for frames in groups.values():
        donors = [(t, k) for t, k in frames if projection.solved(records[k])]
        for time, key in frames:
            if projection.solved(records[key]) or not donors:
                continue
            away, donor = min((abs(t - time), k) for t, k in donors)
            if away <= LEND:
                fields = ("computed_rotation", "computed_compass_angle", "camera_parameters")
                result[key] = {**records[key], **{f: records[donor][f] for f in fields}}
    return result


def drives(records):
    """Frames of each drive in order, split where the recording pauses."""
    groups = defaultdict(list)
    for key, m in records.items():
        if m.get("sequence") and projection.solved(m):
            (x, y, _), _ = projection.camera(m)
            groups[rig(m)].append({"id": key, "time": int(m["captured_at"]), "at": (x, y)})
    for frames in groups.values():
        frames.sort(key=lambda f: f["time"])
        part = [frames[0]]
        for before, f in zip(frames, frames[1:]):
            if f["time"] - before["time"] > 8000 or math.dist(f["at"], before["at"]) > 40:
                yield part
                part = []
            part.append(f)
        yield part


def frame_scores(roofs, meta, path, travel):
    cv.setNumThreads(1)
    return scores(roofs, meta, sky(cv.imread(str(path)), meta), travel)


def load():
    grids = [cv.imread(str(area.DATA / f"{n}.tif"), cv.IMREAD_UNCHANGED) for n in ("surface", "ground")]
    return rooftops(*grids, json.loads(DISTRICT.read_bytes())["buildings"])


def offsets(records, paths, wanted=None):
    """Offset in metres (along, across), turn in degrees and its support, per panorama."""
    roofs, found = load(), {}
    with ProcessPoolExecutor(workers(8)) as pool:
        for frames in drives(records):
            if len(frames) < 4 or (wanted and not wanted & {f["id"] for f in frames}):
                continue
            jobs = []
            for i, f in enumerate(frames):
                travel = heading_of(frames, i)
                if travel is None:
                    continue
                f["travel"] = travel
                jobs.append((f, pool.submit(frame_scores, roofs, records[f["id"]], paths[f["id"]].with_suffix(".jpg"), travel)))
            fits = [(f, j.result()) for f, j in jobs]
            for i, (f, _) in enumerate(fits):
                near = fits[max(0, i - WINDOW // 2) : i + WINDOW // 2 + 1]
                # Headings vary by frame; the position error belongs to the stretch.
                total = sum(s.max(axis=2) for _, s in near)
                best = np.unravel_index(total.argmax(), total.shape)
                along = total.max(axis=1)
                far = along[np.abs(ALONG - ALONG[best[0]]) > 3].max()
                found[f["id"]] = {
                    "along": float(ALONG[best[0]]),
                    "across": float(ACROSS[best[1]]),
                    "travel": [float(v) for v in f["travel"]],
                    "gain": float((along.max() - far) / len(near)),
                    "from_recorded": float((along.max() - along[len(ALONG) // 2]) / len(near)),
                }
    return found


def settled(found, order):
    """Trust well-supported fits, lend them to weaker neighbours and leave small errors alone."""
    sure = [
        k for k in order
        # The best fit is only known to be one when the search went past it.
        if found[k]["gain"] >= SUPPORT and found[k]["from_recorded"] >= SUPPORT and abs(found[k]["along"]) < ALONG[-1]
    ]
    result = {}
    for i, key in enumerate(order):
        f = found[key]
        if f["gain"] >= SUPPORT and f["from_recorded"] < SUPPORT:
            continue
        near = sorted(sure, key=lambda k: abs(order.index(k) - i))[:5]
        near = [k for k in near if abs(order.index(k) - i) <= WINDOW]
        if len(near) < 3:
            continue
        along = float(np.median([found[k]["along"] for k in near]))
        if abs(along) >= 2:
            result[key] = [along * v for v in f["travel"]]
    return result


def located(records, paths, wanted=None):
    """Camera records with a measured shift, in metres, where the recorded position is off."""
    found = offsets(records, paths, wanted)
    moved = {}
    for frames in drives(records):
        order = [f["id"] for f in frames if f["id"] in found]
        moved.update(settled(found, order))
    return {k: {**m, "shift": moved[k]} if k in moved else m for k, m in records.items()}
