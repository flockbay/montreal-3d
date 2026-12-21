"""Offline municipal comparison with separate fit and withheld-camera passes."""

import base64
import json
import os
import re
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch
from neighbourhood import block_architect_report as report
from neighbourhood import block_avenue as avenue
from neighbourhood import kit, stairwell_catalogue
from neighbourhood.block_grade import local

FROZEN = Path(__file__).with_name("kit_fits.json")
MARKS = Path(__file__).with_name("kit_marks.json")


def rebuild(source, fit):
    plan = source["first"] | source["changes"]
    model = kit.construct(plan, source["width"], fit["parts"])
    if fit["source"] != source["signature"] or kit.signature(model) != fit["model"]:
        raise ValueError("Geometry differs from the frozen pair")
    return plan, model


def distances(view, width, pairs, observations):
    def project(p):
        x, y, z = p
        u, v = arch.project(
            200 + 100 * (x + width / 2), 860 - 100 * y, z, view["pose"], view["shift"]
        )
        return np.array([u, v + 400])

    return [
        [round(float(np.linalg.norm(project(p) - mark)), 1) for p in pair]
        for pair, mark in zip(pairs, observations, strict=True)
        if mark is not None
    ]


def encode(path):
    return "data:image/jpeg;base64," + base64.b64encode(path.read_bytes()).decode()


def check_view(k, job, crop):
    idx, c, face, views, _, files = job
    cid = kit.RESERVED[k]
    src = kit.WORK / "images" / (cid + ".json")
    meta = report.read(src)
    if str(meta["id"]) != cid or cid in files:
        raise ValueError("Invalid reserved photo")
    files = files | {cid: src}
    x, z, y = local(np.array([report.projection.camera(meta)[0]]), face)[0]
    test = {"id": cid, "pose": [x, y, z]}
    path = kit.WORK / f"check-{k}-{cid}.jpg"
    cache = path.with_suffix(".json")
    if not path.exists() or not cache.exists():
        _shifts, offset, *_ = report.cal.calibrate(face, views, test, files)
        if not cv.imwrite(
            str(path),
            report.photo((idx, c, face, views, test, files), test, crop),
            [1, 94],
        ):
            raise OSError(path)
        cache.write_text(
            json.dumps({"offset": offset, "training": [v["id"] for v in views]})
        )
    data = report.read(cache)
    if data["training"] != [v["id"] for v in views]:
        raise ValueError("Camera inventory changed")
    delta = data["offset"]
    width = c["house"]["width"]
    return {
        **test,
        "shift": [p * width * 100 / report.cal.W for p in (delta or [0, 0])],
        "registered": delta is not None,
        "label": "Check" if delta is not None else "Check · approximate",
        "photo": encode(path),
    }


def rows(check=False):
    sources = avenue.frozen()
    kit.check_cameras(sources, kit.RESERVED)
    fits = report.read(FROZEN if check else kit.WORK / "fits.json")
    if sources.keys() != fits.keys():
        raise ValueError("Missing fit results")
    marks = report.read(MARKS) if check and MARKS.exists() else {}
    jobs = {j[2]["address"][:4]: j for j in report.cal.inputs()}
    cards = []
    sources_meta = report.read(kit.AVENUE / "source.json")
    for k, fit in fits.items():
        source = sources[k]
        plan, m = rebuild(source, fit)
        if not fit["parts"]:
            continue
        raw = sources_meta[k]
        width = source["width"]
        crop = [0, -400, 4 * round(max(1200, 400 + width * 100) / 4), 1360]
        views = [
            {**v, "photo": encode(kit.AVENUE / f"{k}-{i}.jpg")}
            for i, v in enumerate(raw["views"])
        ]
        if [v["id"] for v in views] != source["working"][:2]:
            raise ValueError("Working pair changed")
        if check:
            views.append(check_view(k, jobs[k], crop))
        parts = []
        reviews = []
        for family, p in fit["parts"].items():
            parts.append(
                {key: p[key] for key in ("name", "description", "parameters", "bounds")}
            )
            reviews.append(
                [
                    p["name"],
                    " · ".join(list(p["parameters"].values())[:2]),
                    p["description"],
                ]
            )
            if k in marks and views[-1]["registered"]:
                pairs = kit.family(family).landmarks(plan, width, p)
                errors = distances(views[-1], width, pairs, marks[k][family])
                print(k, family, errors)
                if errors:
                    a, b = np.mean(errors, axis=0)
                    reviews.append(
                        [
                            "Check photo",
                            f"{a:.1f} to {b:.1f} px",
                            f"Mean distance to visible marks on the {p['name'].lower()}. Lower is closer.",
                        ]
                    )
        cards.append(
            {
                "name": raw["name"],
                "width": width,
                "height": raw["height"],
                "crop": crop,
                "views": views,
                "parts": parts,
                "models": [arch.construct(plan, width), m],
                "grades": ["Drawing", "Automatic fit"],
                "review": reviews,
                "note": marks.get(k, {}).get(
                    "note", " · ".join(p["name"] for p in parts)
                ),
            }
        )
    return cards


def gallery(check=False):
    cards = rows(check)
    if not cards:
        raise ValueError("No fit qualified")
    cards.sort(key=lambda c: (-len(c["parts"]), c["name"]))
    dest = (
        Path.home() / "Downloads/Montreal3D-Components.html"
        if check
        else kit.WORK / "draft.html"
    )
    report.write_gallery(cards, dest)
    page = dest.read_text()
    for key in kit.FAMILIES:
        mod = kit.family(key)
        if hasattr(mod, "inject"):
            page = mod.inject(page)
    page = (
        page.replace('first + " → " + (grade ?? "pending")', "first")
        .replace('"First pass"', '"Previous"')
        .replace('"Revised"', '"Fitted"')
    )
    page = page.replace(
        'orbit ? "Free orbit" : "Registered camera"',
        'orbit ? "Free orbit" : v.registered ? "Registered camera" : "Approximate camera"',
    )
    page = re.sub(
        '(<details id="features".*?<p>).*?</p>',
        r"\1The fitter uses two municipal photos and the existing drawing. A third camera tests the frozen model. The highlighted dimensions are estimates.</p>",
        page,
        count=1,
        flags=re.DOTALL,
    )
    page = stairwell_catalogue.enhance(page)
    dest.write_text(page)
    return dest


if __name__ == "__main__":
    import sys

    os.umask(0o077)
    gallery("--check" in sys.argv)
