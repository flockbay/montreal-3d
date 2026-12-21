"""Compare frozen stair heights using a separate photo and a fixed mark."""

import os
from pathlib import Path

import cv2 as cv

from neighbourhood import kit_curb_trial as trial
from neighbourhood import kit_district as dk
from neighbourhood import kit_foot_check, kit_foot_trial, kit_turn
from neighbourhood import kit_turn_check as check

REASONS = {
    "no route": "The drawing has no confirmed flight.",
    "inside sidewalk": "The stair projects too far across the mapped sidewalk. Its depth needs review first.",
    "missing strip": "The mapped sidewalk does not run across the frontage.",
    "unclear curb": "The two cameras did not pick out the same clear curb edge.",
    "missing ground": "There were too few reliable ground returns at the curb or the foot.",
    "within tolerance": "The two estimates agree to within one typical riser.",
    "folded flight": "Changing the number of steps would make the treads overlap in the bend.",
    "threshold": "The proposed grade crosses the entrance.",
    "porch conflict": "The proposed height would leave the front door without its platform. The threshold needs a separate fit.",
}


def cards():
    _, routes, results = trial.replay()
    for k, row, plan, view, obs, _, _, prior in check.evaluate():
        record = results[k]
        route = routes[k]
        fit = record["fit"]
        result = fit or route
        _, before, after = kit_foot_trial.models(row, plan, route, fit)
        views = ([view] if view["registered"] else []) + row["views"]
        crop = [-250, -610, dk.crop(row)[2] + 500, 1680]
        errors = None
        grades = ["Treads" if route else "No route", "Fitted" if fit else "Unchanged"]
        if fit:
            delta = fit["flight"][2][-1][1] - route["flight"][2][-1][1]
            label = f"{abs(delta)} cm " + ("lower" if delta > 0 else "higher")
            why = "Both cameras show the curb. I used the surveyed rise from that edge and left 17 cm of tolerance for camera alignment and curb height."
        else:
            label = "Unchanged"
            why = REASONS[record["decision"]]
        scan = record.get("ground")
        if scan:
            a, b = scan["returns"]
            support = f"{a} + {b} returns"
            comment = f"The LiDAR samples near the approach and curb differ in elevation by {abs(scan['cm'])} cm."
            if abs(scan["distance"] - route["flight"][2][-1][2] / 100) > 0.01:
                comment += (
                    " The inner sidewalk stands in for sparse returns at the stair."
                )
        else:
            support = "Unused"
            comment = "I kept the original ground level."
        porch = kit_turn.attach(plan, result).get("entry")
        if prior:
            errors = [
                check.error(m["flight"][2][-1], view, obs["foot"])
                for m in (route, result)
            ]
            grades = [f"{e:.1f} px" for e in errors]
        elif not view["registered"]:
            comment += " The check image did not align. Only the two working photos appear here."
        yield {
            "name": row["name"],
            "width": row["width"],
            "height": row["height"],
            "crop": crop,
            "models": [before, after],
            "views": [check.picture(row, v, crop) for v in views],
            "registered": view["registered"],
            "camera": view["id"],
            "errors": errors,
            "grades": grades,
            "note": obs["note"],
            "points": kit_foot_check.markers(view, obs["foot"], crop, route, result),
            "review": [
                ["Ground level", label, why],
                ["LiDAR", support, comment],
                [
                    "Ground porch",
                    f"{porch[2]} estimated rises" if porch else "Unresolved",
                    "The threshold comes from the façade drawing. The score checks only the foot of the tall staircase.",
                ],
            ],
        }


def gallery():
    kit_foot_check.write_comparison(
        Path.home() / "Downloads/Montreal3D-CurbHeight.html",
        list(cards()),
        "Curb height",
        "Treads",
        "Curb test",
        "Five of 16 models changed. Of the eight stair feet visible in six check cameras, one improved, two got worse and five stayed put. Mean error fell from 52 to 47 pixels, largely thanks to 7436 Saint-Denis. These are the same check photos as in the tread test.",
    )


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    gallery()
