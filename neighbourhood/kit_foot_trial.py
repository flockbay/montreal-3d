"""Seal tread fits from the two working cameras used for each stair route."""

import os
from pathlib import Path

import cv2 as cv

from neighbourhood import kit, kit_foot, kit_parapet_trial, kit_trial, kit_turn_trial
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_foot_fits.json")


def models(row, plan, route, fit):
    raw, prior = kit_turn_trial.models(row, plan, route)
    after = kit_turn_trial.models(row, plan, fit)[1] if fit else prior
    return raw, prior, after


def predict(row, plan, route):
    crop = [-300, 200, dk.crop(row)[2] + 600, 945]
    views = (
        [v | {"image": kit_parapet_trial.image(row, v, crop)} for v in row["views"]]
        if route
        else []
    )
    fit, decision = kit_foot.estimate(plan["decks"][1], plan["wall"], route, views)
    if fit and fit["flight"][2][-1][1] <= max(o[4] for o in plan["openings"]):
        fit, decision = None, "threshold"
    geometry = [kit.signature(m) for m in models(row, plan, route, fit)[1:]]
    return {"fit": fit, "decision": decision, "geometry": geometry}


def replay():
    rows, routes = kit_turn_trial.replay()
    _, plans = kit_turn_trial.cohort()
    results = kit_trial.verify(rows, dk.read(SEALED))
    for k, r in results.items():
        before, after = models(rows[k], plans[k], routes[k]["fit"], r["fit"])[1:]
        if r["geometry"] != [kit.signature(before), kit.signature(after)]:
            raise ValueError("Flight changed at " + k)
    return rows, results


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    rows, routes = kit_turn_trial.replay()
    _, plans = kit_turn_trial.cohort()
    results = {k: predict(row, plans[k], routes[k]["fit"]) for k, row in rows.items()}
    snapshot(
        WORK / SEALED.name,
        {
            "source": kit.signature(rows),
            "results": results,
            "signature": kit.signature(results),
        },
    )
