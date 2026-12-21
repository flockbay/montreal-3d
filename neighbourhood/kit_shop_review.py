"""Compare the automatic street draft with the full shopfront experiment."""

import math
import os

import cv2 as cv
import numpy as np

from neighbourhood import (
    kit,
    kit_axes_check,
    kit_duplex_check,
    kit_gallery_check,
    kit_piers_trial,
    kit_rail_trial,
    kit_return,
    kit_storefront_check,
    kit_storefront_trial,
)
from neighbourhood import kit_district as dk
from neighbourhood.block_architect import project


def rail_errors(plan, view, marks):
    x, w, n = plan["entry"]
    _, _, level, z, _ = plan["decks"][-1]
    total = (n - 1) / n
    drop = (plan["wall"][3] - level) * total
    depth = (n - 1) * plan["going"] / 100
    errors = []
    for t in range(2):
        for side in [-1, 1]:
            p = project(
                x + side * w / 2,
                level - plan["postHeight"] + t * drop,
                z + t * depth,
                view["pose"],
                view["shift"],
            )
            errors.append(math.dist(p, marks[len(errors)]))
    return round(float(np.mean(errors)), 1)


def cards():
    rows, parts, grades, fits = kit_rail_trial.replay()
    _, prior, shops = kit_storefront_trial.replay()
    observations = dk.read(kit_storefront_check.MARKS)
    rails = dk.read(kit_rail_trial.SEALED.with_name("kit_rail_marks.json"))
    output = []
    for k, obs in reversed(list(observations.items())):
        row = rows[k]
        view = kit_storefront_check.camera(k, row)
        if obs["id"] != view["id"]:
            raise ValueError("Check camera changed")
        fit = fits[k]
        initial = prior[k]
        original = kit.construct(initial["auto"], row["width"], initial["parts"])
        first = shops[k]["plan"]
        landings = []
        handrails = []
        if fit:
            plan, model = kit_rail_trial.model(row, parts[k], grades[k], fit)
            if rails[k]["id"] != view["id"]:
                raise ValueError("Rail camera changed")
            for candidate in [first, grades[k]["plan"], plan]:
                errors = kit_gallery_check.errors(candidate["decks"], view, obs)
                landings.append(round(float(np.mean(errors, axis=0)[1]), 1))
                handrails.append(rail_errors(candidate, view, rails[k]["ends"]))
            note = "The two entrances have different thresholds. The left has two concrete rises. At the right, the model now has four treads below the landing. It still lacks the clinic sign and printed window film."
            geometry = [
                "Two landing corners",
                " → ".join(map(str, landings)) + " px",
                "Mean distance from my marks in the check view. Fitting both entrances fixed the count but moved the landing. The railing posts helped locate its front edge.",
            ]
            detail = [
                "Four handrail ends",
                f"{handrails[0]} to {handrails[-1]} px",
                f"The upper rail opening spans {plan['entry'][1] / 100:.2f} m. The landing projects {fit['depth']:.2f} m. I used the same photograph for this second look.",
            ]
        else:
            plan, model = kit_piers_trial.assemble(row, first, parts[k])
            note = "Six tall ground windows sit between stone piers. On the left, the narrow window sits farther back. The recessed doorway is hidden. The model leaves its interior blank."
            geometry = [
                "Ground floor",
                "Six separate windows",
                "In the first shop draft I grouped these into two broad displays. Repeated bright strips in seven of eight observations support separate piers.",
            ]
            detail = [
                "Left wing",
                f"{parts[k]['wing']['depth']:.2f} m back",
                "The seam and window edge shift between the two working views. The rear of the entrance is an estimate. The façade still lacks its recessed brick panels.",
            ]
        boxes = obs.get("individual", obs["openings"])
        scores = [
            kit_axes_check.tally(p, boxes, view["shift"])
            for p in [
                initial["auto"]["openings"],
                first["openings"],
                kit_return.project(plan, parts[k]["wing"], view),
            ]
        ]
        crop = [-180, -500, dk.crop(row)[2] + 360, 1550]
        output.append(
            {
                "name": row["name"],
                "width": row["width"],
                "height": row["height"],
                "crop": crop,
                "models": [original, model],
                "views": [
                    kit_duplex_check.encode(row, v, crop) for v in [view, *row["views"]]
                ],
                "grades": [f"{scores[i][0]}/{len(boxes)} matched" for i in [0, -1]],
                "scores": scores,
                "landings": landings,
                "handrails": handrails,
                "note": note,
                "review": [
                    [
                        "Visible openings",
                        " → ".join(str(s[0]) for s in scores) + f" of {len(boxes)}",
                        "Counts for the street draft, the first shop fit and the revised fit. I excluded hidden doors. Opening counts say nothing about the stairs.",
                    ],
                    geometry,
                    detail,
                ],
            }
        )
    return output


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    examples = cards()
    for c in examples:
        print(c["name"], c["scores"], c["landings"], c["handrails"])
    kit_duplex_check.write(
        examples,
        "Montreal3D-SaintDenisShops",
        "Street draft",
        "Detail fit",
        "Two of seven two-storey buildings fit this pattern. Each used two working views. I checked the frozen models in separate photos, then revisited their mistakes. These are development examples. Each match needs the same type and at least 40% intersection over union.",
        "Saint-Denis",
    )
