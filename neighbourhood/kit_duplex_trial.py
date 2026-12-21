"""Freeze automatically fitted two-storey frontages, including refusals."""

import os
from pathlib import Path

import cv2 as cv

from neighbourhood import (
    kit,
    kit_access,
    kit_crop,
    kit_duplex,
    kit_parapet_trial,
    kit_trial,
    kit_turn,
)
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_duplex_fits.json")


def cohort():
    rows, prior, _ = kit_access.inputs()
    rows = {k: r for k, r in rows.items() if r["face"]["floors"] == 2}
    dk.validate(rows)
    return rows, prior


def models(row, initial, plan):
    w = row["width"]
    before = kit.construct(initial["auto"], w, initial["parts"])
    return [before, kit.construct(plan, w, {}) if plan else before]


def predict(k, row, initial):
    width = row["width"]
    crest = kit_parapet_trial.measure(row) if 4 <= width <= 9 else None
    plan = kit_duplex.draw(
        width, dk.working(k, row), row["face"]["floors"], row["height"], crest
    )
    reason = None if plan else "unsupported grid"
    if not 4 <= width <= 9:
        reason = "outside width range"
    if plan and plan["decks"]:
        deck = plan["decks"][0]
        if deck[1] - deck[0] >= 290:
            route = kit_turn.fit(deck, kit_crop.expand(row), plan["wall"])
            if route and route["flight"][2][-1][1] > max(
                o[4] for o in plan["openings"]
            ):
                plan = kit_turn.connect(plan, route, 0)
                doors = [
                    (o[1] + o[3]) // 2 for o in plan["openings"] if o[0] == "panel"
                ]
                if "entry" in plan and len(doors) == 1 and route["side"] != "front":
                    margin = plan["entry"][1] // 2 + 8
                    if deck[0] + margin <= doors[0] <= deck[1] - margin:
                        plan["entry"][0] = doors[0]
    return {
        "plan": plan,
        "reason": reason,
        "geometry": [kit.signature(m) for m in models(row, initial, plan)],
    }


def replay():
    rows, prior = cohort()
    results = kit_trial.verify(rows, dk.read(SEALED))
    for k, r in results.items():
        if r["geometry"] != [
            kit.signature(m) for m in models(rows[k], prior[k], r["plan"])
        ]:
            raise ValueError("Duplex geometry changed at " + k)
    return rows, results


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    rows, prior = cohort()
    results = {k: predict(k, row, prior[k]) for k, row in rows.items()}
    snapshot(
        WORK / SEALED.name,
        {
            "source": kit.signature(rows),
            "results": results,
            "signature": kit.signature(results),
        },
    )
