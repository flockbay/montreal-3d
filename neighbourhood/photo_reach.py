"""Choose which street photos really show a home's front: near it, pointed at it, with no other building between."""

import json
import math
from collections import defaultdict

import numpy as np
import shapely as sh

from neighbourhood import block_projection as projection
from neighbourhood.blind_inputs import DISTRICT, candidates

CELL = 32
# Recorded positions are off by metres, so a sight line may graze this much of a neighbour.
GRAZE = 1.0
SHOWN = 0.6  # share of the front that must be inside the picture
CLEAR = 0.6  # share of the front with an open sight line
STEEP = 2.6  # metres along the street for each metre of distance, for cameras that look down the road


def front(face):
    """Points spread over a wall, as positions and heights."""
    a, b = np.array(face["a"]), np.array(face["b"])
    along = (np.arange(5) + 0.5) / 5
    up = np.array([0.15, 0.5, 0.85]) * face["height"]
    return np.repeat(b + (a - b) * along[:, None], 3, axis=0), np.tile(up, 5)


def shown(face, meta):
    """The share of a front inside the picture. A panorama shows all of it."""
    if meta["camera_type"] == "spherical":
        return 1.0
    xy, z = front(face)
    pose, heading = projection.camera(meta)
    u, v = projection.project(xy, z, pose, heading)
    az, el = (u - 0.5) * 2 * np.pi, (v - 0.5) * np.pi
    rays = np.stack([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)], -1)
    x, _ = projection.lens(rays @ projection.camera_rotation(meta).T, meta)
    return float(np.mean(~np.isnan(x)))


class Buildings:
    """Footprints that can stand between a camera and a home."""

    def __init__(self, buildings):
        shapes = [sh.make_valid(sh.Polygon(b["rings"][0])).buffer(-GRAZE) for b in buildings]
        self.tree = sh.STRtree([s for s in shapes if not s.is_empty])

    def clear(self, face, at):
        """The share of a front that can be seen from a place, over the roofs of nothing."""
        a, b = np.array(face["a"]), np.array(face["b"])
        _, out = facing(face)
        ends = b + (a - b) * ((np.arange(7) + 0.5) / 7)[:, None] + out * 0.3
        lines = [sh.LineString([at[:2], e]) for e in ends]
        blocked = set(self.tree.query(lines, predicate="intersects")[0].tolist())
        return 1 - len(blocked) / len(lines)


def facing(face):
    """Unit directions along a wall, seen left to right from the street, and out of it."""
    a, b = np.array(face["a"]), np.array(face["b"])
    along = (a - b) / math.dist(a, b)
    return along, np.array([-along[1], along[0]])


class Reach:
    """All known camera records, ready to be asked who sees a home."""

    def __init__(self, metas, buildings=None):
        self.metas = {k: m for k, m in metas.items() if projection.solved(m)}
        self.poses = {k: projection.camera(m)[0] for k, m in self.metas.items()}
        self.buildings = Buildings(buildings or json.loads(DISTRICT.read_bytes())["buildings"])
        self.cells = defaultdict(list)
        for k, (x, y, _) in self.poses.items():
            self.cells[int(x // CELL), int(y // CELL)].append(k)

    def near(self, face):
        """Photos taken in front of a home, wherever they point, the squarest first."""
        x, y = np.mean([face["a"], face["b"]], axis=0) // CELL
        near = [k for i in (-1, 0, 1) for j in (-1, 0, 1) for k in self.cells.get((int(x) + i, int(y) + j), ())]
        flat = {k: self.poses[k] for k in near if self.metas[k]["camera_type"] != "spherical"}
        panoramas = {k: self.poses[k] for k in near if k not in flat}
        found = candidates(face, panoramas) + candidates(face, flat, STEEP)
        return sorted(found, key=lambda c: abs(c["x"] / c["z"]) + c["z"] * 0.012)

    def views(self, face):
        """Photos of a home, the squarest first, with the shares of its front they show."""
        found = []
        for c in self.near(face):
            inside = shown(face, self.metas[c["id"]])
            if inside >= SHOWN and (clear := self.buildings.clear(face, self.poses[c["id"]])) >= CLEAR:
                found.append({**c, "shown": inside, "clear": clear})
        return found
