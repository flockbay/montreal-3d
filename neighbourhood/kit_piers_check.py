"""Development comparison using the same two commercial check photographs."""

import os

import cv2 as cv
import numpy as np

from neighbourhood import (
    kit,
    kit_axes_check,
    kit_duplex_check,
    kit_gallery_check,
    kit_parapet_trial,
    kit_piers,
    kit_piers_trial,
    kit_return,
    kit_shop_grade,
    kit_storefront_check,
)
from neighbourhood import kit_district as dk


def colors(palette):
    return np.array([list(bytes.fromhex(palette[m][1:])) for m in ("brick", "stone")])


def cards():
    rows, source, parts, results = kit_shop_grade.replay()
    marks = dk.read(kit_storefront_check.MARKS)
    output = []
    for k, obs in reversed(list(marks.items())):
        row = rows[k]
        part = parts[k]
        initial = source[k]["plan"]
        proposal = results[k] or source[k]
        plan, model = kit_piers_trial.assemble(row, proposal["plan"], part)
        view = kit_storefront_check.camera(k, row)
        if view["id"] != obs["id"]:
            raise ValueError("Camera differs from the marked shop")
        predictions = kit_return.project(plan, part["wing"], view)
        boxes = obs.get("individual", obs["openings"])
        counts = [
            kit_axes_check.tally(p, boxes, view["shift"])
            for p in [initial["openings"], predictions]
        ]
        image = kit_parapet_trial.image(row, view, dk.crop(row))
        reference = colors(kit_piers.palette(initial, [view | {"image": image}]))
        tones = [
            round(float(np.abs(colors(p) - reference).mean()), 1)
            for p in (initial, plan)
        ]
        errors = []
        if part["wing"]:
            note = "The small window sits behind the shop wall. The recess below is visible, but the view into it is blocked. Its back wall is an estimate."
            piers = part["piers"]
            feature = [
                "Recessed wing",
                f"{part['wing']['depth']:.2f} m behind the wall",
                f"{piers['support']} of 8 observations suggest solid dividers. The model uses {piers['width']} cm piers. Their measured width includes part of the trim.",
            ]
        else:
            errors = [
                round(
                    float(
                        np.mean(
                            kit_gallery_check.errors(p["decks"], view, obs), axis=0
                        )[1]
                    ),
                    1,
                )
                for p in [initial, plan]
            ]
            note = "The stair count now agrees with the photo. The landing shifted too far forward. The left step depth also changed and remains uncertain."
            a, b = proposal["steps"]["spread"]
            feature = [
                "Right stair",
                f"{initial['entry'][2]} to {plan['entry'][2]} rises",
                f"I counted {obs['rises']} rises. Mean corner error rose from {errors[0]} to {errors[1]} px. Plausible sidewalk heights span {b - a} cm.",
            ]
        crop = [-180, -500, dk.crop(row)[2] + 360, 1550]
        output.append(
            {
                "name": row["name"],
                "width": row["width"],
                "height": row["height"],
                "crop": crop,
                "models": [kit.construct(initial, row["width"], {}), model],
                "views": [
                    kit_duplex_check.encode(row, v, crop) for v in [view, *row["views"]]
                ],
                "grades": [f"{s}/{len(boxes)} matched" for s, _, _ in counts],
                "counts": counts,
                "cornerErrors": errors,
                "toneErrors": tones,
                "note": note,
                "review": [
                    [
                        "Visible openings",
                        f"{counts[0][0]} to {counts[1][0]} of {len(boxes)}",
                        f"Missed openings · {counts[1][1]}. Unmatched predictions · {counts[1][2]}. Each separate masonry opening counts once.",
                    ],
                    feature,
                    [
                        "Wall colour",
                        f"{tones[0]} to {tones[1]} levels",
                        "Mean absolute RGB difference on a 0–255 scale between the brick and stone swatches and the check photo. Lighting affects the result.",
                    ],
                ],
            }
        )
    return output


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    examples = cards()
    for c in examples:
        print(c["name"], c["counts"], c["toneErrors"], c["cornerErrors"])
    kit_duplex_check.write(
        examples,
        "Montreal3D-ShopDetails",
        "Shopfront",
        "Detail fit",
        "I revisited two known misses. The geometry comes from the working photos. I reused the check views to measure the changes, so this is a development comparison. An opening must match the type and overlap by at least 40% intersection over union.",
        "Saint-Denis",
    )
