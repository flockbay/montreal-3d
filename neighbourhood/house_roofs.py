"""Pitched roofs over a footprint, and pointed roofs over a projecting bay, as flat faces.

Points are [across, up, out] in metres in the frame of the front wall: `out` is negative inside.
"""

import math

import shapely as sh

KINDS = ("flat", "hip", "gable_to_street", "gable_to_sides")
FASCIA = 0.16


def planes(kind, box, rise, peak=None):
    """Roof planes over a rectangle as (a, b, c): height = a * across + b * out + c."""
    x0, z0, x1, z1 = box
    middle = min(max((x0 + x1) / 2 if peak is None else peak, x0 + 0.5), x1 - 0.5)
    if kind == "gable_to_street":
        return [(rise / (middle - x0), 0, -rise * x0 / (middle - x0)), (-rise / (x1 - middle), 0, rise * x1 / (x1 - middle))]
    half = (z1 - z0) / 2
    if kind == "gable_to_sides":
        return [(0, rise / half, -rise * z0 / half), (0, -rise / half, rise * z1 / half)]
    slope = rise / min(half, (x1 - x0) / 2)
    return [(slope, 0, -slope * x0), (-slope, 0, slope * x1), (0, slope, -slope * z0), (0, -slope, slope * z1)]


def level(sides, x, z):
    return min(a * x + b * z + c for a, b, c in sides)


def region(sides, i, area):
    """The part of an area where plane i is the lowest, which is where it forms the roof."""
    big = 200
    for j, other in enumerate(sides):
        if j == i:
            continue
        a, b, c = (p - q for p, q in zip(other, sides[i]))
        size = math.hypot(a, b)
        if size < 1e-9:
            continue
        nx, nz, d = a / size, b / size, c / size
        px, pz = -nx * d, -nz * d
        half = sh.Polygon(
            [
                (px - nz * big, pz + nx * big),
                (px + nz * big, pz - nx * big),
                (px + nz * big + nx * big, pz - nx * big + nz * big),
                (px - nz * big + nx * big, pz + nx * big + nz * big),
            ]
        )
        area = area.intersection(half)
    return [p for p in sh.get_parts(area) if p.geom_type == "Polygon" and p.area > 1e-3]


def pitched(footprint, roof, eave):
    """Faces of a pitched roof as [colour, points], with gable walls and a fascia at the eaves."""
    if roof["kind"] not in KINDS[1:] or roof["rise"] <= 0:
        raise ValueError("Invalid roof")
    # Notches in the footprint are closed so that the slopes meet over the whole house.
    solid = sh.Polygon(footprint.exterior).simplify(0.05)
    sides = planes(roof["kind"], solid.bounds, roof["rise"], roof.get("peak"))
    # The roof hangs over its eaves in the same planes, so its edge drops a little below them.
    covered = solid.buffer(roof["overhang"], join_style="mitre")
    faces = []

    def height(x, z):
        return round(eave + level(sides, x, z), 3)

    for i in range(len(sides)):
        for part in region(sides, i, covered):
            faces.append([roof["color"], [[round(x, 3), height(x, z), round(z, 3)] for x, z in part.exterior.coords[:-1]]])
    for ring, color, drop in ((covered, roof["trim"], FASCIA), (solid, roof["wall"], None)):
        points = list(ring.exterior.coords)
        for a, b in zip(points, points[1:]):
            line = sh.LineString([a, b])
            cuts = [0, line.length]
            # Break the edge where it passes from one plane to the next.
            for i in range(len(sides)):
                for part in region(sides, i, covered.buffer(1)):
                    shared = line.intersection(part)
                    if shared.geom_type == "LineString" and shared.length:
                        cuts += [line.project(sh.Point(p)) for p in shared.coords]
            cuts = sorted({round(c, 4) for c in cuts})
            for s, e in zip(cuts, cuts[1:]):
                if e - s < 0.01:
                    continue
                p, q = (line.interpolate(v).coords[0] for v in (s, e))
                tops = [height(*p) - 0.01, height(*q) - 0.01]
                bottoms = [t - drop for t in tops] if drop else [eave - 0.2] * 2
                if not drop and max(tops) < eave + 0.02:
                    continue
                front = not drop and max(p[1], q[1]) > solid.bounds[3] - 0.05 and roof["kind"] == "gable_to_street"
                if front:
                    # The front wall itself carries this gable.
                    continue
                faces.append(
                    [
                        color,
                        [
                            [round(p[0], 3), bottoms[0], round(p[1], 3)],
                            [round(q[0], 3), bottoms[1], round(q[1], 3)],
                            [round(q[0], 3), tops[1], round(q[1], 3)],
                            [round(p[0], 3), tops[0], round(p[1], 3)],
                        ],
                    ]
                )
    return faces


def cover(d, footprint=None, depth=11):
    """Put the pitched roof of one drawing over its footprint, given in map coordinates."""
    roof = d.pop("pitched", None)
    if not roof:
        return
    a, b = d["a"], d["b"]
    width = math.dist(a, b)
    ux, uz = (a[0] - b[0]) / width, (a[1] - b[1]) / width
    cx, cz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    if footprint is None:
        area = sh.box(-width / 2, -depth, width / 2, 0)
    else:
        # The front plane of a drawing stands 21 cm ahead of the mapped wall.
        area = sh.Polygon(
            [((x - cx) * ux + (z - cz) * uz, -(x - cx) * uz + (z - cz) * ux - 0.21) for x, z in footprint.exterior.coords]
        )
        reach = area.bounds[3]
        area = sh.union_all([area, sh.box(-width / 2, reach - 0.5, width / 2, 0)])
        # A share of a roof may lie beside the wall it was given to.
        area = max(sh.get_parts(area), key=lambda part: part.area)
    d["sheets"] = d.get("sheets", []) + pitched(area, roof, d["height"])


def pointed(ring, top, rise, color, overhang=0.2):
    """A spire over a bay: one triangle from each edge of its outline to a shared tip."""
    area = sh.Polygon(ring).buffer(overhang, join_style="mitre")
    tip = area.centroid
    points = [[round(x, 3), top, round(z, 3)] for x, z in area.exterior.coords[:-1]]
    peak = [round(tip.x, 3), round(top + rise, 3), round(tip.y, 3)]
    return [[color, [a, b, peak]] for a, b in zip(points, points[1:] + points[:1])] + [[color, points]]


def eaves(gable):
    """Where the left and the right slope end."""
    return gable.get("eaves", (gable["eave"], gable["eave"]))


def profile(gable, x):
    """Height of the front wall under a gable at one place, in plan centimetres from the top."""
    l, r, peak, top = (gable[k] for k in ("left", "right", "peak", "top"))
    share = (x - l) / (peak - l) if x < peak else (r - x) / (r - peak)
    foot = eaves(gable)[x >= peak]
    return foot - (foot - top) * max(0, min(1, share))


def under_gable(rect, gable, step=11):
    """Cut a wall rectangle into strips that stay under the slopes of a gable."""
    x0, y0, x1, y1 = rect
    if y0 >= gable["eave"]:
        return [rect]
    result = [(x0, gable["eave"], x1, y1)] if y1 > gable["eave"] else []
    bottom = min(y1, gable["eave"])
    count = max(1, math.ceil((x1 - x0) / step))
    for i in range(count):
        a, b = (x0 + (x1 - x0) * k / count for k in (i, i + 1))
        top = max(y0, profile(gable, (a + b) / 2))
        if bottom - top > 0.5:
            result.append((a, top, b, bottom))
    return result
