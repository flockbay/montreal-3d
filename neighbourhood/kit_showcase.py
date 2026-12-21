"""Private comparison of selected Villeray trials with photo-space review marks."""

import os
from pathlib import Path

import cv2 as cv

from neighbourhood import (
    kit_approach,
    kit_duplex_check,
    kit_frontage_check,
    kit_ledge_check,
    kit_multiview_check,
    kit_register_check,
    kit_shop_review,
)
from neighbourhood import kit_district as dk


def project(view, crop, marks):
    """The reference points already include the check camera's alignment."""
    if view["id"] != marks["id"] or not view["registered"]:
        raise ValueError("Expected a registered check camera")
    x, y, _, _ = crop

    def point(u, v):
        return [2 * u - x, 2 * v - 400 - y]

    boxes = marks.get("individual", marks.get("openings", marks.get("boxes", [])))
    hidden = marks.get("obscured", [])
    points = [*marks.get("corners", []), marks.get("foot")]
    return {
        "boxes": [
            [*point(l, t), 2 * (r - l), 2 * (b - t), i in hidden]
            for i, (_, l, t, r, b) in enumerate(boxes)
        ],
        "points": [point(*p) for p in points if p],
    }


def annotate(card, marks):
    check, *others = card["views"]
    if check["id"] in {v["id"] for v in others}:
        raise ValueError("Check view also used for fitting")
    check.update(label="Check", marks=project(check, card["crop"], marks))
    card.pop("baseline", None)
    return card


def read(study):
    return dk.read(Path(__file__).with_name(f"kit_{study}.json"))


def cards():
    first = {c["name"]: c for c in kit_multiview_check.cards()}
    results = []
    labels = read("multiview_marks")
    supplementary = read("approach_checks")
    for c in sorted(kit_approach.cards(), key=lambda c: c["name"], reverse=True):
        base = first[c["name"]]
        k, obs = next(
            (k, m) for k, m in labels.items() if m["id"] == c["views"][0]["id"]
        )
        if base["crop"] != c["crop"] or base["views"][0] != c["views"][0]:
            raise ValueError("Inconsistent comparison cameras")
        c["models"][0] = base["models"][0]
        c["grades"] = base["grades"]
        if c.get("errors"):
            c["review"].insert(0, base["review"][0])
            c["note"] = (
                "The first draft had no drawing. Six cameras recovered the asymmetric door layout. I revisited the stair and roof after the first check. The foot errors below compare two stair fits. Check 2 shows why the upper flight is uncertain."
            )
        for v in c["views"][1:]:
            obs2 = supplementary[k].get(v["id"])
            if obs2 and "corners" in obs2:
                v["marks"] = project(v, c["crop"], obs2 | {"id": v["id"]})
        results.append(annotate(c, obs))

    (ledge,) = kit_ledge_check.cards()
    results.append(annotate(ledge, read("ledge_marks")["front-008"]))
    for c in kit_register_check.cards():
        obs = next(
            m
            for m in read("register_checks").values()
            if m["id"] == c["views"][0]["id"]
        )
        c["models"] = [c["baseline"], c["models"][0]]
        c["grades"] = [c["originalError"], c["grades"][0]]
        c["note"] = (
            (
                "Withheld. The cameras disagree on the left edge. The fit with more views made the balcony too narrow."
                if c["note"].startswith("Withheld")
                else "More cameras helped recover the depth, but the right edge still falls short."
            )
            + " Both versions use the same hand-drawn openings and stair. Only the balconies change."
        )
        results.append(annotate(c, obs))
    labels = read("storefront_marks")
    for c in kit_shop_review.cards():
        obs = next(m for m in labels.values() if m["id"] == c["views"][0]["id"])
        c["note"] = "I used this check to diagnose the first fit. " + c["note"]
        results.append(annotate(c, obs))
    marks = read("frontage_checks")["wing7486"]
    wing = next(
        c for c in kit_frontage_check.cards() if c["views"][0]["id"] == marks["id"]
    )
    wing["models"][1] = wing["baseline"]
    wing["note"] = (
        "Both drawings use the full wall. The second fits paired doors above and below the triple entrance. Ten of the thirteen outlines are partly hidden. The exterior stair is still missing."
    )
    results.append(annotate(wing, marks))
    return results


def gallery():
    examples = cards()
    for c in examples:
        print(c["name"], c["grades"], len(c["views"]))
    kit_duplex_check.write(
        examples,
        "Montreal3D-Morning",
        "Starting point",
        "Fitted",
        "These are selected experiments. Some reuse check photos during development. Marks show my readings of each photo. Dashed boxes are partly hidden. Circles mark slab ends or the stair foot. Matches require the same opening type and at least 40% intersection over union. Smaller pixel errors mean closer alignment in this view.",
        "Villeray",
    )


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    gallery()
