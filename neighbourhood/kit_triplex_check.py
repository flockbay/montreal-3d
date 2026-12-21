"""Development comparison against the six registered, already inspected extra views."""

import os
from statistics import mean

import cv2 as cv

from neighbourhood import (
    kit,
    kit_axes_check,
    kit_axes_trial,
    kit_batch_check,
    kit_duplex_check,
    kit_gallery_check,
    kit_multiview,
    kit_showcase,
    kit_triplex_trial,
)
from neighbourhood import kit_district as dk


def compare(result, view, obs):
    if view["id"] != obs["id"] or view["id"] in result["used"]:
        raise ValueError("Invalid scoring camera")
    if not result["plan"]:
        return
    return kit_axes_check.tally(
        result["plan"]["openings"], obs["openings"], view["shift"]
    )


def cards():
    rows, baseline, results = kit_triplex_trial.replay()
    _, _, _, audit = kit_batch_check.evaluate()
    _, axes = kit_axes_trial.replay()
    marks = dk.read(kit_batch_check.MARKS)
    reserved = {r["reserved"] for r in rows.values()} | kit_batch_check.EXTRA
    examples = []
    for record in audit:
        if not record["scores"]:
            continue
        k = record["key"]
        row = rows[k]
        view = record["view"]
        obs = marks[k]
        fit = results[k]
        score = compare(fit, view, obs)
        prev = record["scores"][1]
        print(k, prev, score or fit["skip"])
        if not score:
            continue
        views, _ = kit_multiview.working(k, row, reserved)
        plan = kit_triplex_trial.complete(k, fit, views, axes[k].get("part"))
        score = compare(fit | {"plan": plan}, view, obs)
        print("with basement", score, plan["iron"], plan["trim"])
        n = len(obs["openings"])
        deck = plan["decks"][0]
        width = (deck[1] - deck[0]) / 100
        review = [
            [
                "Visible openings",
                f"{prev[0]} to {score[0]} of {n}",
                f"Missed · {score[1]}. Unmatched proposals · {score[2]}. I checked against another camera and used the discrepancies to develop this fit.",
            ],
            [
                "Balconies",
                f"{width:.2f} m wide, {deck[3]:.2f} m deep",
                f"I used {len(views)} fitting views. The fit assumes the two slabs share one span and projection.",
            ],
        ]
        if "corners" in obs:
            corners = kit_gallery_check.errors(plan["decks"][:2], view, obs)
            old, new = [mean(s) for s in zip(*corners, strict=True)]
            review.append(
                [
                    "Visible corners",
                    f"{old:.1f} to {new:.1f} px",
                    f"Mean miss at {len(corners)} front corners. The comparison fixes the width and changes depth from 1.35 m to {deck[3]:.2f} m.",
                ]
            )
            if record.get("corners"):
                original = mean(v[1] for v in record["corners"])
                review[-1][2] += (
                    f" The narrower batch model missed by {original:.1f} px."
                )
            print("corners", corners)
        review.append(
            [
                "Street level",
                "Approximate",
                "The route comes from the clearest front angles. The door finish and stair count are estimates. Basement windows need a visible head and both sides.",
            ]
        )
        crop = [-260, -565, dk.crop(row)[2] + 520, 1700]
        working = [
            {
                "id": v["id"],
                "pose": v["pose"],
                "registered": True,
                "shift": v["shift"],
                "label": f"Fit {i + 1}",
            }
            for i, v in enumerate(views)
        ]
        card = {
            "name": row["name"],
            "width": row["width"],
            "height": row["height"],
            "crop": crop,
            "models": [baseline[k]["model"], kit.construct(plan, row["width"], {})],
            "views": [kit_duplex_check.encode(row, v, crop) for v in [view, *working]],
            "grades": [f"{s[0]}/{n} matched" for s in (prev, score)],
            "note": obs["note"],
            "review": review,
        }
        examples.append(kit_showcase.annotate(card, obs))
    return sorted(examples, key=lambda c: c["name"], reverse=True)


def gallery():
    kit_duplex_check.write(
        cards(),
        "Montreal3D-Triplexes",
        "Batch",
        "Triplex",
        "I used the extra photo checks to investigate why the batch missed entire floors. These are development examples. Marks show my readings of the visible openings and corners. Five of the six checked addresses share one panorama. A match requires the same type and at least 40% intersection over union.",
        "Villeray",
    )


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    gallery()
