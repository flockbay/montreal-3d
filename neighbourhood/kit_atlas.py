"""Bundle the private 46-address development set with two fitting cameras per wall."""

import base64
import os

import cv2 as cv

from neighbourhood import (
    kit,
    kit_batch,
    kit_duplex_check,
    kit_multiview,
    kit_parapet_trial,
    kit_survey,
    kit_trial,
)
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK


def warning(issues):
    if not issues:
        return "The two entrance checks passed. Shape, colour and access are still unverified."
    parts = []
    if "no street door" in issues:
        parts.append("No entrance within 1.35 m of the estimated ground.")
    if "unsupported upper door" in issues:
        parts.append("At least one high door lacks a matching platform.")
    return " ".join(parts)


def cautions(d):
    plan = d["plan"]
    _, top, _, grade = plan["wall"]
    concerns = []
    if d["height"] and (grade - top) < 68 * d["height"]:
        concerns.append(
            "The drawing falls well short of the municipal height. Check for missing storeys."
        )
    if d["height"] and (grade - top) > 120 * d["height"]:
        concerns.append(
            f"The wall height is {(grade - top) / 100:.2f} m. The municipal envelope gives {d['height']:.2f} m. Check the scale and grade."
        )
    if not plan.get("flight") and any(
        o[-1] < grade - 135 for o in kit_batch.doors(plan)
    ):
        concerns.append("The upper entrance route is unresolved.")
    if d["issues"] or not concerns:
        concerns.append(warning(d["issues"]))
    return " ".join(concerns)


def verify(d):
    if (
        kit.signature(d["model"]) != d["geometry"]
        or kit.signature(d["plan"]) != d["drawing"]
    ):
        raise ValueError("Geometry differs from the selected drawing")


def encode(row, v, crop, index):
    im = kit_parapet_trial.image(row, v, crop)
    small = cv.resize(im, None, fx=0.6, fy=0.6, interpolation=cv.INTER_AREA)
    image = base64.b64encode(cv.imencode(".jpg", small, [1, 86])[1]).decode()
    return v | {"label": f"Fit {index}", "photo": "data:image/jpeg;base64," + image}


def survey_card(d, survey):
    label = "Municipal LiDAR"
    if not survey:
        return [label, "Insufficient coverage", "No reliable roof and sidewalk pair."]
    _, top, _, bottom = d["plan"]["wall"]
    note = f"The drawn wall is {(bottom - top) / 100:.2f} m high."
    if survey["front"] is not None:
        note += f" High returns near the front reach {survey['front']:.2f} m (90th percentile)."
    if survey["cover"]:
        c = survey["cover"]
        note += f" A lower patch projects {c['extent']:.2f} m at {c['height']:.2f} m above grade. Check the photos for a canopy."
    return [label, f"Roof surface {survey['roof']:.2f} m", note]


def cards():
    rows, first, _ = kit_batch.cohort()
    proposals = kit_trial.verify(rows, dk.read(WORK / "selected-drawings.json"))
    kit_batch.exclude_checks(rows, {k: d["used"] for k, d in proposals.items()})
    output = []
    profiles = kit_survey.survey([r["face"] for r in rows.values()])
    for k, row in rows.items():
        d = proposals[k]
        verify(d)
        p = d["plan"]
        if d["name"] != row["name"] or not {v["id"] for v in row["views"]}.issubset(
            d["used"]
        ):
            raise ValueError("Mismatched working views")
        crop = [-215, -565, dk.crop(row)[2] + 430, 1700]
        model = kit_multiview.models(row, first[k], p)[0]
        door_count = len(kit_batch.doors(p))
        decks = p.get("decks", [])
        depth = ", ".join(f"{z:.2f} m" for _, _, _, z, _ in decks)
        approach = p.get("access")
        route = (
            "Front"
            if isinstance(approach, list)
            else str(approach or "Unresolved").capitalize()
        )
        description = cautions(d)
        output.append(
            {
                "name": row["name"],
                "width": row["width"],
                "height": row["height"],
                "crop": crop,
                "models": [model, d["model"]],
                "views": [
                    encode(row, v, crop, i) for i, v in enumerate(row["views"], 1)
                ],
                "grades": [
                    f"{len(first[k]['auto']['openings'])} openings"
                    if first[k]["auto"]
                    else "No drawing",
                    f"{len(p['openings'])} openings",
                ],
                "note": description,
                "review": [
                    [
                        "Drawing",
                        d["family"].capitalize(),
                        f"{len(d['used'])} working cameras. This viewer shows the first two. I kept check photos out of the drawing.",
                    ],
                    [
                        "Door openings",
                        str(door_count),
                        "A pair in one common surround can count as one. The detector can mistake a large window for a door.",
                    ],
                    [
                        "Stair approach",
                        route,
                        (
                            "Projections from the wall, including low platforms where present · "
                            + depth
                        )
                        if decks
                        else "No projecting platforms in this draft.",
                    ],
                    survey_card(d, profiles.get(row["name"])),
                ],
            }
        )
    return sorted(output, key=lambda c: c["name"])


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    kit_duplex_check.write(
        cards(),
        "Montreal3D-Atlas",
        "First draft",
        "Selected",
        "These are working photographs. This catalogue includes flagged drafts and incomplete entrances. Counts describe the models. Use the separate check studies to judge accuracy. An empty wall means the first draft found no supported pattern.",
        "Villeray",
    )
