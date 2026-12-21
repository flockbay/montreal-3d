"""Two joined street walls sharing a municipal roof in Villeray."""

import copy
import math
import os
from pathlib import Path

import cv2 as cv

from neighbourhood import kit, kit_access, kit_drawing, kit_frontage, kit_trial
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_frontage_fits.json")
CAMERAS = {
    "wing7478": (
        "7478–7484 rue Saint-Denis",
        ["1024070146137285", "450522800889454"],
        "532212779555969",
    ),
    "wing7486": (
        "7486–7492 rue Saint-Denis",
        ["1066688387994618", "1024070146137285"],
        "1057766982556212",
    ),
}


def finish(source, route):
    """Stair direction, materials, rises and canopy from the two working views."""
    white = route == "left"
    trim = "#dedbd1" if white else "#a76c39"
    plan = copy.deepcopy(source)
    upper, lower = plan["decks"]
    threshold = max(o[4] for o in plan["openings"])
    note = {
        "rises": 4,
        "offset": 0,
        "trim": trim,
        "route": route,
        "brick": "#735446",
        "rail": "#353234",
    }
    kit_access.connect(plan, upper, lower, threshold, note)
    plan.update(
        arch=True,
        cap="#ada699",
        cornice=True,
        door="#e4e1db" if white else "#292323",
        sashTrim="#dedbd2",
        transoms=True,
    )
    plan["entry"][1] = 226
    if white:
        l, r, h, z, _ = upper
        plan["decks"].append([l, r, h - 260, z, "canopy"])
        plan.update(pillars=15, pillarColor=trim, pillarEnd=threshold, posts=False)
    return plan


def predict():
    inv = kit_frontage.inventory()
    building = next(
        b
        for b in dk.read(dk.ROOT / "runs/district/public/district.json")["buildings"]
        if b["id"] == 391
    )
    rows = {}
    for key, (address, working, reserve) in CAMERAS.items():
        face = inv[391, address] | {
            "roof": 391,
            "h": building["h"],
            "street": "rue Saint-Denis",
        }
        row = dk.pair(face, working, [reserve])
        if not row:
            raise ValueError("Registration failed for " + address)
        rows[key] = row
    dk.validate(rows)
    results = {}
    for key, row in rows.items():
        dk.save(key, row)
        views = dk.working(key, row)
        w = row["width"]
        generic = kit_drawing.draw(w, views, row["height"])
        automatic = kit_frontage.draw(w, views, generic)
        assembled = (
            finish(automatic, "left" if key == "wing7478" else "right")
            if automatic
            else None
        )
        plans = {"generic": generic, "automatic": automatic, "assembled": assembled}
        results[key] = plans | {
            "longest": max(
                math.dist(f["a"], f["b"])
                for f in building["faces"]
                if f["address"] == row["name"]
            ),
            "geometry": {
                k: kit.signature(kit.construct(p, w, {})) for k, p in plans.items() if p
            },
        }
    return rows, results


def replay():
    data = dk.read(SEALED)
    rows = data["rows"]
    dk.validate(rows)
    results = kit_trial.verify(rows, data)
    for k, r in results.items():
        for key, digest in r["geometry"].items():
            if kit.signature(kit.construct(r[key], rows[k]["width"], {})) != digest:
                raise ValueError("Frontage geometry changed at " + k)
    return rows, results


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    rows, results = predict()
    snapshot(
        WORK / SEALED.name,
        {
            "rows": rows,
            "source": kit.signature(rows),
            "results": results,
            "signature": kit.signature(results),
        },
    )
