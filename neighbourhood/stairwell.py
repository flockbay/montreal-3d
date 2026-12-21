"""Connected brick wings and inset entrances in a common survey frame (metres)."""

import json
import math
from pathlib import Path

import numpy as np
from scipy.optimize import least_squares

from neighbourhood import block_avenue, stairwell_flight

SURVEY = json.loads(Path(__file__).with_name("stairwell_survey.json").read_text())[
    "survey"
]
SOURCES = block_avenue.frozen()
TEST = {"7416": "510480195158650", "7426": "555819516810895", "7434": "437994649320947"}
WIDTH = 26.2
IRON = "#786f65"
STONE = "#a89d8b"
EDGE = "#675e52"
BAYS = [
    {
        "left": 3.64,
        "right": 7.43,
        "lower": 1.61,
        "upper": 4.55,
        "front": 0.12,
        "width": 1.03,
        "mirror": False,
        "steps": 16,
        "entry": 8,
        "balcony": SURVEY["decks"][0]["height"],
    },
    {
        "left": 11.15,
        "right": 14.9,
        "lower": 1.78,
        "upper": SURVEY["landing"][0]["height"],
        "front": 0.16,
        "width": 1.03,
        "mirror": False,
        "steps": 16,
        "entry": 9,
        "balcony": None,
    },
    {
        "left": 18.5,
        "right": 22.42,
        "lower": 1.93,
        "upper": 4.87,
        "front": 0.16,
        "width": 1.05,
        "mirror": True,
        "steps": 16,
        "entry": 10,
        "balcony": SURVEY["decks"][1]["height"],
    },
]
# Each row contains two camera abscissas and two observed wall marks in the
# common front plane. The adjacent brick corners supply the camera shift.
# Marks in the half-size 670 px wide working views, with each camera
# translation in full-size pixels. The last pair looks from the other side.
PAIRS = [
    (4.65, 13.46, 275, 350, -42, 2),
    (4.65, 13.46, 273, 344, -42, 2),
    (14.87, 25.2, 217, 302, -29, 17),
    (14.87, 25.2, 307, 393, -29, 17),
    (20.86, 13.46, 210, 151, -50, 2),
]


def residuals(d):
    d = float(np.asarray(d).item())
    return np.array(
        [
            (2 * (x2 - x1) - dx2 + dx1) / 100 - (c2 - c1) * d / (11.9 + d)
            for c1, c2, x1, x2, dx1, dx2 in PAIRS
        ]
    )


def depth():
    return round(
        float(
            least_squares(
                residuals, 1.6, bounds=(0, 4), loss="soft_l1", f_scale=0.08
            ).x[0]
        ),
        2,
    )


def turn(b):
    """Semicircular stair with both ends on the open edge of a landing."""
    half = b["width"] / 2
    mid = (b["left"] + b["right"]) / 2
    radius = (b["right"] - b["left"]) / 2 - half - 0.12
    if radius <= half or b["upper"] <= b["lower"]:
        raise ValueError("Stair does not fit bay")
    sign = -1 if b["mirror"] else 1
    run = []
    for t in np.linspace(0, 1, b["steps"] + 1):
        y = b["upper"] * (1 - t) + b["lower"] * t
        run.append(
            [
                [
                    mid - sign * r * math.cos(t * math.pi),
                    float(y),
                    b["front"] + r * math.sin(t * math.pi),
                ]
                for r in (radius + sign * half, radius - sign * half)
            ]
        )
    return stairwell_flight.prepare(
        {"flight": run}, closed=False, beam="#958874", height=1.01
    )


def build():
    back = -depth()
    wings = [(max(0, w["start"]), w["end"]) for w in SURVEY["wings"]]
    boxes = []
    rods = []
    walls = []
    parts = []
    landmarks = []

    def box(x, y, z, w, h, d, color):
        if min(w, h, d) <= 0:
            raise ValueError((x, y, z, w, h, d))
        boxes.append([WIDTH / 2 - x, y, z, w, h, d, color])

    def slab(l, r, y, front, behind, t, color):
        box(
            (l + r) / 2,
            y - t / 2,
            (front + behind) / 2,
            r - l,
            t,
            front - behind,
            color,
        )

    def rail(a, b):
        for dy, size in [(0.1, 0.032), (1.01, 0.045)]:
            rods.append([[x, y + dy, z] for x, y, z in (a, b)] + [size, IRON])
        for i, p in enumerate(
            np.linspace(a, b, math.ceil(math.dist(a, b) / 0.113) + 1)
        ):
            x, y, z = p.tolist()
            rods.append(
                [[x, y, z], [x, y + 1.01, z], 0.032 if i % 9 == 0 else 0.018, IRON]
            )

    def window(x, y, w, h, cols, rows, z=0, door=False):
        box(x, y + h / 2, z + 0.022, w + 0.06, h + 0.05, 0.08, "#403b36")
        for j in range(cols):
            for i in range(rows):
                pane = ("#535153", "#56585e", "#6c6c70", "#64676c")[
                    (j + i + int(x * 3)) % 4
                ]
                box(
                    x - w / 2 + (j + 0.5) * w / cols,
                    y + (i + 0.5) * h / rows,
                    z + 0.072,
                    w / cols - 0.025,
                    h / rows - 0.022,
                    0.04,
                    pane,
                )
        for i in range(cols + 1):
            box(
                x - w / 2 + i * w / cols,
                y + h / 2,
                z + 0.095,
                0.056,
                h,
                0.056,
                EDGE if door else "#968e82",
            )
        for j in range(rows + 1):
            box(x, y + j * h / rows, z + 0.095, w + 0.06, 0.052, 0.052, "#978e80")
        if door:
            if y > 3:
                for offset in [-0.174, 0.174]:
                    box(
                        x + offset,
                        y + h * 0.59,
                        z + 0.099,
                        w * 0.34,
                        h * 0.70,
                        0.025,
                        "#788391",
                    )
                box(x, y + h * 0.59, z + 0.119, 0.036, h * 0.72, 0.04, EDGE)
            box(x, y + 0.18, z + 0.11, w, 0.36, 0.048, EDGE)
            box(x + w * 0.39, y + 0.96, z + 0.16, 0.04, 0.18, 0.06, "#c3af8d")
        else:
            box(x, y - 0.05, z + 0.06, w + 0.19, 0.095, 0.24, STONE)

    def material(a, b, y, top, z, kind):
        walls.append([a, b, y, top, z, kind])

    material(0, WIDTH, 0, 10.7, back, "stone")
    for i, (a, r) in enumerate(wings):
        high = SURVEY["wings"][i]["height"] - 0.08
        base = 1.54 + i * 0.075
        l = 22.42 if i == 3 else a
        end = 3.64 if i == 0 else r
        material(l, end, 0, base, 0, "stone")
        material(l, end, base, high, 0, "brick")
        if i == 0:
            material(end, r, 7.03, high, 0, "brick")
        if i == 3:
            material(a, l, 7.30, high, 0, "brick")
        slab(a - 0.04, r + 0.04, high + 0.08, 0.055, back, 0.085, "#87857c")
        x = (a + r) / 2 if i in (1, 2) else (1.75 if i == 0 else 24.16)
        window(x, high - 2.71, 2.72 if i == 0 else 1.86, 1.57, 4 if i == 0 else 3, 3)
        narrow = [0.75, 9.91, 17.36, 24.73][i]
        for bottom in [base + 0.27, base + 3.06]:
            window(narrow, bottom, 0.78, 1.9, 1, 3)
            if i == 0:
                window(1.5, bottom + 0.66, 0.64, 1.24, 1, 2)
        window([2.18, 9.28, 16.72, 24.23][i], base - 1.34, 1.85, 0.93, 3, 2)
    material(0, 1.15, 1.54, 9.5, 0.008, "stone")
    # Setback changes at the parapets are visible along the shared roof.
    for a, r, z, h in [
        (0, 7.43, back, 12.74),
        (7.43, 11.15, -0.93, 12.92),
        (11.15, 14.9, back, 12.73),
        (14.9, 18.5, -0.93, 12.94),
        (18.5, WIDTH, back, 12.8),
    ]:
        material(a, r, 10.7, h, z, "render")
        slab(a - 0.10, r + 0.10, h, z + 0.42, -4.65, 0.19, "#736e64")
        slab(a - 0.08, r + 0.08, h - 0.19, z + 0.30, z - 0.12, 0.12, "#aaa393")
    for i, b in enumerate(BAYS):
        l, r = b["left"], b["right"]
        lo, hi = b["lower"], b["upper"]
        z = b["front"]
        side = -1 if b["mirror"] else 1

        def at(dist, l=l, r=r, side=side):
            return l + dist if side == 1 else r - dist

        for y in (lo, hi):
            slab(l, r, y, z, back, 0.18, "#807665")
            if y == hi:
                rail((at(0.12 + b["width"]), y, z), (at(r - l), y, z))
            else:
                rail(
                    (at(1.49 if i == 2 else 1.34), y, z),
                    (at(r - l - 0.12 - b["width"]), y, z),
                )
        pier = at(1.33)
        box(pier, hi / 2, -0.22, 0.3, hi, 0.36, STONE)
        for j in range(1, int((hi + 1) * 4)):
            box(pier, j * 0.25, -0.22, 0.37, 0.232, 0.45, "#aca18f")
        if b["balcony"]:
            top = b["balcony"]
            edge = at(1.53)
            far = at(r - l)
            a, c = sorted((edge, far))
            slab(a, c, top, 0.18, back, 0.18, "#847866")
            rail((edge, top, 0.18), (far, top, 0.18))
            rail((edge, top, 0.18), (edge, top, back))
            box(pier, (hi + top) / 2, -0.24, 0.15, top - hi, 0.18, EDGE)
            window(at(2.07), top + 0.025, 0.87, 2.09, 1, 1, back, True)
            window(at(2.75), 10.75, 2.02, 1.33, 3, 2, back)
        else:
            for dist in [0.89, 2.91]:
                window(at(dist), 7.47, 0.60, 1.74, 1, 2, back)
                window(at(dist), 10.52, 1.19, 1.45, 2, 2, back)
        doors = [1.78 if i != 1 else 0.99, 3.0]
        landmarks.append(
            [[at(dist), hi + 2.06, back + 0.095] for dist in sorted(doors, key=at)]
        )
        for dist in doors:
            window(at(dist), hi + 0.02, 0.86, 2.04, 1, 1, back, True)
        window(at(2.05 if i != 1 else 0.78), lo + 0.02, 0.94, 2.13, 1, 1, back, True)
        if i:
            window(at(2.48), 0.05, 0.84, 1.56, 1, 1, back, True)
        else:
            material(l, r, 0, lo - 0.13, z, "stone")
        count = b["entry"]
        run = 0.264
        width = 1.34 if i != 2 else 1.49
        x = at(width / 2)
        for j in range(count):
            top = lo * (count - j) / count
            box(x, top / 2, z + (j + 0.5) * run, width, top, run, "#817566")
            box(
                x,
                top - 0.027,
                z + (j + 0.5) * run,
                width + 0.04,
                0.055,
                run + 0.03,
                "#a39482",
            )
        for ex in (x - width / 2, x + width / 2):
            rail((ex, lo, z), (ex, 0.12, z + run * count))
        slab(
            x - width / 2, x + width / 2, 0.025, 4.49, z + run * count, 0.05, "#968e82"
        )
        if i:
            rail((at(1.39), 0.04, 1.05), (at(r - l), 0.04, 1.05))

        def component(name, description, params, bottom, top, front=2.45, l=l, r=r):
            return {
                "name": name,
                "description": description,
                "parameters": params,
                "bounds": [l - WIDTH / 2, bottom, back, r - WIDTH / 2, top, front],
            }

        parts.append(
            [
                component(
                    "Winding stair",
                    "The curved beam carries open treads between two landings. Step count is estimated.",
                    {
                        "Width": f"{b['width']:.2f} m",
                        "Rise": f"{hi - lo:.2f} m",
                        "Steps": str(b["steps"]),
                        "Upper end": "Left" if side == 1 else "Right",
                    },
                    lo,
                    hi + 1,
                ),
                component(
                    "Recessed entrance",
                    "Pale masonry sits behind the projecting brick wings. Depth is fitted from image pairs.",
                    {
                        "Width": f"{r - l:.2f} m",
                        "Depth": f"{-back:.2f} m",
                        "Upper landing": f"{hi:.2f} m",
                    },
                    0,
                    7.2,
                ),
                component(
                    "Approach",
                    "The straight run starts at the sidewalk path. Obstructions limit the step count.",
                    {
                        "Width": f"{width:.2f} m",
                        "Rises": str(count),
                        "Landing": f"{lo:.2f} m",
                    },
                    0,
                    lo + 1,
                    3,
                ),
                component(
                    "Upper bay",
                    "A recessed top storey continues above the brick parapets.",
                    {
                        "Roof height": "≈ 12.8 m",
                        "Balcony": f"{b['balcony']:.2f} m" if b["balcony"] else "None",
                    },
                    6.5,
                    13.1,
                    0.55,
                ),
            ]
        )
    return {
        "landmarks": landmarks,
        "wingBounds": wings,
        "parts": parts,
        "drawn": True,
        "wallCells": [],
        "panels": [],
        "boxes": boxes,
        "rods": rods,
        "volumes": walls,
        "brick": "#743c32",
        "iron": IRON,
        "stairwellFlights": [turn(b) for b in BAYS],
    }
