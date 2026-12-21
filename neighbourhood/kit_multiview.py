"""Fit ribbons and flanking stair entrances before the review cameras are opened."""

import os
from pathlib import Path

import cv2 as cv
import numpy as np
from scipy.ndimage import maximum_filter1d

from neighbourhood import (
    kit,
    kit_access,
    kit_consensus,
    kit_curb,
    kit_curb_trial,
    kit_drawing,
    kit_flank,
    kit_landing,
    kit_parapet,
    kit_parapet_trial,
    kit_register,
    kit_ribbon,
    kit_trial,
)
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_multiview_fits.json")
BANDS = ((0, 330), (330, 690), (690, 1040), (1040, 1350))


def cohort():
    rows, prior, _ = kit_access.inputs()
    all_rows, _ = kit_parapet_trial.cohort()
    reserved = {r["reserved"] for r in all_rows.values()}
    selected = {
        k: r
        for k, r in rows.items()
        if r["face"]["floors"] == 2 or not prior[k]["auto"]
    }
    dk.validate(selected)
    return selected, prior, reserved


def guard(ids, reserved):
    if set(ids) & reserved or len(ids) != len(set(ids)):
        raise ValueError("Repeated or reserved camera")


def working(key, row, reserved):
    options = kit_consensus.supplementary(key, row, reserved)
    guard([v["id"] for v in row["views"]] + options, reserved)
    views = dk.working(key, row)
    failed = []
    for cid in options:
        v = dk.camera(row["face"], cid)
        v["image"] = kit_parapet_trial.image(row, v, dk.crop(row))
        match = kit_register.align(views[:2], v, row["width"], BANDS)
        if match["shift"]:
            views.append(v | {"shift": match["shift"], "registered": True})
        else:
            failed.append(cid)
    return views, failed


def roof(row, views):
    levels = []
    for v in views:
        image = kit_parapet_trial.image(
            row, v, [0, kit_parapet.TOP, dk.crop(row)[2], 740]
        )
        dx, dy = v["shift"]
        edge = kit_parapet.edge(image)
        x = kit_parapet.STEP * np.arange(len(edge)) - dx
        line = (
            edge[(x >= 240) & (x < 160 + row["width"] * 100) & np.isfinite(edge)] - dy
        )
        if len(line) >= row["width"] * 12:
            levels.append(float(np.median(line)))
    if len(levels) >= 2 and np.median(np.abs(levels - np.median(levels))) < 25:
        return round(float(np.median(levels)))


def curb(row, tree):
    strip = kit_curb.bounds(row["face"], tree)
    if strip is None:
        return
    crop = [kit_curb.LEFT, kit_curb.TOP, dk.crop(row)[2] - 2 * kit_curb.LEFT, 640]
    views = [v | {"image": kit_parapet_trial.image(row, v, crop)} for v in row["views"]]
    result = kit_curb.locate(views, row["width"], strip)
    if result:
        return result | {"toe": round(100 * float(strip[:, 0].min()))}


def models(row, prior, plan):
    width = row["width"]
    base = prior["auto"] or {
        "wall": [200, round(860 - row["height"] * 100), 200 + round(width * 100), 860],
        "openings": [],
        "stone": "#c0b8ac",
        "brick": "#bcb8b0",
        "trim": "#aea99e",
        "iron": "#443e35",
    }
    return [kit.construct(base, width, prior["parts"]), kit.construct(plan, width, {})]


def predict(k, row, prior, reserved, tree):
    floors = row["face"]["floors"]
    width = row["width"]
    record = {"plan": None, "slabs": []}
    if not (floors == 2 and 10 <= width <= 18 or floors == 3 and 6.6 <= width <= 11.5):
        return record | {"reason": "storey count or width"}
    views, failed = working(k, row, reserved)
    record.update(
        views=[{a: v[a] for a in ("id", "shift")} for v in views], failed=failed
    )
    if len(views) < 4:
        return record | {"reason": "too few registrations"}
    images, vertical, horizontal = map(
        np.stack, zip(*(kit_drawing.edges(v) for v in views))
    )
    image = np.median(images, axis=0).astype("uint8")
    v, h = [
        np.median(maximum_filter1d(x, 3, axis=axis), axis=0)
        for x, axis in [(vertical, 2), (horizontal, 1)]
    ]
    if floors == 2:
        plan = kit_ribbon.draw(width, image, h)
        if not plan:
            return record | {"reason": "no repeating ribbons"}
    else:
        top = roof(row, views)
        record["roof"] = top
        if top is None or top > -270:
            return record | {"reason": "ambiguous roof"}
        plan = kit_flank.draw(
            width, views, np.percentile(images, 72, axis=0).astype("uint8"), v, h, top
        )
        if not plan:
            grid = kit_flank.grid(width, v, h)
            if grid:
                record["slabs"] = kit_landing.fit(
                    views, [200, top, 200 + round(width * 100), 860], grid["heads"][:2]
                )
            return record | {"reason": "no side portal"}
        record["curb"] = curb(row, tree)
        if record["curb"]:
            level = record["curb"]["level"]
            kit_flank.porch(plan, images, level, views)
            kit_flank.approach(plan, views, level, record["curb"]["toe"])
        record["slabs"] = plan["decks"][:2]
    return record | {
        "plan": plan,
        "geometry": kit.signature(models(row, prior, plan)),
        "reason": None,
    }


def replay():
    rows, prior, reserved = cohort()
    results = kit_trial.verify(rows, dk.read(SEALED))
    for k, r in results.items():
        guard([v["id"] for v in r.get("views", [])] + r.get("failed", []), reserved)
        if (
            r["plan"]
            and kit.signature(models(rows[k], prior[k], r["plan"])) != r["geometry"]
        ):
            raise ValueError("Model changed for " + k)
    return rows, prior, results


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    rows, prior, reserved = cohort()
    tree = kit_curb_trial.sidewalk_index()
    results = {}
    for k, row in rows.items():
        result = predict(k, row, prior[k], reserved, tree)
        print(
            k,
            result["reason"],
            len(result.get("views", [])),
            result.get("roof"),
            result["slabs"],
            flush=True,
        )
        results[k] = result
    snapshot(
        WORK / SEALED.name,
        {
            "source": kit.signature(rows),
            "results": results,
            "signature": kit.signature(results),
        },
    )
