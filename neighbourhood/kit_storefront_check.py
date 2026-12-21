"""Compare signed shop drawings against two municipal panoramas outside the fitting set."""

import os
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import (
    kit_axes_check,
    kit_duplex_check,
    kit_duplex_trial,
    kit_gallery_check,
    kit_parapet_trial,
    kit_register,
    kit_storefront_trial,
)
from neighbourhood import kit_district as dk

MARKS = Path(__file__).with_name("kit_storefront_marks.json")
BANDS = ((0, 330), (330, 690), (690, 1040), (1040, 1350))


def camera(k, row):
    cid = row["reserved"]
    check = dk.camera(row["face"], cid)
    image = kit_parapet_trial.image(row, check, dk.crop(row))
    match = kit_register.align(
        dk.working(k, row), check | {"image": image}, row["width"], BANDS
    )
    if not match["shift"]:
        raise ValueError("No two-view agreement for " + k)
    return check | {"label": "Check", "registered": True, "shift": match["shift"]}


def cards():
    rows, prior, results = kit_storefront_trial.replay()
    marks = dk.read(MARKS)
    if set(marks) != {k for k, r in results.items() if r["plan"]}:
        raise ValueError("Missing storefront check")
    examples = []
    for k, obs in marks.items():
        row = rows[k]
        plan = results[k]["plan"]
        view = camera(k, row)
        if view["id"] != obs["id"]:
            raise ValueError("Shop photograph differs from marked camera")

        def counts(boxes, k=k, plan=plan, view=view):
            return [
                kit_axes_check.tally(p["openings"], boxes, view["shift"])
                for p in [prior[k]["auto"], plan]
            ]

        bays = counts(obs["openings"])
        individual = counts(obs.get("individual", obs["openings"]))
        count = len(obs["openings"])
        corners = []
        if "rises" in obs:
            corners = kit_gallery_check.errors(plan["decks"], view, obs)
            fixed, fit = np.mean(corners, axis=0)
            explanation = [
                "Right stair",
                f"{plan['entry'][2]} of {obs['rises']} rises",
                f"At {plan['decks'][0][3]:.2f} m deep the two landing corners miss by {fit:.1f} px on average. At 1.35 m they miss by {fixed:.1f} px. The camera alignment includes the stair.",
            ]
        else:
            explanation = [
                "Ground windows",
                "Six behind two frames",
                "Scoring each shop window separately penalizes the two broad openings. The display bays still need masonry piers between the panes.",
            ]
        crop = [-180, -500, dk.crop(row)[2] + 360, 1550]
        examples.append(
            {
                "name": row["name"],
                "width": row["width"],
                "height": row["height"],
                "crop": crop,
                "views": [
                    kit_duplex_check.encode(row, v, crop) for v in [view, *row["views"]]
                ],
                "models": kit_duplex_trial.models(row, prior[k], plan),
                "grades": [f"{n}/{count} bays" for n, _, _ in bays],
                "counts": bays,
                "individual": individual,
                "corners": corners,
                "note": obs["note"],
                "review": [
                    [
                        "Opening groups",
                        f"{bays[0][0]} to {bays[1][0]} of {count}",
                        f"Missed groups · {bays[1][1]}. Unmatched predictions · {bays[1][2]}. The count excludes doors hidden in recesses.",
                    ],
                    [
                        "Individual openings",
                        f"{individual[0][0]} to {individual[1][0]} of {sum(individual[1][:2])}",
                        f"Missed openings · {individual[1][1]}. Unmatched predictions · {individual[1][2]}. Both views informed camera alignment.",
                    ],
                    explanation,
                ],
            }
        )
    return examples


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    examples = cards()
    for c in examples:
        print(c["name"], c["counts"], c["individual"], c["corners"])
    kit_duplex_check.write(
        examples,
        "Montreal3D-Storefronts",
        "Initial draft",
        "Shopfront",
        "The shopfront pattern fit two of seven two-storey façades. I marked the separate check photos after freezing both drafts. A match needs the same type and at least 40% intersection over union.",
        "Saint-Denis",
    )
