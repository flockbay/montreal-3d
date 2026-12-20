"""Build private photo-guided candidates for the ten matched municipal views.

Each layout gives floor elevations in metres, then rows of centre fractions
followed by width and (for windows) height in metres. Deck is centre fraction,
width, depth. Colours are brick, window trim, door and iron.
"""

import math
from functools import partial
from pathlib import Path

from neighbourhood.block_visual import rails, read

plans = read(Path(__file__).with_name("block_layouts.json"))


def count(panels):
    row = [p for p in panels if 4 < p["y"] < 7]
    doors = [p["u"] for p in row if p["kind"] == "door"]
    left = (
        sum(p["kind"] == "window" and p["u"] > max(doors) for p in row)
        if doors
        else None
    )
    return ("?" if left is None else str(left), str(len(doors)))


def compare(photo, render, ref, mesh):
    if "?" in (ref, mesh):
        return "skip"
    if ref != mesh:
        return "hit" if (photo, render) == (ref, mesh) else "miss"
    if "unclear" in (photo, render):
        return "unclear"
    return "false alarm" if photo != render else "match"


def railing(box, x, b, d, w, across=True, iron=None):
    for y in (0.12, 0.99):
        box(x, b + y, d, w if across else 0.045, 0.047, 0.045 if across else w, iron)
    n = max(1, round(w / 0.136))
    for i in range(n + 1):
        a = w * (i / n - 0.5)
        box(
            x + (a if across else 0),
            b + 0.54,
            d + (0 if across else a),
            0.023,
            0.91,
            0.023,
            iron,
        )


def add_platform(model, width, plan):
    def box(x, y, z, w, h, d, color, slope=0):
        model["boxes"].append([width / 2 - x, y, z, w, h, d, color, slope])

    iron = plan["porch"].get("iron", model.get("iron") or "#303134")
    model["porch"] = ground_platform(
        width, plan, box, partial(railing, box, iron=iron), iron
    )


def ground_platform(width, plan, box, rail, iron):
    """The front railing stops at the stair opening, independent of the slab edges."""
    spec = plan["porch"]
    left, right = [x * width for x in spec["bounds"]]
    depth = spec["depth"]
    rise = plan["floors"][0]
    center = spec["entry"] * width
    opening = spec["opening"]
    start, end = center - opening / 2, center + opening / 2
    if not 0 <= left <= start < end <= right <= width:
        raise ValueError("Stairs must meet the platform")
    doors = plan["doors"][0]
    if any(
        x * width - doors[-1] / 2 < left or x * width + doors[-1] / 2 > right
        for x in doors[:-1]
    ):
        raise ValueError("Ground entrance outside platform")
    finish = spec["finish"]
    surface = {
        "brown": "#735744",
        "cream": "#cbb99e",
        "grey": "#958d80",
        "concrete": "#aba59b",
        "dark": "#594c43",
        "white": "#ded8c9",
    }[finish]
    span = right - left
    mid = (left + right) / 2
    box(mid, rise - 0.072, depth / 2, span, 0.144, depth, surface)
    box(mid, rise - 0.154, depth - 0.051, span, 0.054, 0.086, iron)
    grade = spec.get("grade", 0)
    if spec.get("skirt"):
        height = rise - grade - 0.16
        rows = round(height / 0.13)
        cols = round(span / 0.13)
        for j in range(rows):
            box(
                mid,
                grade + (j + 0.5) * height / rows,
                depth - 0.045,
                span,
                0.04,
                0.027,
                spec["skirt"],
            )
        for j in range(cols):
            box(
                left + (j + 0.5) * span / cols,
                grade + height / 2,
                depth - 0.055,
                0.04,
                height,
                0.027,
                spec["skirt"],
            )
    guards = []
    for a, b in [(left, start), (end, right)]:
        if b - a > 0.09 and spec.get("guards", True):
            rail((a + b) / 2, rise, depth, b - a, iron=iron)
            guards.append([a, b])
    for x in (left + 0.027, right - 0.027) if spec.get("guards", True) else ():
        rail(x, rise, depth / 2, depth, False, iron=iron)
        box(
            x,
            (rise + grade + 0.99) / 2,
            depth - 0.035,
            0.057,
            rise - grade + 0.99,
            0.059,
            iron,
        )

    n = spec.get("steps", max(2, round(rise / 0.175)))
    drop = (rise - grade) / n
    tread = spec.get("tread", 0.278)
    if n < 2 or drop <= 0:
        raise ValueError("Invalid entrance rise")
    run = (n - 1) * tread
    slope = -math.atan2(drop, tread)
    length = math.hypot(run, rise - grade - drop)
    for j in range(1, n):
        z = depth + tread * (j - 0.5)
        top = rise - j * drop
        h = top - grade if finish == "concrete" else 0.067
        box(center, top - h / 2, z, opening, h, tread + 0.012, surface)
        box(center, top - 0.017, z + tread / 2, opening, 0.033, 0.034, surface)
    for x in (start + 0.023, end - 0.023) if spec.get("guards", True) else ():
        for offset, thickness in [(-0.112, 0.142), (0.99, 0.049)]:
            box(
                x,
                (rise + grade + drop) / 2 + offset,
                depth + run / 2,
                0.05,
                thickness,
                length,
                iron,
                slope,
            )
        for j in range(2 * n - 1):
            post = 0.047 if j in (0, 2 * n - 2) else 0.019
            box(
                x,
                rise - 0.5 * j * drop + 0.46,
                depth + 0.5 * j * tread,
                post,
                1.06,
                post,
                iron,
            )
    return {
        "left": left,
        "right": right,
        "span": span,
        "depth": depth,
        "entry": center,
        "opening": opening,
        "height": rise,
        "steps": n,
        "riser": drop,
        "toe": depth + run,
        "grade": grade,
        "guards": guards,
    }


def build(width, plan):
    boxes, panels = [], []
    _, trim, door, iron = ("#" + s for s in plan["palette"])
    style = plan["style"]
    floors, side = plan["floors"], plan["side"]
    stone = "#cfc2a8"
    dark = "#231f20"

    def box(x, y, z, w, h, d, color, slope=0):
        boxes.append([width / 2 - x, y, z, w, h, d, color, slope])

    def grid(x, y, w, h, nx, ny, frame, pane, z=0.132):
        box(x, y, z, w, h, 0.025, pane)
        for i in range(nx + 1):
            box(x + w * (i / nx - 0.5), y, z + 0.022, 0.026, h, 0.024, frame)
        for i in range(ny + 1):
            box(x, y + h * (i / ny - 0.5), z + 0.022, w, 0.025, 0.024, frame)

    def aperture(kind, x, b, w, h):
        panels.append(
            {"kind": kind, "u": width / 2 - x, "y": b + h / 2, "w": w, "h": h}
        )
        box(x, b + h / 2, 0.047, w + 0.072, h + 0.065, 0.09, dark)

    def window(x, b, w, h):
        aperture("window", x, b, w, h)
        y = b + h / 2
        box(x, y, 0.096, w, h, 0.05, trim)
        if style == "hood":
            grid(x, y, w - 0.095, h - 0.09, 4, 4, trim, "#303139")
            box(x, y, 0.17, 0.075, h, 0.026, trim)
        else:
            split = 0.48 if style == "lattice" else 0.39
            grid(
                x,
                b + h * (1 - split / 2) - 0.02,
                w - 0.09,
                h * split - 0.07,
                3 if style == "lattice" else 1,
                3 if style == "lattice" else 1,
                trim,
                "#657074",
            )
            grid(
                x,
                b + h * (1 - split) / 2 + 0.015,
                w - 0.09,
                h * (1 - split) - 0.08,
                2 if style in ("wood", "stone", "arch") else 1,
                1,
                trim,
                "#3b4046",
            )
        box(x, b - 0.049, 0.103, w + 0.21, 0.095, 0.24, stone)
        if style in ("keys", "screen", "arch"):
            box(x, b + h + 0.10, 0.055, w + 0.26, 0.18, 0.114, stone)
            box(x, b + h + 0.16, 0.092, 0.17, 0.31, 0.093, stone)

    def entry(x, b, w, h, ground):
        aperture("door", x, b, w, h)
        frame = door if not (ground and style == "wood") else trim
        leaf = "#633e2a" if ground and style == "wood" else frame
        box(x, b + h / 2, 0.096, w, h, 0.044, frame)
        twin = ground and style in ("keys", "arch")
        sidelights = w > 1.18 and not twin
        if style != "hood":
            grid(x, b + h - 0.19, w - 0.088, 0.30, 1, 1, frame, "#353638")
            h -= 0.39
        if sidelights:
            for sign in (-1, 1):
                grid(
                    x + sign * (w / 2 - 0.126),
                    b + h * 0.56,
                    0.15,
                    h * 0.78,
                    1,
                    1,
                    frame,
                    "#434345",
                )
            w -= 0.44
        for pos in [-0.25, 0.25] if twin else [0]:
            cx = x + pos * w
            span = w / (2 if twin else 1)
            box(cx, b + h / 2, 0.14, span - 0.052, h - 0.044, 0.045, leaf)
            if style == "lattice" and not ground:
                for k in [-1, 0, 1]:
                    box(cx + 0.204 * k, b + 1.45, 0.17, 0.103, 0.49, 0.023, "#52524c")
                    box(cx + 0.204 * k, b + 0.68, 0.17, 0.131, 0.73, 0.02, "#cfcaba")
            elif style == "hood":
                box(cx, b + 1.55, 0.18, 0.15, 0.44, 0.027, dark)
            elif style != "wood" or not ground:
                grid(
                    cx,
                    b + h * 0.594,
                    span * 0.61,
                    h * (0.75 if twin or style == "lattice" else 0.59),
                    3 if style == "lattice" else 1,
                    6 if style == "lattice" else 1,
                    frame,
                    "#60666b",
                    0.182,
                )
            else:
                for sign in (-1, 1):
                    box(cx + sign * 0.17, b + 1.04, 0.174, 0.26, 1.65, 0.025, "#553125")
            box(
                cx + (-1 if pos >= 0 else 1) * span * 0.398,
                b + 0.93,
                0.197,
                0.049,
                0.14,
                0.069,
                "#9b805a",
            )

    if style == "stone":
        for i in range(8):
            box(width / 2, 0.22 + i * 0.452, 0.014, width, 0.444, 0.04, "#b6a085")
    for level, (floor, windows, doors) in enumerate(
        zip(floors, plan["windows"], plan["doors"], strict=True)
    ):
        height = 2.16 if style == "hood" else 2.47
        for pos in windows[:-2]:
            window(pos * width, floor + height - windows[-1], *windows[-2:])
        for pos in doors[:-1]:
            entry(pos * width, floor, doors[-1], height, level == 0)
        if style == "arch" and level == 1:
            for pos in [0.297, 0.582]:
                window(pos * width, floor + 0.45, 0.86, 2.01)

    rail = partial(railing, box, iron=iron)

    if style == "wood":
        window(0.79 * width, 0.27, 0.87, 0.59)
    porch = ground_platform(width, plan, box, rail, plan["porch"].get("iron", iron))
    center = porch["entry"]
    rise = porch["height"]
    flight = None
    if side:
        mid, size, d = plan["deck"]
        mid *= width
        for level, b in enumerate(floors[1:], 1):
            panels.append(
                {
                    "kind": "balcony",
                    "u": width / 2 - mid,
                    "y": b + 0.48,
                    "w": size,
                    "h": 0.96,
                    "depth": d,
                    "accessSide": -side if level == 1 else 0,
                }
            )
            box(
                mid,
                b - 0.104,
                d / 2,
                size + 0.09,
                0.2,
                d,
                "#484140" if style == "arch" else stone,
            )
            rail(mid, b, d, size)
            if style == "screen":
                box(mid, b + 0.54, d - 0.05, size - 0.06, 0.81, 0.04, "#c8b997")
            for sign in (-1, 1):
                x = mid + sign * (size / 2 - 0.038)
                if level > 1 or sign != side:
                    rail(x, b, d / 2, d, False)
                if level > 1:
                    box(
                        x,
                        (b + floors[level - 1]) / 2,
                        d - 0.09,
                        0.072,
                        b - floors[level - 1],
                        0.072,
                        iron,
                    )
        if len(floors) == 2:
            y = floors[1] + 2.51
            box(mid, y, d * 0.38, size + 0.22, 0.087, d * 0.81, "#373c39")
            for sign in (-1, 1):
                box(
                    mid + sign * size * 0.46,
                    y - 1.255,
                    d * 0.757,
                    0.052,
                    2.51,
                    0.052,
                    iron,
                )
        start = mid + side * size / 2
        room = start if side < 0 else width - start
        radius = min(1.36, room - 0.52)
        straight = max(0, room - radius - 1.05)
        flight = rails.mesh(
            "curve", [side, start, floors[1], 0.91, radius, straight, d / 2, 4.25]
        )
    elif style == "hood":
        for i in range(10):
            box(
                center,
                rise + 2.23 + 0.091 * i,
                0.52 - 0.041 * i,
                1.83 - 0.127 * i,
                0.099,
                1.04 - 0.081 * i,
                dark,
            )
    return {
        "boxes": boxes,
        "panels": panels,
        "flight": flight,
        "porch": porch,
        "iron": iron,
        "door": door,
    }


def detailed(model):
    # The study renderer draws each measured opening from its individual solids.
    return dict(model, panels=[p for p in model["panels"] if p["kind"] == "balcony"])


def score(photo, render, ref, mesh):
    def check(record):
        return tuple(
            str(record[k]).rstrip("+") for k in ("upperLeftWindows", "upperDoors")
        )

    def tally(answer, key):
        pairs = [(a, k) for a, k in zip(answer, key, strict=True) if k != "?"]
        return [sum(a == k for a, k in pairs), len(pairs)]

    p, r = check(photo), check(render)
    return {
        "photo": tally(p, ref),
        "render": tally(r, mesh),
        "changes": [compare(*values) for values in zip(p, r, ref, mesh, strict=True)],
    }
