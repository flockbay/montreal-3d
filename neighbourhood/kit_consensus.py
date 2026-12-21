"""Retry cropped balcony estimates with extra cached municipal views."""

import os
from itertools import combinations
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import kit, kit_crop, kit_posts, kit_register, kit_trial
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_consensus_fits.json")


def estimate(pairs):
    """A majority must agree and include two pairs without a shared camera."""
    if len(pairs) < 2:
        return []
    limits = np.array([40, 40, 24, 24, 0.2])
    positions = np.array(list(pairs.values()))
    distance = np.abs(positions[:, None] - positions[None, :]) / limits
    near = np.max(distance, axis=2) <= 1
    counts = near.sum(axis=1)
    best = counts.argmax()
    if counts[best] <= len(pairs) / 2:
        return []
    if np.any((counts == counts[best]) & ~near[best]):
        return []
    winners = [ids for ids, valid in zip(pairs, near[best], strict=True) if valid]
    if not any(set(a).isdisjoint(b) for a, b in combinations(winners, 2)):
        return []
    l, r, y, h, d = np.median(positions[near[best]], axis=0)
    return [
        [round(l), round(r), round(level), round(float(d), 2), "plain"]
        for level in [y, h]
    ]


def supplementary(key, row, reserved):
    options = dk.inventory(int(key.split("-")[-1]))[1]
    return sorted(set(options) - reserved - {v["id"] for v in row["views"]})


def trial(k, row, reserved):
    views = dk.working(k, row)
    options = supplementary(k, row, reserved)
    extra = []
    registrations = {}
    pairs = {}
    width = row["width"]
    job = (None, {"house": {"width": width}}, row["face"], None, None, dk.files())
    for cid in options:
        view = dk.camera(row["face"], cid)
        view["image"] = dk.report.photo(job, view, dk.crop(row))
        match = kit_register.align(views, view, width)
        registrations[cid] = match
        if match["shift"] is None:
            continue
        extra.append(view | {"registered": True, "shift": match["shift"]})
    for a, b in combinations(views + extra, 2):
        pair = [a, b]
        decks = kit_posts.fit(width, pair)
        if not decks or kit_crop.at_risk(decks, pair):
            continue
        (l, r, y, z, _), (_, _, h, _, _) = decks
        pairs[a["id"], b["id"]] = [l, r, y, h, z]
    return {
        "registration": registrations,
        "pairs": [[i, j, coords] for (i, j), coords in pairs.items()],
        "decks": estimate(pairs),
    }


def cohort():
    rows, prior = kit_crop.replay()
    selected = {
        k: row
        for k, row in rows.items()
        if prior[k]["risk"] and not prior[k]["revised"]
    }
    return selected, {r["reserved"] for r in rows.values()}


def replay():
    rows, reserved = cohort()
    results = kit_trial.verify(rows, dk.read(SEALED))
    for value in results.values():
        if reserved.intersection(value["registration"]):
            raise ValueError("Check camera used in fit")
    return rows, results


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    rows, reserved = cohort()
    results = {k: trial(k, row, reserved) for k, row in rows.items()}
    snapshot(
        WORK / SEALED.name,
        {
            "source": kit.signature(rows),
            "signature": kit.signature(results),
            "results": results,
        },
    )
