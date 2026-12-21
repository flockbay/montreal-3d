"""Score an independent architectural alternative without editing batch drafts."""

import os
from pathlib import Path

import cv2 as cv

from neighbourhood import kit, kit_batch, kit_multiview, kit_trial, kit_triplex
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_triplex_fits.json")


def cohort():
    rows, baseline = kit_batch.replay()
    targets = {
        k: r
        for k, r in rows.items()
        if k.startswith("front-")
        and r["face"]["floors"] == 3
        and 6.6 <= r["width"] <= 11.5
    }
    return targets, baseline, {r["reserved"] for r in rows.values()}


def guard(rows, results):
    kit_batch.exclude_checks(rows, {k: r["used"] for k, r in results.items()})


def predict(k, row, reserved):
    views, failed = kit_multiview.working(k, row, reserved)
    roof = kit_multiview.roof(row, views) if len(views) >= 4 else None
    plan, skip = kit_triplex.draw(row["width"], views, roof)
    digest = kit.signature(kit.construct(plan, row["width"], {})) if plan else None
    return {
        "used": [v["id"] for v in views],
        "failed": failed,
        "plan": plan,
        "skip": skip,
        "geometry": digest,
    }


def replay():
    rows, baseline, reserved = cohort()
    results = kit_trial.verify(rows, dk.read(SEALED))
    guard(rows, results)
    for k, r in results.items():
        kit_multiview.guard(r["used"] + r["failed"], reserved)
        if (
            set(r["used"] + r["failed"])
            != set(dk.inventory(int(k.split("-")[1]))[1]) - reserved
        ):
            raise ValueError("Working view list changed")
        if (
            r["plan"]
            and kit.signature(kit.construct(r["plan"], rows[k]["width"], {}))
            != r["geometry"]
        ):
            raise ValueError("Geometry changed for " + k)
    return rows, baseline, results


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    rows, _, reserved = cohort()
    results = {}
    for k, row in rows.items():
        r = predict(k, row, reserved)
        results[k] = r
        print(k, r["skip"] or r["plan"].get("access", "no route"), flush=True)
    guard(rows, results)
    snapshot(
        WORK / SEALED.name,
        {
            "source": kit.signature(rows),
            "results": results,
            "signature": kit.signature(results),
        },
    )
