"""Audit the combined batch in extra municipal views outside the primary checks."""

import os
from pathlib import Path

import cv2 as cv

from neighbourhood import kit_batch, kit_parapet_trial, kit_pilot, kit_register
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

EXTRA = {
    "1081449800436336",
    "1206271103933755",
    "7824939417608789",
    "1263279538031084",
    "2856504074501729",
}
PREVIEW = WORK / "batch-views.json"
MARKS = Path(__file__).with_name("kit_batch_marks.json")


def validate(rows, drawings, extra):
    excluded = {r["reserved"] for r in rows.values()} | {
        v for d in drawings.values() for v in d["used"]
    }
    if set(extra) - rows.keys() or any(set(ids) & excluded for ids in extra.values()):
        raise ValueError("Unexpected audit camera")


def total(records):
    scored = [r for r in records if r["scores"]]
    summary = {
        "buildings": len({r["key"] for r in scored}),
        "cameras": len({r["id"] for r in scored}),
        "unscored": len(records) - len(scored),
    }
    for i, name in enumerate(("first", "batch")):
        summary[name] = [sum(r["scores"][i][j] for r in scored) for j in range(3)]
    return summary


def candidates(rows, drawings):
    extra = {}
    for k, row in rows.items():
        if not k.startswith("front-"):
            continue
        face, _, audit = dk.inventory(int(k.split("-")[1]))
        if row["name"] != face["address"]:
            raise ValueError("Frontage mismatch")
        ids = sorted(EXTRA & set(audit))
        if ids:
            extra[k] = ids
    validate(rows, drawings, extra)
    return extra


def register(k, row, cid):
    view = dk.camera(row["face"], cid)
    crop = dk.crop(row)
    image = kit_parapet_trial.image(row, view, crop)
    sources = dk.working(k, row)
    for method, bands in [
        ("masked", kit_register.BANDS),
        ("walls", ((375, 588), (591, 749), (934, 1104), (1106, 1240))),
    ]:
        match = kit_register.align(
            sources, view | {"image": image}, row["width"], bands
        )
        if match["shift"]:
            return view | {
                "shift": match["shift"],
                "registered": True,
                "label": method,
            }, image
    pilot = kit_pilot.align(row, cid)
    if pilot:
        return pilot, kit_pilot.photo(pilot, crop)
    return None, None


def preview():
    rows, drawings = kit_batch.replay()
    views = {}
    for k, ids in candidates(rows, drawings).items():
        for cid in ids:
            view, image = register(k, rows[k], cid)
            print(k, cid, view and view["label"], flush=True)
            views.setdefault(k, {})[cid] = view
            if view:
                dest = WORK / f"batch-{k}-{cid}.jpg"
                if not cv.imwrite(
                    str(dest),
                    cv.resize(image, None, fx=0.5, fy=0.5, interpolation=cv.INTER_AREA),
                    [1, 96],
                ):
                    raise OSError(dest)
    snapshot(PREVIEW, views)


def evaluate():
    from neighbourhood import kit_axes_check, kit_gallery_check

    rows, drawings = kit_batch.replay()
    _, initial, _ = kit_batch.cohort()
    marks = dk.read(MARKS)
    records = []
    for k, ids in candidates(rows, drawings).items():
        for cid in ids:
            view, _ = register(k, rows[k], cid)
            item = {"id": cid, "key": k, "scores": None, "view": view}
            records.append(item)
            obs = marks.get(k, {})
            if not view:
                if obs.get("id") == cid:
                    raise ValueError("Lost registration")
                continue
            if obs.get("id") != cid:
                raise ValueError("Missing marks")
            plan = drawings[k]["plan"]
            item["scores"] = [
                kit_axes_check.tally(
                    (p or {}).get("openings", []), obs["openings"], view["shift"]
                )
                for p in [initial[k]["auto"], plan]
            ]
            slabs = plan.get("decks", [])[:2]
            if obs.get("corners") and len(slabs) == 2:
                if view["label"] != "masked" or any(
                    a <= 2 * p[1] < b
                    for p in obs["corners"]
                    if p
                    for a, b in kit_register.BANDS
                ):
                    raise ValueError("Registration overlaps a corner")
                item["corners"] = kit_gallery_check.errors(slabs, view, obs)
    if set(marks) != {i["key"] for i in records if i["scores"]}:
        raise ValueError("Incomplete assessment")
    return rows, drawings, initial, records


def gallery():
    from neighbourhood import kit, kit_duplex_check, kit_showcase

    rows, drawings, initial, records = evaluate()
    marks = dk.read(MARKS)
    cards = []
    print(total(records))
    for item in records:
        k = item["key"]
        if not item["scores"]:
            continue
        row = rows[k]
        obs = marks[k]
        scores = item["scores"]
        before, after = scores
        print(k, scores, item.get("corners"))
        n = len(obs["openings"])
        crop = [-150, -505, dk.crop(row)[2] + 300, 1560]
        review = [
            [
                "Visible openings",
                f"{before[0]} to {after[0]} of {n}",
                f"I marked the visible openings after freezing the batch. The fit missed {after[1]}. Unmatched predictions · {after[2]}. Some may be hidden.",
            ],
            [
                "Drawing",
                drawings[k]["family"].capitalize(),
                "Two fitting photos. The check uses a separate municipal camera. Five addresses on Saint-Denis share a single panorama.",
            ],
        ]
        if "corners" in item:
            vals = [sum(col) / len(col) for col in zip(*item["corners"], strict=True)]
            review.append(
                [
                    "Balcony corners",
                    f"{vals[0]:.1f} to {vals[1]:.1f} px",
                    f"Mean error on {len(item['corners'])} points at fixed 1.35 m depth and at the fitted depth. The same span is used for both.",
                ]
            )
        elif obs.get("corners"):
            review.append(
                [
                    "Balcony corners",
                    "No prediction",
                    "I could mark both balconies, but the drawing has no matching pair.",
                ]
            )
        card = {
            "name": row["name"],
            "width": row["width"],
            "height": row["height"],
            "crop": crop,
            "models": [
                kit.construct(initial[k]["auto"], row["width"], initial[k]["parts"]),
                drawings[k]["model"],
            ],
            "views": [
                kit_duplex_check.encode(row, v, crop)
                for v in [item["view"], *row["views"]]
            ],
            "grades": [f"{s[0]}/{n} matched" for s in scores],
            "note": obs["note"],
            "review": review,
        }
        cards.append(kit_showcase.annotate(card, obs))
    kit_duplex_check.write(
        cards,
        "Montreal3D-ExtraCameras",
        "Street draft",
        "Batch",
        "Six of thirteen extra photo comparisons aligned, from two of five cameras. I left seven unaligned views out. Marks show the visible openings and balcony corners I could read. A match requires the same type and at least 40% intersection over union. These tests include failures.",
        "Villeray",
    )


if __name__ == "__main__":
    import sys

    os.umask(0o077)
    cv.setNumThreads(2)
    if "--preview" in sys.argv:
        preview()
    else:
        gallery()
