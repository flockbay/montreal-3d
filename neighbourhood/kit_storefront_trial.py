"""Freeze commercial layouts and the geometry of both street entrances."""

import os
from pathlib import Path

import cv2 as cv

from neighbourhood import (
    kit,
    kit_duplex_trial,
    kit_parapet_trial,
    kit_shop_steps,
    kit_storefront,
    kit_trial,
)
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_storefront_fits.json")
cohort = kit_duplex_trial.cohort


def approach_views(row):
    crop = [-300, 200, dk.crop(row)[2] + 600, 945]
    return [v | {"image": kit_parapet_trial.image(row, v, crop)} for v in row["views"]]


def predict(k, row, initial):
    plan = kit_storefront.draw(
        row["width"], dk.working(k, row), row["face"]["floors"], row["height"]
    )
    steps = None
    if plan and any(o[0] == "side" for o in plan["openings"]):
        views = approach_views(row)
        steps = kit_shop_steps.approach(plan, views)
        if steps:
            kit_shop_steps.apply(plan, steps)
    reason = None if plan else "missing paired windows or display bays"
    if not 8 <= row["width"] <= 16:
        reason = "outside width range"
    return {
        "plan": plan,
        "steps": steps,
        "reason": reason,
        "geometry": [
            kit.signature(m) for m in kit_duplex_trial.models(row, initial, plan)
        ],
    }


def replay():
    rows, prior = cohort()
    results = kit_trial.verify(rows, dk.read(SEALED))
    for k, r in results.items():
        if r["geometry"] != [
            kit.signature(m)
            for m in kit_duplex_trial.models(rows[k], prior[k], r["plan"])
        ]:
            raise ValueError("Storefront geometry changed at " + k)
    return rows, prior, results


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    rows, prior = cohort()
    results = {k: predict(k, r, prior[k]) for k, r in rows.items()}
    snapshot(
        WORK / SEALED.name,
        {
            "source": kit.signature(rows),
            "results": results,
            "signature": kit.signature(results),
        },
    )
