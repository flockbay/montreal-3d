"""Blind cross-street drawings, with separate reference annotations for scoring."""

from pathlib import Path

import numpy as np
from scipy.optimize import linear_sum_assignment

from neighbourhood import block_avenue, kit_balcony

CONTROLS = Path(__file__).with_name("kit_controls.json")


def group(kind):
    if kind == "garage":
        return "garage"
    return "door" if kind in kit_balcony.DOORS else "window"


def match(reference, proposals):
    """One-to-one overlap by opening type. A double door counts as one opening."""
    out = {}
    for kind in ("door", "window", "garage"):
        truth = [r[1:] for r in reference if group(r[0]) == kind]
        found = [r[1:] for r in proposals if group(r[0]) == kind]
        scores = np.zeros((len(truth), len(found)))
        for i, (a, b, c, d) in enumerate(truth):
            for j, (l, t, r, g) in enumerate(found):
                intersect = max(0, min(c, r) - max(a, l)) * max(
                    0, min(d, g) - max(b, t)
                )
                ratio = intersect / ((c - a) * (d - b) + (r - l) * (g - t) - intersect)
                if ratio >= 0.4:
                    scores[i, j] = min(scores.shape) + ratio
        indices = linear_sum_assignment(scores, maximize=True)
        correct = int(np.count_nonzero(scores[indices]))
        out[kind] = {
            "correct": correct,
            "missed": len(truth) - correct,
            "extra": len(found) - correct,
        }
    return out


def check_rows(rows):
    if not rows or any(
        len({v["id"] for v in r["views"]}) != 2 or len(r["views"]) != 2
        for r in rows.values()
    ):
        raise ValueError("Two distinct inputs required")
    block_avenue.check_split(
        {k: [v["id"] for v in r["views"]] for k, r in rows.items()},
        {k: r["reserved"] for k, r in rows.items()},
    )


def control(label):
    """Half-scale working photo coordinates, with metric slab projections."""

    def rect(a, b, c, d):
        return [a * 2, b * 2 - 400, c * 2, d * 2 - 400]

    return {
        **label,
        "wall": rect(*label["wall"]),
        "openings": [[kind, *rect(*box)] for kind, *box in label["openings"]],
        "decks": [
            [l * 2, r * 2, h * 2 - 400, z, kind]
            for l, r, h, z, kind in label.get("decks", [])
        ],
    }


def verify(rows, frozen):
    from neighbourhood import kit

    check_rows(rows)
    results = frozen["results"]
    if (
        set(results) != set(rows)
        or kit.signature(rows) != frozen["source"]
        or kit.signature(results) != frozen["signature"]
    ):
        raise ValueError("The camera selection or drawing changed after the freeze")
    return results


def infer(rows):
    from neighbourhood import (
        kit,
        kit_bay,
        kit_depth,
        kit_district,
        kit_drawing,
        kit_enclosed,
        kit_mansard,
        kit_rhythm,
        kit_stack,
    )

    check_rows(rows)
    profiles = kit_mansard.surveys([r["face"] for r in rows.values()])
    results = {}
    for key, row in rows.items():
        width = row["width"]
        views = kit_district.working(key, row)
        if row["name"] in profiles:
            views[0]["roofProfile"] = profiles[row["name"]]
        reason = kit.reason(views, width)
        plan = None if reason else kit_rhythm.fit(width, views, row["height"])
        mode = "Paired and triple doors" if plan else "Opening detector"
        bay = None
        if plan is None and reason is None:
            plan = kit_drawing.draw(width, views, row["height"])
            if plan:
                detected = kit_bay.fit(width, views, row["height"])
                if detected and kit_stack.insert_bay(plan, detected["opening"]):
                    bay = detected
                    mode = (
                        "Glass blocks"
                        if bay["material"] == "glass-block"
                        else "Glazed stairwell"
                    )
                elif not plan["decks"]:
                    decks = kit_stack.fit(width, views)
                    if decks:
                        kit_stack.attach(plan, decks)
                        mode = "Stacked balconies"
        parts = {}
        if plan:
            for family, mod in (
                ("enclosed", kit_enclosed),
                ("balcony", kit_depth),
                ("mansard", kit_mansard),
            ):
                if (bay and family == "enclosed") or (
                    mode == "Stacked balconies" and family == "balcony"
                ):
                    continue
                part = mod.fit(plan, width, views)
                if part:
                    parts[family] = part
        results[key] = {
            "auto": plan,
            "mode": mode,
            "bay": bay,
            "parts": parts,
            "reason": reason or (None if plan else "Too little evidence for openings"),
        }
    return results


def assemble(plan, pieces):
    used = set()
    for piece in pieces["slabs"]:
        l, r, y, _z, _ = piece["deck"]
        matches = [
            i
            for i, d in enumerate(plan["decks"])
            if i not in used
            and d[4] == "plain"
            and abs(d[2] - y) <= 65
            and min(r, d[1]) > max(l, d[0])
        ]
        if len(matches) != 1:
            raise ValueError("No unique receiving slab")
        i = matches[0]
        used.add(i)
        a, b, h, _, _ = plan["decks"][i]
        plan["decks"][i] = list(piece["deck"])
        for op in plan.get("openings", []):
            if (
                group(op[0]) == "door"
                and a <= (op[1] + op[3]) / 2 <= b
                and abs(op[4] - h) < 25
            ):
                op[4] = y
        if "flight" in plan:
            start = plan["flight"][2][0]
            if abs(start[1] - h) <= 5 and abs(start[0] - b) <= 5:
                start[:2] = [r, y]
    if "bay" in pieces:
        (opening,) = [o for o in plan["openings"] if o[0] == "stair"]
        opening[1:] = pieces["bay"]["opening"]


def freeze():
    from neighbourhood import kit, kit_district
    from neighbourhood.block_architect_report import read

    rows = kit_district.examples()
    kit_district.validate(rows)
    results = infer(rows)
    controls = read(CONTROLS)
    parts = kit_district.library()
    for k, result in results.items():
        result["review"] = control(controls[k]) if k in controls else None
        result["library"] = parts[k]
        if result["review"]:
            plan = result["review"]
            assemble(plan, parts[k])
            if "flight" in plan:
                for deck in plan["decks"]:
                    if deck[2] == plan["flight"][2][0][1]:
                        deck[4] = "access"
                        plan["access"] = "right"
        models = build(rows[k], result)
        result["geometry"] = kit.signature(models)
    return {
        "source": kit.signature(rows),
        "results": results,
        "signature": kit.signature(results),
    }


def build(row, result):
    from neighbourhood import kit

    w = row["width"]
    shell = {
        "wall": [200, int(860 - 100 * row["height"]), round(w * 100 + 200), 860],
        "openings": [],
        "brick": "#bcb8b0",
        "stone": "#c8c4b9",
        "iron": "#443e35",
        "trim": "#aea99e",
    }
    reference = kit.construct(result["review"] or shell, w, {})
    if "bay" in result["library"]:
        from neighbourhood.kit_district import decorate_bay

        decorate_bay(reference, result["review"], w, result["library"]["bay"])
    auto = kit.construct(result["auto"] or shell, w, result["parts"])
    if result.get("bay"):
        from neighbourhood.kit_district import decorate_bay

        decorate_bay(auto, result["auto"], w, result["bay"])
    return [auto, reference]


if __name__ == "__main__":
    import json
    import os

    from neighbourhood.kit_probe import WORK

    os.umask(0o077)
    WORK.mkdir(exist_ok=True, parents=True)
    (WORK / "proposals.json").write_text(
        json.dumps(freeze(), indent=2, allow_nan=False, ensure_ascii=False)
    )
