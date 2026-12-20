"""Cache portrait probabilities for rectified photos."""

import argparse
import hashlib
from pathlib import Path

import cv2 as cv
import numpy as np

LABELS = ("background", "facade_wall", "window", "door", "balcony", "foreground")


def partition(walks, used):
    from street_alignment import split

    return tuple(zip(*(split(w, used) for w in walks)))


def prepare(image):
    from photo_depth import prepare as normalize

    return normalize(image, size=(512, 512))


def encode(scores):
    return np.rint(scores.transpose(1, 2, 0) * 255).astype("uint8")


def fuse(openings, facade, street):
    """Combine architectural probabilities while excluding trees and vehicles."""
    cover = street[[4, 12, 17, 20, 80, 83, 87, 93, 102]].sum(0).clip(0, 1)
    win, door = 0.77 * openings[[2, 1]] + 0.23 * facade[[3, 4]]
    rest = np.maximum(0, 1 - win - door)
    balcony = np.minimum(rest, facade[7])
    bg = np.minimum(rest - balcony, facade[1])
    wall = rest - balcony - bg
    return np.stack([bg, wall, win, door, balcony, np.zeros_like(cover)]) * (
        1 - cover
    ) + np.stack([cover * 0] * 5 + [cover])


def upright(image):
    """Compensate for the phone rotation inside photo_depth.prepare."""
    return prepare(cv.rotate(image, cv.ROTATE_90_COUNTERCLOCKWISE))


def generate(work, weights):
    import torch
    from transformers import SegformerForSemanticSegmentation

    cv.setNumThreads(1)
    torch.set_num_threads(4)
    device = "mps" if torch.backends.mps.is_available() else "cpu"
    models = []
    for name, labels in [
        ("galthran", {1: "door", 2: "window"}),
        ("Xpitfire", {3: "window", 4: "door", 7: "balcony"}),
        ("nvidia", {4: "tree", 20: "car"}),
    ]:
        model = (
            SegformerForSemanticSegmentation.from_pretrained(
                weights / name, local_files_only=True, weights_only=True
            )
            .eval()
            .to(device)
        )
        if any(model.config.id2label[i] != label for i, label in labels.items()):
            raise ValueError(name)
        models.append(model)
    cache = work / "masks"
    cache.mkdir(exist_ok=True)
    pending = {}
    for p in sorted(work.glob("*-*/*.jpg")):
        target = mask_path(cache, p)
        if not target.exists():
            pending[target] = p
    items = list(pending.items())
    with torch.inference_mode():
        for start in range(0, len(items), 4):
            batch = items[start : start + 4]
            photos = [upright(cv.imread(str(p))) for _, p in batch]
            x = torch.from_numpy(np.stack(photos)).to(device)
            outputs = [
                m(pixel_values=x).logits.softmax(1).cpu().numpy() for m in models
            ]
            for j, (target, _) in enumerate(batch):
                scores = fuse(*(s[j] for s in outputs))
                if not np.isfinite(scores).all():
                    raise ValueError(target)
                np.save(target, encode(scores))
            if start % 40 == 0:
                print(start + len(batch), len(items), flush=True)


def mask_path(cache, image):
    return cache / (hashlib.sha256(image.read_bytes()).hexdigest() + ".npy")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("work", type=Path)
    parser.add_argument("weights", type=Path)
    generate(**vars(parser.parse_args()))
