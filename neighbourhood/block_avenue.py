"""Private block study with one withheld panorama per façade."""

import hashlib
import json
from pathlib import Path

from neighbourhood import block_architect as arch


def check_split(working, reserved, prior=()):
    used = {camera for group in working.values() for camera in group}
    if (
        set(working) != set(reserved)
        or used.union(prior).intersection(reserved.values())
        or not all(reserved.values())
    ):
        raise ValueError("Missing or reused evaluation camera")


def digest(first, revision, width):
    models = [arch.construct(p, width) for p in (first, revision)]
    return hashlib.sha256(
        json.dumps(models, sort_keys=True, allow_nan=False).encode()
    ).hexdigest()


def frozen():
    rows = json.loads(Path(__file__).with_suffix(".json").read_text())
    check_split(
        {k: r["working"] for k, r in rows.items()},
        {k: r["reserved"] for k, r in rows.items()},
    )
    for key, r in rows.items():
        first = r["first"]
        if r["signature"] != digest(first, first | r["changes"], r["width"]):
            raise ValueError(f"Drawings changed since the split for {key}")
    return rows


def edge_scores(row):
    import base64

    import cv2 as cv
    import numpy as np

    from neighbourhood import block_architect_report as report

    v = row["views"][0]
    if not v["registered"]:
        return None
    im = cv.imdecode(
        np.frombuffer(base64.b64decode(v["photo"].split(",")[1]), np.uint8),
        cv.IMREAD_GRAYSCALE,
    )
    return [report.support(row, m, im, v) for m in row["models"]]


def study():
    import base64

    import cv2 as cv
    import numpy as np

    from neighbourhood import block_architect_report as report
    from neighbourhood.block_grade import local

    cal = report.cal
    root = report.WORK / "avenue"
    data = frozen()
    jobs = {j[2]["address"][:4]: j for j in cal.inputs()}
    check_split(
        {k: r["working"] for k, r in data.items()},
        {k: r["reserved"] for k, r in data.items()},
        prior=cal.inventory(),
    )
    for k, r in data.items():
        idx, c, face, views, _, files = jobs[k]
        if r["width"] != c["house"]["width"]:
            raise ValueError(k)
        cid = r["reserved"]
        src = root / "images" / (cid + ".json")
        meta = report.read(src)
        if str(meta["id"]) != cid:
            raise ValueError(cid)
        x, d, y = local(np.array([cal.projection.camera(meta)[0]]), face)[0]
        test = {"id": cid, "pose": [x, y, d]}
        files = files | {cid: src}
        by = {v["id"]: v for v in views}
        primary = [by[i] for i in r["working"][:2]]
        if primary[0]["id"] != views[0]["id"]:
            raise ValueError(k)
        cache = root / f"cal-{k}-{cid}.json"
        signature = [v["id"] for v in views]
        if not cache.exists():
            shifts, offset, *_ = cal.calibrate(face, views, test, files)
            cache.write_text(json.dumps([signature, shifts, offset]))
        ids, shifts, offset = report.read(cache)
        if signature != ids:
            raise ValueError(k)
        width = r["width"]
        crop = [0, -400, 4 * round(max(1200, 400 + 100 * width) / 4), 1360]
        shown = []
        for view, label in zip(
            [test, *primary], ["Test", "Reference", "Side"], strict=True
        ):
            delta = (
                offset if label == "Test" else shifts.get(str(ids.index(view["id"])))
            )
            path = root / f"crop-{k}-{view['id']}.jpg"
            if not path.exists() and not cv.imwrite(
                str(path),
                report.photo((idx, c, face, views, test, files), view, crop),
                [1, 87],
            ):
                raise OSError(path)
            shown.append(
                {
                    "id": view["id"],
                    "pose": view["pose"],
                    "registered": delta is not None,
                    "shift": [u * width * 100 / cal.W for u in (delta or [0, 0])],
                    "label": label,
                    "photo": "data:image/jpeg;base64,"
                    + base64.b64encode(path.read_bytes()).decode(),
                }
            )
        first = r["first"]
        row = {
            "name": face["address"],
            "width": width,
            "height": face["h"],
            "views": shown,
            "crop": crop,
            "models": [arch.construct(p, width) for p in (first, first | r["changes"])],
            "note": r["note"],
        }
        row["score"] = edge_scores(row)
        yield row


def results():
    return json.loads(Path(__file__).with_name("block_avenue_results.json").read_text())


def totals(rows):
    from collections import Counter

    return dict(Counter(r["choice"] for r in rows.values()))


def annotate(row, verdict):
    choice = {
        "revised": "Revised model closer",
        "first": "First drawing closer",
        "tie": "No clear difference",
        "hidden": "Too little visible",
    }[verdict["choice"]]
    for v in row["views"]:
        if not v["registered"]:
            v["label"] += " · unregistered"
    row["grades"] = (
        [f"{s:.1%} edge match" for s in row["score"]]
        if row["score"]
        else ["No edge score"] * 2
    )
    row["review"] = [
        ["Working photos", "Before the test", row["note"]],
        ["Reserved photo", "Visible features", verdict["observation"]],
        ["Visual comparison", choice, verdict["why"]],
    ]
    row["note"] = f"{choice}. {verdict['why']}"


def gallery(dest):

    from neighbourhood import block_architect_report as report

    scores = results()
    rows = list(study())
    for row in rows:
        result = scores[row["name"][:4]]
        if row["score"] != result["edges"]:
            raise ValueError("Test inputs or calibration changed for " + row["name"])
        annotate(row, result)
    # Start with a gable example and keep the address order cyclic.
    start = next(i for i, r in enumerate(rows) if r["name"].startswith("7437"))
    dest = dest / "Montreal3D-Chateaubriand.html"
    report.write_gallery(rows[start:] + rows[:start], dest)
    counts = totals(scores)
    dest.write_text(review_page(dest.read_text(), counts))
    print(counts)


def review_page(page, counts):
    import re

    intro = (
        f"I preferred the revision on {counts['revised']} buildings and the first drawing on {counts['first']}. "
        f"I saw no clear difference on {counts['tie']}. Obstructions hid too much on {counts['hidden']}. "
        "I opened the test photos after freezing the drawings. Edge match measures how often the sides of openings fall near vertical contrast in the test photo. Railings and shadows can fool it."
    )
    page, n = re.subn(
        r'(<details id="features"[^>]*>\s*<summary>.*?</summary>\s*<p>).*?</p>',
        r"\g<1>" + intro + "</p>",
        page,
        count=1,
        flags=re.DOTALL,
    )
    if not n:
        raise ValueError("Missing review summary")
    page = page.replace(
        'orbit ? "Free orbit" : "Registered camera"',
        'orbit ? "Free orbit" : v.registered ? "Registered camera" : "Approximate camera"',
    )
    return page.replace('first + " → " + (grade ?? "pending")', "first")


if __name__ == "__main__":
    import os

    os.umask(0o077)
    gallery(Path.home() / "Downloads")
