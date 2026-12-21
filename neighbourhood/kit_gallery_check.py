"""Evaluate fixed and triangulated projections at the same balcony corners."""

import math
from pathlib import Path

from neighbourhood import block_architect as arch
from neighbourhood import kit_crosscheck, kit_gallery_trial
from neighbourhood import kit_district as dk

CHECKS = Path(__file__).with_name("kit_gallery_checks.json")


def errors(decks, view, observation):
    """Marks are at half scale, measured from the top left of the check crop."""
    if view["id"] != observation["id"]:
        raise ValueError("The photo differs from the marked camera")
    if not decks or not view["registered"]:
        return []
    points = [(x, h, z) for l, r, h, z, _ in decks for x in (l, r)]
    out = []
    for (x, h, z), mark in zip(points, observation["corners"], strict=True):
        if mark is None:
            continue
        target = [2 * mark[0], 2 * mark[1] - 400]
        out.append(
            [
                round(
                    math.dist(
                        target, arch.project(x, h, depth, view["pose"], view["shift"])
                    ),
                    1,
                )
                for depth in (1.35, z)
            ]
        )
    return out


def evaluate():
    rows, results = kit_gallery_trial.replay()
    labels = dk.read(CHECKS)
    for k, r in results.items():
        test, _ = kit_crosscheck.reserve(k, rows[k])
        yield (
            k,
            test,
            {
                method: errors(r[method], test, labels[k])
                for method in ("posts", "marked")
            },
        )


def control(k, row, result):
    decks = result["posts"] or result["marked"]
    fixed = [[l, r, y, 1.35, kind] for l, r, y, z, kind in decks]
    label = dk.read(kit_gallery_trial.LABELS)[k]
    return kit_gallery_trial.elevation(label, row["width"], fixed)


def cards():
    from statistics import mean

    from neighbourhood import kit, kit_access, kit_review, kit_trial

    rows, results = kit_gallery_trial.replay()
    _, base, _ = kit_access.inputs()
    output = []
    for k, test, scores in evaluate():
        r = results[k]
        if not r["plan"]:
            continue
        row = rows[k]
        width = row["width"]
        old = kit_trial.build(row, base[k] | {"review": None, "library": {}})[0]
        fitted = kit.construct(r["plan"], width, {})
        fixed = kit.construct(control(k, row, r), width, {})
        method = "posts" if r["posts"] else "marked"
        desc = (
            "Automatic post detection" if r["posts"] else "Two pairs of marked corners"
        )
        values = scores[method]
        if values:
            before, after = [mean(col) for col in zip(*values, strict=True)]
            check = f"{before:.1f} to {after:.1f} px"
            detail = f"Average projection error at {len(values)} visible corners. I marked them on the check photo after freezing the model."
        else:
            check = "Unscored"
            detail = "I could not register the check camera against both working views."
        views = [
            v | {"photo": kit_review.encode(dk.DIST / f"{k}-{i}.jpg")}
            for i, v in enumerate(row["views"])
        ]
        if test["registered"]:
            views.insert(0, test)
        else:
            views.append(test)
        depth = r["plan"]["decks"][1][3]
        output.append(
            {
                "name": row["name"],
                "width": width,
                "height": row["height"],
                "views": views,
                "crop": dk.crop(row),
                "baseline": fixed,
                "models": [old, fitted],
                "grades": [kit_crosscheck.stats(old), f"{depth:.2f} m landing"],
                "note": NOTES[k],
                "review": [
                    [
                        "Landing depth",
                        f"{depth:.2f} m",
                        desc + " in the two working photos.",
                    ],
                    ["1.35 m versus fitted", check, detail],
                    [
                        "Architecture",
                        "Photo review",
                        "I chose the entrance family, openings, colours and stair route from the working photos. Step counts are estimates.",
                    ],
                    [
                        "Check camera",
                        "Registered" if test["registered"] else "Approximate",
                        "Two reserved panoramas cover six façades. I withheld the model for 7478 because its mapped width spans only part of the building.",
                    ],
                ],
            }
        )
    return sorted(output, key=lambda card: not card["name"].startswith("7453"))


NOTES = {
    "front-175": "The posts gave conflicting depths. I marked the front edges in two photos. The tree hides the right corners in the check view.",
    "front-177": "The side view shows how far the two balconies project. The lower door frame and the curve of the stairs still differ from the photo.",
    "front-178": "The tree obscures the middle entrance. I estimated the door count there. The right staircase needs a rounder turn.",
    "front-185": "The measured balcony projects about two metres. The canopy is visible in both photos. The ground window on the right still needs its three panes.",
    "front-187": "The left edge runs out of frame in one working view. The model misses both left corners by over 60 pixels in the check view. The right corners are within six pixels.",
}


def gallery():
    import re

    target = Path.home() / "Downloads/Montreal3D-Saint-Denis.html"
    dk.report.write_gallery(cards(), target)
    html = target.read_text().replace('first + " → " + (grade ?? "pending")', "first")
    html = html.replace('"First pass"', '"Baseline"').replace('"Revised"', '"Fitted"')
    html = html.replace('v.name.split(" ")[0]', "v.name").replace(
        "Façade study", "Saint-Denis"
    )
    html = html.replace(
        'orbit ? "Free orbit" : "Registered camera"',
        'orbit ? "Free orbit" : v.registered ? "Registered camera" : "Approximate camera"',
    )
    html = html.replace("</style>", " #jump{max-width:min(54vw,365px)} </style>")
    html = re.sub(
        '(<details id="features".*?<p>).*?</p>',
        r"\1Choose Fixed depth to compare the same drawing at 1.35 m against the fitted balconies. The Original draft includes the opening detector’s mistakes. Use Overlay photo to see where the edges line up.</p>",
        html,
        flags=re.DOTALL,
        count=1,
    )
    target.write_text(
        kit_crosscheck.method_picker(html, "Baseline", "Fixed depth", "Original draft")
    )


if __name__ == "__main__":
    import os

    os.umask(0o077)
    gallery()
