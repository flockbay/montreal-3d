"""Give a plan the craft read from sharp photos: how each opening looks, the ironwork, the fixtures and the garden."""

import re

from neighbourhood.house_detail import BEHIND, DOOR, FIXTURES, HEADS, PLANTS, POSTS, RAILS, WINDOW

BRICKS = {"even": "smooth_brick", "some": "rough_brick", "strong": "mixed_brick"}
# A reading may set a fixture a little past the end of the wall it hangs on.
SLACK = 25
CLEAR = 20


def colour(value, other):
    return value.lower() if re.fullmatch(r"#[0-9a-fA-F]{6}", value or "") else other


def look(o, kind, trim):
    """What one opening shows, in the order the viewer reads it."""
    door = kind not in ("sash", "pair", "triple", "picture", "stair")
    if o["division"] not in (DOOR if door else WINDOW):
        division = ""
    else:
        division = o["division"]
    across, down = (o["panes"] + [1, 1])[:2]
    return {
        "frame": colour(o["frame"], trim),
        "leaf": colour(o["leaf"], trim),
        "head": o["head"] if o["head"] in HEADS else "none",
        "head_color": colour(o["head_color"], "#c8bba6"),
        "rest": [
            division, o["behind"] if o["behind"] in BEHIND else "unseen", max(1, min(8, across)), max(1, min(8, down)),
            int(o["transom"]), o["sill"],
        ],
    }


def closer(shown, door):
    """A door's look with what the close crop of that door showed."""
    if not door or not door["sure"]:
        return shown
    rest = shown["rest"][:]
    rest[4] = int(door["transom"])
    return {**shown, "leaf": colour(door["leaf"], shown["leaf"]), "rest": [*rest, door["sidelights"], door["glass"], door["face"]]}


def fit(plan, detail, x, height, own, here, doors=()):
    """Add the craft of one wall. `x` and `height` turn photo pixels into plan centimetres."""
    l, t, r, b = plan["wall"]
    known, near = {o["id"]: o for o in detail["openings"]}, {d["id"]: d for d in doors}
    plan["looks"] = {
        tuple(box): closer(
            look(known[key], box[0], plan["door"] if box[0] not in ("sash", "pair", "triple") else plan["trim"]), near.get(key)
        )
        for key, box in own.items()
        if key in known
    }
    plan.pop("heads", None)
    plan["lintel"] = False
    wall, edge, iron = detail["wall"], detail["roof_edge"], detail["ironwork"]
    if plan["surface"] in BRICKS.values():
        plan["surface"] = BRICKS[wall["mix"]]
    plan["craft"] = {
        "second": colour(wall["second"], plan["brick"]),
        "mortar": wall["mortar"],
        "flashing": colour(edge["flashing"], "#b7b4a7"),
        "courses": max(0, min(4, edge["courses"])),
        "pattern": edge["pattern"],
        "rail": iron["style"] if iron["style"] in RAILS else "plain",
        "posts": iron["posts"] if iron["posts"] in POSTS else "none",
        "floor_edge": colour(iron["floor_edge"], None),
        "underside": iron["underside"],
        "underside_color": colour(iron["underside_color"], None),
    }
    plan["fixtures"] = []
    for f in detail["fixtures"]:
        if f["kind"] not in FIXTURES or not here(f["x"]):
            continue
        u, top, foot = x(f["x"]), height(f["y"]), min(b, height(f["bottom"]))
        if not l - SLACK <= u <= r + SLACK or top < t - 40 or top > b:
            continue
        u = min(r - 6, max(l + 6, u))
        if f["kind"] == "downspout" and foot - top < 60:
            continue
        plan["fixtures"].append([f["kind"], u, top, max(foot, top + 8), colour(f["color"], "#4a4a48")])
    plan["garden"] = []
    for g in detail["garden"]:
        if g["kind"] not in PLANTS or not here((g["left"] + g["right"]) / 2):
            continue
        a, c = max(l, min(x(g["left"]), x(g["right"]))), min(r, max(x(g["left"]), x(g["right"])))
        if c - a >= CLEAR:
            plan["garden"].append([g["kind"], a, c, round(max(0.05, min(5, g["height_m"])) * 100), colour(g["color"], "#5b7040"), g["depth"]])
    ivy = [[x(q[0]), height(q[1]), x(q[2]), height(q[3])] for q in wall["ivy"] if here((q[0] + q[2]) / 2)]
    plan["ivy"] = [
        [max(l, a), max(t, c), min(r, d), min(b, e)] for a, c, d, e in ivy if min(r, d) - max(l, a) > 30 and min(b, e) - max(t, c) > 30
    ]


def add(plan, named, face):
    """Name the fixtures, the climbing plants and the garden of a wall."""
    for kind, x, top, foot, color in plan.get("fixtures", []):
        named("fixture", x, (top + foot) / 2, face(plan, x, (top + foot) / 2), 10, foot - top, kind, color)
    for a, t, c, b in plan.get("ivy", []):
        named("ivy", (a + c) / 2, (t + b) / 2, face(plan, (a + c) / 2, (t + b) / 2), c - a, b - t)
    ground = plan["wall"][3]
    for kind, a, c, tall, color, depth in plan.get("garden", []):
        named("plant", (a + c) / 2, ground - tall / 2, 0, c - a, tall, kind, color, depth)
