"""Development trial for a sheltered entrance and a stair landing with two depths."""

import math
import os
import sys
from pathlib import Path

import cv2 as cv

from neighbourhood import block_architect as arch
from neighbourhood import (
    kit,
    kit_crest,
    kit_duplex_check,
    kit_gallery_check,
    kit_multiview,
    kit_multiview_check,
    kit_parapet,
    kit_parapet_trial,
    kit_passage,
    kit_register,
    kit_treads,
)
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_approach_fits.json")


def expanded(row, result):
    views = []
    for saved in result["views"]:
        v = dk.camera(row["face"], saved["id"])
        crop = [-550, 200, dk.crop(row)[2] + 1100, 980]
        im = kit_parapet_trial.image(row, v, crop)
        dx, dy = saved["shift"]
        views.append(
            v | {"registered": True, "image": im, "shift": [dx + 550, dy - 600]}
        )
    return views


def build(row, plan, part):
    if part["passage"]:
        return kit_passage.build(plan, row["width"], part["passage"])
    revised = kit_treads.apply(plan, part["treads"]) if part["treads"] else plan
    return kit.construct(revised, row["width"], {})


def predict(rows, frozen):
    _, _, reserved = kit_multiview.cohort()
    proposals = {}
    for k, record in frozen.items():
        plan = record["plan"]
        if not plan:
            continue
        row = rows[k]
        views, _ = kit_multiview.working(k, row, reserved)
        if [(v["id"], v["shift"]) for v in views] != [
            (v["id"], v["shift"]) for v in record["views"]
        ]:
            raise ValueError("Working views changed")
        part = {"passage": None, "treads": None}
        if "flank" in plan and "flight" in plan and record["curb"]:
            part["treads"] = kit_treads.fit(
                plan, expanded(row, record), record["curb"]["toe"]
            )
        else:
            options = [p for o in plan["openings"] if (p := kit_passage.fit(o, views))]
            if len(options) == 1:
                part["passage"] = options[0]
        proposals[k] = part | {"geometry": kit.signature(build(row, plan, part))}
    return proposals


def replay():
    rows, prior, frozen = kit_multiview.replay()
    data = dk.read(SEALED)
    if data["source"] != kit.signature(frozen) or data["signature"] != kit.signature(
        data["results"]
    ):
        raise ValueError("Source or approach changed")
    results = data["results"]
    if set(results) != {k for k, r in frozen.items() if r["plan"]}:
        raise ValueError("Incomplete approaches")
    for k, p in results.items():
        if kit.signature(build(rows[k], frozen[k]["plan"], p)) != p["geometry"]:
            raise ValueError("Changed geometry")
    return rows, (prior, frozen), results


def misses(plan, view, obs):
    if obs["id"] != view["id"]:
        raise ValueError("Wrong camera")

    def error(pt, mark):
        x, y, z = pt
        u, v = arch.project(x, y, z / 100, view["pose"], view["shift"])
        return round(math.dist([u, v + 400], [2 * a for a in mark]), 1)

    left = plan.get("returnEdge", plan["decks"][1][0])
    top, foot = plan["flight"][2]
    return [error([left, *top[1:]], obs["corners"][2]), error(foot, obs["foot"])]


def other_angles(k, row, plan, card):
    marks = dk.read(SEALED.with_name("kit_approach_checks.json"))[k]
    audit = dk.inventory(int(k.split("-")[1]))[2]
    if set(marks) != set(audit) - {row["reserved"]}:
        raise ValueError("Incomplete camera audit")
    kit_multiview.guard([v["id"] for v in card["views"]], set(marks))
    card.update(otherCorners=[], unregistered=[])
    views = dk.working(k, row)
    for i, (cid, obs) in enumerate(marks.items(), 2):
        v = dk.camera(row["face"], cid)
        image = kit_parapet_trial.image(row, v, dk.crop(row))
        reg = kit_register.align(
            views, v | {"image": image}, row["width"], kit_multiview.BANDS
        )
        if not reg["shift"]:
            card["unregistered"].append(cid)
            continue
        v.update(label=f"Check {i}", registered=True, shift=reg["shift"])
        card["views"].append(kit_duplex_check.encode(row, v, card["crop"]))
        if "corners" in obs:
            if obs["corners"][2] is not None:
                raise ValueError("Left corner lies on the short return")
            card["otherCorners"].extend(
                kit_gallery_check.errors(plan["decks"][:2], v, obs | {"id": cid})
            )


def cards():
    rows, (prior, frozen), results = replay()
    marks = dk.read(kit_multiview_check.MARKS)
    examples = []
    for k, part in results.items():
        row = rows[k]
        plan = frozen[k]["plan"]
        card = kit_multiview_check.comparison(k, row, frozen[k], prior[k], marks[k])
        revised = build(row, plan, part)
        card["models"] = [card["models"][1], revised]
        if part["treads"]:
            t = part["treads"]
            old, new = [
                misses(p, card["views"][0], marks[k])
                for p in (plan, kit_treads.apply(plan, t))
            ]
            card.update(
                errors=[old, new],
                grades=[f"{values[1]:.1f} px at foot" for values in [old, new]],
                note="The front stair starts on a shallower return beside the main balcony. Check 2 shows a railing shadow below the upper balcony. I could not confirm another exterior flight. This comparison reuses the check photo that exposed the error.",
                review=[
                    [
                        "Landing corner",
                        f"{old[0]} to {new[0]} px",
                        f"The stair starts {t['start'] / 100:.2f} m out from the wall. The main balcony projects {plan['decks'][1][3]:.2f} m.",
                    ],
                    [
                        "Foot of stair",
                        f"{old[1]} to {new[1]} px",
                        "The foot error is from the first check photo. Six fitting views supply the upper tread edges. Cars hide much of the bottom.",
                    ],
                    [
                        "Estimated rises",
                        f"{plan['flight'][0]} to {t['count']}",
                        "The street curb sets the grade. Cars obscure the last treads, so the count remains an estimate.",
                    ],
                ],
            )
        elif part["passage"]:
            p = part["passage"]
            card.update(
                grades=["Flush entrance", f"{p['depth']:.2f} m recess"],
                note="Choose Fit 2 to see the door at the back of the left passage. Two working cameras show the floor turning into the side wall. The check photos hide the far end. A third angle failed alignment.",
                review=[
                    [
                        "Recess",
                        f"{p['depth']:.2f} m estimated",
                        "This depth comes from the diagonal floor edges. It has no independent depth check.",
                    ],
                    [
                        "Door leaf",
                        "Approximate",
                        "The model places a regular door at the back of the passage. The narrow opening below the diamond is still ambiguous.",
                    ],
                    [
                        "Visible windows",
                        "12 of 12",
                        "The check counts exclude the two entrances and one partly hidden basement window.",
                    ],
                ],
            )
        else:
            continue
        other_angles(
            k,
            row,
            kit_treads.apply(plan, part["treads"]) if part["treads"] else plan,
            card,
        )
        if card["otherCorners"]:
            fixed, measured = [
                sum(values) / len(values)
                for values in zip(*card["otherCorners"], strict=True)
            ]
            card["review"].append(
                [
                    "Two extra checks",
                    f"{fixed:.1f} to {measured:.1f} px",
                    "Against a fixed 1.35 m depth, two corners improved and three got worse. The foot and left return are obscured.",
                ]
            )
        crest = kit_crest.fit(row, frozen[k])
        if crest and part["treads"]:
            proposal = kit_parapet.apply(kit_treads.apply(plan, part["treads"]), crest)
            if proposal:
                card["crest"] = crest
                card["models"][1] = kit.construct(proposal, row["width"], {})
                card["review"].append(
                    [
                        "Roof silhouette",
                        f"{crest['rise'] / 100:.2f} m rise",
                        "Separate camera pairs show a raised centre. The curve is approximate. The metal ornament and decorative stonework are absent.",
                    ]
                )
        examples.append(card)
    return examples


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    if sys.argv[1:] == ["freeze"]:
        rows, _, frozen = kit_multiview.replay()
        proposals = predict(rows, frozen)
        snapshot(
            WORK / SEALED.name,
            {
                "source": kit.signature(frozen),
                "signature": kit.signature(proposals),
                "results": proposals,
            },
        )
    else:
        examples = cards()
        for c in examples:
            print(c["name"], c["grades"], c.get("errors"))
        kit_duplex_check.write(
            examples,
            "Montreal3D-StreetLevel",
            "First fit",
            "Refined",
            "Both refinements use the original working views. I had already examined the two check photos. These results show how the drawings changed during development.",
            "Villeray",
        )
