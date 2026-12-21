"""Assemble one private drawing per frontage from the frozen municipal trials."""

import os
from collections import Counter
from pathlib import Path

import cv2 as cv
from neighbourhood import (
    kit,
    kit_access,
    kit_approach,
    kit_axes_trial,
    kit_columns,
    kit_crest,
    kit_curb_trial,
    kit_frontage_trial,
    kit_ledge,
    kit_parapet,
    kit_piers_trial,
    kit_rail_trial,
    kit_storefront_trial,
    kit_treads,
    kit_trial,
    kit_turn,
    kit_turn_trial,
)
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_batch_fits.json")


def longest(rows):
    walls = {}
    for k, r in rows.items():
        name = r["name"]
        if name not in walls or r["width"] > rows[walls[name]]["width"]:
            walls[name] = k
    return list(walls.values())


def doors(plan):
    return [
        o for o in (plan or {}).get("openings", []) if kit_trial.group(o[0]) == "door"
    ]


def prefer_grid(initial, grid):
    if not grid:
        return False
    if not initial:
        return True
    if doors(initial) and not doors(grid):
        return False
    if kit_turn.eligible(initial) and not kit_turn.eligible(grid):
        return False
    return True


def flags(plan):
    if not plan:
        return ["no drawing"]
    grade = plan["wall"][-1]
    # Ground entrances can sit on a low platform. Upper door centres need a slab.
    issues = []
    if not any(ground >= grade - 135 for *_, ground in doors(plan)):
        issues.append("no street door")
    for _, l, _, r, h in doors(plan):
        if h >= grade - 135:
            continue
        support = any(
            a <= (l + r) / 2 <= b and abs(y - h) <= 20 and kind != "canopy"
            for a, b, y, _, kind in plan.get("decks", [])
        )
        if not support and "returnEdge" in plan:
            left, right, y, *_ = plan["decks"][1]
            support = (
                min(plan["returnEdge"], left)
                <= (l + r) / 2
                <= max(plan["returnEdge"], right)
                and abs(y - h) <= 20
            )
        if not support:
            issues.append("unsupported upper door")
            break
    return issues


def exclude_checks(rows, used):
    checks = {r["reserved"] for r in rows.values()}
    for k, ids in used.items():
        if set(ids) & checks or len(ids) != len(set(ids)):
            raise ValueError("Invalid working cameras for " + k)


def cohort():
    rows, first, _ = kit_access.inputs()
    joined, wings = kit_frontage_trial.replay()
    rows.update(joined)
    for k, r in wings.items():
        first[k] = {"auto": r["generic"], "parts": {}}
    selected = {k: rows[k] for k in longest(rows)}
    dk.validate(selected)
    return selected, first, wings


def multiview(rows):
    _, (_, frozen), parts = kit_approach.replay()
    for k, part in parts.items():
        record = frozen[k]
        row = rows[k]
        plan = record["plan"]
        if part["treads"]:
            plan = kit_treads.apply(plan, part["treads"])
            plan = kit_parapet.apply(plan, kit_crest.fit(row, record)) or plan
            model = kit.construct(plan, row["width"], {})
        else:
            model = kit_approach.build(row, plan, part)
        yield (
            k,
            {
                "plan": plan,
                "model": model,
                "family": "flank" if "flank" in plan else "ribbon",
                "used": [v["id"] for v in record["views"]],
            },
        )


def shops():
    rows, parts, grades, rails = kit_rail_trial.replay()
    _, _, fits = kit_storefront_trial.replay()
    for k, row in rows.items():
        if not fits[k]["plan"]:
            continue
        if rails[k]:
            plan, model = kit_rail_trial.model(row, parts[k], grades[k], rails[k])
        else:
            plan, model = kit_piers_trial.assemble(row, fits[k]["plan"], parts[k])
        yield (
            k,
            {
                "plan": plan,
                "model": model,
                "family": "storefront",
                "wing": parts[k]["wing"],
            },
        )


def duplexes():
    rows, original, fits = kit_ledge.replay()
    columns = kit_columns.replay(rows, original, fits)
    for k, row in rows.items():
        plan = fits[k] or original[k]["plan"]
        if not plan:
            continue
        if columns[k]:
            plan = kit_columns.attach(plan, columns[k])
        yield (
            k,
            {
                "plan": plan,
                "model": kit.construct(plan, row["width"], {}),
                "family": "duplex",
            },
        )


def assemble():
    rows, first, wings = cohort()
    _, grids = kit_axes_trial.replay()
    _, routes, grades = kit_curb_trial.replay()
    _, anchors = kit_turn_trial.cohort()
    drawings = {}
    for k, row in rows.items():
        initial = first[k]["auto"]
        plan = initial
        family = "opening detector"
        parts = first[k]["parts"]
        if k in wings:
            plan = wings[k]["automatic"]
            family = "joined wall"
        elif prefer_grid(initial, grids[k]["grid"]):
            plan = kit_parapet.apply(grids[k]["grid"], grids[k]["part"])
            family = "window grid"
            parts = {}
        elif first[k]["mode"] == "Paired and triple doors":
            family = "paired doors"
        if k in anchors and anchors[k] == plan:
            plan = kit_turn.attach(plan, grades[k]["fit"] or routes[k])
        model = kit.construct(plan, row["width"], parts) if plan else None
        drawings[k] = {"plan": plan, "family": family, "model": model}
    specialists = set()
    for source in [duplexes(), shops(), multiview(rows)]:
        for k, candidate in source:
            if k in specialists or k not in rows:
                raise ValueError("Ambiguous specialist fit for " + k)
            specialists.add(k)
            drawings[k] = candidate
    for k, record in drawings.items():
        record.setdefault("used", [v["id"] for v in rows[k]["views"]])
    exclude_checks(rows, {k: r["used"] for k, r in drawings.items()})
    return rows, drawings


def digest(drawings):
    return {
        k: {
            "family": d["family"],
            "used": d["used"],
            "issues": flags(d["plan"]),
            "geometry": kit.signature(d["model"]),
            "drawing": kit.signature(d["plan"]),
        }
        for k, d in drawings.items()
    }


def replay():
    rows, drawings = assemble()
    verified = kit_trial.verify(rows, dk.read(SEALED))
    if verified != digest(drawings):
        raise ValueError("Batch predictions changed")
    return rows, drawings


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    rows, drawings = assemble()
    results = digest(drawings)
    frozen = {
        "source": kit.signature(rows),
        "results": results,
        "signature": kit.signature(results),
    }
    kit_trial.verify(rows, frozen)
    snapshot(WORK / SEALED.name, frozen)
    print(Counter(r["family"] for r in results.values()))
    print(Counter(tuple(r["issues"]) for r in results.values()))
    print(
        "Flights",
        sum(bool(r["plan"] and r["plan"].get("flight")) for r in drawings.values()),
    )
