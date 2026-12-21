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


def use(previous, proposal):
    """Keep supported ground doors and stair routes when alternatives disagree."""
    if not proposal or kit_batch.flags(proposal):
        return False
    if not previous:
        return True
    if previous.get("flight") and not proposal.get("flight"):
        return False

    def street_doors(plan):
        return sum(o[-1] >= plan["wall"][-1] - 135 for o in kit_batch.doors(plan))

    if street_doors(previous) > street_doors(proposal):
        return False
    if kit_batch.flags(previous) or len(previous.get("decks", [])) < 2:
        return True
    if proposal.get("flight") and not previous.get("flight"):
        return True

    def span(p):
        a, b, *_ = p["decks"][0]
        return b - a

    return (
        len(proposal.get("decks", [])) >= 2 and span(proposal) > span(previous) * 1.25
    )


def complete(k, fit, views, roof):
    from neighbourhood import kit_parapet, kit_triplex_finish

    if [v["id"] for v in views] != fit["used"]:
        raise ValueError("Changed fitting cameras for " + k)
    plan = kit_triplex_finish.finish(fit["plan"], views)
    if roof and abs(roof["base"] - plan["wall"][1]) < 50:
        plan = kit_parapet.apply(plan, roof) or plan
    return plan


def choose(row, previous, fit, family):
    plan = fit["plan"]
    if fit.get("conflicts") or not use(previous["plan"], plan):
        return previous
    return {
        "family": family,
        "used": fit["used"],
        "model": kit.construct(plan, row["width"], {}),
        "plan": plan,
    }


def select():
    from neighbourhood import (
        kit_access,
        kit_axes_trial,
        kit_colonnade_trial,
        kit_portal_review,
        kit_triplex_crest,
        kit_triplex_finish,
    )

    rows, drawings, results = replay()
    all_rows, _, _ = kit_batch.cohort()
    portals = kit_trial.verify(
        kit_access.inputs()[0], dk.read(kit_portal_review.SEALED)
    )
    _, axes = kit_axes_trial.replay()
    reserved = {r["reserved"] for r in all_rows.values()}
    for k, fit in results.items():
        if not use(drawings[k]["plan"], fit["plan"]):
            continue
        row = rows[k]
        views, _ = kit_multiview.working(k, row, reserved)
        plan = complete(k, fit, views, axes[k].get("part"))
        plan = kit_triplex_finish.split(plan, portals[k]["plan"])
        drawings[k] = {
            "family": "triplex",
            "used": fit["used"],
            "model": kit.construct(plan, row["width"], {}),
            "plan": plan,
        }
    for family, study in [
        ("square columns", kit_colonnade_trial),
        ("triplex with crest", kit_triplex_crest),
    ]:
        cases, proposals = study.replay()
        for k, fit in proposals.items():
            drawings[k] = choose(cases[k], drawings[k], fit, family)
    guard(all_rows, drawings)
    return all_rows, drawings


def export():
    from collections import Counter

    rows, drawings = select()
    print(Counter(d["family"] for d in drawings.values()))
    print(Counter(tuple(kit_batch.flags(d["plan"])) for d in drawings.values()))
    print(
        "Flights",
        sum(bool(d["plan"] and d["plan"].get("flight")) for d in drawings.values()),
    )
    results = kit_batch.digest(drawings)
    for k, d in drawings.items():
        results[k].update(
            name=rows[k]["name"],
            width=rows[k]["width"],
            height=rows[k]["height"],
            plan=d["plan"],
            model=d["model"],
        )
    snapshot(
        WORK / "selected-drawings.json",
        {
            "source": kit.signature(rows),
            "signature": kit.signature(results),
            "results": results,
        },
    )


if __name__ == "__main__":
    import sys

    os.umask(0o077)
    cv.setNumThreads(2)
    if "--select" in sys.argv:
        export()
        sys.exit()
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
