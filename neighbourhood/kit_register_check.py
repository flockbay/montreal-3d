"""Audit check-camera offsets and two withheld Saint-Denis balcony fits."""

import math
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import (
    kit_consensus,
    kit_crop,
    kit_crosscheck,
    kit_gallery_check,
    kit_register,
)
from neighbourhood import kit_district as dk

CHECKS = Path(__file__).with_name("kit_register_checks.json")
# These cameras had all been inspected before the registration study.
REVIEWED = [
    f"front-{n:03d}"
    for n in (
        25,
        137,
        151,
        155,
        162,
        163,
        164,
        166,
        171,
        175,
        177,
        178,
        179,
        183,
        185,
        186,
        187,
    )
]


def validate_marks(observation):
    for point in observation["corners"]:
        if point is not None and any(
            lo <= point[1] * 2 < hi for lo, hi in kit_register.BANDS
        ):
            raise ValueError("Corner used for registration")


def stable(result):
    """Report endpoint scatter even when a cluster wins the pair vote."""
    values = np.array([p for a, b, p in result["pairs"]])
    if not result["decks"] or len(values) < 2:
        return False
    scatter = np.ptp(np.percentile(values, [25, 75], axis=0), axis=0)
    return bool(np.all(scatter <= [30, 30, 20, 20, 0.20]))


def check(k, row):
    test, src = kit_crosscheck.reserve(k, row)
    views = dk.working(k, row)
    report = kit_register.align(
        views, test | {"image": cv.imread(str(src))}, row["width"]
    )
    return test, report


def audit():
    rows, _ = kit_crop.replay()
    for k in [*REVIEWED, *dk.examples()]:
        test, report = check(k, rows[k])
        shift = report["shift"]
        yield (
            k,
            test["registered"],
            shift,
            math.dist(shift, test["shift"]) if shift and test["registered"] else None,
        )


def comparisons():
    observations = dk.read(CHECKS)
    rows, results = kit_consensus.replay()
    _, prior = kit_crop.replay()
    for k, row in rows.items():
        obs = observations[k]
        validate_marks(obs)
        test, registration = check(k, row)
        if not registration["shift"]:
            raise ValueError("No camera consensus for " + k)
        view = test | {
            "registered": True,
            "shift": registration["shift"],
            "label": "Check",
        }
        scores = [
            kit_gallery_check.errors(decks, view, obs)
            for decks in [prior[k]["original"], results[k]["decks"]]
        ]
        yield k, row, view, scores


CORNERS = Path(__file__).with_name("kit_consensus_corners.json")


def cameras(row, result):
    working = {v["id"]: v for v in row["views"]}
    for cid, record in result["registration"].items():
        if record["shift"]:
            working[cid] = dk.camera(row["face"], cid) | {
                "shift": record["shift"],
                "registered": True,
            }
    return working


def marked(row, result, labels):
    from neighbourhood import block_architect as arch

    working = cameras(row, result)
    if (
        len(labels) < 2
        or row["reserved"] in labels
        or not set(labels) <= working.keys()
    ):
        raise ValueError("Marks must come from registered working cameras")
    out = []
    for floor in range(2):
        samples = []
        for cid, pairs in labels.items():
            a, y, b = pairs[floor]
            samples.append(
                working[cid] | {"pixels": [2 * a, 2 * y - 400, 2 * b, 2 * y - 400]}
            )
        l, r, h, z = arch.fit_deck(samples)
        out.append([round(l), round(r), round(h), round(float(z), 2), "plain"])
    return out


def courses(plan, top, rise, color):
    """Stone facing in the wall frame with cutouts for every opening."""
    from neighbourhood.block_architect import cells

    grade = plan["wall"][3]
    for start, end, lower, upper in cells(plan):
        left, right = round(start * 100 + 200), round(end * 100 + 200)
        first, last = round(860 - upper * 100), round(860 - lower * 100)
        for y in range(top, grade, rise):
            a, b = max(first, y), min(last, y + rise - 1)
            if b > a:
                yield [
                    (left + right) / 2,
                    (a + b) / 2,
                    right - left,
                    b - a,
                    1,
                    1.8,
                    color,
                ]


def elevation(k, width, decks):
    """Compare measured decks under a shared interpretation of the openings."""
    from neighbourhood import kit_gallery_trial, kit_sidelights

    n = dk.read(Path(__file__).with_name("kit_register_layouts.json"))[k]
    plan = kit_gallery_trial.elevation(n, width, decks)
    plan = kit_sidelights.apply(plan, n["leaf"] | {"center": n["center"]})
    plan.update(fascia=n["fascia"], base=n["fascia"], sashTrim=n["trim"], transoms=True)
    y = decks[1][2]
    center = n["center"]
    if n["landing"] == 1:
        plan["openings"] = [
            o for o in plan["openings"] if o[0] != "glazed" or o[-1] != y
        ]
        plan["openings"].append(
            ["sidelights", center - 80, y - n["heights"][1], center + 80, y]
        )
        plan["details"] = list(courses(plan, 385, 35, "#aca395"))
        plan["details"].append([center, -245, round(100 * width), 14, 3, 8, n["stone"]])
    else:
        plan["entry"][1] = 196
        for o in plan["openings"]:
            if o[0] == "sash":
                o[0] = "pair"
        for x in [center - n["flank"], center + n["flank"], center]:
            plan.setdefault("details", []).append([x, -342, 55, 53, 1, 8, n["stone"]])
        for x in [center - n["flank"], center + n["flank"]]:
            plan["openings"].append(["pair", x - 61, 687, x + 61, 756])
        plan["details"].extend(courses(plan, 642, 33, "#988a7c"))
    return plan


def cards():
    from statistics import mean

    from neighbourhood import kit, kit_review

    _, results = kit_consensus.replay()
    _, prior = kit_crop.replay()
    labels = dk.read(CORNERS)
    output = []
    for k, row, test, scores in comparisons():
        width = row["width"]
        r = results[k]
        reference = marked(row, r, labels[k])
        scores.append(kit_gallery_check.errors(reference, test, dk.read(CHECKS)[k]))
        old, auto, manual = [mean(pair[1] for pair in method) for method in scores]
        models = [
            kit.construct(elevation(k, width, d), width, {})
            for d in (prior[k]["original"], r["decks"], reference)
        ]
        views = [test]
        for i, v in enumerate(cameras(row, r).values()):
            if i < 2:
                photo = kit_review.encode(dk.DIST / f"{k}-{i}.jpg")
                label = v["label"]
            else:
                import base64

                job = (
                    None,
                    {"house": {"width": width}},
                    row["face"],
                    None,
                    None,
                    dk.files(),
                )
                im = dk.report.photo(job, v, dk.crop(row))
                photo = (
                    "data:image/jpeg;base64,"
                    + base64.b64encode(cv.imencode(".jpg", im, [1, 90])[1]).decode()
                )
                label = f"Extra {i - 1}"
            views.append(v | {"label": label, "photo": photo})
        before = prior[k]["original"][0]
        after = r["decks"][0]
        depth = f"{before[3]:.2f} to {after[3]:.2f} m"
        span = f"{(before[1] - before[0]) / 100:.2f} to {(after[1] - after[0]) / 100:.2f} m"
        note = (
            "The right-hand stair leads to one door with two narrow side panes. The additional cameras helped recover balcony depth. The right edge still falls short."
            if stable(r)
            else "Withheld. The pairs disagree on the left edge. Adding cameras made this balcony too narrow. The marked version shows the span I traced."
        )
        output.append(
            {
                "name": row["name"],
                "width": width,
                "height": row["height"],
                "crop": dk.crop(row),
                "views": views,
                "models": [models[1], models[2]],
                "baseline": models[0],
                "grades": [f"{auto:.1f} px error", f"{manual:.1f} px error"],
                "note": note,
                "review": [
                    [
                        "Two views to multiple views",
                        f"{old:.1f} to {auto:.1f} px",
                        f"Mean error over four corners in the check photo. {len(r['pairs'])} camera pairs provided a fit using {len(views) - 1} working photos.",
                    ],
                    [
                        "Automatic balcony width",
                        span,
                        f"Estimated depth changed from {depth}. I used three strips outside the marked corners to align the check camera.",
                    ],
                    [
                        "Marked corners",
                        f"{manual:.1f} px",
                        f"I marked the balcony fronts on {len(labels[k])} working photos. I estimated the door pattern, stair direction and materials for all versions.",
                    ],
                ],
                "originalError": f"{old:.1f} px error",
            }
        )
    return sorted(output, key=lambda r: r["name"], reverse=True)


def gallery():
    import re

    dest = Path.home() / "Downloads/Montreal3D-CameraPairs.html"
    dk.report.write_gallery(cards(), dest)
    html = dest.read_text().replace('first + " → " + (grade ?? "pending")', "first")
    html = html.replace('"First pass"', '"Automatic"').replace(
        '"Revised"', '"Marked corners"'
    )
    html = html.replace('v.name.split(" ")[0]', "v.name").replace(
        "Façade study", "Saint-Denis"
    )
    html = html.replace("</style>", " #jump{max-width:min(54vw,365px)} </style>")
    html = re.sub(
        '(<details id="features".*?<p>).*?</p>',
        r"\1Switch between the automatic fits from two photos and all available pairs. The marked version stays fixed. The check image was separate from the fit. I had seen it before, so these examples show development progress. Lower pixel errors mean closer alignment.</p>",
        html,
        flags=re.DOTALL,
        count=1,
    )
    html = kit_crosscheck.method_picker(
        html, "Automatic", "Two photos", "Multiple pairs"
    )
    dest.write_text(html.replace("stats(row.baseline)", "row.originalError"))


if __name__ == "__main__":
    import os

    os.umask(0o077)
    gallery()
