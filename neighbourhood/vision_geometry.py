"""Join observed wall planes in metres and register nearby elevation lines in cm."""

import math
from collections import defaultdict
from copy import deepcopy
from itertools import pairwise
from statistics import median

from neighbourhood.block_architect import cells


def joins(group):
    """Order walls left to right, allowing a depth change at a shared edge."""
    if len(group) < 2:
        return
    anchor = next((r for r in group if not r.get("parent")), group[0])
    ux, uy = [
        (a - b) / anchor["width"] for a, b in zip(anchor["a"], anchor["b"], strict=True)
    ]

    def centre(row):
        x, y = [(a + b) / 2 for a, b in zip(row["a"], row["b"], strict=True)]
        return x * ux + y * uy

    def parallel(row):
        dx, dy = [a - b for a, b in zip(row["a"], row["b"], strict=True)]
        return dx * ux + dy * uy >= row["width"] * math.cos(math.radians(3))

    for left, right in pairwise(sorted(group, key=centre)):
        if not parallel(left) or not parallel(right):
            continue
        x, y = [b - a for a, b in zip(left["a"], right["b"], strict=True)]
        across = x * ux + y * uy
        depth = y * ux - x * uy
        # The thin return can cover survey noise but never bridge a lane or court.
        if abs(across) <= 0.12 and abs(depth) <= 3:
            yield left["id"], right["id"], depth


def lines(records, tolerance):
    """One vote per wall, even for a long run of identical windows."""
    records = sorted(records, key=lambda r: r[1])
    while records:
        end = records[0][1] + tolerance
        batch = [r for r in records if r[1] <= end]
        records = records[len(batch) :]
        heights = defaultdict(list)
        for key, y, _ in batch:
            heights[key].append(y)
        if len(heights) >= 2:
            yield round(median(median(v) for v in heights.values())), batch


def register(group):
    roofs = []
    heads = []
    balconies = []
    for key, plan in group.items():
        roofs.append((key, plan["wall"][1], plan["wall"]))
        for opening in plan["openings"]:
            kind, _, head, _, sill = opening
            if kind not in ("stair", "garage") and sill - head >= 90:
                heads.append((key, head, opening))
        for deck in plan.get("decks", []):
            if deck[4] in ("plain", "scroll") and "flight" not in plan:
                balconies.append((key, deck[2], deck))

    for y, batch in lines(roofs, 55):
        for _, _, wall in batch:
            wall[1] = y
    for y, batch in lines(heads, 35):
        for _, _, opening in batch:
            opening[2] = y
    for y, batch in lines(balconies, 20):
        for key, level, deck in batch:
            deck[2] = y
            for opening in group[key]["openings"]:
                if (
                    opening[4] == level
                    and deck[0] <= (opening[1] + opening[3]) / 2 <= deck[1]
                ):
                    opening[4] = y


def close_return(recessed, front, edge, depth):
    """Place the side masonry inside the projecting bay, facing the recess."""
    start = max(front["wall"][1], recessed["wall"][1])
    end = min(front["wall"][3], recessed["wall"][3])
    if end <= start:
        return
    x = recessed["wall"][edge] + (5 if edge == 2 else -5)
    panel = [x, (start + end) / 2, 14, end - start, depth / 2, depth, front["brick"]]
    details = recessed.setdefault("details", [])
    if panel not in details:
        details.append(panel)


def assemble(rows, plans):
    """Return complete plans, preserving survey coordinates and entry assignments."""
    if {r["id"] for r in rows} != plans.keys() or len(rows) != len(plans):
        raise ValueError("Plans and wall inventory differ")
    result = deepcopy(plans)
    groups = defaultdict(list)
    for row in rows:
        groups[row.get("parent") or row["id"]].append(row)
    for group in groups.values():
        links = list(joins(group))
        for chain in connected(links):
            proposed = {key: deepcopy(plans[key]) for key in chain}
            register(proposed)
            # Keep the measured group when a shared line cuts through an opening.
            try:
                for plan in proposed.values():
                    list(cells(plan))
            except ValueError:
                continue
            result.update(proposed)
        for a, b, depth in links:
            if depth > 0.1:
                close_return(result[a], result[b], 2, depth * 100)
            elif depth < -0.1:
                close_return(result[b], result[a], 0, -depth * 100)
    return result


def connected(links):
    chain = []
    for a, b, _ in links:
        if chain and chain[-1] != a:
            yield chain
            chain = []
        if not chain:
            chain.append(a)
        chain.append(b)
    if chain:
        yield chain
