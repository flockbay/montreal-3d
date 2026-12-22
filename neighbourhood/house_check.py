"""Decide from a reading alone whether a home is sure enough to publish without a person looking."""

import re
from collections import Counter
from statistics import median

from neighbourhood import house_drawing, house_inset

GUESSED = 0.2
STRETCH = 0.16
MISSING_END = 2.2
PER_STOREY = 2
EXTRA_STEPS = 4
NEIGHBOURS = 9
FEWEST_NEIGHBOURS = 5
OFF_LANE = 0.25


def usual_stretch(names, notes):
    """How much the neighbours on the same side of the street are stretched to their mapped width.

    The city's car sits up to 1.5 m off its recorded lane, so a whole side reads too wide and the other too narrow.
    """
    sides = {}
    for key, name in names.items():
        number, street = re.match(r"(\d+)\S*\s+(.*)", name).groups()
        if notes[key]["stretch"] != 1:
            sides.setdefault((street, int(number) % 2), []).append((int(number), key))
    usual = {}
    for side in sides.values():
        for number, key in side:
            near = sorted((abs(n - number), k) for n, k in side if k != key)[:NEIGHBOURS]
            if len(near) >= FEWEST_NEIGHBOURS:
                middle = median(notes[k]["stretch"] for _, k in near)
                usual[key] = min(1 + OFF_LANE, max(1 - OFF_LANE, middle))
    return usual


def doubts(reading, plans, notes, floors=None, corner=False, side=False, usual=1):
    """Reasons to hold a home back. An empty list lets it through.

    The `side` wall of a corner home may be mostly brick.
    `usual` is how much its neighbours are stretched, which a right reading may share.
    """
    openings = reading["openings"]
    if not openings:
        return ["nothing read"]
    found = []
    seen = Counter(o["seen"] for o in openings)
    if seen["inferred"] > GUESSED * len(openings):
        found.append("mostly hidden")
    entrances = [o for o in openings if o["role"] == "entrance"]
    # A corner home may have its door on the other street.
    if not entrances and not corner and not reading["trim"]["shops"]:
        found.append("no entrance")
    # Doors below the yard often have no room under the wall. The home still has its main door.
    if any(o["id"] in notes["dropped"] and o["floor"] for o in entrances):
        found.append("entrance does not fit")
    if "upper stair" in notes["dropped"]:
        found.append("stair does not fit")
    if len(notes["dropped"]) > max(1, 0.15 * len(openings)):
        found.append("openings do not fit")
    upstairs = [o for o in entrances if o["floor"] > 1]
    indoors = any(house_inset.indoors(s, reading["insets"]) for s in reading["upper_stairs"])
    if upstairs and not reading["upper_stairs"] and not indoors:
        found.append("upper door without a stair")
    if all(abs(notes["stretch"] / s - 1) > STRETCH for s in (1, usual)):
        found.append("width differs from the map")
    if max(notes["extended"][:2]) > MISSING_END:
        found.append("an end is out of sight")
    if reading["edges"]["left"] is None and reading["edges"]["right"] is None:
        found.append("no end in sight")
    # The drawing adds steps when the door sits higher than the ones counted in the photo.
    counted = max((s["risers"] for s in reading["entrance_steps"]), default=0)
    drawn = max((a[2] for p in plans.values() for a in p.get("approaches", [])), default=0)
    if counted and drawn - counted > EXTRA_STEPS:
        found.append("steps do not reach the door")
    if floors and abs(max(o["floor"] for o in openings) - floors) > 1:
        found.append("storeys differ from the city's records")
    storeys = max(o["floor"] for o in openings)
    if not side and storeys > 1 and len(openings) < PER_STOREY * storeys:
        found.append("too few openings")
    widest = max(plans.values(), key=lambda p: p["wall"][2] - p["wall"][0])
    if not side and not widest.get("hidden") and house_drawing.unread(widest) > max(3, (widest["wall"][2] - widest["wall"][0]) / 200):
        found.append("half the front is blank")
    return found
