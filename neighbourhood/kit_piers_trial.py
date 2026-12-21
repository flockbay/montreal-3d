"""Test the commercial bays for masonry piers and a recessed side entrance."""

import os
from pathlib import Path

import cv2 as cv

from neighbourhood import (
    kit,
    kit_crop,
    kit_piers,
    kit_return,
    kit_storefront_trial,
    kit_trial,
)
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_piers_fits.json")


def proposals(k, row, p):
    if not p:
        return
    views = dk.working(k, row)
    return {
        "piers": kit_piers.measure(p, views),
        "wing": kit_return.measure(p, kit_crop.expand(row)),
        "palette": kit_piers.palette(p, views),
    }


def assemble(row, plan, proposal):
    result = kit_piers.apply(plan, proposal["piers"])
    for block in result["details"]:
        if block[-1] == plan["stone"]:
            block[-1] = proposal["palette"]["stone"]
    result.update(proposal["palette"])
    return result, kit_return.build(result, row["width"], proposal["wing"])


def replay():
    rows, _, source = kit_storefront_trial.replay()
    frozen = dk.read(SEALED)
    results = kit_trial.verify(rows, frozen)
    if kit.signature(source) != frozen["shops"]:
        raise ValueError("Source shop plans changed")
    for k, part in results.items():
        if not part:
            continue
        _, model = assemble(rows[k], source[k]["plan"], part)
        if kit.signature(model) != part["geometry"]:
            raise ValueError("Geometry changed for " + k)
    return rows, source, results


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    rows, _, source = kit_storefront_trial.replay()
    results = {}
    for k, row in rows.items():
        plan = source[k]["plan"]
        part = proposals(k, row, plan)
        if part:
            _, model = assemble(row, plan, part)
            part["geometry"] = kit.signature(model)
        results[k] = part
    snapshot(
        WORK / SEALED.name,
        {
            "source": kit.signature(rows),
            "shops": kit.signature(source),
            "results": results,
            "signature": kit.signature(results),
        },
    )
