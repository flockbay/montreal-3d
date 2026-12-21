"""Distinguish door function from its height, and the sidewalk from a garage floor."""

import math
from neighbourhood.kit_batch import doors


def access(plan):
    for _, a, _, b, y in doors(plan):
        x = (a + b) / 2
        deck = next(
            (
                kind
                for l, r, t, _, kind in plan.get("decks", [])
                if l <= x <= r and abs(y - t) <= 20 and kind != "canopy"
            ),
            None,
        )
        entry = any(a <= center <= b for center in plan.get("streetDoors", []))
        if deck and deck != "low":
            role = "balcony"
        elif entry or (
            deck == "low" and plan.get("entry") and a <= plan["entry"][0] <= b
        ):
            role = "street"
        else:
            role = "unknown"
        yield dict(role=role, x=x, sill=y, deck=deck)


def fit(d, plan):
    """Use the observed walk as datum. Slab and rail ends meet the actual sidewalk in the viewer."""
    if plan.get("garageGrade") != "below":
        return False
    openings = [o for o in plan["openings"] if o[0] == "garage"]
    if len(openings) != 1 or "rampRails" not in d:
        raise ValueError("Review garage and walkway independently")
    _, a, _, b, sill = openings[0]
    l, _, r, g = plan["wall"]
    scale = math.dist(d["a"], d["b"]) / (r - l)
    u = (a + b - l - r) * scale / 2
    width = (b - a) * scale
    x, y, z, w, h, depth, *_ = d["boxes"][d["path"]]
    drop = y + h / 2 - 0.02
    floor = (g - sill) / 100 - drop
    if floor >= 0 or drop <= 0 or abs(x - u) < (width + w) / 2:
        raise ValueError("Conflicting grade anchors")
    d["drive"] = [u, width, floor]
    d["height"] -= drop
    for cell in d["wall"]:
        cell[2] -= drop
        cell[3] -= drop
    for box in d["boxes"]:
        box[1] -= drop
    # The foundation strip spans the whole wall. Return it at the garage jambs.
    for box in list(d["boxes"]):
        cx, cy, cz, bw, bh, *_ = box
        if (
            cz > 0
            and cy - bh / 2 <= floor + 0.01
            and cx - bw / 2 < u - width / 2
            and cx + bw / 2 > u + width / 2
        ):
            left, right = cx - bw / 2, cx + bw / 2
            box[0], box[3] = (left + u - width / 2) / 2, u - width / 2 - left
            other = box.copy()
            other[0], other[3] = (right + u + width / 2) / 2, right - u - width / 2
            d["boxes"].append(other)
    start, end = d["rampRails"]
    for i, (p, q, *_) in enumerate(d["rods"]):
        for pt in (p, q):
            t = (pt[2] - z + depth / 2) / depth if start <= i < end else 0
            pt[1] -= drop * (1 - t)
    return True
