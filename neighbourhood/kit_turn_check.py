"""Compare the foot of each stair in a camera aligned above the stairs."""

import base64
import copy
import math
import os
import re
from pathlib import Path

import cv2 as cv

from neighbourhood import block_architect as arch
from neighbourhood import (
    kit,
    kit_access,
    kit_crosscheck,
    kit_parapet_trial,
    kit_register,
    kit_turn,
    kit_turn_trial,
)
from neighbourhood import kit_district as dk

CHECKS = Path(__file__).with_name("kit_turn_checks.json")
BANDS = ((30, 221), (222, 406), (422, 636))


def error(foot, view, mark):
    if not view["registered"] or not mark:
        return
    x, y, z = foot
    point = arch.project(x, y, z / 100, view["pose"], view["shift"])
    return round(math.dist(point, [mark[0] * 2.5 - 250, mark[1] * 2.5 + 200]), 1)


def preset(plan, fit):
    """Fix the route side and local grade to isolate the horizontal shape."""
    revised = kit_turn.attach(plan, fit)
    if not fit:
        return revised
    note = {
        "rises": 3,
        "route": fit["side"],
        "offset": 0,
        "rail": plan["iron"],
        "brick": plan["brick"],
        "trim": plan["trim"],
    }
    guide = kit_access.connect(
        copy.deepcopy(plan), *plan["decks"], revised["wall"][3] - 51, note
    )
    revised.update(flight=guide["flight"], access=guide["access"])
    return revised


def picture(row, v, crop):
    im = kit_parapet_trial.image(row, v, crop)
    small = cv.resize(im, None, fx=0.6, fy=0.6, interpolation=cv.INTER_AREA)
    photo = base64.b64encode(cv.imencode(".jpg", small, [1, 85])[1]).decode()
    return v | {"photo": "data:image/jpeg;base64," + photo}


def evaluate():
    rows, results = kit_turn_trial.replay()
    _, plans = kit_turn_trial.cohort()
    marks = dk.read(CHECKS)
    if marks.keys() != rows.keys():
        raise ValueError("Missing comparisons")
    for k, obs in marks.items():
        row = rows[k]
        plan = plans[k]
        if row["reserved"] != obs["id"]:
            raise ValueError("Wrong check camera")
        test = dk.camera(row["face"], row["reserved"])
        im = kit_parapet_trial.image(row, test, dk.crop(row))
        reg = kit_register.align(
            dk.working(k, row), test | {"image": im}, row["width"], BANDS
        )
        view = test | {
            "label": "Check",
            "registered": bool(reg["shift"]),
            "shift": reg["shift"],
        }
        fit = results[k]["fit"]
        base = preset(plan, fit)
        errors = None
        if obs["foot"] and view["registered"] and fit:
            errors = [error(m["flight"][2][-1], view, obs["foot"]) for m in (base, fit)]
        yield k, row, plan, view, obs, base, fit, errors


def cards():
    for k, row, plan, view, obs, base, fit, errors in evaluate():
        w = row["width"]
        raw, model = kit_turn_trial.models(row, plan, fit)
        views = ([view] if view["registered"] else []) + row["views"]
        crop = [-250, -610, dk.crop(row)[2] + 500, 1680]
        side = fit["side"].capitalize() if fit else "Withheld"
        grades = ["Preset" if fit else "No stair", side]
        reason = "No visible foot to measure."
        if errors:
            grades = [f"{e:.1f} px" for e in errors]
            reason = f"The foot was {errors[0]:.1f} px from my mark with the preset path and {errors[1]:.1f} px with the fitted path."
        elif not fit:
            reason = "The two strongest routes were too close to call. I kept the balcony intact."
        elif not view["registered"]:
            reason = "The check image did not align. Only the working views are shown."
        checked = obs["side"] or "unclear"
        changed = kit_turn.attach(plan, fit)
        porch = len(changed["decks"]) > 2
        yield {
            "name": row["name"],
            "width": w,
            "height": row["height"],
            "crop": crop,
            "models": [kit.construct(base, w, {}), model],
            "baseline": raw,
            "views": [picture(row, v, crop) for v in views],
            "registered": view["registered"],
            "camera": view["id"],
            "errors": errors,
            "grades": grades,
            "note": obs["note"],
            "review": [
                [
                    "Access",
                    side,
                    f"I read the approach as {checked} in the separate camera. The fitting code compared tread edges and railings across two working images.",
                ],
                ["Stair foot", "Separate camera" if errors else "No score", reason],
                [
                    "Ground porch",
                    "Estimated" if porch else "Unresolved",
                    "The model estimates the platform from the door threshold. The step count is approximate."
                    if porch
                    else "The drawing lacks enough evidence to connect the ground entrance.",
                ],
            ],
        }


def gallery():
    dest = Path.home() / "Downloads/Montreal3D-StairRoutes.html"
    dk.report.write_gallery(list(cards()), dest)
    html = dest.read_text().replace('first + " → " + (grade ?? "pending")', "first")
    html = html.replace('"First pass"', '"Reference"').replace(
        '"Revised"', '"Fitted stair"'
    )
    html = html.replace('v.name.split(" ")[0]', "v.name").replace(
        "Façade study", "Stair routes"
    )
    html = html.replace("</style>", " #jump{max-width:min(54vw,365px)} </style>")
    html = re.sub(
        '(<details id="features".*?<p>).*?</p>',
        r"\1Compare the initial drawing with the fitted stair or switch to a preset stair with the same approach and ground level. Lower pixel error means the bottom of the flight landed closer to my mark in a separate photo. Some cameras appeared in earlier studies.</p>",
        html,
        flags=re.DOTALL,
        count=1,
    )
    html = kit_crosscheck.method_picker(
        html, "Reference", "Initial drawing", "Preset stair"
    )
    dest.write_text(html.replace("stats(row.baseline)", '"No stair"'))


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    gallery()
