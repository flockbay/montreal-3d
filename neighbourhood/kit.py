"""Select components from a measured elevation and two municipal views.

The photo interpreter supplies envelopes and openings. Only this module's
training inputs reach the fitters. Test cameras enter the separate report.
"""

import copy
import hashlib
import importlib
import json
import math
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch
from neighbourhood import block_architect_report as report
from neighbourhood import block_avenue as avenue

RESERVED = report.read(Path(__file__).with_name("kit_cameras.json"))
WORK = report.WORK / "kit"
AVENUE = report.WORK / "avenue"
FAMILIES = ("balcony", "enclosed", "mansard")


def family(name):
    if name not in FAMILIES:
        raise ValueError(name)
    return importlib.import_module(f"neighbourhood.kit_{name}")


def check_cameras(sources, reserved):
    if not sources:
        raise ValueError("No training façades")
    avenue.check_split(
        {k: r["working"] for k, r in sources.items()},
        reserved,
        prior=[v["reserved"] for v in sources.values()],
    )


def signature(value):
    return hashlib.sha256(
        json.dumps(value, sort_keys=True, allow_nan=False).encode()
    ).hexdigest()


def reason(views, width):
    if len(views) != 2 or views[0]["id"] == views[1]["id"]:
        return "Requires two distinct cameras"
    if not all(v["registered"] for v in views):
        return "Missing camera alignment"
    a, b = [math.atan2(v["pose"][0] - width / 2, v["pose"][2]) for v in views]
    if abs(math.degrees(a - b)) < 10:
        return "Insufficient angle separation"
    return None


def working(key, row):
    source = report.read(AVENUE / "source.json")[key]
    views = source["views"]
    if [v["id"] for v in views] != row["working"][:2] or source["width"] != row[
        "width"
    ]:
        raise ValueError("Unexpected camera pair")
    for i, v in enumerate(views):
        path = AVENUE / f"{key}-{i}.jpg"
        img = cv.imread(str(path)) if path.exists() else None
        if img is None or img.shape[0] != 1360:
            raise ValueError(str(path))
        v["image"] = img
    return views


def construct(plan, width, parts):
    draft = copy.deepcopy(plan)
    for key, part in parts.items():
        mod = family(key)
        if hasattr(mod, "apply"):
            mod.apply(draft, width, part)
    model = arch.construct(draft, width)
    for key, part in parts.items():
        mod = family(key)
        if hasattr(mod, "decorate"):
            mod.decorate(model, draft, width, part)
    signature(model)
    return model


def select(plan, width, views):
    issue = reason(views, width)
    if issue:
        return {}, issue
    parts = {}
    for key in FAMILIES:
        part = family(key).fit(copy.deepcopy(plan), width, views)
        if part is None:
            continue
        bounds = np.array(part["bounds"], float)
        if (
            bounds.shape != (6,)
            or not np.isfinite(bounds).all()
            or not np.all(bounds[:3] < bounds[3:])
            or not 0 <= part["confidence"] <= 1
        ):
            raise ValueError(f"Invalid {key} geometry or confidence")
        parts[key] = part
    return parts, None if parts else "No component supported by both views"


def freeze():
    data = avenue.frozen()
    check_cameras(data, RESERVED)
    jobs = {j[2]["address"][:4]: j for j in report.cal.inputs()}
    profiles = family("mansard").surveys([jobs[k][2] for k in data])
    frozen = {}
    for k, r in data.items():
        name = jobs[k][2]["address"]
        views = working(k, r)
        if name in profiles:
            views[0]["roofProfile"] = profiles[name]
        plan = r["first"] | r["changes"]
        parts, skip = select(plan, r["width"], views)
        model = construct(plan, r["width"], parts)
        if parts:
            print(
                k,
                [(key, round(part["confidence"], 2)) for key, part in parts.items()],
                flush=True,
            )
        frozen[k] = {
            "source": r["signature"],
            "parts": parts,
            "model": signature(model),
            "reason": skip,
        }
    return frozen


if __name__ == "__main__":
    import os

    os.umask(0o077)
    WORK.mkdir(exist_ok=True, parents=True)
    (WORK / "fits.json").write_text(json.dumps(freeze(), indent=2, allow_nan=False))
