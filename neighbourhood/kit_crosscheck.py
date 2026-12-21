"""Rebuild sealed district proposals before opening independent comparison views."""

import json
import os
import re
from pathlib import Path

import cv2 as cv

from neighbourhood import block_architect_report as report
from neighbourhood import kit, kit_review, kit_trial
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK

SEALED = Path(__file__).with_name("kit_predictions.json")


def counts(results, field):
    totals = kit_trial.match([], [])
    for row in results.values():
        if not row["review"]:
            continue
        found = (row[field] or {}).get("openings", [])
        for kind, summary in kit_trial.match(row["review"]["openings"], found).items():
            for key, n in summary.items():
                totals[kind][key] += n
    return totals


def reconstruct(row, result):
    models = kit_trial.build(row, result)
    if kit.signature(models) != result["geometry"]:
        raise ValueError("Changed geometry")
    return models


def reserve(k, row):
    cid = row["reserved"]
    files = dk.files()
    if str(report.read(files[cid])["id"]) != cid:
        raise ValueError("Missing check metadata")
    face = row["face"]
    test = dk.camera(face, cid)
    camera_path = WORK / f"{k}-{cid}.json"
    image_path = camera_path.with_suffix(".jpg")
    if not camera_path.exists() or not image_path.exists():
        shifts, offset, _, _ = report.cal.calibrate(face, row["views"], test, files)
        if set(shifts) != {0, 1}:
            raise ValueError("Lost working registration")
        job = (
            None,
            {"house": {"width": row["width"]}},
            face,
            row["views"],
            test,
            files,
        )
        if not cv.imwrite(
            str(image_path), report.photo(job, test, dk.crop(row)), [1, 94]
        ):
            raise OSError(image_path)
        camera_path.write_text(
            json.dumps({"source": kit.signature(row), "offset": offset})
        )
    cached = report.read(camera_path)
    if cached["source"] != kit.signature(row):
        raise ValueError("Stale registration")
    delta = cached["offset"]
    return {
        **test,
        "photo": kit_review.encode(image_path),
        "registered": delta is not None,
        "label": "Check" if delta is not None else "Check · approximate",
        "shift": [v * row["width"] * 100 / report.cal.W for v in (delta or [0, 0])],
    }, image_path


def stats(model):
    doors = sum(p["kind"] == "door" for p in model["panels"])
    windows = sum(p["kind"] == "window" for p in model["panels"])
    return f"{doors} doors · {windows} windows"


def compare(check):
    rows = dk.examples()
    frozen = report.read(SEALED if check else WORK / "proposals.json")
    results = kit_trial.verify(rows, frozen)
    models = {k: reconstruct(rows[k], r) for k, r in results.items()}
    scores = {}
    cards = []
    for k, r in results.items():
        row = rows[k]
        views = [
            {**v, "photo": kit_review.encode(dk.DIST / f"{k}-{i}.jpg")}
            for i, v in enumerate(row["views"])
        ]
        width = row["width"]
        card = {
            "name": row["name"],
            "width": width,
            "height": row["height"],
            "crop": dk.crop(row),
            "models": models[k],
            "views": views,
        }
        reference = r["review"]
        auto = r["auto"]
        library = r["library"]
        card["grades"] = [
            stats(models[k][0]) if auto else "No proposal",
            stats(models[k][1]) if reference else "Geometry withheld",
        ]
        card["note"] = reference["note"] if reference else library["note"]
        card["review"] = review = [
            [library["form"], "From two photos", dimensions(library)]
        ]
        score = None
        if reference:
            m = kit_trial.match(reference["openings"], (auto or {}).get("openings", []))
            n = sum(v["correct"] for v in m.values())
            extras = sum(v["extra"] for v in m.values())
            review.append(
                [
                    "Automatic drawing",
                    f"{n} of {len(reference['openings'])} matched",
                    f"{extras} extra openings. Each match requires the same type and at least 40% overlap with my drawing.",
                ]
            )
        if check:
            test, path = reserve(k, row)
            views.append(test)
            if test["registered"] and reference:
                im = cv.imread(str(path), 0)
                score = [report.support(card, model, im, test) for model in models[k]]
            if score and None not in score:
                review.append(
                    [
                        "Check photo",
                        f"{score[0]:.0%} auto · {score[1]:.0%} reviewed",
                        "Share of jamb samples near a vertical edge. A railing can also produce a strong edge.",
                    ]
                )
            elif not test["registered"]:
                review.append(
                    [
                        "Check photo",
                        "Unscored",
                        "The two working cameras did not agree on its alignment.",
                    ]
                )
            scores[k] = {"registered": test["registered"], "jambs": score}
        cards.append(card)
    print("Automatic opening counts", counts(results, "auto"))
    if check:
        (WORK / "scores.json").write_text(json.dumps(scores, indent=2))
    return cards


def dimensions(library):
    if library.get("slabs"):
        return (
            "Estimated projection, top to bottom. "
            + " · ".join(f"{p['projection']:.2f} m" for p in library["slabs"])
            + "."
        )
    if b := library.get("bay"):
        return f"{b['span']:.2f} m wide and {b['height']:.2f} m high."
    return "The two photos do not support a full elevation."


def gallery(check=False):
    cards = compare(check)
    target = (
        Path.home() / "Downloads/Montreal3D-Villeray-Trial.html"
        if check
        else WORK / "draft.html"
    )
    report.write_gallery(cards, target)
    page = target.read_text()
    page = page.replace('first + " → " + (grade ?? "pending")', "first")
    page = page.replace('"First pass"', '"Automatic"').replace(
        '"Revised"', '"AI review"'
    )
    page = page.replace(
        'orbit ? "Free orbit" : "Registered camera"',
        'orbit ? "Free orbit" : v.registered ? "Registered camera" : "Approximate camera"',
    )
    page = page.replace('v.name.split(" ")[0]', "v.name").replace(
        "Façade study", "Five streets in Villeray"
    )
    page = page.replace(
        "</style>",
        " #jump{max-width:min(67vw,365px)} @media(max-width:700px){#jump{max-width:54vw}} </style>",
    )
    page = re.sub(
        '(<details id="features".*?<p>).*?</p>',
        r"\1Automatic uses geometry inferred from two photos. For AI review I drew each façade directly from those views and fitted the measured parts. The Check camera was reserved. Stair paths, materials and hidden details are estimates.</p>",
        page,
        flags=re.DOTALL,
        count=1,
    )
    target.write_text(page)


if __name__ == "__main__":
    import sys

    os.umask(0o077)
    WORK.mkdir(exist_ok=True, parents=True)
    gallery("--check" in sys.argv)
