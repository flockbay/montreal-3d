"""Freeze the ground porch before examining a separate camera."""

import os
from pathlib import Path

import cv2 as cv

from neighbourhood import (
    kit,
    kit_curb,
    kit_curb_trial,
    kit_parapet_trial,
    kit_porch,
    kit_trial,
    kit_turn_trial,
)
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_porch_fits.json")


def cohort():
    rows, routes, curbs = kit_curb_trial.replay()
    _, plans = kit_turn_trial.cohort()
    return rows, plans, {k: c["fit"] or routes[k] for k, c in curbs.items()}, curbs


def approach(route, curb):
    if curb["decision"] == "porch conflict":
        return kit_curb.adjustment(route, curb["grade"])[0]
    return route


def drawings(plan, route, curb, part):
    before = kit_porch.attach(plan, route, None)
    after = kit_porch.attach(plan, approach(route, curb), part) if part else before
    return before, after


def models(row, plan, route, curb, part):
    return [
        kit.construct(p, row["width"], {}) for p in drawings(plan, route, curb, part)
    ]


def measure(row, plan, route, curb):
    if not route:
        return None, "no route"
    if not kit_porch.doors(plan):
        return None, "no door"
    if curb["decision"] in ("inside sidewalk", "folded flight"):
        return None, "unresolved stair"
    crop = [-300, 200, dk.crop(row)[2] + 600, 945]
    views = [v | {"image": kit_parapet_trial.image(row, v, crop)} for v in row["views"]]
    grade = approach(route, curb)["flight"][2][-1][1]
    return kit_porch.solve(plan["decks"][1], grade, views)


def predict(row, plan, route, curb):
    part, reason = measure(row, plan, route, curb)
    geometry = [kit.signature(m) for m in models(row, plan, route, curb, part)]
    return {"part": part, "reason": reason, "geometry": geometry}


def replay():
    rows, plans, routes, curbs = cohort()
    results = kit_trial.verify(rows, dk.read(SEALED))
    for k, r in results.items():
        pair = models(rows[k], plans[k], routes[k], curbs[k], r["part"])
        if r["geometry"] != [kit.signature(m) for m in pair]:
            raise ValueError("Porch changed at " + k)
    return rows, results


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    rows, plans, routes, curbs = cohort()
    results = {
        k: predict(row, plans[k], routes[k], curbs[k]) for k, row in rows.items()
    }
    snapshot(
        WORK / SEALED.name,
        {
            "source": kit.signature(rows),
            "results": results,
            "signature": kit.signature(results),
        },
    )
