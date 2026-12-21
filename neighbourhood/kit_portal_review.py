"""Test the two street-door hypothesis separately from the entrance layout trial."""

import os
from pathlib import Path

import cv2 as cv

from neighbourhood import kit, kit_portal, kit_trial
from neighbourhood import kit_district as dk
from neighbourhood.kit_access import inputs
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_portal_fits.json")


def unseen(rows, notes):
    exposed = {rows[k]["reserved"] for k in notes}
    return {k for k, r in rows.items() if r["reserved"] not in exposed}


def freeze(rows):
    dk.validate(rows)
    results = {}
    for k, row in rows.items():
        width = row["width"]
        plan = kit_portal.fit(width, dk.working(k, row), row["height"])
        results[k] = {
            "plan": plan,
            "geometry": kit.signature(kit.construct(plan, width, {})) if plan else None,
        }
    frozen = {
        "source": kit.signature(rows),
        "results": results,
        "signature": kit.signature(results),
    }
    kit_trial.verify(rows, frozen)
    snapshot(WORK / SEALED.name, frozen)


def replay(rows):
    models = {}
    for k, r in kit_trial.verify(rows, dk.read(SEALED)).items():
        if not r["plan"]:
            continue
        model = kit.construct(r["plan"], rows[k]["width"], {})
        if kit.signature(model) != r["geometry"]:
            raise ValueError("Changed portal geometry at " + k)
        models[k] = model
    return models


def compare():
    """Score manually marked openings in the one fresh, registered check photo."""
    rows, baseline, notes = inputs()
    observation = dk.read(SEALED.with_name("kit_portal_check.json"))
    k = observation["key"]
    if k not in unseen(rows, notes) or rows[k]["reserved"] != observation["camera"]:
        raise ValueError("Inconsistent check camera")
    truth = [
        [
            kind,
            *[
                round(
                    q / observation["scale"]
                    - observation["shift"][i % 2]
                    - (400 if i % 2 else 0)
                )
                for i, q in enumerate(box)
            ],
        ]
        for kind, *box in observation["boxes"]
    ]
    plans = (baseline[k]["auto"], kit_trial.verify(rows, dk.read(SEALED))[k]["plan"])
    return [kit_trial.match(truth, p["openings"]) for p in plans]


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    freeze(inputs()[0])
