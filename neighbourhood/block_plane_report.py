"""Private multi-plane geometry and photo comparisons."""

import csv
import itertools
import os
from copy import deepcopy
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import block_calibration as cal
from neighbourhood import block_planes as planes
from neighbourhood.block_occlusion import W, encode
from neighbourhood.block_terrain import gallery


def masonry(width, height, cuts):
    edges = {0, width}
    for cut in cuts:
        for side in (-0.5, 0.5):
            edges.add(np.clip(cut["x"] + side * cut["width"], 0.0, float(width)))
    edges = sorted(edges)
    panels = []
    for a, b in itertools.pairwise(edges):
        bottom = 0
        for c in sorted(cuts, key=lambda c: c["bottom"]):
            if abs((a + b) / 2 - c["x"]) >= c["width"] / 2:
                continue
            if bottom < min(c["bottom"], height):
                panels.append([a, b, bottom, min(c["bottom"], height)])
            bottom = max(bottom, c["top"])
        if bottom < height:
            panels.append([a, b, bottom, height])
    return panels


def balcony(model, p, depth):
    slab = planes.slab(model, p)
    old = slab[5]
    y = slab[1] + 0.083
    for b in model["boxes"][model["boxes"].index(slab) + 1 :]:
        u, h, z, w, _, d = b[:6]
        if not y - 0.14 <= h <= y + 1.18 or abs(u - p["u"]) > p["w"] / 2 + 0.01:
            break
        if abs(z - old) < 0.001:
            b[2] = depth
        elif abs(z - old + 0.065) < 0.001:
            b[2] = depth - 0.065
        elif abs(abs(u - p["u"]) - p["w"] / 2) < 0.001:
            if abs(d - old + 0.13) < 0.001:
                b[2], b[5] = depth / 2, depth - 0.13
            elif abs(w - 0.021) < 0.001:
                b[2] *= depth / old
    slab[2], slab[5] = depth / 2, depth


def frame(model, p, depth):
    # Move only the joinery. Stone lintels and sills stay in the masonry.
    shift = depth - 0.13
    p["plane"] = depth
    for b in model["boxes"]:
        u, y, z, _w, _h, d = b[:6]
        if abs(u - p["u"]) > p["w"] / 2 + 0.001 or abs(y - p["y"]) > p["h"] / 2 + 0.001:
            continue
        if z in (0.15, 0.154, 0.155, 0.163, 0.171, 0.212) and d <= 0.11:
            b[2] += shift


def conflicts(panels, ids):
    selected = [panels[i] for i in ids]
    left = min(p["u"] - p["w"] / 2 for p in selected)
    right = max(p["u"] + p["w"] / 2 for p in selected)
    low = min(p["y"] - p["h"] / 2 for p in selected)
    high = max(p["y"] + p["h"] / 2 for p in selected)
    return any(
        j not in ids
        and q["kind"] != "balcony"
        and left - 0.048 < q["u"] + q["w"] / 2
        and right + 0.048 > q["u"] - q["w"] / 2
        and low - 0.045 < q["y"] + q["h"] / 2
        and high + 0.045 > q["y"] - q["h"] / 2
        for j, q in enumerate(panels)
    )


def match_pair(model, parts):
    a, b = parts
    if min(a["w"], b["w"]) < 0.78 * max(a["w"], b["w"]):
        return
    mid = (a["y"] + b["y"]) / 2
    width = (a["w"] + b["w"]) / 2
    height = (a["h"] + b["h"]) / 2
    for box in model["boxes"]:
        u, y, z, w, h, d = box[:6]
        p = min(parts, key=lambda part: abs(part["u"] - u))
        if abs(u - p["u"]) > p["w"] / 2 + 0.001 or abs(y - p["y"]) > p["h"] / 2 + 0.11:
            continue
        if z not in (0.149, 0.15, 0.154, 0.155, 0.212) or d > 0.23:
            continue
        box[0] = p["u"] + (u - p["u"]) * width / p["w"]
        box[1] = mid + (y - p["y"]) * height / p["h"]
        if w > 0.2:
            box[3] *= width / p["w"]
        if h > 0.2:
            box[4] *= height / p["h"]
    for p in parts:
        p.update(w=width, h=height, y=mid)


def remodel(original, rows, width, height):
    m = deepcopy(original)
    for r in rows:
        parts = [m["panels"][j] for j in r["ids"]]
        z = r["depth"]
        if r["kind"] == "balcony":
            balcony(m, parts[0], z)
            continue
        if len(parts) == 2:
            match_pair(m, parts)
        for p in parts:
            frame(m, p, z)
        left = min(width / 2 - p["u"] - p["w"] / 2 for p in parts) - 0.048
        right = max(width / 2 - p["u"] + p["w"] / 2 for p in parts) + 0.048
        low = min(p["y"] - p["h"] / 2 for p in parts) - 0.045
        high = max(p["y"] + p["h"] / 2 for p in parts) + 0.045
        mid = (left + right) / 2
        if z < 0:
            m.setdefault("recesses", []).append(
                {
                    "x": mid,
                    "bottom": low,
                    "top": high,
                    "width": right - left,
                    "back": z - 0.12,
                }
            )
            if len(parts) == 2:
                gap = (
                    abs(parts[0]["u"] - parts[1]["u"])
                    - (parts[0]["w"] + parts[1]["w"]) / 2
                )
                if gap > 0.09:
                    m["boxes"].append(
                        [
                            width / 2 - mid,
                            (low + high) / 2,
                            z - 0.09,
                            gap - 0.07,
                            high - low,
                            0.125,
                            "#806452",
                        ]
                    )
            m["boxes"].append(
                [
                    width / 2 - mid,
                    low + 0.015,
                    z / 2,
                    right - left,
                    0.03,
                    0.04 - z,
                    "#918779",
                ]
            )
        else:
            m["boxes"].append(
                [
                    width / 2 - mid,
                    (low + high) / 2,
                    z / 2 - 0.08,
                    right - left,
                    high - low,
                    z,
                    "#6f6253",
                ]
            )
    if m.get("recesses"):
        m["wallCells"] = masonry(width, height, m["recesses"])
    return m


def review(row, camera, veto):
    if veto and veto["camera"] != camera:
        raise ValueError("Review camera changed")
    for j in row["ids"]:
        reason = veto.get("panels", {}).get(str(j))
        if reason:
            return dict(row, status="keep", reason=reason)
    if row["status"] == "checked" and row["support"] < 3:
        return dict(row, status="trial", reason="Limited angle support")
    return row


def outline(p, z, v, width, height):
    x = width / 2 - p["u"]
    a, b = x - p["w"] / 2, x + p["w"] / 2
    high = height - p["y"] - p["h"] / 2
    low = high + p["h"]
    cx, cy, d = v["pose"]
    camera = np.array([cx, height - cy])
    vertices = np.array([[a, high], [b, high], [b, low], [a, low], [a, high]])
    proj = (camera + (vertices - camera) * d / (d - z)) * W / width + np.array(
        v["shift"]
    )
    return proj.round(2).tolist()


def shot(cam, rows, versions, w, h, label):
    v, im = cam
    if "file" in v:
        im = cv.imread(str(cal.ROOT / v["file"]))
    else:
        im = cv.cvtColor(im, cv.COLOR_GRAY2BGR)
    stages = []
    for model, statuses in zip(
        versions, ([], ["checked"], ["checked", "trial"]), strict=True
    ):
        panels = (model or versions[0])["panels"]
        stages.append(
            [
                outline(
                    panels[j],
                    r["depth"] if r["status"] in statuses else r["prior"],
                    v,
                    w,
                    h,
                )
                for r in rows
                for j in r["ids"]
            ]
        )
    return {
        "camera": v["id"],
        "width": W,
        "height": round(W * h / w),
        "label": label,
        "image": encode(im),
        "stages": stages,
    }


def describe(r):
    kind = r["kind"] if len(r["ids"]) == 1 else "paired doors"
    z = r["depth"]
    if kind == "balcony":
        return f"Balcony projects {z:.2f} m"
    return f"{kind.capitalize()} {int(abs(z) * 100 + 0.50001)} cm " + (
        "inset" if z < 0 else "out"
    )


def house(job, model, rows, reg):
    _, c, f, _, _, _ = job
    h = c["house"]
    w = h["width"]
    checked = [r for r in rows if r["status"] == "checked"]
    trials = [r for r in rows if r["status"] == "trial"]
    all_rows = checked + trials
    if not all_rows:
        return None
    train, check = planes.views_for(job, reg)
    versions = [
        model,
        remodel(model, checked, w, h["height"]) if checked else {},
        remodel(model, all_rows, w, h["height"]) if trials else {},
    ]
    photos = [shot(train[0], all_rows, versions, w, f["h"], "Reference")]
    if check:
        photos.append(shot(check, all_rows, versions, w, f["h"], "Check view"))
    primary = train[0][0]["pose"][0]
    opposite = sorted(
        train[1:],
        key=lambda v: abs(abs(v[0]["pose"][0] - primary) - 0.78 * v[0]["pose"][2]),
    )
    for v in opposite[:2]:
        photos.append(shot(v, all_rows, versions, w, f["h"], "Other angle"))
    changed = [j for r in all_rows for j in r["ids"]]
    focus = [model["panels"][j] for j in changed]
    left = min(-p["u"] - p["w"] / 2 for p in focus)
    right = max(-p["u"] + p["w"] / 2 for p in focus)
    bottom = min(p["y"] - p["h"] / 2 for p in focus)
    top = max(p["y"] + p["h"] / 2 for p in focus)
    notes = ["The previous geometry uses the original frame and balcony depths."]
    for subset in (checked, all_rows):
        phrases = [describe(r) for r in subset]
        note = " · ".join(phrases[:3])
        if len(phrases) > 3:
            note += f" · +{len(phrases) - 3} more"
        notes.append(note)
    return {
        "name": h["name"],
        "width": w,
        "height": h["height"],
        "color": h["color"],
        "grade": True,
        "access": "Façade depth",
        "inspection": notes[2],
        "planes": {
            "checked": len(checked),
            "trial": len(trials),
            "notes": notes,
            "focus": [
                (left + right) / 2,
                (top + bottom) / 2,
                right - left,
                top - bottom,
            ],
        },
        "models": versions,
        "photos": photos,
    }


def run(pilot=False, reuse=False):
    import json
    from collections import Counter

    src = planes.OUT / ("pilot.json" if pilot else "street.json")
    data = cal.read(src) if reuse else planes.scan(pilot)
    reg = cal.read(cal.CACHE / "street.json")
    reviews = cal.read(Path(__file__).with_name("block_plane_review.json"))
    models = planes.models()
    houses = []
    summary = {}
    for job in cal.inputs():
        name = job[2]["address"]
        if name not in data:
            continue
        rows = [
            review(r, reg[name]["audit"], reviews.get(name, {})) for r in data[name]
        ]
        for row in rows:
            if (
                row["kind"] != "balcony"
                and row["status"] != "keep"
                and conflicts(models[name]["panels"], row["ids"])
            ):
                row.update(status="keep", reason="Overlapping opening")
        summary[name] = rows
        h = house(job, models[name], rows, reg[name])
        if h:
            houses.append(h)
    houses.sort(
        key=lambda h: (h["name"] not in cal.PILOT, -h["planes"]["checked"], h["name"])
    )
    dst = Path.home() / "Downloads"
    prefix = "Montreal3D-Planes" + ("-Pilot" if pilot else "")
    (planes.OUT / (prefix + ".json")).write_text(json.dumps(summary, indent=2))
    if houses:
        gallery(houses, dst / (prefix + ".html"))
    with (dst / (prefix + ".csv")).open(
        "w", encoding="utf-8-sig", newline=""
    ) as stream:
        writer = csv.writer(stream)
        writer.writerow(
            [
                "Address",
                "Panel",
                "Part",
                "Previous depth m",
                "Estimate m",
                "Decision",
                "Reason",
                "Supporting views",
                "Omissions stable",
                "Omissions tested",
                "Check gain",
            ]
        )
        for name, rows in sorted(summary.items()):
            if not rows:
                writer.writerow(
                    [
                        name,
                        None,
                        None,
                        None,
                        None,
                        "keep",
                        "No separate panel geometry",
                        None,
                        None,
                        None,
                        None,
                    ]
                )
            for r in rows:
                for j in r["ids"]:
                    writer.writerow(
                        [
                            name,
                            j,
                            r["kind"],
                            round(r["prior"], 3),
                            r.get("depth")
                            if r["reason"] not in ("baseline", "weak")
                            else None,
                            r["status"],
                            r["reason"],
                            r.get("support"),
                            r.get("stable"),
                            r.get("omitted"),
                            r.get("checkGain"),
                        ]
                    )
    print(
        len(summary),
        "addresses",
        len(houses),
        "comparisons",
        sum(bool(h["planes"]["checked"]) for h in houses),
        "with check support",
    )
    print(
        Counter(
            (r["status"], r["kind"])
            for rs in summary.values()
            for r in rs
            for j in r["ids"]
        )
    )


if __name__ == "__main__":
    import argparse

    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument("--pilot", action="store_true")
    parser.add_argument("--reuse", action="store_true")
    run(**vars(parser.parse_args()))
