"""Fit a single extended balcony above a porch while fixing the entrance grade."""

import copy
import itertools
import math
import os
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import (
    kit,
    kit_crop,
    kit_duplex_trial,
    kit_fascia,
    kit_trial,
    kit_turn,
)
from neighbourhood import kit_district as dk
from neighbourhood.block_architect import flight
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_ledge_fits.json")


def connect(plan, deck):
    side = plan["access"]
    ex, grade, ez = plan["flight"][2][-1]
    left, right, h, z, _ = deck
    run = left - ex if side == "left" else ex - right
    reach = ez - round(z * 100) // 2
    n = round((grade - h) / 18)
    if min(run, reach) <= 100 or not 16 <= n <= 27:
        return
    spec = kit_turn.flight(deck, side, run, reach, grade, n)
    route = spec[2]
    distance = sum(
        math.hypot(b[0] - a[0], b[2] - a[2]) for a, b in itertools.pairwise(route)
    )
    if not 16 <= distance / n <= 31 or not kit_turn.advances(np.array(flight(spec))):
        return
    if "entry" in plan:
        center, width, _ = plan["entry"]
        if center - width / 2 < left or center + width / 2 > right:
            return
    result = copy.deepcopy(plan)
    for opening in result["openings"]:
        if opening[0] == "glazed":
            opening[4] = h
    for d in result["decks"]:
        d[0], d[1], d[3] = left, right, z
    result["decks"][0][2] = h
    result["flight"] = spec
    return result


def measure(row, plan):
    if not plan or plan.get("access") not in ("left", "right") or "flight" not in plan:
        return
    doors = [o for o in plan["openings"] if o[0] == "glazed"]
    if not doors or any(o[4] != plan["decks"][0][2] for o in doors):
        return
    portal = [min(o[1] for o in doors), max(o[3] for o in doors), doors[0][4]]
    deck = kit_fascia.ledge(kit_crop.expand(row), plan["wall"], portal, plan["access"])
    if deck:
        return connect(plan, deck)


def replay():
    rows, base = kit_duplex_trial.replay()
    frozen = dk.read(SEALED)
    fits = kit_trial.verify(rows, frozen)
    if kit.signature(base) != frozen["drawings"]:
        raise ValueError("The source elevations changed")
    return rows, base, fits


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    rows, base = kit_duplex_trial.replay()
    fits = {k: measure(rows[k], r["plan"]) for k, r in base.items()}
    snapshot(
        WORK / SEALED.name,
        {
            "source": kit.signature(rows),
            "drawings": kit.signature(base),
            "results": fits,
            "signature": kit.signature(fits),
        },
    )
