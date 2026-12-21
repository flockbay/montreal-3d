"""Try stacked square columns when two projecting slab estimates disagree."""

import os
from itertools import combinations
from pathlib import Path

import cv2 as cv

from neighbourhood import (
    kit,
    kit_approach,
    kit_batch,
    kit_colonnade,
    kit_curb_trial,
    kit_multiview,
    kit_parapet,
    kit_parapet_trial,
    kit_porch,
    kit_trial,
    kit_triplex,
    kit_triplex_finish,
    kit_triplex_trial,
    kit_turn,
)
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_colonnade_fits.json")


def cohort():
    rows, _, fits = kit_triplex_trial.replay()
    selected = {
        k: r for k, r in rows.items() if fits[k]["skip"] == "uncertain balcony edges"
    }
    return selected, fits, kit_triplex_trial.cohort()[2]


def winner(ranked):
    if len(ranked) < 2:
        return
    a, b = ranked[:2]
    if (
        a["score"] > max(0.12, 1.12 * b["score"])
        and sum(v > 0.12 for v in a["votes"]) >= 2
    ):
        return a


def cover(row, views, plan):
    # The canopy projects well above the normal working crop.
    extended = [
        v
        | {
            "image": kit_parapet_trial.image(
                row, v, [0, kit_parapet.TOP, dk.crop(row)[2], 830]
            )
        }
        for v in views
    ]
    fits = [
        p
        for pair in combinations(extended, 2)
        if (p := kit_parapet.fit(row["width"], pair))
    ]
    if fits and all(
        abs(f["base"] - plan["wall"][1]) < 65
        and abs(f["center"] - fits[0]["center"]) < 40
        for f in fits
    ):
        plan = kit_parapet.apply(plan, fits[0]) or plan
    above = [
        v | {"shift": [v["shift"][0], v["shift"][1] - kit_parapet.TOP - 400]}
        for v in extended
    ]
    canopy = kit_colonnade.canopy(
        above, plan["decks"][0], min(o[2] for o in plan["openings"])
    )
    if canopy and canopy[2] > plan["wall"][1]:
        plan["decks"].append(canopy)
    return plan


def approach(row, views, plan, curb):
    if not kit_porch.doors(plan):
        return None, "no street threshold"
    deck = plan["decks"][1]
    center = (deck[0] + deck[1]) / 2
    normal = kit_triplex.frontal(views, center)
    if len(normal) < 2:
        return None, "insufficient frontal views"
    expanded = kit_approach.expanded(row, {"views": normal})
    route = winner(kit_turn.rank(deck, expanded, plan["wall"], curb))
    if not route or route["side"] == "front":
        return None, "no clear lateral route"
    grade = route["flight"][2][-1][1]
    if grade <= max(o[4] for o in plan["openings"]):
        return None, "threshold below estimated ground"
    normal.sort(key=lambda v: abs(v["pose"][0] - (center - 200) / 100) / v["pose"][2])
    crop = [-300, 200, dk.crop(row)[2] + 600, 945]
    near = [v | {"image": kit_parapet_trial.image(row, v, crop)} for v in normal[:2]]
    steps, why = kit_porch.solve(deck, grade, near)
    if not steps:
        return None, why
    if curb and (
        abs(steps["depth"] - deck[3]) > 0.24
        or steps["depth"] * 100 + (steps["rises"] - 1) * steps["going"] > curb["toe"]
    ):
        return None, "threshold or stair depth conflict"
    return kit_triplex_finish.finish(kit_porch.attach(plan, route, steps), views), None


def assemble(row, views, plan, curb):
    if not curb:
        return None, "no curb"
    draft, reason = approach(row, views, plan, curb)
    if not draft:
        return None, reason
    draft = cover(row, views, draft)
    result = kit_colonnade.attach(draft, plan["columns"])
    if not result or kit_batch.flags(result):
        return None, "entrance obstructed or disconnected"
    return result, None


def predict(k, row, prior, reserved, tree):
    views, failed = kit_multiview.working(k, row, reserved)
    used = [v["id"] for v in views]
    if used != prior["used"] or failed != prior["failed"]:
        raise ValueError("Working views changed")
    roof = kit_multiview.roof(row, views)
    plan, skip = kit_triplex.draw(row["width"], views, roof, colonnade=True)
    curb = None
    if plan:
        curb = kit_multiview.curb(row, tree)
        plan, skip = assemble(row, views, plan, curb)
    geometry = kit.signature(kit.construct(plan, row["width"], {})) if plan else None
    return {
        "used": used,
        "failed": failed,
        "plan": plan,
        "skip": skip,
        "curb": curb,
        "geometry": geometry,
    }


def verify(rows, prior, reserved, source):
    results = kit_trial.verify(rows, dk.read(source))
    for k, r in results.items():
        kit_multiview.guard(r["used"] + r["failed"], reserved)
        if r["used"] != prior[k]["used"] or r["failed"] != prior[k]["failed"]:
            raise ValueError("Changed camera list")
        if (
            r["plan"]
            and kit.signature(kit.construct(r["plan"], rows[k]["width"], {}))
            != r["geometry"]
        ):
            raise ValueError("Geometry changed for " + k)
    return rows, results


def replay():
    return verify(*cohort(), SEALED)


def freeze(rows, prior, reserved, predict, dest):
    os.umask(0o077)
    cv.setNumThreads(2)
    tree = kit_curb_trial.sidewalk_index()
    results = {}
    for k, row in rows.items():
        r = predict(k, row, prior[k], reserved, tree)
        print(k, r["skip"] or r["plan"]["decks"], flush=True)
        results[k] = r
    kit_triplex_trial.guard(rows, results)
    snapshot(
        WORK / dest.name,
        {
            "source": kit.signature(rows),
            "signature": kit.signature(results),
            "results": results,
        },
    )


if __name__ == "__main__":
    freeze(*cohort(), predict, SEALED)
