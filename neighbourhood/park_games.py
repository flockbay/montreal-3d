"""Fields, courts and play areas that any neighbourhood park may have."""

import math

import cv2 as cv
import numpy as np
import shapely as sh

from neighbourhood import park_shapes as shapes
from neighbourhood.park_shapes import offset

YELLOW = "yellow"


def tone(photo, polygon):
    """The usual colour inside a shape, whose shadows and lines it leaves out."""
    x0, z0, x1, z1 = polygon.bounds
    step = max(0.4, math.sqrt(polygon.area) / 60)
    xs, zs = np.meshgrid(np.arange(x0, x1, step), np.arange(z0, z1, step))
    points = np.stack([xs.ravel(), zs.ravel()], 1)
    points = points[sh.contains_xy(polygon, *points.T)]
    if len(points) < 4:
        return np.array([110.0, 115, 112])
    rgb = np.stack([photo.sample(photo.rgb[..., k].copy(), points) for k in range(3)], 1)
    level = rgb.sum(1)
    return np.median(rgb[level >= np.median(level)], 0)


def court_paint(photo, polygon):
    """Which of the drawn floors a court has. Bare asphalt is the usual one."""
    r, g, b = tone(photo, polygon)
    if b - r > 24:
        return "blue court"
    if r - g > 9:
        return "red court"
    if g - (r + b) / 2 > 9:
        return "green court"
    return "concrete" if r > 142 else "asphalt"


def loose_floor(photo, polygon):
    """What cushions a playground: wood fibre, sand or a poured rubber mat."""
    r, g, b = tone(photo, polygon)
    if r > 138 and r - b > 14:
        return "sand"
    if b > r + 6 or g - r > 16:
        return "rubber"
    return "chips"


def blobs(photo, polygon, least=0.8):
    """Things that stand out from the floor of a playground: x, z and area."""
    x0, z0, x1, z1 = polygon.bounds
    scale = 0.2
    xs, zs = np.meshgrid(np.arange(x0, x1, scale), np.arange(z0, z1, scale))
    points = np.stack([xs.ravel(), zs.ravel()], 1)
    rgb = np.stack([photo.sample(photo.rgb[..., k].copy(), points) for k in range(3)], 1)
    apart = np.abs(rgb - tone(photo, polygon)).max(1) > 34
    inside = sh.contains_xy(polygon.buffer(-0.8), *points.T)
    # Shadows are dark without any colour of their own.
    lively = (rgb.max(1) - rgb.min(1) > 30) | (rgb.sum(1) > 440)
    hit = (apart & inside & lively).reshape(xs.shape).astype(np.uint8)
    hit = cv.morphologyEx(hit, cv.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    count, _, stats, middle = cv.connectedComponentsWithStats(hit)
    found = [
        (x0 + middle[i][0] * scale, z0 + middle[i][1] * scale, stats[i][cv.CC_STAT_AREA] * scale**2)
        for i in range(1, count)
    ]
    return sorted((b for b in found if b[2] > least), key=lambda b: -b[2])


# Each piece with the clear circle that the safety standard wants around it.
PIECES = [
    ("tower", 4.6),
    ("swings", 3.9),
    ("dome", 3.1),
    ("slide", 2.9),
    ("carousel", 2.4),
    ("seesaw", 2.2),
    ("spring", 1.3),
    ("spring", 1.3),
    ("panel", 1.4),
    ("log", 1.5),
]


def playground(park, polygon, seed):
    """Equips a play area with what fits, beginning where the photograph shows something."""
    rng = np.random.default_rng(seed)
    kind = loose_floor(park.photo, polygon)
    park.surface("concrete", polygon.buffer(0.18, join_style="mitre"))
    park.surface(kind, polygon)
    seen = [b[:2] for b in blobs(park.photo, polygon)]
    x0, z0, x1, z1 = polygon.bounds
    spare = [tuple(p) for p in rng.uniform([x0, z0], [x1, z1], (260, 2))]
    main = frame_angle(polygon)
    taken = []
    small = polygon.area < 150
    order = PIECES[int(rng.integers(1, 3)) :] if small else PIECES
    for name, reach in order:
        for x, z in [*seen, *spare]:
            room = sh.Point(x, z).buffer(reach * 0.62)
            if polygon.contains(room) and all(math.dist((x, z), t[:2]) > (reach + t[2]) * 0.72 for t in taken):
                break
        else:
            continue
        taken.append((x, z, reach))
        angle = main + (rng.integers(4) * math.pi / 2 if name not in ("spring", "log") else rng.uniform(0, 6.28))
        size = {"tower": 2 if polygon.area > 280 else 1, "swings": 6.4 if polygon.area > 220 else 3.6}.get(name, 1)
        park.add(name, x, z, angle, size, int(rng.integers(4)))
    return kind


def frame_angle(polygon):
    ring = np.array(sh.minimum_rotated_rectangle(polygon).exterior.coords)[:3]
    a, b = ring[1] - ring[0], ring[2] - ring[1]
    d = a if np.hypot(*a) > np.hypot(*b) else b
    return math.atan2(-d[1], d[0])


def splash_pad(park, polygon, seed):
    rng = np.random.default_rng(seed)
    park.surface("concrete", polygon.buffer(1.1))
    park.surface("splash", polygon)
    middle = polygon.representative_point()
    reach = math.sqrt(polygon.area / math.pi)
    for i in range(3 if polygon.area > 60 else 1):
        x, z = offset((middle.x, middle.y, 0), (i - 1) * 2.4 if polygon.area > 60 else 0, 0.4 * (-1) ** i)
        if polygon.contains(sh.Point(x, z).buffer(0.8)):
            park.add("arch", x, z, 0.6 + rng.uniform(-0.2, 0.2))
    for i in range(int(min(9, polygon.area / 26))):
        a = i * 2.39996
        x, z = middle.x + math.cos(a) * reach * 0.72, middle.y + math.sin(a) * reach * 0.72
        if polygon.contains(sh.Point(x, z).buffer(0.5)):
            park.add("jet" if i % 3 == 0 else "geyser", x, z, a)


def boules(park, polygon):
    """Stone dust between low timbers, cut into lanes when the ground is wide enough."""
    (x, z, angle), length, width = frame_of(polygon)
    park.surface("gravel", polygon)
    park.fence("timber", 0.16, polygon.exterior.coords)
    lanes = max(1, round(width / 3.4))
    for i in range(1, lanes):
        v = -width / 2 + i * width / lanes
        park.fence("timber", 0.12, [offset((x, z, angle), u, v) for u in (-length / 2, length / 2)])
    for side in (-1, 1):
        park.add("seat", *offset((x, z, angle), side * length * 0.22, width / 2 + 1.2), angle + math.pi)


def frame_of(polygon):
    from neighbourhood.parks import frame

    return frame(polygon)


def table_tennis(park, polygon):
    x, z = polygon.centroid.coords[0]
    if polygon.area > 40:
        (x, z, angle), length, _ = frame_of(polygon)
        for u in (-length / 4, length / 4):
            park.add("pingpong", *offset((x, z, angle), u, 0), angle)
        return
    park.add("pingpong", x, z, frame_angle(polygon))


def skate_spot(park, polygon):
    site, length, width = frame_of(polygon)
    park.surface("concrete", polygon)
    w = min(4, width * 0.7)
    park.add("quarter", *offset(site, -length / 2 + 1.1, 0), site[2] + math.pi / 2, w, 2.2, 1)
    park.add("quarter", *offset(site, length / 2 - 1.1, 0), site[2] - math.pi / 2, w, 2.2, 0.8)
    park.add("box", *offset(site, 0, width * 0.12), site[2], min(3.4, length * 0.3), 0.7, 0.38)


def community_garden(park, polygon, seed):
    """Rows of planted beds between narrow paths, inside a fence."""
    rng = np.random.default_rng(seed)
    angle = frame_angle(polygon)
    park.surface("gravel", polygon)
    park.fence("mesh", 1.5, polygon.exterior.coords)
    inner = polygon.buffer(-1.3)
    x, z = polygon.centroid.coords[0]
    reach = int(math.sqrt(polygon.area)) + 12
    for i in range(-reach // 4, reach // 4 + 1):
        for j in range(-reach // 2, reach // 2 + 1):
            site = offset((x, z, angle), i * 4.1, j * 2.1 + (0.9 if j % 8 > 3 else 0))
            bed = shapes.box(-1.6, -0.62, 1.6, 0.62)
            corners = [offset((*site, angle), *c) for c in bed]
            if inner.contains(sh.Polygon(corners)):
                park.add("plot", *site, angle, 3.2, 1.24, int(rng.integers(5)))


def schoolyard(park, polygon, seed):
    """Asphalt with the games that schools paint on it."""
    rng = np.random.default_rng(seed)
    park.surface("asphalt", polygon)
    angle = frame_angle(polygon)
    x0, z0, x1, z1 = polygon.bounds
    taken = []
    games = [
        (shapes.snail(), 3, YELLOW),
        (shapes.four_square(), 4, "white"),
        (shapes.hopscotch(), 2.6, YELLOW),
        (shapes.four_square(), 4, "blue"),
        (shapes.hopscotch(), 2.6, "white"),
    ]
    for lines, reach, color in games:
        for x, z in rng.uniform([x0, z0], [x1, z1], (120, 2)):
            if polygon.contains(sh.Point(x, z).buffer(reach + 1)) and all(
                math.dist((x, z), t[:2]) > reach + t[2] + 1 for t in taken
            ):
                park.paint((x, z, angle), lines, 0.07, color)
                taken.append((x, z, reach))
                break
