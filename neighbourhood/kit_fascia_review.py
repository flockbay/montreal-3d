"""Evaluate fascia triangulation against corner marks and build private comparisons."""

import copy
import os
from pathlib import Path

import cv2 as cv

from neighbourhood import kit, kit_access, kit_fascia, kit_portal_review
from neighbourhood import kit_district as dk
from neighbourhood.kit_access import inputs
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_fascia_fits.json")


def layout(k, base, notes):
    if k in notes:
        return base[k]["auto"]
    return dk.read(kit_portal_review.SEALED)["results"][k]["plan"]


def annotations():
    return inputs()[2] | {
        "front-137": {
            "route": "left",
            "rises": 2,
            "offset": 10,
            "rail": "#332927",
            "trim": "#b4a895",
            "brick": "#563a34",
            "door": "#cea968",
            "corners": [[254, 842, 838], [292, 842, 870]],
        },
        "front-162": {"corners": [[460, 800, 878], [636, 800, 1070]]},
        "front-164": {
            "route": "right",
            "rises": 2,
            "offset": 0,
            "rail": "#312b2c",
            "trim": "#efe7cb",
            "brick": "#855d4c",
            "door": "#696b6a",
            "corners": [[406, 818, 986], [168, 810, 772]],
        },
    }


def freeze():
    rows, base, notes = inputs()
    results = {}
    for k in sorted(set(notes) | set(kit_portal_review.replay(rows))):
        p = layout(k, base, notes)
        center = sum(p["wall"][::2]) // 2
        ys = [p["openings"][i][4] for i in (1, 5)]
        results[k] = kit_fascia.find(dk.working(k, rows[k]), center, ys)
    snapshot(
        WORK / SEALED.name,
        {
            "source": kit.signature(rows),
            "results": results,
            "signature": kit.signature(results),
        },
    )


def frozen(rows):
    f = dk.read(SEALED)
    if f["source"] != kit.signature(rows) or f["signature"] != kit.signature(
        f["results"]
    ):
        raise ValueError("Changed fascia inputs or results")
    return f["results"]


def connect(source, decks, note):
    plan = copy.deepcopy(source)
    upper, middle = decks
    floors = sorted({o[2] for o in plan["openings"]})
    if len(floors) != 3:
        raise ValueError("Expected three courses")
    dual = any(o[0] == "panel" for o in plan["openings"])
    threshold = (
        2 * middle[2] - upper[2]
        if dual
        else next(o[4] for o in plan["openings"] if o[0] == "double")
    )
    for o in plan["openings"]:
        floor = floors.index(o[2])
        bottom = [upper[2], middle[2], threshold][floor]
        if dual:
            o[2] = bottom - [220, 234, 230][floor]
            o[4] = o[2] + 176 if o[0] == "sash" else bottom
        elif o[0] != "sash":
            o[4] = bottom
    if dual:
        plan.update(door=note["door"], lintel=False)
    plan = kit_access.connect(plan, upper, middle, threshold, note)
    if dual:
        panels = [o for o in plan["openings"] if o[0] == "panel"]
        left = min(o[1] for o in panels) - 6
        right = max(o[3] for o in panels) + 6
        plan["entry"] = [(left + right) // 2, right - left, note["rises"]]
    return plan


def measurements():
    rows, _, _ = inputs()
    labels = annotations()
    comparisons = {}
    for k, decks in frozen(rows).items():
        if not decks:
            continue
        points = [[l, y - 400, r, y - 400] for l, y, r in labels[k]["corners"]]
        slab = dk.slab(rows[k], points)
        if not slab:
            raise ValueError("Missing reference for " + k)
        _, _, h, z, _ = decks[1]
        comparisons[k] = {
            "fit": z,
            "marks": float(slab["projection"]),
            "heightError": h - slab["deck"][2],
        }
    return comparisons


def cards():
    from neighbourhood import kit_crosscheck, kit_review, kit_trial

    rows, base, notes = inputs()
    labels = annotations()
    measures = measurements()
    fits = frozen(rows)
    results = []
    for k in sorted(measures, key=lambda k: k in notes):
        row = rows[k]
        w = row["width"]
        source = layout(k, base, notes)
        plan = connect(source, fits[k], labels[k])
        old = kit_trial.build(row, base[k] | {"review": None, "library": {}})[0]
        revised = kit.construct(plan, w, {})
        check, _ = kit_crosscheck.reserve(k, row)
        views = [
            v | {"photo": kit_review.encode(dk.DIST / f"{k}-{i}.jpg")}
            for i, v in enumerate(row["views"])
        ]
        views.append(check)
        comp = measures[k]
        d = comp["fit"]
        first = "One shared entrance" if k in notes else "Two separate entrances"
        results.append(
            {
                "name": row["name"],
                "width": w,
                "height": row["height"],
                "crop": dk.crop(row),
                "views": views,
                "models": [old, revised],
                "grades": [kit_crosscheck.stats(old), f"{d:.2f} m landing"],
                "note": f"{first}. The fit uses two photos. I estimated the stair route, ground steps and colours by eye.",
                "review": [
                    [
                        "Balcony depth",
                        f"{fits[k][0][3]:.2f} m above · {d:.2f} m below",
                        "The two front edges were measured separately. I assumed the ground platform reaches as far as the lower balcony.",
                    ],
                    [
                        "Corner check",
                        f"{comp['marks']:.2f} m from my marks",
                        f"The automatic landing height differs by {abs(comp['heightError'])} cm. Both estimates use the same photos.",
                    ],
                    [
                        "First drawing",
                        kit_crosscheck.stats(old),
                        "The computer found the paired street entrances from window spacing and door frames."
                        if k not in notes
                        else "The first drawing already had the paired upper doors and triple landing.",
                    ],
                    [
                        "Third view",
                        "Registered" if check["registered"] else "Approximate",
                        "I had seen this angle before the depth experiment. The overlay can drift, especially behind trees.",
                    ],
                ],
            }
        )
    return results


def gallery():
    import re

    dest = Path.home() / "Downloads/Montreal3D-BalconyDepth.html"
    dk.report.write_gallery(cards(), dest)
    html = dest.read_text().replace('first + " → " + (grade ?? "pending")', "first")
    html = html.replace('v.name.split(" ")[0]', "v.name").replace(
        "Façade study", "Balconies in Villeray"
    )
    html = html.replace(
        'orbit ? "Free orbit" : "Registered camera"',
        'orbit ? "Free orbit" : v.registered ? "Registered camera" : "Approximate camera"',
    )
    html = html.replace("</style>", " #jump{max-width:min(54vw,365px)} </style>")
    html = re.sub(
        '(<details id="features".*?<p>).*?</p>',
        r"\1The two photos agreed on five of ten balcony stacks. These are the five that produced estimates. The other five had too little evidence. The measurements are provisional.</p>",
        html,
        flags=re.DOTALL,
        count=1,
    )
    dest.write_text(html)


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--freeze", action="store_true")
    os.umask(0o077)
    cv.setNumThreads(2)
    if parser.parse_args().freeze:
        freeze()
    else:
        gallery()
