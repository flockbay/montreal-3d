"""Slice the municipal stairwell survey into the viewer's wall frames."""

import math

from neighbourhood import stairwell as s


def assemble(faces):
    m = s.build()
    back = -s.depth()
    # Split at the inner brick returns, well clear of the openings on either side.
    bounds = [0, s.BAYS[0]["right"], s.BAYS[-1]["left"], s.WIDTH]
    base = faces[0]["b"]
    dx, dz = [x - y for x, y in zip(faces[0]["a"], base)]
    width = math.hypot(dx, dz)
    offsets = []
    for f in faces:
        x, z = [(a + b) / 2 - p for a, b, p in zip(f["a"], f["b"], base)]
        offsets.append((z * dx - x * dz) / width)
    return {
        f["address"][:4]: section(m, i, f, bounds[i], bounds[i + 1], offsets[i], back)
        for i, f in enumerate(faces)
    }


def section(m, i, f, start, end, offset, back):
    span = math.dist(f["a"], f["b"])
    scale = span / (end - start)
    # The calibrated brick line is 1.27 m ahead of the first wall. The
    # public municipal shell limits how far a recessed doorway can sit back.
    wing = max(0.12, 1.27 - offset - 0.21)

    def x_at(x):
        return (x - (start + end) / 2) * scale

    def z_at(z):
        return wing + z if z >= 0 else wing - (wing + 0.12) * z / back

    def point(p):
        x, y, z = p
        return [x_at(x), y, z_at(z)]

    boxes = []

    def slab(l, r, lo, hi, rear, front, c):
        l, r = max(l, start), min(r, end)
        if r - l < 1e-5:
            return
        front = z_at(front)
        rear = max(-0.19, z_at(rear))
        if front > rear:
            boxes.append(
                [
                    x_at((l + r) / 2),
                    (hi + lo) / 2,
                    (rear + front) / 2,
                    (r - l) * scale,
                    hi - lo,
                    front - rear,
                    c,
                ]
            )

    colors = {"brick": m["brick"], "render": "#afa08e", "stone": "#948879"}
    for l, r, lo, hi, z, kind in m["volumes"]:
        slab(l, r, lo, hi, -4.65, z, colors[kind])
    for u, y, z, w, h, d, c in m["boxes"]:
        x = s.WIDTH / 2 - u
        slab(x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2, c)
    (path,) = [
        j
        for j, b in enumerate(boxes)
        if math.isclose(b[1], 0) and math.isclose(b[4], 0.05)
    ]
    rods = [
        [point(a), point(b), size, c]
        for a, b, size, c in m["rods"]
        if start <= (a[0] + b[0]) / 2 < end
    ]
    flight = [[point(a), point(b)] for a, b in m["stairwellFlights"][i]["flight"]]
    high = max(hi for l, r, _, hi, *_ in m["volumes"] if l < end and r > start)
    return {
        "name": f["address"],
        "roof": f["roof"],
        "a": f["a"],
        "b": f["b"],
        "height": high,
        "wall": [],
        "brick": m["brick"],
        "iron": m["iron"],
        "boxes": boxes,
        "rods": rods,
        "flight": flight,
        "path": path,
    }
