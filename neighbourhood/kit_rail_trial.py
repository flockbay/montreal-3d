"""Freeze a post and handrail fit on the commercial candidate set."""

import os
from pathlib import Path

import cv2 as cv

from neighbourhood import (
    kit,
    kit_piers_trial,
    kit_rail_posts,
    kit_shop_grade,
    kit_storefront_trial,
    kit_trial,
)
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_rail_fits.json")


def model(row, part, grade, fit):
    plan = kit_rail_posts.apply(grade["plan"], fit)
    return kit_piers_trial.assemble(row, plan, part)


def replay():
    rows, _, parts, grades = kit_shop_grade.replay()
    frozen = dk.read(SEALED)
    if frozen["grades"] != kit.signature(grades):
        raise ValueError("The stair geometry changed")
    fits = kit_trial.verify(rows, frozen)
    for k, fit in fits.items():
        if fit and fit["geometry"] != kit.signature(
            model(rows[k], parts[k], grades[k], fit)[1]
        ):
            raise ValueError("The proposed landing changed")
    return rows, parts, grades, fits


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    rows, _, parts, grades = kit_shop_grade.replay()
    results = {}
    for k, row in rows.items():
        fit = None
        if grades[k]:
            fit = kit_rail_posts.measure(
                grades[k]["plan"], kit_storefront_trial.approach_views(row)
            )
            if fit:
                fit["geometry"] = kit.signature(model(row, parts[k], grades[k], fit)[1])
        results[k] = fit
    snapshot(
        WORK / SEALED.name,
        {
            "source": kit.signature(rows),
            "grades": kit.signature(grades),
            "results": results,
            "signature": kit.signature(results),
        },
    )
