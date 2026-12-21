"""Hold out two panoramas for the Saint-Denis post and balcony experiment."""

import os
from pathlib import Path

import cv2 as cv

from neighbourhood import kit, kit_access, kit_portal_review, kit_posts, kit_trial
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_gallery_fits.json")
LABELS = Path(__file__).with_name("kit_gallery_working.json")


def cohort():
    rows, _, notes = kit_access.inputs()
    used = {
        rows[k]["reserved"] for k in set(notes) | set(kit_portal_review.replay(rows))
    }
    subset = {k: rows[k] for k in dk.read(LABELS)}
    dk.validate(subset)
    if any(row["reserved"] in used for row in subset.values()):
        raise ValueError("Check camera used in prior review")
    return subset


def annotated(row, pairs):
    decks = []
    for angles in pairs:
        marks = [[l * 2, y * 2 - 400, r * 2, y * 2 - 400] for l, y, r in angles]
        estimate = dk.slab(row, marks)
        if not estimate:
            return []
        decks.append(estimate["deck"])
    return decks


def elevation(note, width, decks):
    """Use a shared stair and entrance family with photo-labelled window spacing."""
    upper, lower = decks
    center = note["center"]
    flank = note["flank"]
    wing = note["sash"] // 2
    pitch = note["pitch"]
    half = round(width * 50)
    threshold = note["threshold"]
    plan = {
        "wall": [center - half, note["top"], center + half, 860],
        "openings": [],
        "stone": note["stone"],
        "cap": note["trim"],
        "door": note["door"],
        "lintel": True,
        "arch": note.get("arch", False),
    }
    for i, h in enumerate([upper[2], lower[2], threshold]):
        y = h - note["heights"][i]
        for x in [center - flank, center + flank]:
            plan["openings"].append(["sash", x - wing, y, x + wing, y + 174])
        if i == 2:
            plan["openings"].append(["double", center - 78, y, center + 78, h])
        else:
            for j in [-1, 1] if i == 0 else [-1, 0, 1]:
                x = center + j * pitch
                plan["openings"].append(["glazed", x - 46, y, x + 46, h])
    kit_access.connect(plan, upper, lower, threshold, note)
    if "canopy" in note:
        l, r, h, z, _ = upper
        plan["decks"].append([l, r, h - 260, z, "canopy"])
        plan.update(
            pillars=15,
            pillarColor=note["trim"],
            pillarEnd=threshold,
            posts=False,
            fascia=note["canopy"],
        )
    if note.get("diamonds"):
        plan["diamonds"] = [center - flank, center + flank]
    return plan


def freeze():
    rows = cohort()
    labels = dk.read(LABELS)
    results = {}
    for k, row in rows.items():
        width = row["width"]
        posts = kit_posts.fit(width, dk.working(k, row))
        note = labels[k]
        marked = annotated(row, note["corners"])
        decks = posts or marked
        plan = elevation(note, width, decks) if decks and "center" in note else None
        results[k] = {
            "posts": posts,
            "marked": marked,
            "plan": plan,
            "geometry": kit.signature(kit.construct(plan, width, {})) if plan else None,
        }
    snapshot(
        WORK / SEALED.name,
        {
            "source": kit.signature(rows),
            "results": results,
            "signature": kit.signature(results),
            "labels": kit.signature(labels),
        },
    )


def replay():
    rows = cohort()
    saved = dk.read(SEALED)
    results = kit_trial.verify(rows, saved)
    if saved["labels"] != kit.signature(dk.read(LABELS)):
        raise ValueError("Changed working labels")
    for k, r in results.items():
        if r["plan"] and r["geometry"] != kit.signature(
            kit.construct(r["plan"], rows[k]["width"], {})
        ):
            raise ValueError("Changed gallery at " + k)
    return rows, results


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    freeze()
