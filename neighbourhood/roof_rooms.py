"""Tell a room built on top of a roof from a taller home, a neighbour's level or noise.

The laser survey has one height per metre. A real room stands on a lower roof that shows around it,
covers a small part of its own home, and has edges in the provincial photograph.
"""

import math

import cv2 as cv
import numpy as np
import shapely as sh

RISE = (1.9, 5.5)
# The least a roof falls from a room to the terrace around it.
STEP = 1.6
# Metres kept free before a street front, and inside every other wall.
FRONT, SIDE = 2.4, 0.7
PIXEL = 0.2
# Square metres of the largest room on a home. Beyond that it is a storey.
HOME_ROOM = 90


def corners(room):
    x, z, w, d, turn = room[:5]
    c, s = math.cos(turn), math.sin(turn)
    return np.array([[x + u * w / 2 * c - v * d / 2 * s, z + u * w / 2 * s + v * d / 2 * c] for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))])


def candidates(core, h, xs, zs):
    """Flat raised patches: middle, sides, turn and level of each."""
    level = np.nanmedian(h[core])
    up = (core & (h > level + 1.7) & (h < level + 14)).astype(np.uint8)
    up = cv.morphologyEx(up, cv.MORPH_OPEN, np.ones((2, 2), np.uint8))
    n, label, _, _ = cv.connectedComponentsWithStats(up, connectivity=4)
    for i in range(1, n):
        part = label == i
        top = float(np.median(h[part]))
        rough = float(np.median(abs(h[part] - top)))
        # Tree crowns are rough, walls of a room are not.
        if part.sum() < 6 or rough > 0.45:
            continue
        ys, cs = np.nonzero(part)
        (cx, cz), (w, d), turn = cv.minAreaRect(np.column_stack([cs, ys]).astype("f"))
        w, d = w + 1, d + 1
        if part.sum() < 0.62 * w * d or min(w, d) < 1.8:
            continue
        yield [xs[0] + cx, zs[0] + cz, w, d, math.radians(turn), top]


def terrace(room, footprint, height):
    """The roof around a room, and on how many of its four sides the survey shows it lower."""
    x, z, w, d, turn, top = room
    c, s = math.cos(turn), math.sin(turn)
    sides, around = 0, []
    for u, v, reach, wide in ((1, 0, w, d), (-1, 0, w, d), (0, 1, d, w), (0, -1, d, w)):
        seen = []
        for t in np.linspace(-0.35, 0.35, 5) * wide:
            for off in (1.6, 2.4):
                a, b = u * (reach / 2 + off) + abs(v) * t, v * (reach / 2 + off) + abs(u) * t
                p = x + a * c - b * s, z + a * s + b * c
                if footprint.contains(sh.Point(p)):
                    seen.append(height(*p))
        seen = [h for h in seen if np.isfinite(h)]
        if len(seen) >= 4:
            low = float(np.median(seen))
            if top - low > STEP:
                sides += 1
                around.append(low)
    return (float(np.median(around)) if around else None), sides


def outlined(room, grey, corner, move):
    """How much sharper the photograph is along the walls of a room than beside them, on its best sides."""
    gx, gz = cv.Sobel(grey, cv.CV_32F, 1, 0, scale=1 / 8), cv.Sobel(grey, cv.CV_32F, 0, 1, scale=1 / 8)
    best = 0.0
    ring = corners(room)
    for dx in np.arange(-1.2, 1.21, 0.4):
        for dz in np.arange(-1.2, 1.21, 0.4):
            sides = []
            for a, b in zip(ring, np.roll(ring, -1, 0)):
                along = (b - a) / max(1e-6, np.hypot(*(b - a)))
                n = np.array([along[1], -along[0]])
                p = a + np.linspace(0.1, 0.9, 16)[:, None] * (b - a)
                strength = []
                for off in (0, -0.8, 0.8):
                    q = np.rint((p + n * off + move + (dx, dz) - corner) / PIXEL).astype(int)
                    q[:, 0] = np.clip(q[:, 0], 0, grey.shape[1] - 1)
                    q[:, 1] = np.clip(q[:, 1], 0, grey.shape[0] - 1)
                    strength.append(np.median(abs(gx[q[:, 1], q[:, 0]] * n[0] + gz[q[:, 1], q[:, 0]] * n[1])))
                sides.append(strength[0] - max(strength[1:]))
            best = max(best, float(np.sort(sides)[1]))
    return best


def fitted(room, footprint, fronts):
    """The room moved in from the walls of its building, or None when nothing useful is left."""
    x, z, w, d, turn = room[:5]
    free = footprint.buffer(-SIDE)
    for a, b in fronts:
        free = free.difference(sh.LineString([a, b]).buffer(FRONT, cap_style="flat"))
    for _ in range(40):
        ring = corners([x, z, w, d, turn])
        outside = sh.Polygon(ring).difference(free)
        if outside.area < 0.02:
            return [x, z, w, d, turn]
        # Pull in the side that sticks out most.
        c, s = math.cos(turn), math.sin(turn)
        p = np.array(outside.centroid.coords[0]) - (x, z)
        u, v = p @ (c, s), p @ (-s, c)
        if abs(u) / w > abs(v) / d:
            w, x, z = w - 0.3, x - np.sign(u) * 0.15 * c, z - np.sign(u) * 0.15 * s
        else:
            d, x, z = d - 0.3, x + np.sign(v) * 0.15 * s, z - np.sign(v) * 0.15 * c
        if min(w, d) < 1.8:
            return None
    return None


def judge(room, footprint, homes, fronts, height, sharp, residential=True):
    """The room as it should be built, or the reason why it is not one."""
    area = room[2] * room[3]
    if area > 0.35 * footprint.area or (residential and area > HOME_ROOM):
        return None, "a level of the building"
    shape = sh.Polygon(corners(room))
    own = max(homes, key=lambda g: g.intersection(shape).area)
    if len(homes) > 1 and (area > 0.45 * own.area or shape.intersection(own).area < 0.8 * area):
        return None, "a taller home"
    low, sides = terrace(room, footprint, height)
    if low is None or sides < 3:
        return None, "no lower roof around it"
    if not RISE[0] <= room[5] - low <= RISE[1]:
        return None, "not the height of a room"
    if sharp(room) < 1.0:
        return None, "nothing in the photograph"
    kept = fitted(room, footprint, fronts)
    if kept is None or kept[2] * kept[3] < 0.5 * area:
        return None, "too close to a wall"
    return [*kept, room[5] - low, low], None
