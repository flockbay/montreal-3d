"""Draw a park's fields, courts, pools and stands from open data.

Outlines come from OpenStreetMap and the city's list of outdoor facilities. The
aerial photograph then settles where the painted lines and the clay really are,
and the laser survey gives the stadium its stands.
"""

import gzip
import json
import math
from pathlib import Path

import cv2 as cv
import numpy as np
import rasterio
import shapely as sh
from pyproj import Transformer
from rasterio.windows import from_bounds
from scipy.optimize import minimize
from shapely.affinity import affine_transform, rotate

from neighbourhood import park_shapes as shapes
from neighbourhood.district import E, N, ROOT, layer
from neighbourhood.park_shapes import offset

WORK = ROOT / "runs/parks"
OUT = ROOT / "street/public/district/parks.bin"
TRACED = Path(__file__).with_name("park_traced.json")
PIXEL = 0.2
CELL = 8


class Aerial:
    """The 2018 provincial photograph, sampled in district metres."""

    def __init__(self, bounds):
        x0, z0, x1, z1 = bounds
        with rasterio.open(ROOT / "runs/district/elevation/aerial.tif") as src:
            image = src.read(
                window=from_bounds(E + x0, N - z1, E + x1, N - z0, src.transform)
            )
        size = round((x1 - x0) / PIXEL), round((z1 - z0) / PIXEL)
        self.rgb = cv.resize(
            image.transpose(1, 2, 0), size, interpolation=cv.INTER_CUBIC
        ).astype("f")
        self.origin = np.array([x0, z0])
        grey = self.rgb @ np.array([0.3, 0.6, 0.1], "f")
        ridge = np.clip(grey - cv.blur(grey, (13, 13)), 0, 30)
        self.white = cv.GaussianBlur(ridge, (0, 0), 1.2)

    def sample(self, layer, points):
        p = ((np.asarray(points) - self.origin) / PIXEL).astype("f")
        return cv.remap(layer, p[:, 0], p[:, 1], cv.INTER_LINEAR)[:, 0]

    def mask(self, polygon, test):
        """Cleaned outlines of the pixels in `polygon` that pass `test`."""
        x0, z0, x1, z1 = polygon.bounds
        i0, j0 = (
            np.maximum(0, ((np.array([x0, z0]) - self.origin) / PIXEL).astype(int))
        )
        i1, j1 = ((np.array([x1, z1]) - self.origin) / PIXEL).astype(int) + 1
        part = cv.GaussianBlur(self.rgb[j0:j1, i0:i1], (0, 0), 2)
        ys, xs = np.mgrid[j0 : j0 + part.shape[0], i0 : i0 + part.shape[1]] * PIXEL
        xs, ys = xs + self.origin[0], ys + self.origin[1]
        hit = (test(part) & sh.contains_xy(polygon, xs, ys)).astype(np.uint8)
        hit = cv.morphologyEx(hit, cv.MORPH_OPEN, np.ones((7, 7), np.uint8))
        hit = cv.morphologyEx(hit, cv.MORPH_CLOSE, np.ones((15, 15), np.uint8))
        rings, _ = cv.findContours(hit, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_NONE)
        found = [
            sh.Polygon(r[:, 0] * PIXEL + [xs[0, 0], ys[0, 0]])
            for r in rings
            if len(r) > 30
        ]
        return hit.astype(bool), xs, ys, sorted(found, key=lambda g: -g.area)


def clay(image):
    return image[..., 0] - image[..., 1] > 12


def sand(image):
    return (image[..., 0] - image[..., 1] > -2) & (image[..., 0] > 135)


def dense(lines, step=0.4):
    """Points every `step` metres along the given lines."""
    out = []
    for line in lines:
        for (a, b), (c, d) in zip(line, line[1:]):
            n = max(1, round(math.hypot(c - a, d - b) / step))
            t = (np.arange(n) + 0.5)[:, None] / n
            out.append(np.array([a, b]) * (1 - t) + np.array([c, d]) * t)
    return np.concatenate(out)


def place(site, points):
    p = np.asarray(points, float)
    return np.stack(offset(site, p[:, 0], p[:, 1]), 1)


def frame(polygon):
    """Centre, direction, length and width of the smallest box around a shape."""
    ring = np.array(sh.minimum_rotated_rectangle(polygon).exterior.coords)[:4]
    edges = np.roll(ring, -1, 0) - ring
    size = np.hypot(*edges.T)
    i = int(np.argmax(size[:2]))
    x, z = ring.mean(0)
    return (x, z, math.atan2(-edges[i][1], edges[i][0])), size[i], size[1 - i]


def fit(photo, polygon, template, fixed=None, inset=2.5):
    """Slide a sport's lines over the white paint in the photograph.

    Returns the site, its size and how much whiter the lines are than the ground
    beside them, which is near zero where no paint can be seen.
    """
    (x, z, angle), length, width = frame(polygon)
    size = fixed or (length - inset, width - inset)

    def score(p):
        size_now = fixed or (size[0] + p[3], size[1] + p[4])
        lines = template(*size_now)
        site = x + p[0], z + p[1], angle + p[2] / 50
        return float(photo.sample(photo.white, place(site, dense(lines))).mean())

    best = None
    steps = np.arange(-3, 3.1, 1.0)
    start = max(
        ((dx, dz) for dx in steps for dz in steps),
        key=lambda d: score([*d, 0, 0, 0]),
    )
    sizes = [(0, 0)] if fixed else [(a, b) for a in (-6, -3, 0) for b in (-6, -3, 0)]
    for a, b in sizes:
        for origin in ((0, 0), start):
            first = np.array([*origin, 0, a, b], float)
            simplex = np.vstack([first, first + np.diag([1.5, 1.5, 1.5, 3, 3])])
            found = minimize(
                lambda p: -score(p),
                first,
                method="Nelder-Mead",
                options={"initial_simplex": simplex, "maxiter": 260, "xatol": 0.02},
            )
            if best is None or found.fun < best.fun:
                best = found
    p = best.x
    site = x + p[0], z + p[1], angle + p[2] / 50
    size = fixed or (size[0] + p[3], size[1] + p[4])
    beside = np.mean([score(p + [d, e, 0, 0, 0]) for d, e in [(2, 1), (-2, -1)]])
    return site, size, -best.fun - beside


def corner(polygon, near):
    """Home plate's corner of a fenced diamond: the one by the city's backstop."""
    ring = np.array(polygon.simplify(1.5).exterior.coords)[:-1]
    best = None
    for i, p in enumerate(ring):
        a, b = ring[i - 1] - p, ring[(i + 1) % len(ring)] - p
        la, lb = np.hypot(*a), np.hypot(*b)
        turn = math.degrees(math.acos(np.clip(a @ b / la / lb, -1, 1)))
        miss = min((math.dist(p, q) for q in near), default=0)
        if 50 < turn < 130 and min(la, lb) > 12:
            rank = miss + abs(turn - 90) / 5
            if best is None or rank < best[0]:
                best = rank, p, a / la, b / lb
    return best


def fenced_diamond(photo, polygon, backstops):
    """Home plate, foul lines and clay inside a fenced baseball field."""
    _, p, a, b = corner(polygon, backstops)
    middle = (a + b) / np.hypot(*(a + b))
    turn = math.atan2(-middle[1], middle[0])
    reach = polygon.exterior.distance(sh.Point(p)) + polygon.length / 5

    def lines(d, sway, twist):
        site = *(p + middle * d + np.array([-middle[1], middle[0]]) * sway), turn + twist
        return site, place(site, dense(shapes.diamond(reach, 20)[0]))

    best = max(
        (
            (photo.sample(photo.white, lines(d, s, t)[1]).mean(), d, s, t)
            for d in np.arange(5, 17, 0.5)
            for s in np.arange(-4, 4.1, 0.5)
            for t in np.radians(np.arange(-6, 6.1, 1))
        )
    )
    site, _ = lines(*best[1:])
    hit, xs, ys, _ = photo.mask(polygon, clay)
    inside = sh.contains_xy(polygon, xs, ys)
    far = sh.distance(polygon.exterior, sh.points(xs, ys))

    def infield(d, r, track):
        cx, cz = offset(site, d, 0)
        return inside & ((np.hypot(xs - cx, ys - cz) < r) | (far < track))

    def overlap(p):
        guess = infield(*p)
        return (guess & hit).sum() / max(1, (guess | hit).sum())

    d, r, track = max(
        (
            (d, r, w)
            for d in range(0, 26, 3)
            for r in range(14, 34, 2)
            for w in (0.5, 2, 3, 4, 5, 6)
        ),
        key=overlap,
    )
    ground = sh.union_all(
        [
            polygon.intersection(sh.Point(offset(site, d, 0)).buffer(r, 32)),
            polygon.difference(polygon.buffer(-track)) if track > 1 else sh.Polygon(),
        ]
    )
    second = d + r
    base = 27.43 if second > 46 else 21.3 if second > 34 else 18.29
    return site, base, ground, overlap((d, r, track))


def smooth(polygon, reach=2.2):
    return polygon.buffer(reach).buffer(-2 * reach).buffer(reach).simplify(0.12)


class Park:
    def __init__(self, photo):
        self.photo = photo
        self.surfaces = []
        self.lines = []
        self.fences = []
        self.items = {}
        self.report = []

    def surface(self, kind, polygon):
        """Later surfaces lie on earlier ones, so each piece of ground is drawn once."""
        self.surfaces = [
            (k, g.difference(polygon.buffer(0.01))) for k, g in self.surfaces
        ]
        self.surfaces.append((kind, polygon))

    def paint(self, site, lines, width=0.1, color="white"):
        for line in lines:
            self.lines.append((color, width, place(site, line)))

    def add(self, kind, *values):
        self.items.setdefault(kind, []).append([round(float(v), 3) for v in values])

    def fence(self, kind, height, points):
        self.fences.append((kind, height, np.asarray(points, float)))


def local_elements(source, bounds):
    """OpenStreetMap features inside `bounds`, in district metres."""
    to_metres = Transformer.from_crs(4326, 2950, always_xy=True)
    x0, z0, x1, z1 = bounds
    seen = set()
    for e in json.loads(source.read_text())["elements"]:
        key = e["type"], e["id"]
        points = e.get("geometry") or ([e] if "lon" in e else [])
        if key in seen or not points or "tags" not in e:
            continue
        seen.add(key)
        east, north = to_metres.transform(
            [p["lon"] for p in points], [p["lat"] for p in points]
        )
        p = np.stack([np.array(east) - E, N - np.array(north)], 1)
        x, z = p.mean(0)
        if x0 < x < x1 and z0 < z < z1:
            yield e["tags"], p


def triangles(polygon):
    """Split a surface along the terrain's own triangles, so it lies flat on them."""
    x0, z0, x1, z1 = polygon.bounds
    out = []
    sh.prepare(polygon)
    for i in range(math.floor(x0 / CELL), math.ceil(x1 / CELL)):
        for j in range(math.floor(z0 / CELL), math.ceil(z1 / CELL)):
            a, b, c, d = (
                (i * CELL, j * CELL),
                ((i + 1) * CELL, j * CELL),
                (i * CELL, (j + 1) * CELL),
                ((i + 1) * CELL, (j + 1) * CELL),
            )
            for tile in ([a, c, b], [b, c, d]):
                tile = sh.Polygon(tile)
                if not polygon.intersects(tile):
                    continue
                for part in sh.get_parts(polygon.intersection(tile)):
                    if part.geom_type != "Polygon" or part.area < 0.01:
                        continue
                    for t in sh.get_parts(sh.constrained_delaunay_triangles(part)):
                        ring = np.array(sh.orient_polygons(t).exterior.coords)[:3]
                        out.extend(np.round(ring * 100).astype(int).ravel().tolist())
    return out
