"""Place drives of flat photos by matching them with panoramas whose position is already known.

The wall beside the road is straightened from both. Where the two pictures of it differ by a move and a
size, the flat camera stood further along, further out or lower than recorded.
"""

import cv2 as cv
import numpy as np

from neighbourhood import block_projection as projection
from neighbourhood import photo_match
from neighbourhood.camera_track import drives, heading_of
from neighbourhood.photo_reach import facing

SCALE = 40  # pixels a metre
WIDE, TOP, BOTTOM = 26, 11, -1
AHEAD = 20  # metres from the camera to the wall it shows best
REACH = 0.3  # metres between points that count as one
STRONG = 30  # matched points of a wall that settle a place
WINDOW = 2  # frames before and after that may share a correction
ENOUGH = 2
SHARED = 5
LEVEL = 0.7  # metres a camera may seem to rise or sink within a drive


def strip(meta, photo, centre, along):
    """The wall plane around a place, straightened from one photo."""
    x = (np.arange(WIDE * SCALE) + 0.5) / SCALE - WIDE / 2
    z = TOP - (np.arange((TOP - BOTTOM) * SCALE) + 0.5)[:, None] / SCALE
    pose, heading = projection.camera(meta)
    u, v = projection.project(centre + x[:, None] * along, z, pose, heading)
    return projection.look(cv.imread(str(photo)), u, v, meta)


def moved(meta, travel, along, across):
    side = np.array([-travel[1], travel[0]])
    return {**meta, "shift": (along * np.array(travel) + across * side).tolist()}


def correction(guess, found, foot, depth, side):
    """Metres along the drive, across it and up that put the camera where the match says.

    `foot` is where the camera stands along the wall, right of the strip's middle. `side` is 1 for a wall
    on the side that `across` grows to, seen with the drive running to its right, and -1 for the other.
    """
    right, rise, grown = found
    # The camera's own foot on the wall moves with the picture around it.
    along = guess[0] - side * (right + (grown - 1) * foot)
    return along, guess[1] - side * (grown - 1) * depth, rise


def match(meta, photo, travel, place, side, known, guess):
    """Corrections for one frame, one for every known panorama of the wall beside it."""
    centre, along, out = place
    record = moved(meta, travel, *guess)
    pose, _ = projection.camera(record)
    away = np.array(pose[:2]) - centre
    foot, depth = float(away @ along), float(away @ out)
    if depth < 3:
        return []
    # Measure the move at the middle of the strip, level with the camera.
    eye = np.array([WIDE * SCALE / 2, (TOP - pose[2]) * SCALE])
    seen = photo_match.features(strip(record, photo, centre, along))
    result = []
    for other, source in known:
        points = photo_match.pairs(photo_match.features(strip(other, source, centre, along)), seen)
        found = photo_match.similarity(*points, REACH * SCALE)
        if found and found[0] >= STRONG:
            _, move, grown = found
            right, down = (move[:, :2] @ eye + move[:, 2] - eye) / SCALE
            result.append(correction(guess, (right, -down, grown), foot, depth, side))
    return result


def compared(jobs, guess):
    found = {}
    for key, job in jobs:
        found.setdefault(key, []).extend(match(*job, guess))
    return found


def smoothed(found, order):
    """The correction of every frame that matches a panorama itself, or stands within a few frames of ones that do."""
    rises = [m[2] for matches in found.values() for m in matches]
    usual = np.median(rises) if rises else 0
    result = {}
    for i, key in enumerate(order):
        near = [
            (abs(j - i), m) for j, k in enumerate(order) if abs(j - i) <= WINDOW
            for m in found.get(k, []) if abs(m[2] - usual) < LEVEL
        ]
        if len(near) >= ENOUGH:
            near = sorted(near, key=lambda n: n[0])[:SHARED]
            result[key] = [float(v) for v in np.median([m for _, m in near], axis=0)]
    return result


def matched(records, paths, placed, sources, walls):
    """Flat camera records with a corrected place and height. Frames that match nothing are left out.

    `placed` are records of panoramas in their true place, `walls` the fronts along the road.
    """
    spots = {k: np.array(projection.camera(m)[0][:2]) for k, m in placed.items()}
    centres = [(np.mean([w["a"], w["b"]], axis=0), w) for w in walls]
    result = {}
    for frames in drives({k: m for k, m in records.items() if m["camera_type"] != "spherical"}):
        jobs, travels = [], {}
        for i, f in enumerate(frames):
            travel = heading_of(frames, i)
            if travel is None:
                continue
            travels[f["id"]] = travel
            ahead = np.array(f["at"]) + AHEAD * travel
            for side in (1, -1):
                beside = [
                    (abs((c - ahead) @ travel), n) for n, (c, _) in enumerate(centres)
                    if 3 < side * ((c - ahead) @ np.array([-travel[1], travel[0]])) < 25
                ]
                if not beside or min(beside)[0] > 12:
                    continue
                middle, wall = centres[min(beside)[1]]
                along, out = facing(wall)
                centre = middle + along * ((ahead - middle) @ along)
                near = sorted(
                    (k for k, p in spots.items() if 3 < (p - centre) @ out < 24 and abs((p - centre) @ along) < 14),
                    key=lambda k: abs((spots[k] - centre) @ along),
                )[:3]
                known = [(placed[k], sources[k].with_suffix(".jpg")) for k in near]
                photo = paths[f["id"]].with_suffix(".jpg")
                jobs.append((f["id"], (records[f["id"]], photo, travel, (centre, along, out), side, known)))
        # Pictures match best from nearly the right place, so the drive's usual error starts a second round.
        found = compared(jobs, (0, 0))
        if every := [m[:2] for matches in found.values() for m in matches]:
            found = compared(jobs, tuple(np.median(every, axis=0)))
        for key, (along, across, rise) in smoothed(found, list(travels)).items():
            result[key] = {**moved(records[key], travels[key], along, across), "rise": rise}
    return result
