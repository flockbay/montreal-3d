"""Test whether balconies and narrow openings distinguish doors from windows.

Labels refer to the opening at the centre of a pair of municipal training
crops. Each entry identifies the address, normalised top left, two cameras
and a visual reading. Unclear readings are null. Validation holds out both
the street and its cameras. This experiment leaves the viewer unchanged.
"""

import json
from pathlib import Path
from statistics import median

import cv2 as cv
import numpy as np

from neighbourhood.block_door_evidence import candidates
from neighbourhood.block_landmarks import ROOT, WORK, read


def inputs():
    panels = read(WORK / "panels.json")
    chosen = candidates(read(ROOT / "runs/blocks-dense/crops.json"), panels)
    return [
        (r, chosen[r["address"]][:2])
        for r in panels
        if len(chosen.get(r["address"], [])) >= 2
    ]


def key(name, box):
    return name, round(box["x"], 5), round(box["y"], 5)


def annotations(marks=None):
    if marks is None:
        marks = read(Path(__file__).with_name("block_panel_marks.json"))
    index = {
        key(r["address"], p): [v["id"] for v in rows]
        for r, rows in inputs()
        for p in r["openings"]
        if p["kind"] == "window"
    }
    result = {}
    for name, x, y, a, b, kind in marks:
        k = (name, x, y)
        if k not in index or index[k] != [a, b] or a == b or k in result:
            raise ValueError("Duplicate or stale panel label")
        if kind is not None:
            result[k] = kind
    return result


def embedding(maps, box):
    """Pool the opening and its threshold separately, relative to the full wall."""
    parts = []
    x, y, dx, dy = (box[k] for k in "xywh")
    for patch in maps:
        _, _, h, w = patch.shape
        a = min(w - 1, max(0, round(w * x)))
        b = max(a + 1, round(w * (x + dx)))
        for top, bottom in [(y, y + dy), (y + dy * 0.7, y + dy * 1.38)]:
            c = min(h - 1, max(0, round(h * top)))
            d = max(c + 1, round(h * bottom))
            local = patch[:, :, c:d, a:b].mean((2, 3))
            vec = (local - patch.mean((2, 3))).mean(0)
            parts.append(vec / max(0.001, np.linalg.norm(vec)))
    return np.concatenate(parts)


def texture(image, box, width, height):
    # The patch spans 2.4 m across and 3.6 m vertically around the opening.
    h, w = image.shape
    cx, cy = (box["x"] + box["w"] / 2) * w, (box["y"] + box["h"] / 2) * h
    sx, sy = width * 20 / w, height * 20 / h
    matrix = np.array([[sx, 0, 24 - cx * sx], [0, sy, 36 - cy * sy]])
    patch = cv.warpAffine(image, matrix, (48, 72), borderMode=cv.BORDER_REPLICATE)
    # Pool gradient directions in 40 cm cells. Bright and dark trim share a bin.
    dx = cv.Sobel(patch, cv.CV_32F, 1, 0)
    dy = cv.Sobel(patch, cv.CV_32F, 0, 1)
    magnitude, angle = cv.cartToPolar(dx, dy)
    orientation = np.rint(angle * 8 / np.pi).astype(int) % 8
    y, x = np.indices(patch.shape)
    cell = (y // 8) * 6 + x // 8
    counts = np.bincount(
        (cell * 8 + orientation).ravel(), weights=magnitude.ravel(), minlength=9 * 6 * 8
    ).reshape(-1, 8)
    values = np.sqrt(counts / counts.sum(axis=1, keepdims=True).clip(100)).ravel()
    return values / max(0.001, np.linalg.norm(values))


def pair(a, b):
    return (a + b) / 2


def shape(box, others, width, height):
    x, y, w, h = (box[k] for k in "xywh")
    sill = y + h
    adjacent = [
        (sill - o["y"] - o["h"]) * height
        for o in others
        if o["kind"] != "balcony"
        and abs(o["x"] - x) * width > 0.55
        and abs(o["y"] - y) * height < 0.5
    ]
    gaps = [
        abs(o["y"] + o["h"] - sill) * height
        for o in others
        if o["kind"] == "balcony"
        and o["x"] - 0.12 / width <= x + w / 2 <= o["x"] + o["w"] + 0.12 / width
    ]
    return [
        w * width,
        h * height,
        h * height / (w * width),
        min([1, *gaps]),
        median(adjacent) if adjacent else 0,
    ]


def records():
    observations = {
        r["address"]: r["openings"] for r in read(WORK / "trial.json")["observations"]
    }
    result = []
    for panel, rows in inputs():
        name = panel["address"]
        width, height = rows[0]["width"], rows[0]["h"]
        images = [cv.imread(str(ROOT / r["file"]), 0) for r in rows]
        for box in panel["openings"]:
            if (
                box["kind"] != "window"
                or box.get("inferred")
                or box["w"] * width > 1.35
                or box["h"] * height < 1.15
            ):
                continue
            result.append(
                {
                    "key": key(name, box),
                    "street": name.split(" ", 1)[1],
                    "views": [r["id"] for r in rows],
                    "shape": shape(box, observations[name], width, height),
                    "texture": pair(
                        *(texture(im, box, width, height) for im in images)
                    ),
                }
            )
    return result


def split(items, street):
    test = [i for i, r in enumerate(items) if r["street"] == street]
    excluded = {key for i in test for key in items[i]["views"]}
    train = [
        i
        for i, r in enumerate(items)
        if r["street"] != street and not excluded.intersection(r["views"])
    ]
    return train, test


def predict(train, labels, test):
    """Ridge scores from a small set of labels, positive for doors."""
    offset = train.mean(0)
    a = train - offset
    gram = a @ a.T
    weights = np.linalg.solve(
        gram + np.eye(len(train)) * 0.5, np.asarray(labels) - np.mean(labels)
    )
    return (test - offset) @ (a.T @ weights) + np.mean(labels)


def classify(items, train, test, labels, method):
    geometry = np.asarray([r["shape"] for r in items])
    scaled = (geometry - geometry[train].mean(0)) / geometry[train].std(0).clip(0.1)
    x = scaled.clip(-3, 3) / np.sqrt(geometry.shape[1])
    features = np.array([r["texture"] for r in items])
    design = {"shape": x, "texture": features, "both": np.column_stack([x, features])}[
        method
    ]
    return predict(design[train], labels[train], design[test])


def evaluate(items, marks):
    labeled = [r for r in items if r["key"] in marks]
    if len(labeled) != len(marks):
        raise ValueError("Training panels absent or repeated")
    truth = np.array([1 if marks[r["key"]] == "door" else -1 for r in labeled])
    predictions = []
    for street in sorted({r["street"] for r in labeled}):
        train, test = split(labeled, street)
        scores = {
            m: classify(labeled, train, test, truth, m)
            for m in ("shape", "texture", "both")
        }
        for j, i in enumerate(test):
            row = labeled[i]
            predictions.append(
                {
                    "key": row["key"],
                    "street": street,
                    "truth": marks[row["key"]],
                    **{m: round(float(v[j]), 5) for m, v in scores.items()},
                }
            )
    return predictions


def cross_fit(items, labels):
    scores = {}
    for street in sorted({r["street"] for r in items}):
        train, test = split(items, street)
        selected = [items[i] for i in train if items[i]["key"] in labels]
        truth = [1 if labels[r["key"]] == "door" else -1 for r in selected]
        if len(set(truth)) < 2:
            raise ValueError("Missing door or window examples on other streets")
        values = predict(
            np.array([r["texture"] for r in selected]),
            truth,
            np.array([items[i]["texture"] for i in test]),
        )
        scores.update(
            (items[i]["key"], float(value))
            for i, value in zip(test, values, strict=True)
        )
    return scores


def relabel(panels, scores, threshold):
    result = []
    for row in panels:
        openings = []
        for box in row["openings"]:
            if (
                box["kind"] == "window"
                and scores.get(key(row["address"], box), -np.inf) >= threshold
            ):
                box = {**box, "kind": "door"}
            openings.append(box)
        result.append({**row, "openings": openings})
    return result


def encode(items):
    """Use frozen façade feature maps from the same local model as the opening masks."""
    import torch
    from facade_masks import upright
    from transformers import SegformerForSemanticSegmentation

    from neighbourhood.block_features import expose

    torch.set_num_threads(2)
    device = "mps" if torch.backends.mps.is_available() else "cpu"
    model = (
        SegformerForSemanticSegmentation.from_pretrained(
            ROOT / "runs/semfit/galthran", local_files_only=True, weights_only=True
        )
        .eval()
        .to(device)
    )
    index = {r["key"]: r for r in items}
    data = inputs()
    with torch.inference_mode():
        for start in range(0, len(data), 3):
            batch = data[start : start + 3]
            pics = [
                upright(
                    expose(
                        cv.imread(str(ROOT / r["file"])),
                        cv.imread(str(ROOT / r["mask"]), 0),
                    )
                )
                for _, rows in batch
                for r in rows
            ]
            hidden = model.segformer(
                pixel_values=torch.from_numpy(np.stack(pics)).to(device),
                output_hidden_states=True,
            ).hidden_states
            maps = [v.cpu().numpy() for v in hidden[1:]]
            for j, (p, _) in enumerate(batch):
                for b in p["openings"]:
                    if b["kind"] != "window":
                        continue
                    k = key(p["address"], b)
                    if k in index:
                        index[k]["texture"] = embedding(
                            [v[2 * j : 2 * j + 2] for v in maps], b
                        )
    if not np.isfinite(np.stack([r["texture"] for r in items])).all():
        raise ValueError("Invalid façade features")


def transfer_marks(first=None, second=None):
    if first is None:
        first = read(Path(__file__).with_name("block_opening_marks.json"))
    if second is None:
        second = read(Path(__file__).with_name("block_transfer_marks.json"))
    for k in ("address", "camera"):
        if {r[k] for r in first} & {r[k] for r in second}:
            raise ValueError("Shared observations in separate reviews")
    names = {r["address"] for r in second}
    # The classifier for each test street excludes every label from that street.
    crops = read(ROOT / "runs/blocks-dense/crops.json")
    labels = read(Path(__file__).with_name("block_panel_marks.json"))
    for street in {name.split(" ", 1)[1] for name in names}:
        ids = {
            r["id"]
            for r in crops
            if r["address"] in names and r["address"].split(" ", 1)[1] == street
        }
        for name, _, _, a, b, _ in labels:
            if name in names or (name.split(" ", 1)[1] != street and {a, b} & ids):
                raise ValueError("Shared labels or fitting views in transfer review")
    return second


def review(scores, panels, cut=0.25):
    from neighbourhood.block_landmarks import compare, summarize

    proposed = relabel(panels, scores, cut)
    return {
        "changed": sum(
            p != q
            for r, s in zip(panels, proposed, strict=True)
            for p, q in zip(r["openings"], s["openings"], strict=True)
        ),
        "opening": summarize(compare(panels=proposed)),
        "transfer": summarize(compare(panels=proposed, marks=transfer_marks())),
    }


def project_trial(scores, cut=0.25):
    """Run the viewer layout rules after relabelling and compare with fixed boxes."""
    import subprocess

    original = read(WORK / "trial.json")
    candidate = {
        **original,
        "observations": relabel(original["observations"], scores, cut),
    }
    path = WORK / "entrance-trial.json"
    path.write_text(
        json.dumps(candidate, ensure_ascii=False, separators=(",", ":")) + "\n"
    )
    panels = json.loads(
        subprocess.check_output(
            [
                "node",
                ROOT / "street/block-layout.mjs",
                path,
                ROOT / "runs/blocks-dense/features.json",
            ]
        )
    )
    (WORK / "entrance-panels.json").write_text(
        json.dumps(panels, ensure_ascii=False) + "\n"
    )
    return panels


def door_gain(original, candidate):
    if sorted(r["address"] for r in original) != sorted(
        r["address"] for r in candidate
    ):
        raise ValueError("Expected the same walls")

    def count(rows):
        return sum(b["kind"] == "door" for r in rows for b in r["openings"])

    return count(candidate) - count(original)


def report(scores):
    panels = read(WORK / "panels.json")
    results = {"original": review({}, panels)}
    for cut in (0.5, 0.25, 0):
        results[str(cut)] = review(scores, panels, cut)
    projected = project_trial(scores)
    results["projected"] = review({}, projected)
    results["projected"]["changed"] = door_gain(panels, projected)
    (WORK / "entrance-review.json").write_text(json.dumps(results, indent=2) + "\n")
    print(results["projected"]["transfer"])


def experiment(items, labels):
    encode(items)
    scores = cross_fit(items, labels)
    report(scores)
    rows = [{"key": k, "score": v, "label": labels.get(k)} for k, v in scores.items()]
    (WORK / "entrance-transfer.json").write_text(
        json.dumps(rows, ensure_ascii=False, allow_nan=False, indent=2) + "\n"
    )
    for cut in (0, 0.25, 0.5):
        print(
            "transfer",
            cut,
            *[
                sum(r["score"] >= cut and r["label"] == kind for r in rows)
                for kind in ("door", "window", None)
            ],
        )


if __name__ == "__main__":
    cv.setNumThreads(1)
    rows = records()
    checked = evaluate(rows, annotations())
    (WORK / "entrance-scores.json").write_text(
        json.dumps(checked, ensure_ascii=False, indent=2) + "\n"
    )
    for method in ("shape", "texture", "both"):
        for cut in (0, 0.25, 0.5):
            print(
                method,
                cut,
                *[
                    sum(r[method] >= cut and r["truth"] == kind for r in checked)
                    for kind in ("door", "window")
                ],
            )
    experiment(rows, annotations())
