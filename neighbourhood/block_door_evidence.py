"""Measure door and window evidence on the fitted street, keeping geometry fixed."""

import json

import cv2 as cv
import numpy as np

from neighbourhood.block_features import ROOT, expose
from neighbourhood.block_landmarks import WORK, read

MODELS = {
    "model": ([3], [2]),
    "Xpitfire": ([4], [3]),
    "nvidia": ([14, 58], [8]),
}


def candidates(photos, panels):
    by_view = {(r["address"], r["id"]): r for r in photos}
    result = {}
    for panel in panels:
        name = panel["address"]
        if not any(o["kind"] == "window" for o in panel["openings"]):
            continue
        keys = {(name, k) for k in panel["views"]}
        if not keys or not keys.issubset(by_view):
            raise ValueError(f"Missing training crop for {name}")
        result[name] = sorted(
            [by_view[k] for k in keys], key=lambda r: (-r["score"], r["id"])
        )[:3]
    return result


def measure(probs, box):
    # The inner region reduces votes from the casing and adjacent entrances.
    _, h, w = probs.shape
    x, y, dx, dy = (box[k] for k in "xywh")
    a, b = round((x + dx * 0.1) * w), round((x + dx * 0.9) * w)
    c, d = round((y + dy * 0.1) * h), round((y + dy * 0.9) * h)
    return [
        round(float(p.mean()), 4)
        for p in probs[:, c : max(c + 1, d), a : max(a + 1, b)]
    ]


def evaluate():
    import torch
    from facade_masks import upright
    from transformers import SegformerForSemanticSegmentation

    torch.set_num_threads(2)
    cv.setNumThreads(1)
    device = "mps" if torch.backends.mps.is_available() else "cpu"
    panels = read(WORK / "panels.json")
    chosen = candidates(read(ROOT / "runs/blocks-dense/crops.json"), panels)
    rows = [r for views in chosen.values() for r in views]
    evidence = {
        p["address"]: [
            {"box": o, "views": {}} for o in p["openings"] if o["kind"] != "balcony"
        ]
        for p in panels
        if p["address"] in chosen
    }
    for name, (doors, windows) in MODELS.items():
        net = (
            SegformerForSemanticSegmentation.from_pretrained(
                ROOT / "runs/semfit" / name, local_files_only=True, weights_only=True
            )
            .eval()
            .to(device)
        )
        labels = net.config.id2label
        if any("door" not in labels[k] for k in doors) or any(
            "window" not in labels[k] for k in windows
        ):
            raise ValueError("Mismatched segmentation labels")
        with torch.inference_mode():
            for i in range(0, len(rows), 5):
                batch = rows[i : i + 5]
                images = []
                for row in batch:
                    source = cv.imread(str(ROOT / row["file"]))
                    mask = cv.imread(str(ROOT / row["mask"]), 0)
                    images.append(upright(expose(source, mask)))
                pixels = torch.from_numpy(np.stack(images)).to(device)
                scores = net(pixel_values=pixels).logits.softmax(1)
                values = (
                    torch.stack([scores[:, ids].sum(1) for ids in (doors, windows)], 1)
                    .cpu()
                    .numpy()
                )
                for row, probs in zip(batch, values, strict=True):
                    for entry in evidence[row["address"]]:
                        entry["views"].setdefault(row["id"], {})[name] = measure(
                            probs, entry["box"]
                        )
        print(name, len(rows), "views", flush=True)
    (WORK / "door-evidence.json").write_text(
        json.dumps(evidence, ensure_ascii=False, allow_nan=False) + "\n"
    )


if __name__ == "__main__":
    evaluate()
