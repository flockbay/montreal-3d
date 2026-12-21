"""Compare porch openings with fixed marks in separate municipal cameras."""

import math
import os
from pathlib import Path

import cv2 as cv

from neighbourhood import block_architect as arch
from neighbourhood import kit_district as dk
from neighbourhood import kit_porch
from neighbourhood import kit_porch_trial as trial
from neighbourhood import kit_turn_check as check

MARKS = Path(__file__).with_name("kit_porch_marks.json")

REASONS = {
    "unresolved stair": "The tall stair crosses the sidewalk or folds in the turn. Its ground level needs review.",
    "weak treads": "I could not match at least three convincing tread edges in each working view.",
    "no route": "The tall stair has no confirmed route to ground level.",
    "no door": "The drawing lacks a ground door under this balcony.",
    "competing locations": "Two different entrances had similar support.",
    "camera pair": "Two registered cameras are required.",
    "narrow deck": "The platform is too narrow for either stair width.",
}


def mark(obs):
    if obs.get("point"):
        return [a + b / 0.8 for a, b in zip(obs["origin"], obs["point"], strict=True)]


def lip(plan, view):
    if "entry" not in plan:
        return
    x, width, n = plan["entry"]
    _, _, level, z, _ = plan["decks"][-1]
    center = arch.project(x, level, z, view["pose"], view["shift"])
    return center, width * view["pose"][2] / (view["pose"][2] - z), n


def evaluate():
    _, results = trial.replay()
    _, _, routes, curbs = trial.cohort()
    marks = dk.read(MARKS)
    for k, row, plan, view, obs, *_ in check.evaluate():
        note = marks.get(k, {})
        if bool(note) != bool(kit_porch.doors(plan) and view["registered"]) or (
            note and note["id"] != view["id"]
        ):
            raise ValueError("Check alignment changed at " + k)
        result = results[k]
        part = result["part"]
        pair = trial.drawings(plan, routes[k], curbs[k], part)
        target = mark(note)
        measurements = [lip(p, view) if view["registered"] else None for p in pair]
        errors = None
        if target:
            errors = [
                round(math.dist(target, m[0]), 1) if m else None for m in measurements
            ]
        yield k, row, view, obs, note, result, pair, measurements, errors


def cards():
    from neighbourhood import kit

    for k, row, view, obs, note, record, pair, m, errors in evaluate():
        part = record["part"]
        crop = [-250, -610, dk.crop(row)[2] + 500, 1680]
        views = ([view] if view["registered"] else []) + row["views"]
        recovered = "entry" not in pair[0] and "entry" in pair[1]
        grades = [
            "Original" if "entry" in pair[0] else "Missing",
            "Fitted" if part else "Unchanged",
        ]
        points = None
        if errors:
            grades = ["Missing" if e is None else f"{e:.1f} px" for e in errors]
            at = [mark(note), *[s[0] if s else None for s in m]]
            points = [
                [round(float(xy[0] - crop[0]), 1), round(float(xy[1] - crop[1]), 1)]
                if xy
                else None
                for xy in at
            ]
        if part:
            label = "Added" if recovered else "Refitted"
            a, b = part["lines"]
            why = f"The model uses a {part['width']} cm wide flight and a {part['depth']:.2f} m deep porch. I found {a} supporting edges in one working view and {b} in the other."
        else:
            label = "Unchanged"
            why = REASONS[record["reason"]]
        if note.get("rises"):
            verdict = f"{m[1][2]} modelled · {note['rises']} visible"
            count = "I counted the rises from path to platform. The model chooses between three and six."
        else:
            verdict = "Unscored"
            count = (
                "I could not count the complete flight in the check view."
                if view["registered"]
                else "The check camera did not align. Only the working pair appears here."
            )
        if note.get("width"):
            expected = note["width"] / 0.8
            width = f"{m[1][1]:.0f} px vs {expected:.0f} px"
            reason = "Projected model width compared with my estimate of the gap at the upper rail posts."
        else:
            width = "Unscored"
            reason = "I could not place both edges reliably in a separate view."
        yield {
            "name": row["name"],
            "width": row["width"],
            "height": row["height"],
            "crop": crop,
            "models": [kit.construct(p, row["width"], {}) for p in pair],
            "views": [check.picture(row, v, crop) for v in views],
            "registered": view["registered"],
            "camera": view["id"],
            "errors": errors,
            "grades": grades,
            "points": points,
            "recovered": recovered,
            "rises": note.get("rises"),
            "note": note.get("note", obs["note"]),
            "review": [
                ["Porch", label, why],
                ["Step count", verdict, count],
                ["Width", width, reason],
            ],
        }


def gallery():
    from neighbourhood.kit_foot_check import write_comparison

    write_comparison(
        Path.home() / "Downloads/Montreal3D-Porches.html",
        list(cards()),
        "Porches",
        "Curb test",
        "Porch test",
        "Five of 16 models changed. Three gained a platform. Only one of those three could be measured in the check view. I could place the top of the stairs in six separate views. Of the five with existing platforms, two moved farther from the mark and three stayed put. The model counted two of three readable flights correctly.",
        feature="centre of the top step",
    )


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    gallery()
