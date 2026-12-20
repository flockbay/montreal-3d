"""Estimate door thresholds from horizontal edges in separate municipal views.

Panel positions use fractions from the top left. Bottom values use metres down
the wall from its top. The measured edge could be the front of a landing, so
the depth parameter allows a direct comparison against the flat-wall fit.
"""

import json
import math
import subprocess
from pathlib import Path
from statistics import median

import cv2 as cv
import numpy as np

from neighbourhood.block_flight_depth import project
from neighbourhood.block_landmarks import ROOT, WORK, read


def edges(gray, labels):
    image = cv.GaussianBlur(gray, (5, 5), 0.9)
    dx = abs(cv.Sobel(image, cv.CV_32F, 1, 0))
    dy = abs(cv.Sobel(image, cv.CV_32F, 0, 1))
    signal = np.clip((dy - dx * 0.8) / 110, 0, 1) * (labels == 1)
    return cv.GaussianBlur(signal, (5, 7), sigmaX=1, sigmaY=1.6)


def measure(door, wall, views, depth):
    width, height = wall["width"], wall["height"]
    head = door["y"] * height
    lengths = np.arange(
        max(1.83, door["h"] * height - 0.05), min(2.56, height - head), 0.025
    )
    if not len(lengths) or len(views) < 2:
        return None
    x = (door["x"] + door["w"] * 0.5) * width
    span = min(1.05, max(0.7, door["w"] * width * 0.8))
    samples = x + np.linspace(-span, span, 48)
    profiles = []
    for key, edge in views.items():
        camera = wall["cameras"][key]
        if camera[2] <= depth:
            continue
        u, v = project(camera, samples, height - head - lengths, depth)
        mapx, mapy = np.meshgrid(
            (u * edge.shape[1] / width - 0.5).astype("f"),
            ((1 - v / height) * edge.shape[0] - 0.5).astype("f"),
        )
        line = cv.remap(edge, mapx, mapy, cv.INTER_LINEAR)
        # A vertical jamb or short bar can affect only one half of the band.
        profile = np.sqrt(line[:, :24].mean(1) * line[:, 24:].mean(1))
        profiles.append(profile)
    if len(profiles) < 2:
        return None
    profiles = np.array(profiles)
    # Allow five centimetres of disagreement between independent projections.
    close = cv.dilate(profiles, np.ones((1, 5), np.uint8))
    votes = (close >= 0.17).sum(0)
    score = np.where(
        votes >= 2,
        (close.mean(0) + profiles.mean(0)) / (1 + ((lengths - 2.17) / 0.5) ** 2),
        0,
    )
    i = int(score.argmax())
    if score[i] <= 0:
        return None
    return {
        "bottom": float(head + lengths[i]),
        "support": int(votes[i]),
        "strength": round(float(score[i]), 4),
    }


def extend(door, bottom, others, height):
    size = bottom - door["y"] * height
    if not 1.8 <= size <= 2.6 or bottom > height:
        return None
    for adjacent in others:
        if adjacent["kind"] == "balcony" or adjacent is door:
            continue
        if max(door["x"], adjacent["x"]) >= min(
            door["x"] + door["w"], adjacent["x"] + adjacent["w"]
        ):
            continue
        if door["y"] < adjacent["y"] and bottom + 0.08 > adjacent["y"] * height:
            return None
    return {**door, "h": size / height}


def clear(deck, others, height):
    for box in others:
        if box["kind"] != "balcony":
            continue
        separation = abs(box["y"] + box["h"] - deck["y"] - deck["h"]) * height
        if separation < 1.4 and max(box["x"], deck["x"]) < min(
            box["x"] + box["w"], deck["x"] + deck["w"]
        ):
            return False
    return True


def platform(doors, wall):
    if wall["setback"] < 0.5:
        return None
    width, height = wall["width"], wall["height"]
    floor = median(d["y"] + d["h"] for d in doors)
    if floor * height < 1.4 or (1 - floor) * height <= min(2.12, height * 0.315):
        return None
    left = max(0, min(d["x"] for d in doors) - 0.38 / width)
    right = min(1, max(d["x"] + d["w"] for d in doors) + 0.38 / width)
    if (right - left) * width < 1.05:
        return None
    return {
        "kind": "balcony",
        "x": left,
        "y": floor - 1 / height,
        "w": right - left,
        "h": 1 / height,
    }


def rail_support(deck, wall, rails, depth):
    w, h = wall["width"], wall["height"]
    x = (deck["x"] + np.linspace(0, deck["w"], 32)) * w
    y = (1 - deck["y"] - np.linspace(0, deck["h"], 16)) * h
    votes = 0
    for key, field in rails.items():
        camera = wall["cameras"][key]
        if camera[2] <= depth:
            continue
        u, v = project(camera, x, y, depth)
        a, b = np.meshgrid(
            (u / w * field.shape[1] - 0.5).astype("f"),
            ((1 - v / h) * field.shape[0] - 0.5).astype("f"),
        )
        votes += int((cv.remap(field, a, b, cv.INTER_LINEAR) > 0.14).mean() > 0.25)
    return votes >= 2


def groups(doors, wall):
    batches = []
    for door in sorted(doors, key=lambda b: b["x"]):
        for row in batches:
            last = row[-1]
            if (door["x"] - last["x"] - last["w"]) * wall["width"] < 1.05 and abs(
                door["y"] + door["h"] - row[0]["y"] - row[0]["h"]
            ) * wall["height"] < 0.22:
                row.append(door)
                break
        else:
            batches.append([door])
    return batches


def adjust(openings, wall, views, rails, mode):
    result = list(openings)
    observed = []
    h = wall["height"]
    depth = min(1.2, max(wall["setback"] - 0.08, 0)) if mode == "depth" else 0
    for i, door in enumerate(openings):
        if door["kind"] != "door":
            continue
        if mode == "prior":
            if door["h"] * h < 2.15:
                result[i] = extend(door, door["y"] * h + 2.15, openings, h) or door
            continue
        point = measure(door, wall, views, depth)
        if point:
            revised = extend(door, point["bottom"], openings, h)
            if revised:
                result[i] = revised
                observed.append(revised)
    for row in groups(observed, wall):
        deck = platform(row, wall)
        if deck and clear(deck, result, h) and rail_support(deck, wall, rails, depth):
            result.append(deck)
    return result


def paired_lines(deck, wall, views):
    """Require continuous horizontal responses at the landing and the rail top."""
    h = wall["height"]
    floor = deck["y"] + deck["h"]

    def line(edge, a, b):
        sy, sx = edge.shape
        left = round(deck["x"] * sx)
        right = round((deck["x"] + deck["w"]) * sx)
        pixels = edge[
            max(0, round((floor - b / h) * sy)) : round((floor - a / h) * sy),
            left:right,
        ]
        return np.quantile(pixels, 0.35, axis=1).max() if pixels.size else 0

    votes = sum(
        line(edge, -0.21, 0.19) > 0.19 and line(edge, 0.72, 1.35) > 0.14
        for edge in views.values()
    )
    return votes >= 2


def connect(openings, wall, views, rails):
    result = list(openings)
    height = wall["height"]
    doors = [d for d in openings if d["kind"] == "door" and d["h"] * height >= 1.8]
    for row in groups(doors, wall):
        proposed = platform(row, wall)
        if not proposed:
            continue
        bottom = proposed["y"] + proposed["h"]
        start = proposed["x"]
        end = start + proposed["w"]
        nearby = [
            deck
            for deck in result
            if deck["kind"] == "balcony"
            and abs(deck["y"] + deck["h"] - bottom) * height < 0.48
            and deck["x"] < end
            and deck["x"] + deck["w"] > start
        ]
        if not nearby and not (
            paired_lines(proposed, wall, views)
            or rail_support(proposed, wall, rails, 0)
        ):
            continue
        if (
            len(row) == 1
            and len(nearby) == 1
            and nearby[0]["x"]
            < row[0]["x"] + row[0]["w"] / 2
            < nearby[0]["x"] + nearby[0]["w"]
        ):
            continue
        for deck in nearby:
            start = min(start, deck["x"])
            end = max(end, deck["x"] + deck["w"])
        deck = {**proposed, "x": start, "w": end - start}
        kept = [p for p in result if p not in nearby]
        if not clear(deck, kept, height):
            continue
        adjusted = [extend(d, bottom * height, result, height) for d in row]
        if not all(adjusted):
            continue
        for door, changed in zip(row, adjusted, strict=True):
            kept[kept.index(door)] = changed
        result = [*kept, deck]
    return result


def restrict(original, proposed, wall):
    """Preserve window labels where there is no physical access to the opening."""
    existing = {(p["x"], p["y"]): p for p in original if p["kind"] == "window"}
    result = []
    height = wall["height"]
    for p in proposed:
        old = existing.get((p["x"], p["y"]))
        if p["kind"] == "door" and old:
            floor = p["y"] + p["h"]
            centre = p["x"] + p["w"] * 0.5
            upper = (1 - floor) * height > min(2.12, height * 0.315)
            access = any(
                b["kind"] == "balcony"
                and b["x"] < centre < b["x"] + b["w"]
                and abs(b["y"] + b["h"] - floor) * height < 0.7
                for b in proposed
            )
            if p["h"] * height < 1.8 or (
                upper and (not access or wall["setback"] < 0.5)
            ):
                p = old
        result.append(p)
    return result


def errors(base, candidate):
    """Anchor matches on the original centres so extending a door cannot change the cohort."""
    from neighbourhood.block_landmarks import associate, layouts

    readings = read(Path(__file__).with_name("block_threshold_marks.json"))
    mapped = {row["address"]: row["openings"] for row in candidate}
    originals = {row["address"]: row["openings"] for row in base}
    targets = {r["address"]: r for r in read(ROOT / "runs/blocks-audit/targets.json")}
    roofs = {
        r["id"]: r
        for r in read(ROOT / "runs/district/public/district.json")["buildings"]
    }
    result = []
    for group in ("opening", "transfer"):
        marks = read(Path(__file__).with_name(f"block_{group}_marks.json"))
        for row in layouts(marks, base):
            name = row["address"]
            if name not in readings:
                continue
            target = targets[name]
            h = target["h"]
            eave = (roofs[target["roof"]].get("pitch") or {}).get("eave", h)
            boxes = [p for p in originals[name] if p["kind"] != "balcony"]
            pairs = associate(
                row["marks"],
                [(i, x, y) for i, (_, x, y) in enumerate(row["viewer"])],
                0.6,
            )
            doors = [
                i
                for i, mark in zip(pairs, row["marks"], strict=True)
                if mark[0] == "door"
            ]
            for i, py in zip(doors, readings[name], strict=True):
                if py is None or i is None or not boxes or boxes[i]["kind"] != "door":
                    continue
                old = boxes[i]
                new = next(
                    (
                        p
                        for p in mapped[name]
                        if p["kind"] == "door"
                        and math.isclose(old["x"], p["x"], abs_tol=1e-5)
                        and math.isclose(old["y"], p["y"], abs_tol=1e-5)
                    ),
                    None,
                )
                floor = (1 - py / 400) * h

                def error(p, eave=eave, floor=floor):
                    return round(abs((1 - p["y"] - p["h"]) * eave - floor), 4)

                result.append(
                    {
                        "address": name,
                        "group": group,
                        "before": error(old),
                        "after": error(new) if new else None,
                    }
                )
    return result


def build():
    from neighbourhood.block_entrances import transfer_marks
    from neighbourhood.block_flight_depth import scene
    from neighbourhood.block_landmarks import compare, summarize
    from neighbourhood.block_materials import crop

    original = {
        p["address"]: p["openings"] for p in read(WORK / "trial.json")["observations"]
    }
    source = read(WORK / "entrance-trial.json")
    base = read(WORK / "entrance-panels.json")
    modes = ("prior", "flat", "depth")
    by_mode = {m: [] for m in modes}
    work = ROOT / "runs/blocks-dense"
    crops = read(work / "crops.json")
    walls = scene("dense")
    for row in source["observations"]:
        name = row["address"]
        views = {}
        rails = {}
        if any(p["kind"] == "door" for p in row["openings"]):
            for c in crops:
                if c["address"] != name or c["cosine"] < 0.48 or c["building"] < 0.28:
                    continue
                rgb, mask, probs = crop(c, work)
                views[c["id"]] = edges(cv.cvtColor(rgb, cv.COLOR_RGB2GRAY), mask)
                valid = cv.resize(mask, (128, 128), interpolation=cv.INTER_NEAREST) == 1
                rails[c["id"]] = probs[:, :, 4] * valid
        for mode in modes:
            by_mode[mode].append(
                {
                    **row,
                    "openings": adjust(
                        row["openings"], walls[name], views, rails, mode
                    ),
                }
            )
        shared = connect(by_mode["flat"][-1]["openings"], walls[name], views, rails)
        by_mode.setdefault("shared", []).append({**row, "openings": shared})
        restricted = restrict(original[name], shared, walls[name])
        by_mode.setdefault("restricted", []).append({**row, "openings": restricted})
    results = {}
    for mode, rows in by_mode.items():
        path = WORK / f"threshold-{mode}.json"
        path.write_text(
            json.dumps(
                {**source, "observations": rows}, ensure_ascii=False, allow_nan=False
            )
            + "\n"
        )
        panels = json.loads(
            subprocess.check_output(
                ["node", ROOT / "street/block-layout.mjs", path, work / "features.json"]
            )
        )
        diffs = errors(base, panels)
        summary = {
            "errors": diffs,
            "opening": summarize(compare(panels=panels))["viewer"],
            "transfer": summarize(compare(panels=panels, marks=transfer_marks()))[
                "viewer"
            ],
        }
        valid = [r for r in diffs if r["after"] is not None]
        print(
            mode,
            len(diffs),
            len(valid),
            sum(r["before"] > r["after"] for r in valid),
            sum(r["before"] < r["after"] for r in valid),
            median(r["before"] for r in valid),
            median(r["after"] for r in valid),
        )
        print(summary["opening"], summary["transfer"])
        results[mode] = summary
    (WORK / "threshold-review.json").write_text(
        json.dumps(results, indent=2, ensure_ascii=False) + "\n"
    )


if __name__ == "__main__":
    cv.setNumThreads(1)
    build()
