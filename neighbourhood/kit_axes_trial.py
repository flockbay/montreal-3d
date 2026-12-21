"""Seal the symmetric window grid separately from any reviewed drawing."""

import os
from pathlib import Path

import cv2 as cv

from neighbourhood import kit, kit_axes, kit_parapet, kit_parapet_trial, kit_trial
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_axes_fits.json")


def cohort():
    rows, prior = kit_parapet_trial.cohort()
    roofs = kit_trial.verify(rows, dk.read(kit_parapet_trial.SEALED))
    return rows, prior, {k: r["part"] for k, r in roofs.items()}


def models(row, result):
    part = result["part"]
    w = row["width"]
    grid = result["grid"]
    baseline = result["initialPlan"] or {
        "wall": [200, round(860 - row["height"] * 100), 200 + round(w * 100), 860],
        "openings": [],
        "stone": "#c0b8ac",
        "brick": "#bcb8b0",
        "trim": "#aea99e",
        "iron": "#443e35",
    }
    return [
        kit.construct(baseline, w, result["parts"]),
        kit.construct(kit_parapet.apply(grid, part), w, {}),
    ]


def predict(k, row, prior, part):
    source = prior["auto"]
    initial = len(source["openings"]) if source else 0
    r = {"initial": initial, "grid": None}
    if not part or row["face"]["floors"] != 3:
        return r | {"skip": "No three-storey crest"}
    plan = kit_axes.draw(row["width"], dk.working(k, row), part, 3, row)
    if not plan:
        return r | {"skip": "No supported window grid"}
    r.update(grid=plan, initialPlan=source, parts=prior["parts"], part=part, skip=None)
    r["geometry"] = kit.signature(models(row, r))
    return r


def replay():
    rows, prior, parts = cohort()
    results = kit_trial.verify(rows, dk.read(SEALED))
    for k, r in results.items():
        if r["grid"] and (
            r["initialPlan"] != prior[k]["auto"]
            or r["part"] != parts[k]
            or kit.signature(models(rows[k], r)) != r["geometry"]
        ):
            raise ValueError("Grid changed at " + k)
    return rows, results


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    rows, prior, parts = cohort()
    results = {k: predict(k, row, prior[k], parts[k]) for k, row in rows.items()}
    snapshot(
        WORK / SEALED.name,
        {
            "source": kit.signature(rows),
            "results": results,
            "signature": kit.signature(results),
        },
    )
