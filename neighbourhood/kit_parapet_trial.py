"""Freeze automatic rooflines and three separate photo-guided elevations."""

import math
import os
from pathlib import Path

import cv2 as cv

from neighbourhood import (
    kit,
    kit_access,
    kit_crosscheck,
    kit_frontage_trial,
    kit_gallery_trial,
    kit_parapet,
    kit_trial,
)
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_parapet_fits.json")
LABELS = Path(__file__).with_name("kit_parapet_working.json")


def cohort():
    rows, proposals, _ = kit_access.inputs()
    pilot = dk.examples()
    rows.update(pilot)
    proposals.update(kit_trial.verify(pilot, dk.read(kit_crosscheck.SEALED)))
    joined, extra = kit_frontage_trial.replay()
    rows.update(joined)
    proposals.update(
        {k: {"auto": v["automatic"], "parts": {}} for k, v in extra.items()}
    )
    dk.validate(rows)
    return rows, proposals


def image(row, view, crop):
    job = (
        None,
        {"house": {"width": row["width"]}},
        row["face"],
        None,
        None,
        dk.files(),
    )
    return dk.report.photo(job, view, crop)


def measure(row):
    crop = [0, kit_parapet.TOP, dk.crop(row)[2], 960]
    return kit_parapet.fit(
        row["width"], [v | {"image": image(row, v, crop)} for v in row["views"]]
    )


def review(row, note, base):
    slabs = []
    for pair in note["corners"]:
        marks = [
            [2.5 * l - 150, 2.5 * y - 610, 2.5 * r - 150, 2.5 * y - 610]
            for l, y, r in pair
        ]
        slabs.append(dk.slab(row, marks)["deck"])
    center = note["center"]
    if len(slabs) == 1:
        half = round(row["width"] * 50)
        plan = {
            "wall": [center - half, base, center + half, 860],
            "stone": note["stone"],
            "cap": note["stone"],
            "door": note["door"],
            "openings": note["openings"],
        }
        deck = slabs[0]
        kit_access.connect(plan, None, deck, note["threshold"], note)
        plan["decks"].pop(0)
        plan.update(posts=False, railFree=True, lintel=True)
    else:
        plan = kit_gallery_trial.elevation(note | {"top": base}, row["width"], slabs)
        plan["fascia"] = note["fascia"]
    details = plan["details"] = []
    stone = note["stone"]
    for x, w in note.get("grilles", []):
        for j in range(3):
            for a in range(x - w // 2, x + w // 2, 16):
                details.append([a, base + 46 + 19 * j, 11, 11, 3, 6, "#633627"])
    if "grilles" in note:
        a, b, y, z, _ = slabs[0]
        h = note["threshold"] - y
        for x in [a + 25, b - 25]:
            details.append([x, y + h / 2, 34, h, round(100 * z) - 18, 34, note["trim"]])
    if "medallion" in note:
        radius = note["medallion"]
        for deg in range(0, 181, 4):
            t = math.radians(deg)
            details.append(
                [
                    center + radius * math.cos(t),
                    base + 58 - radius * math.sin(t),
                    11,
                    11,
                    5,
                    12,
                    stone,
                ]
            )
    if "arcade" in note:
        width, bottom, rise = note["arcade"]
        radius = width // 2
        for x in range(-radius, radius + 1, 4):
            h = rise * max(0, 1 - (x / radius) ** 4) ** 0.5
            details.append([center + x, bottom - h, 6, 23, 6, 19, stone])
        details.append([center, base + 14, 78, 48, 7, 17, stone])
        for x in [center - radius, center + radius]:
            details.append([x, bottom, 39, 32, 8, 22, stone])
        plan["cap"] = stone
    return plan


def models(record, width):
    return [
        kit.construct(plan, width, {})
        for plan in [
            record["auto"],
            record["review"],
            kit_parapet.apply(record["review"], record["part"]),
        ]
    ]


def predict(row, proposal, note):
    part = measure(row)
    if not part:
        return {"part": None, "skip": "No consistent crest"}
    if "mansard" in proposal["parts"]:
        return {"part": part, "skip": "Conflicting roof"}
    plan = proposal["auto"]
    raised = kit_parapet.apply(plan, part)
    if not raised:
        return {"part": part, "skip": "No compatible wall"}
    width = row["width"]
    record = {
        "part": part,
        "skip": None,
        "geometry": kit.signature(kit.construct(raised, width, proposal["parts"])),
    }
    if note:
        record.update(auto=plan, review=review(row, note, part["base"]))
        record["comparison"] = kit.signature(models(record, width))
    return record


def replay():
    rows, proposals = cohort()
    data = dk.read(SEALED)
    results = kit_trial.verify(rows, data)
    if kit.signature(dk.read(LABELS)) != data["labels"]:
        raise ValueError("Working labels changed")
    for k, r in results.items():
        if r["skip"]:
            continue
        w = rows[k]["width"]
        revised = kit_parapet.apply(proposals[k]["auto"], r["part"])
        if (
            kit.signature(kit.construct(revised, w, proposals[k]["parts"]))
            != r["geometry"]
        ):
            raise ValueError("Roof geometry changed at " + k)
        if "review" in r and kit.signature(models(r, w)) != r["comparison"]:
            raise ValueError("Comparison changed at " + k)
    return rows, results


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    rows, proposals = cohort()
    labels = dk.read(LABELS)
    results = {k: predict(row, proposals[k], labels.get(k)) for k, row in rows.items()}
    snapshot(
        WORK / SEALED.name,
        {
            "source": kit.signature(rows),
            "results": results,
            "signature": kit.signature(results),
            "labels": kit.signature(labels),
        },
    )
