"""Check frozen two-storey elevations in cameras outside the drawing set."""

import base64
import math
import os
import re
from pathlib import Path

import cv2 as cv

from neighbourhood import (
    kit_axes_check,
    kit_duplex_trial,
    kit_parapet_check,
    kit_parapet_trial,
    kit_pilot,
    kit_register,
)
from neighbourhood import kit_district as dk


def order(k, row):
    face, _, audit = dk.inventory(int(k.split("-")[1]))
    if face["address"] != row["name"] or row["reserved"] not in audit:
        raise ValueError("No matching municipal frontage")

    def angle(cid):
        x, _, z = dk.camera(face, cid)["pose"]
        return abs(math.atan2(x - row["width"] / 2, z))

    return [row["reserved"], *sorted(set(audit) - {row["reserved"]}, key=angle)]


def align(k, row):
    trained = dk.working(k, row)
    failed = []
    for cid in order(k, row):
        view = dk.camera(row["face"], cid)
        image = kit_parapet_trial.image(row, view, dk.crop(row))
        for bands in [
            kit_register.BANDS,
            ((375, 588), (591, 749), (934, 1104), (1106, 1240)),
        ]:
            match = kit_register.align(
                trained, view | {"image": image}, row["width"], bands
            )
            if match["shift"]:
                return view | {
                    "label": "Check",
                    "registered": True,
                    "shift": match["shift"],
                }, failed
        levelled = kit_pilot.align(row, cid)
        if levelled:
            return levelled, failed
        failed.append(cid)
    return None, failed


def encode(row, view, crop):
    if "pilot" not in view:
        return kit_parapet_check.encode(row, view, crop)
    im = kit_pilot.photo(view, crop)
    photo = base64.b64encode(cv.imencode(".jpg", im, [1, 90])[1]).decode()
    return view | {"photo": "data:image/jpeg;base64," + photo}


def cards():
    rows, results = kit_duplex_trial.replay()
    _, prior = kit_duplex_trial.cohort()
    marks = dk.read(Path(__file__).with_name("kit_duplex_marks.json"))
    if set(marks) != {k for k, r in results.items() if r["plan"]}:
        raise ValueError("Incomplete drawing review")
    output = []
    for k, obs in marks.items():
        row = rows[k]
        plan = results[k]["plan"]
        view, failed = align(k, row)
        if not view or view["id"] != obs["id"]:
            raise ValueError("Cannot use marks for a different camera")
        counts = [
            kit_axes_check.tally(p["openings"], obs["openings"], view["shift"])
            for p in [prior[k]["auto"], plan]
        ]
        total = len(obs["openings"])
        crop = [-150, -500, dk.crop(row)[2] + 300, 1550]
        method = "The same 2025 panorama covers two addresses. Vertical lines set its tilt. Both working photos help align the wall."
        if failed:
            method = "The first camera failed registration. The check comes from another position on the same drive as the two working views."
        output.append(
            {
                "name": row["name"],
                "width": row["width"],
                "height": row["height"],
                "crop": crop,
                "models": kit_duplex_trial.models(row, prior[k], plan),
                "views": [encode(row, v, crop) for v in [view, *row["views"]]],
                "grades": [f"{hit}/{total} matched" for hit, _, _ in counts],
                "counts": counts,
                "failed": failed,
                "note": obs["note"],
                "review": [
                    [
                        "Visible openings",
                        f"{counts[0][0]} to {counts[1][0]} of {total}",
                        f"Missed openings · {counts[1][1]}. Unmatched predictions · {counts[1][2]}. Trees, stairs and neighbouring walls can hide openings.",
                    ],
                    ["Check camera", view["label"], method],
                    [
                        "Stair approach",
                        plan.get("access", "Withheld").capitalize(),
                        "The opening count excludes balconies and stairs. Depth and step counts remain estimates.",
                    ],
                ],
            }
        )
    return output


def gallery():
    examples = cards()
    for card in examples:
        print(card["name"], card["counts"], card["failed"])
    write(
        examples,
        "Montreal3D-Duplexes",
        "Initial draft",
        "Duplex",
        "The duplex pattern fit three of seven two-storey buildings. I marked only openings visible in a separate photograph after freezing the drawings. A match needs the same type and at least 40% intersection over union.",
    )


def write(examples, name, before, after, caption, street="Henri-Julien"):
    dest = Path.home() / "Downloads" / (name + ".html")
    dk.report.write_gallery(examples, dest)
    html = dest.read_text().replace('first + " → " + (grade ?? "pending")', "first")
    html = html.replace('"First pass"', f'"{before}"').replace(
        '"Revised"', f'"{after}"'
    )
    html = html.replace('v.name.split(" ")[0]', "v.name").replace(
        "Façade study", street
    )
    html = html.replace("</style>", " #jump{max-width:min(54vw,365px)} </style>")
    html = re.sub(
        '(<details id="features".*?<p>).*?</p>',
        lambda m: m.group(1) + caption + "</p>",
        html,
        flags=re.DOTALL,
        count=1,
    )
    dest.write_text(html)


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    gallery()
