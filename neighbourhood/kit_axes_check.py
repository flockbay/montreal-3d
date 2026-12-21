"""Check four frozen street elevations against one shared municipal panorama."""

import os
import re
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import (
    kit_axes_trial,
    kit_crosscheck,
    kit_gallery_check,
    kit_parapet_check,
    kit_parapet_trial,
    kit_register,
    kit_register_check,
    kit_trial,
)
from neighbourhood import kit_district as dk

CHECKS = Path(__file__).with_name("kit_axes_checks.json")


def tally(proposed, marks, shift):
    """The reference is a visible subset. Unmatched predictions can be hidden."""
    dx, dy = shift
    rectangles = [
        [kind, 2 * l - dx, 2 * t - 400 - dy, 2 * r - dx, 2 * b - 400 - dy]
        for kind, l, t, r, b in marks
    ]
    matches = kit_trial.match(rectangles, proposed)
    count = sum(t["correct"] for t in matches.values())
    return [count, len(marks) - count, len(proposed) - count]


def cards():
    rows, results = kit_axes_trial.replay()
    output = []
    for k, obs in dk.read(CHECKS).items():
        row, r = rows[k], results[k]
        if row["reserved"] != obs["id"]:
            raise ValueError("Wrong camera")
        w = row["width"]
        test = dk.camera(row["face"], row["reserved"])
        origin = dk.working(k, row)
        image = kit_parapet_trial.image(row, test, dk.crop(row))
        shift = kit_register.align(origin, test | {"image": image}, w)["shift"]
        kit_register_check.validate_marks(obs)
        corners = []
        grid = r["grid"]
        decks = grid["decks"]
        if shift:
            view = test | {"registered": True, "label": "Check", "shift": shift}
            corners = kit_gallery_check.errors(decks, view, obs)
        else:
            view, _ = kit_crosscheck.reserve(k, row)
            if not view["registered"]:
                raise ValueError("Cannot score without alignment")
        counts = [
            tally(plan.get("openings", []), obs["openings"], view["shift"])
            for plan in [r["initialPlan"] or {}, grid]
        ]
        total = len(obs["openings"])
        grades = [f"{hit}/{total} matched" for hit, _, _ in counts]
        if not r["initialPlan"]:
            grades[0] = "No drawing"
        detail = "The wall aligned, but the camera failed the check with balcony edges masked. I withheld the corner score."
        if corners:
            control, fit = np.mean(corners, axis=0)
            detail = f"I marked {len(corners)} visible corners. Their average error was {control:.1f} px at a fixed depth of 1.35 m and {fit:.1f} px with the measured projection."
        crop = [-150, -610, dk.crop(row)[2] + 300, 1550]
        output.append(
            {
                "name": row["name"],
                "width": w,
                "height": row["height"],
                "crop": crop,
                "models": kit_axes_trial.models(row, r),
                "views": [
                    kit_parapet_check.encode(row, v, crop)
                    for v in [view, *row["views"]]
                ],
                "grades": grades,
                "counts": counts,
                "corners": corners,
                "note": obs["note"],
                "review": [
                    [
                        "Visible openings",
                        f"{counts[0][0]} to {counts[1][0]} of {total}",
                        f"Missed openings · {counts[1][1]}. Unmatched predictions · {counts[1][2]}. Branches and parked vehicles can hide parts of the façade.",
                    ],
                    ["Balcony depth", f"{decks[0][3]:.2f} m", detail],
                    [
                        "Architecture",
                        f"{len(grid['openings'])} proposed openings",
                        "The two working views supplied the roofline, window pattern and balcony geometry. The stairs and ground porch still need their own fit. Door finishes are placeholders.",
                    ],
                ],
            }
        )
    return output


def gallery():
    dest = Path.home() / "Downloads/Montreal3D-WindowGrid.html"
    examples = cards()
    for card in examples:
        print(card["name"], card["counts"], card["corners"])
    dk.report.write_gallery(examples, dest)
    html = dest.read_text().replace('first + " → " + (grade ?? "pending")', "first")
    html = html.replace('"First pass"', '"Initial draft"').replace(
        '"Revised"', '"Window grid"'
    )
    html = html.replace('v.name.split(" ")[0]', "v.name").replace(
        "Façade study", "Saint-Denis"
    )
    html = html.replace("</style>", " #jump{max-width:min(54vw,365px)} </style>")
    html = re.sub(
        '(<details id="features".*?<p>).*?</p>',
        r"\1Both models are automatic. The plain shell marks a missing drawing. I checked them against visible openings in one separate panorama shared by all four addresses. Each match needs the same type and at least 40% intersection over union.</p>",
        html,
        flags=re.DOTALL,
        count=1,
    )
    dest.write_text(html)


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    gallery()
