"""Find how far off its recorded lane each drive really was, from the size of the homes it passed.

A drive recorded 1.2 m too far from the houses makes one side of the street look 10% too large and the
other 10% too small, in width and in height alike. The map gives the true widths
and the laser survey the true heights.
"""

import re
from collections import defaultdict
from statistics import median

from neighbourhood.house_views import MARGIN

NEIGHBOURS = 9
FEWEST = 5
FARTHEST = 0.5
# The edge of a flat roof stands about this much above the roof the laser saw.
PARAPET = 0.3


def width_ratio(house, reading):
    """Mapped width over the width seen between both ends of a home, or None where an end is hidden."""
    left, right = (reading["edges"][k] for k in ("left", "right"))
    if left is None or right is None or right - left < house["scale"]:
        return None
    return house["width"] * house["scale"] / (right - left)


def height_ratio(house, reading, roof):
    """Surveyed height over the height seen."""
    seen = (reading["edges"]["ground"] - reading["edges"]["roof"]) / house["scale"]
    return (roof + PARAPET) / seen if roof and seen > 2 else None


def side(house):
    """Street, side of the street and drive: homes that share these share the same error."""
    found = re.match(r"(\d+)\S*\s+(.*)", house["name"])
    front = house["views"].get("front")
    if not found or not front or not front.get("drive"):
        return None
    number, street = found.groups()
    return (street, int(number) % 2, front["drive"]), int(number)


def lanes(homes, roofs={}):
    """How much farther than recorded the camera stood, for each of `homes`, given as (key, house, reading).

    `roofs` holds the surveyed height of the flat roof over each address. It is 1 where the photos are right, 0.9 where the drive was a tenth closer.
    """
    sides = defaultdict(dict)
    homes = list(homes)
    for key, house, reading in homes:
        place = side(house)
        ratios = width_ratio(house, reading), height_ratio(house, reading, roofs.get(house["name"]))
        ratios = [v for v in ratios if v and abs(v - 1) < FARTHEST]
        if place and ratios:
            # A home read twice counts once.
            sides[place[0]][house["name"]] = (place[1], ratios)
    result = {}
    for key, house, _ in homes:
        place = side(house)
        if not place:
            continue
        near = sorted(sides[place[0]].values(), key=lambda v: abs(v[0] - place[1]))[:NEIGHBOURS]
        if len(near) >= FEWEST:
            result[key] = round(min(1 + FARTHEST, max(1 - FARTHEST, median(v for _, ratios in near for v in ratios))), 3)
    return result


def corrected(house, lane):
    """The home with its cameras at their true distance, so its photo measures true sizes.

    `scale` counts pixels to a metre of wall. `shown` turns a pixel back into its place on the wall.
    """
    front = house["views"].get("front")
    if lane == 1 or not front:
        return house
    views = {k: {**v, "z": v["z"] * lane} for k, v in house["views"].items()}
    eye = front["x"] - house["origin"]
    return {**house, "views": views, "true_scale": house["scale"] / lane, "aim": eye * (1 - lane) + MARGIN * (1 - lane)}
