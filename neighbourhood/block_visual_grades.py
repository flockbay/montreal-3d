"""Rebuild the reviewed alternatives and compare them to the frozen architect drawings."""

import argparse
import hashlib
import json
import os
from copy import deepcopy
from pathlib import Path

import numpy as np
from scipy.optimize import least_squares

from neighbourhood import block_architect as arch
from neighbourhood import block_architect_report as report


def records():
    return json.loads(Path(__file__).with_suffix(".json").read_text())


def tally(values):
    if set(values) - {"close", "miss", "hidden", "partial"}:
        raise ValueError(values)
    return f"{values.count('close')} of {len(values) - values.count('hidden')} close"


def triangulate(a, b, pairs):
    if abs(a["pose"][0] - b["pose"][0]) < 1:
        raise ValueError("Insufficient separation")

    def project(p, v):
        return arch.project(p[0], p[1], p[2] / 100, v["pose"], v["shift"])

    points = []
    for pair in pairs:

        def error(p, pair=pair):
            return np.subtract([*project(p, a), *project(p, b)], pair)

        fit = least_squares(error, [pair[0], pair[1], 120])
        if max(abs(fit.fun)) > 5 or not 0 < fit.x[2] < 550:
            raise ValueError("Inconsistent stair observations")
        points.append([round(v) for v in fit.x])
    return points


def revise(original, record):
    plan = deepcopy(original | record["changes"])
    if marks := plan.get("marks"):
        points = triangulate(*marks["views"], marks["pairs"])
        plan["flight"][2][1:-1] = points
    return plan


def corner_errors(deck, camera, marks):
    """Distances to the photographed front corners in the uncropped wall frame."""
    left, right, top, depth, _ = deck
    return [
        float(
            np.linalg.norm(
                np.subtract(
                    arch.project(x, top, depth, camera["pose"], camera["shift"]), mark
                )
            )
        )
        for x, mark in zip((left, right), marks, strict=True)
        if mark is not None
    ]


def signature(row):
    """Tie the visual judgments to the exact drawings and source views."""
    evidence = {k: row[k] for k in ("models", "views", "width", "height", "crop")}
    evidence["renderer"] = [
        (report.ROOT / "street" / name).read_text()
        for name in ("study-geometry.js", "architect-study.html")
    ]

    def normalize(v):
        if isinstance(v, dict):
            return {k: normalize(val) for k, val in v.items()}
        if isinstance(v, list):
            return [normalize(val) for val in v]
        if isinstance(v, float):
            return round(v, 6)
        return v

    return hashlib.sha256(
        json.dumps(normalize(evidence), sort_keys=True).encode()
    ).hexdigest()


def verdicts(rec, digest, draft):
    if draft:
        return ["Pending review"] * 2, [
            [item[0], "pending", ""] for item in rec["items"]
        ]
    if rec.get("signature") != digest:
        raise ValueError(
            "Evidence changed. Run with --draft and inspect every view before scoring."
        )
    items = rec["items"]
    if any(
        len(item) != 5 or (item[1] == "hidden") != (item[3] == "hidden")
        for item in items
    ):
        raise ValueError("Incomplete or inconsistent review")
    return [tally([item[index] for item in items]) for index in (1, 3)], items


def run(dest, draft=False):
    records_by_key = records()
    plans = arch.plans()
    rows = report.comparisons(dest, keys=records_by_key)
    distances = []
    for row in rows:
        key = row["name"][:4]
        rec = records_by_key[key]
        plan = revise(plans[key], rec)
        if check := rec.get("corners"):
            camera = next(v for v in row["views"] if v["label"] == check["view"])
            errors = [
                corner_errors(p["decks"][check["deck"]], camera, check["marks"])
                for p in (plans[key], plan)
            ]
            distances.extend(zip(*errors, strict=True))
        row["models"] = [row["models"][1], arch.construct(plan, row["width"])]
        digest = signature(row)
        print(key, digest)
        row["note"] = (
            "Compare the openings and stair connections from all views."
            if draft
            else rec["note"]
        )
        row["grades"], row["review"] = verdicts(rec, digest, draft)
    if distances:
        first, last = np.mean(distances, axis=0) / 2.5
        print(
            f"{len(distances)} balcony corners on 540 px sheets, mean distance {first:.2f} to {last:.2f} px"
        )
    report.write_gallery(
        rows, dest / ("Montreal3D-Draft.html" if draft else "Montreal3D-Review.html")
    )


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument("--draft", action="store_true")
    run(Path.home() / "Downloads", parser.parse_args().draft)
