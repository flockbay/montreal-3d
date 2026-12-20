"""Estimate visible door-leaf and railing colours from existing municipal masks.

Run after block_features on the same crop set with the same environment.

    python -m neighbourhood.block_materials --work runs/blocks-dense
    python -m neighbourhood.block_materials --work runs/blocks-check --compare runs/blocks-dense

materials.json stores an optional doorColor and ironColor per address.
material-checks.json retains image IDs, rectangles and reasons for abstention.
These are RGB samples after exposure adjustment. A railing may be painted wood
or metal. The samples do not identify its composition or establish true albedo.
"""

import argparse
import hashlib
import json
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood.block_features import ROOT, color_mae, expose, swatch


def leaf(rgb, valid):
    """Sample the lower panel away from transoms, thresholds and side casings."""
    h, w = valid.shape
    gray = rgb.astype("f").mean(2)
    smooth = cv.GaussianBlur(gray, (5, 5), 1.2)
    vertical = np.abs(cv.Sobel(smooth, cv.CV_32F, 1, 0)) / 8
    if np.percentile(vertical, 97) < 5 or np.percentile(np.abs(gray - smooth), 80) > 12:
        return None
    cut = np.s_[int(0.62 * h) : int(0.87 * h), int(0.2 * w) : int(0.8 * w)]
    mask = valid[cut]
    if mask.size < 65 or mask.mean() < 0.55:
        return None
    pixels = rgb[cut][mask].astype(float)
    color = np.median(pixels, axis=0)
    if not 25 < color.mean() < 245 or np.median(np.abs(pixels - color).max(1)) > 24:
        return None
    return np.rint(color).astype(int).tolist()


def bars(profile, ppm):
    """Search for four or more vertical lines with plausible regular spacing."""
    candidates = np.flatnonzero(
        (profile >= 16)
        & (profile >= np.roll(profile, 1))
        & (profile > np.roll(profile, -1))
    )
    best = []
    for i, x in enumerate(candidates):
        for j, y in enumerate(candidates[i + 1 :], i + 1):
            if y - x > 0.27 * ppm:
                break
            if y - x < max(4, 0.085 * ppm):
                continue
            chain = [x, y]
            for z in candidates[j + 1 :]:
                pitch = (chain[-1] - x) / (len(chain) - 1)
                if z - chain[-1] > 1.30 * pitch:
                    break
                if z - chain[-1] >= 0.70 * pitch:
                    chain.append(z)
            if len(chain) >= 4 and len(chain) > len(best):
                best = chain
    return best


def railing(rgb, valid, ppm):
    h, w = valid.shape
    span = max(10, round(0.31 * ppm))
    step = max(2, round(0.064 * ppm))
    if h < span or w < 10 * step:
        return None
    gray = cv.cvtColor(rgb, cv.COLOR_RGB2GRAY).astype("f")
    lines = cv.blur(gray, (1, span))
    left = np.roll(lines, step, axis=1)
    right = np.roll(lines, -step, axis=1)
    inside = cv.blur(valid.astype("f"), (1, span)) > 0.72
    inside[:, :step] = inside[:, -step:] = False
    best = 0
    sample = None
    for sign in (-1, 1):
        contrast = np.minimum(sign * (lines - left), sign * (lines - right)) * inside
        for y in range(span // 2, h - (span - 1) // 2, max(1, span // 3)):
            columns = bars(contrast[y], ppm)
            if not columns:
                continue
            sl = np.s_[y - span // 2 : y - span // 2 + span, columns]
            values = rgb[sl].astype(float)
            pigments = np.median(values, axis=0)
            color = np.median(pigments, axis=0)
            if np.median(np.abs(pigments - color).max(1)) > 23:
                continue
            # Reject the gaps between the posts where background is also repetitive.
            if sign * (color.mean() - float(np.median(gray))) < 13:
                continue
            strength = np.median(contrast[y, columns]) * len(columns)
            if strength > best:
                best = strength
                sample = np.rint(color).astype(int).tolist()
    return sample


def consensus(values):
    if not values:
        return None
    colors = np.asarray(values, float)
    agreement = np.abs(colors[:, None, :] - colors).max(2) <= 42
    majority = agreement[agreement.sum(1).argmax()]
    if majority.sum() <= len(colors) / 2:
        return None
    return swatch(colors[majority].tolist())


def crop(row, work):
    bgr = cv.imread(str(ROOT / row["file"]))
    labels = cv.imread(str(ROOT / row["mask"]), 0)
    adjusted = expose(bgr, labels)
    ok, data = cv.imencode(".jpg", adjusted)
    if not ok:
        raise ValueError(row["file"])
    key = hashlib.sha256(data).hexdigest()
    probs = np.load(work / "masks" / f"{key}.npy").astype("f") / 255
    return cv.cvtColor(adjusted, cv.COLOR_BGR2RGB), labels, probs


def sample(rgb, labels, probs, box, width):
    h, w = labels.shape
    x, y, bx, by = [box[k] for k in "xywh"]
    sl = np.s_[int(y * h) : int((y + by) * h), int(x * w) : int((x + bx) * w)]
    if not labels[sl].size:
        return None
    door = box["kind"] == "door"
    index = 3 if door else 4
    channel = cv.resize(probs[:, :, index], (w, h))
    valid = (labels[sl] == 1) & (channel[sl] > (0.34 if door else 0.14))
    if valid.mean() < (0.40 if door else 0.25):
        return None
    if door:
        if by * h * width / w < 1.4 or bx * w > by * h * 0.81:
            return None
        return leaf(rgb[sl], valid)
    return railing(rgb[sl], valid, w / width)


def votes(logs, kind):
    by_image = {}
    for entry in logs:
        if entry.get("rgb") and entry["box"]["kind"] == kind:
            by_image.setdefault(entry["id"], []).append(entry["rgb"])
    colors = [consensus(group) for group in by_image.values()]
    return consensus([list(bytes.fromhex(c[1:])) for c in colors if c])


def compare(left, right, train, check):
    """One vote per address with usable swatches in both independently fitted sets."""
    if train & check:
        raise ValueError("A test image occurs in the fit set")
    stats = {}
    for field in ["doorColor", "ironColor"]:
        errors = [
            color_mae(left[a][field], right[a][field])
            for a in left.keys() & right.keys()
            if left[a][field] and right[a][field]
        ]
        stats[field] = {
            "common": len(errors),
            "median_mae": float(np.median(errors)) if errors else None,
        }
    return stats


def run(work, reference):
    features = json.loads((work / "features.json").read_text())
    rows = json.loads((work / "crops.json").read_text())
    crops = {(r["address"], r["id"]): r for r in rows}
    fields = {"door": "doorColor", "balcony": "ironColor"}
    results = {}
    checks = {}
    for front in features:
        name = front["address"]
        logs = checks[name] = []
        boxes = [o for o in front["openings"] if o["kind"] in fields]
        for key in front["views"] if boxes else []:
            row = crops[name, key]
            if row["cosine"] < 0.55 or row["building"] < 0.3:
                logs.append({"id": key, "skip": "oblique or obscured"})
                continue
            pixels = crop(row, work)
            for box in boxes:
                color = sample(*pixels, box, row["width"])
                record = {"id": key, "box": box, "rgb": color}
                if color is None:
                    record["skip"] = "weak semantic or surface evidence"
                logs.append(record)
        results[name] = {field: votes(logs, kind) for kind, field in fields.items()}
    if reference:
        fit = json.loads((reference / "materials.json").read_text())
        photos = json.loads((reference / "crops.json").read_text())
        comparison = compare(
            fit, results, {r["id"] for r in photos}, {r["id"] for r in rows}
        )
        print(comparison)
        (work / "material-comparison.json").write_text(
            json.dumps(comparison, indent=2) + "\n"
        )
    for file, payload in [("materials", results), ("material-checks", checks)]:
        (work / f"{file}.json").write_text(
            json.dumps(payload, ensure_ascii=False, allow_nan=False, indent=2) + "\n"
        )
    print(
        len(features),
        "fronts",
        {k: sum(v[k] is not None for v in results.values()) for k in fields.values()},
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--work", type=Path, default=ROOT / "runs/blocks")
    parser.add_argument(
        "--compare",
        type=Path,
        help="Directory of material samples from independent panoramas",
    )
    args = parser.parse_args()
    run(args.work, args.compare)
