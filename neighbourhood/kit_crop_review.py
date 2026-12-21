"""Compare the frozen balcony positions and a separate entrance detail pass."""

import copy
import os
import re
from pathlib import Path
from statistics import mean

from neighbourhood import (
    kit,
    kit_access,
    kit_crop,
    kit_crosscheck,
    kit_gallery_check,
    kit_gallery_trial,
    kit_review,
    kit_sidelights,
)
from neighbourhood import kit_district as dk


def finishes(plan, k):
    """Hand-labelled ground glazing for the two Saint-Denis addresses."""
    if k not in REVIEWED_WINDOWS:
        return
    window = max(
        (o for o in plan["openings"] if o[0] == "sash" and o[4] > 550),
        key=lambda o: o[1],
    )
    wide = k == "front-187"
    window[:] = [
        "triple",
        719 if wide else 755,
        452 if wide else 440,
        932 if wide else 935,
        646 if wide else 653,
    ]
    plan.update(
        panes={"triple": [1, 2.5, 1] if wide else [1, 1, 1]},
        sashTrim="#eee9da",
        trim="#dedacf",
        glass="#595a59",
    )
    if wide:
        plan["openings"].append(["pair", 774, 710, 876, 774])
        plan["entry"][1] = 196
    else:
        plan.update(canopyColor=plan["fascia"], fascia=plan["base"])
        plan["openings"].append(["pair", 804, 698, 902, 750])


def changes():
    rows, estimates = kit_crop.replay()
    _, presets, notes = kit_access.inputs()
    _, drawings = kit_gallery_trial.replay()
    labels = dk.read(kit_gallery_trial.LABELS)
    for k in [*drawings, *notes]:
        row = rows[k]
        result = estimates[k]
        original = (
            drawings[k]["plan"]
            if k in drawings
            else kit_access.place(presets[k]["auto"], row, notes[k])
        )
        if not original:
            continue
        decks = result["revised"]
        automatic = (
            kit_gallery_trial.elevation(labels[k], row["width"], decks)
            if k in drawings and decks
            else copy.deepcopy(original)
        )
        part = kit_sidelights.detect(automatic, dk.working(k, row), decks)
        if not part:
            continue
        fitted = kit_sidelights.apply(automatic, part)
        yield k, row, result, original, fitted, part


def cards():
    output = []
    for k, row, result, original, fitted, part in changes():
        w = row["width"]
        test, _ = kit_crosscheck.reserve(k, row)
        views = [
            v | {"photo": kit_review.encode(dk.DIST / f"{k}-{i}.jpg")}
            for i, v in enumerate(row["views"])
        ]
        review = []
        if result["risk"]:
            obs = dk.read(kit_gallery_check.CHECKS)[k]
            scores = [
                mean(e[1] for e in kit_gallery_check.errors(result[field], test, obs))
                for field in ("original", "revised")
            ]
            a, b, _, z, _ = result["revised"][0]
            review.append(
                [
                    "Balcony front",
                    f"{(b - a) / 100:.2f} m wide · {z:.2f} m deep",
                    f"Mean error across four marked corners in the check photo went from {scores[0]:.1f} to {scores[1]:.1f} px. Depth stayed fixed.",
                ]
            )
        else:
            review.append(
                [
                    "Balcony front",
                    "Manual corner marks",
                    "The automatic post detector disagreed with the marked landing. I kept the landing from the earlier review.",
                ]
            )
        review.append(
            [
                "Door glazing",
                f"{part['glass']} cm centre · {part['pane']} cm sides",
                "The detector measures three strips of dark glass within one entrance. It needs evidence in both working photos.",
            ]
        )
        review.append(
            [
                "Ground windows",
                "Manual review" if k in REVIEWED_WINDOWS else "Unchanged",
                "I estimated the three panes on the right and the basement window. The projection of the bay still needs work."
                if k in REVIEWED_WINDOWS
                else "The stairs and finish colours remain estimates.",
            ]
        )
        models = [kit.construct(p, w, {}) for p in (original, fitted)]
        finishes(fitted, k)
        revised = kit.construct(fitted, w, {})
        output.append(
            {
                "name": row["name"],
                "width": w,
                "height": row["height"],
                "views": [test, *views] if k == "front-187" else [*views, test],
                "crop": dk.crop(row),
                "models": [models[0], revised],
                "baseline": models[1],
                "grades": ["Earlier assembly", "Single door + sidelights"],
                "note": NOTES[k],
                "review": review,
            }
        )
    return sorted(output, key=lambda r: r["name"], reverse=True)


REVIEWED_WINDOWS = {"front-187", "front-185"}
NOTES = {
    "front-187": "The Reference photo cuts through the left edge. A wider crop recovered 60 cm of balcony and moved the stair with it. The Check photo shows the full span.",
    "front-185": "The wider crop confirmed the balcony width. Look at the slim panes on either side of the front door and the large window on the right.",
    "front-025": "The same door pattern appears on Henri-Julien. The parking sign covers one side of the door in the working photos. The two versions differ only at the entrance.",
}


def gallery():
    dest = Path.home() / "Downloads/Montreal3D-BalconyEdges.html"
    dk.report.write_gallery(cards(), dest)
    html = (
        dest.read_text()
        .replace('first + " → " + (grade ?? "pending")', "first")
        .replace('"First pass"', '"Compare"')
        .replace('"Revised"', '"Reviewed"')
    )
    html = html.replace('v.name.split(" ")[0]', "v.name").replace(
        "Façade study", "Balconies and doors"
    )
    html = html.replace(
        'orbit ? "Free orbit" : "Registered camera"',
        'orbit ? "Free orbit" : v.registered ? "Registered camera" : "Approximate camera"',
    )
    html = html.replace("</style>", " #jump{max-width:min(54vw,365px)} </style>")
    html = re.sub(
        '(<details id="features".*?<p>).*?</p>',
        r"\1Choose Fitted details to isolate the automatic changes to the earlier assembly. Reviewed also includes my window and colour edits on Saint-Denis. I had already seen the check photos before refining the method. These are development examples.</p>",
        html,
        flags=re.DOTALL,
        count=1,
    )
    dest.write_text(
        kit_crosscheck.method_picker(html, "Compare", "Fitted details", "Earlier model")
    )


if __name__ == "__main__":
    os.umask(0o077)
    gallery()
