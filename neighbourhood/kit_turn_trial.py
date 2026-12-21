"""Fit landings from automatic drawings and freeze the stair choices."""

import os
from pathlib import Path

import cv2 as cv

from neighbourhood import (
    kit,
    kit_axes_trial,
    kit_crop,
    kit_parapet,
    kit_trial,
    kit_turn,
)
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_turn_fits.json")


def cohort():
    rows, grids = kit_axes_trial.replay()
    _, initial, _ = kit_axes_trial.cohort()
    plans = {}
    for k, r in grids.items():
        if kit_turn.eligible(r["grid"]):
            plans[k] = kit_parapet.apply(r["grid"], r["part"])
        elif kit_turn.eligible(initial[k]["auto"]):
            plans[k] = initial[k]["auto"]
    cohort = {k: rows[k] for k in plans}
    dk.validate(cohort)
    return cohort, plans


def models(row, plan, fit):
    return [
        kit.construct(p, row["width"], {}) for p in [plan, kit_turn.attach(plan, fit)]
    ]


def predict(row, plan):
    views = kit_crop.expand(row)
    fit = kit_turn.fit(plan["decks"][1], views, plan["wall"])
    return {"fit": fit, "geometry": [kit.signature(m) for m in models(row, plan, fit)]}


def replay():
    rows, plans = cohort()
    saved = dk.read(SEALED)
    results = kit_trial.verify(rows, saved)
    if kit.signature(plans) != saved["plans"]:
        raise ValueError("Original elevation changed")
    for k, r in results.items():
        if r["geometry"] != [
            kit.signature(m) for m in models(rows[k], plans[k], r["fit"])
        ]:
            raise ValueError("Stair changed at " + k)
    return rows, results


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    rows, plans = cohort()
    results = {k: predict(row, plans[k]) for k, row in rows.items()}
    snapshot(
        WORK / SEALED.name,
        {
            "source": kit.signature(rows),
            "plans": kit.signature(plans),
            "results": results,
            "signature": kit.signature(results),
        },
    )
