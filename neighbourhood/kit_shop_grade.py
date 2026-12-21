"""Freeze the joint entrance fit before measuring the stair again."""

import os
from pathlib import Path

import cv2 as cv

from neighbourhood import (
    kit,
    kit_piers_trial,
    kit_shop_steps,
    kit_storefront,
    kit_storefront_trial,
    kit_trial,
)
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_shop_grade.json")


def predict(k, row, part):
    if not part:
        return
    plan = kit_storefront.draw(
        row["width"], dk.working(k, row), row["face"]["floors"], row["height"]
    )
    if not plan or not any(o[0] == "side" for o in plan["openings"]):
        return
    steps = kit_shop_steps.joint(plan, kit_storefront_trial.approach_views(row))
    if not steps:
        return
    kit_shop_steps.apply(plan, steps)
    _, model = kit_piers_trial.assemble(row, plan, part)
    return {"plan": plan, "steps": steps, "geometry": kit.signature(model)}


def replay():
    rows, source, parts = kit_piers_trial.replay()
    frozen = dk.read(SEALED)
    results = kit_trial.verify(rows, frozen)
    if kit.signature(parts) != frozen["parts"]:
        raise ValueError("Shop geometry changed")
    for k, r in results.items():
        if not r:
            continue
        _, model = kit_piers_trial.assemble(rows[k], r["plan"], parts[k])
        if kit.signature(model) != r["geometry"]:
            raise ValueError("Changed stair at " + k)
    return rows, source, parts, results


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    rows, source, parts = kit_piers_trial.replay()
    results = {k: predict(k, row, parts[k]) for k, row in rows.items()}
    snapshot(
        WORK / SEALED.name,
        {
            "source": kit.signature(rows),
            "parts": kit.signature(parts),
            "results": results,
            "signature": kit.signature(results),
        },
    )
