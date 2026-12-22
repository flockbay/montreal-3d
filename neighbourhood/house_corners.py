"""Find the wall that a corner building shows to the side street."""

import math

import numpy as np
import shapely as sh

from neighbourhood.blind_planes import frame

TOUCH = 0.8
REACH = 16
SHORTEST = 4
DEEPEST = 32
TURN = math.cos(math.radians(35))


class District:
    """Roof outlines and roads, ready to ask what lies in front of a wall."""

    def __init__(self, data):
        self.outlines = {b["id"]: sh.Polygon(b["rings"][0], b["rings"][1:]) for b in data["buildings"]}
        self.ids = list(self.outlines)
        self.tree = sh.STRtree([self.outlines[k] for k in self.ids])
        self.roads = sh.STRtree([sh.Polygon(p[0], p[1:]) for p in data["road"]])

    def open_to_road(self, roof, middle, outward):
        """Whether a road runs in front of a wall with no other building in between."""
        ray = sh.LineString([middle + outward * 0.1, middle + outward * REACH])
        roads = [self.roads.geometries[i].intersection(ray) for i in self.roads.query(ray, "intersects")]
        if not roads:
            return False
        reach = min(r.distance(sh.Point(middle)) for r in roads)
        ray = sh.LineString([middle + outward * 0.1, middle + outward * reach])
        return all(self.ids[i] == roof for i in self.tree.query(ray, "intersects"))


def side_walls(row, district):
    """The left and right side walls of one front that face a street, as mapped wall rows.

    `cut` is the short slanted wall between the two streets, or None at a square corner.
    """
    _, basis = frame(row)
    along, street = basis[:, 0], basis[:, 1]
    ring = np.array(sh.orient_polygons(district.outlines[row["roof"]]).exterior.coords)[:-1]
    # Seen from above with y to the south, this order keeps the inside on one fixed hand.
    result = {}
    for name, corner, way in (("left", row["b"], -1), ("right", row["a"], 1)):
        near = np.linalg.norm(ring - corner, axis=1)
        start = int(near.argmin())
        if near[start] > TOUCH:
            continue
        for step in (1, -1):
            walls = [(ring[(start + step * i) % len(ring)], ring[(start + step * (i + 1)) % len(ring)]) for i in range(len(ring) - 1)]
            found = follow(walls, along * way, -street)
            if not found:
                continue
            cut, first, last = found
            outward = along * way
            back = (last - first) / np.linalg.norm(last - first)
            outward = outward - back * (outward @ back)
            outward /= np.linalg.norm(outward)
            if not district.open_to_road(row["roof"], (first + last) / 2, outward):
                continue
            # A wall row runs from `b` on the viewer's left to `a` on their right.
            a, b = (last, first) if way > 0 else (first, last)
            result[name] = {
                "a": a.tolist(), "b": b.tolist(), "width": float(math.dist(a, b)), "side": name,
                "cut": cut and [p.tolist() for p in cut],
            }
            break
    return result


def follow(walls, outward, back):
    """Walk from the corner along the side: an optional slanted cut, then walls running back."""
    cut = None
    p, q = walls[0]
    run = np.linalg.norm(q - p)
    heading = (q - p) / max(run, 1e-6)
    if run < 5 and 0.35 < heading @ back < 0.94 and heading @ outward > 0.3:
        cut, walls = (p, q), walls[1:]
    first = last = walls[0][0]
    for p, q in walls:
        run = np.linalg.norm(q - p)
        if run < 0.01:
            continue
        if (q - p) @ back < TURN * run and run > 0.6:
            break
        last = q
        if (last - first) @ back > DEEPEST:
            last = first + (last - first) * DEEPEST / ((last - first) @ back)
            break
    length = np.linalg.norm(last - first)
    if length < SHORTEST or (last - first) @ back < TURN * length:
        return None
    return cut, first, last
