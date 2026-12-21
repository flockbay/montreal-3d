"""Local camera comparison for the three entrances on De Chateaubriand."""

import base64
import os
import re
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch
from neighbourhood import block_architect_report as report
from neighbourhood import stairwell as s
from neighbourhood import stairwell_catalogue, stairwell_flight
from neighbourhood.block_grade import local

WORK = report.WORK / "stairwell"
CROPS = {"7416": -1, "7426": 7, "7434": 14.5}
# Front brick corners and parapet tops determine the translation per camera.
SHIFTS = {
    "986682606602181": (-42, 13),
    "1219513616010043": (2, 5),
    "3945677692311982": (-29, 13),
    "1619127059022139": (17, -1),
    "8793582470692063": (-50, 7),
}


def previous(k):
    row = s.SOURCES[k]
    plan = row["first"] | row["changes"]
    m = arch.construct(plan, row["width"])
    # Move each existing drawing to its shared wing. Preserve all lengths.
    left = {"7416": 0, "7426": 7.43, "7434": 18.50}[k]
    x = left - (plan["wall"][0] - 200) / 100
    for box in m["boxes"]:
        box[0] += (s.WIDTH - row["width"]) / 2 - x
    for cell in m["wallCells"]:
        cell[0] += x
        cell[1] += x
    for a, b, *_ in m["rods"] + m["flight"]:
        a[0] += x
        b[0] += x
    return m


def markup():
    return (report.ROOT / "street/stairwell-materials.js").read_text()


def images(k, files, include_test):
    f = next(j[2] for j in report.cal.inputs() if j[2]["address"].startswith("7416"))
    b = np.array(f["b"])
    t = (np.array(f["a"]) - b) / s.SOURCES["7416"]["width"]
    b = b + np.array([-t[1], t[0]]) * 1.27
    face = {"a": b + t * s.WIDTH, "b": b}
    crop = [round(CROPS[k] * 100) + 200, -540, 1340, 1500]
    views = []
    ids = list(s.SOURCES[k]["working"])
    if include_test:
        if s.TEST[k] in files:
            raise ValueError("Previously indexed test camera")
        ids.append(s.TEST[k])
        files = files | {s.TEST[k]: WORK / "images" / (s.TEST[k] + ".json")}
    for label, key in zip(["Front", "Side", "Check"], ids):
        src = files[key]
        meta = report.read(src)
        if str(meta["id"]) != key:
            raise ValueError("Camera mismatch")
        pose, _ = report.projection.camera(meta)
        x, z, y = local(np.array([pose]), face)[0]
        path = WORK / f"front-{k}-{key}.jpg"
        if not path.exists():
            im = report.photo(
                (0, {"house": {"width": s.WIDTH}}, face, None, None, files),
                {"id": key},
                crop,
            )
            if not cv.imwrite(str(path), im, [1, 92]):
                raise OSError(path)
        views.append(
            {
                "id": key,
                "pose": [x, y, z],
                "shift": SHIFTS[key],
                "label": label,
                "photo": "data:image/jpeg;base64,"
                + base64.b64encode(path.read_bytes()).decode(),
            }
        )
    return views, crop


def overview(page):
    script = (report.ROOT / "street/stairwell-overview.js").read_text()
    return (
        page.replace('all("canvas")', 'all("main canvas")')
        .replace(
            "</header>",
            """<button id="showFront">Full frontage</button></header>
        <dialog id="frontage">
        <section><strong>7416–7440 · De Chateaubriand</strong><button>Close</button></section>
        <canvas></canvas>
        <section><span>Drag to rotate</span><div><button data-scale="0.8">−</button>
        <button data-reset>Front</button><button data-scale="1.25">+</button></div></section>
        </dialog>""",
        )
        .replace(
            "</style>",
            """
        #frontage{width:min(95vw,155vh);background:#f5f4ee;color:inherit;border:0;border-radius:9px;padding:14px}
        #frontage::backdrop{background:#10211fa8}
        #frontage canvas{margin:10px 0}
        #frontage section{margin:0;display:flex;flex-direction:row;align-items:center}
        @media(max-width:640px){#showFront{order:3;width:100%} #frontage strong{font-size:10px}}
        </style>""",
        )
        .replace("load(0);", script + "\nload(0);")
        .replace("if (e.target.tagName", "if (wide.open) return; if (e.target.tagName")
    )


def gallery(test=False):
    files = report.cal.inventory()
    model = s.build()
    parts = model.pop("parts")
    rows = []
    for i, k in enumerate(s.TEST):
        views, crop = images(k, files, test)
        rows.append(
            {
                "name": next(
                    j[2]["address"]
                    for j in report.cal.inputs()
                    if j[2]["address"].startswith(k)
                ),
                "width": s.WIDTH,
                "height": 12.8,
                "views": views,
                "crop": crop,
                "models": [previous(k), model],
                "parts": parts[i],
                "grades": ["Individual drawing", "Shared walls"],
                "note": [
                    "The brick overhang shelters the left turn. The upper balcony sits in the narrow part of the opening.",
                    "The central stair shares both wings with neighbouring entrances. There is no upper balcony here.",
                    "The stair turns the other way. The upper wall steps back behind the brick on the right.",
                ][i],
                "review": [
                    [
                        "Survey",
                        "Four brick wings",
                        "One connected model covers all three entrances. The earlier drawings are shown individually.",
                    ],
                    [
                        "Wall depth",
                        f"{s.depth():.2f} m estimate",
                        "Window positions in two photographs per address constrain the common setback.",
                    ],
                    [
                        "Uncertainty",
                        "Estimated geometry",
                        "The step counts, rear doors and hidden landings are approximate.",
                    ],
                ],
            }
        )
    target = (
        Path.home() / "Downloads/Montreal3D-Stairwells.html"
        if test
        else WORK / "draft.html"
    )
    report.write_gallery(rows, target)
    page = stairwell_flight.inject(target.read_text())
    page = page.replace("if (m.wallCells) for", markup() + "\nif (m.wallCells) for")
    page = (
        page.replace('first + " → " + (grade ?? "pending")', "first")
        .replace('"First pass"', '"Previous"')
        .replace('"Revised"', '"Connected"')
    )
    page = page.replace("i = -4; i <= 4;", "i = -11; i <= 11;")
    page = page.replace("left: -10,", "left: -22,").replace("right: 10,", "right: 22,")
    page = re.sub(
        '(<details id="features".*?<p>).*?</p>',
        r"\1The camera is aligned to the outer brick walls. Select Parts catalogue to inspect individual pieces and compare addresses.</p>",
        page,
        count=1,
        flags=re.DOTALL,
    )
    target.write_text(overview(stairwell_catalogue.enhance(page)))


if __name__ == "__main__":
    import sys

    os.umask(0o077)
    gallery("--test" in sys.argv)
