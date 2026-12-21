"""Compare two frozen drawings with other panoramas and replay a balcony control."""

import math
import os
from copy import deepcopy
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch
from neighbourhood import (
    kit,
    kit_axes_check,
    kit_axes_trial,
    kit_duplex_check,
    kit_gallery_check,
    kit_multiview,
    kit_parapet,
    kit_storefront_check,
)
from neighbourhood import kit_district as dk

MARKS = Path(__file__).with_name("kit_multiview_marks.json")


def score(view, obs, before, after):
    if view["id"] != obs["id"]:
        raise ValueError("Wrong check camera")
    return [
        kit_axes_check.tally(
            (p or {}).get("openings", []), obs["openings"], view["shift"]
        )
        for p in [before, after]
    ]


def comparison(k, row, r, baseline, obs):
    view = kit_storefront_check.camera(k, row)
    plan = r["plan"]
    counts = score(view, obs, baseline["auto"], plan)
    total = len(obs["openings"])
    labels = [f"{hit}/{total} matched" for hit, _, _ in counts]
    if not baseline["auto"]:
        labels[0] = "No drawing"
    review = [
        [
            "Visible openings",
            f"{counts[0][0]} to {counts[1][0]} of {total}",
            f"Missed · {counts[1][1]}. Unmatched predictions · {counts[1][2]}. I used {len(r['views'])} municipal views to fit the model and marked one separate view after freezing it.",
        ]
    ]
    corners = []
    if "corners" in obs:
        corners = kit_gallery_check.errors(r["slabs"], view, obs)
        x, y, z = plan["flight"][2][-1]
        u, b = arch.project(x, y, z / 100, view["pose"], view["shift"])
        miss = math.dist([u, b + 400], [2 * t for t in obs["foot"]])
        fixed, measured = np.array(corners).T
        review.extend(
            [
                [
                    "Left corners",
                    f"{fixed.mean():.1f} to {measured.mean():.1f} px",
                    f"Compared with a fixed 1.35 m depth, the upper miss shrank from {fixed[0]} to {measured[0]} px. The lower miss grew from {fixed[1]} to {measured[1]} px.",
                ],
                [
                    "Front stair",
                    f"{miss:.0f} px off at the foot",
                    f"The measured projections are {r['slabs'][0][3]:.2f} and {r['slabs'][1][3]:.2f} m. The lower landing extends to the outside door. The step counts are estimates.",
                ],
            ]
        )
    else:
        review.extend(
            [
                [
                    "Street entrance",
                    "Two uncertain openings",
                    "The doorway below the diamond has a deep reveal. The model treats both dark openings as doors. The three unmatched proposals include a partly hidden basement window.",
                ],
                [
                    "Upper floor",
                    "Five window pairs",
                    "The spaces between lintel shadows separate the openings. The model fits the horizontal glazing bars and the diamond separately.",
                ],
            ]
        )
    crop = [-180, -530, dk.crop(row)[2] + 360, 1610]
    views = [view]
    for j, v in enumerate(r["views"]):
        views.append(
            dk.camera(row["face"], v["id"])
            | v
            | {"registered": True, "label": f"Fit {j + 1}"}
        )
    return {
        "name": row["name"],
        "width": row["width"],
        "height": row["height"],
        "crop": crop,
        "views": [kit_duplex_check.encode(row, v, crop) for v in views],
        "models": kit_multiview.models(row, baseline, plan),
        "grades": labels,
        "counts": counts,
        "corners": corners,
        "note": obs["note"],
        "review": review,
    }


def balcony(k, row, slabs):
    _, grids = kit_axes_trial.replay()
    original = grids[k]
    grid = deepcopy(original["grid"])
    crop = [-180, -530, dk.crop(row)[2] + 360, 1610]
    obs = dk.read(kit_axes_check.CHECKS)[k]
    view = kit_storefront_check.camera(k, row)
    corners = kit_gallery_check.errors(slabs, view, obs)
    old = np.mean(kit_gallery_check.errors(grid["decks"], view, obs), axis=0)[1]
    revised = np.mean(corners, axis=0)[1]
    for prev, now in zip(grid["decks"], slabs, strict=True):
        for o in grid["openings"]:
            if o[-1] == prev[2]:
                o[-1] = now[2]
    grid["decks"] = slabs
    model = kit.construct(kit_parapet.apply(grid, original["part"]), row["width"], {})
    return {
        "name": row["name"],
        "width": row["width"],
        "height": row["height"],
        "crop": crop,
        "views": [kit_duplex_check.encode(row, v, crop) for v in [view, *row["views"]]],
        "models": [kit_axes_trial.models(row, original)[1], model],
        "grades": [f"{n:.1f} px" for n in [old, revised]],
        "counts": score(view, obs, original["grid"], grid),
        "corners": corners,
        "note": "The decks now have different depths. The middle doorway and the staircase are still missing. This reuses a check image from the window grid trial.",
        "review": [
            [
                "Mean corner miss",
                f"{old:.1f} to {revised:.1f} px",
                "Three visible ends. The fourth is behind branches. This is a development comparison.",
            ],
            [
                "Projection",
                f"{slabs[0][3]:.2f} and {slabs[1][3]:.2f} m",
                "Five fitting cameras supplied separate estimates for the two slabs. The check view needed broad alignment strips including the balcony edges.",
            ],
            [
                "Side entrance",
                "Withheld",
                "No consistent transom at the outer edge. Only the balcony measurements replace the previous drawing.",
            ],
        ],
    }


def cards():
    rows, prior, results = kit_multiview.replay()
    marks = dk.read(MARKS)
    if set(marks) != {k for k, r in results.items() if r["plan"]}:
        raise ValueError("Missing photo checks")
    examples = [
        comparison(k, rows[k], results[k], prior[k], obs) for k, obs in marks.items()
    ]
    examples.extend(
        balcony(k, rows[k], r["slabs"])
        for k, r in results.items()
        if r["slabs"] and not r["plan"]
    )
    return examples


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    examples = cards()
    for c in examples:
        print(c["name"], c["counts"], c["corners"])
    kit_duplex_check.write(
        examples,
        "Montreal3D-MultipleAngles",
        "Earlier",
        "Multi-view",
        "The two drawing patterns fit two of ten candidates. Each visible opening gets one match of the same type at 40% overlap or more by intersection over union. The final example tests balcony depth only. Lower pixel errors are better.",
        "Villeray",
    )
