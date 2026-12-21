"""Fit vertical scale to working elevations without changing the observed parts."""

import argparse
from copy import deepcopy
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood.avenue_review import freeze
from neighbourhood.blind_review import (
    ROOT,
    compile_mesh,
    load,
    photo_score,
    render,
    save,
    working,
)
from neighbourhood.vision_geometry import assemble

SCALES = [0.88, 0.92, 0.96, 1.0, 1.04, 1.08, 1.12]


def choose_scale(scores):
    if len(scores) < 2:
        return 1.0
    gains = scores - scores[:, [3]]
    accepted = (gains > 0).sum(axis=0) > len(scores) / 2
    median = np.median(gains, axis=0) - np.abs(np.array(SCALES) - 1) * 0.035
    result = np.where(accepted, median, 0)
    return SCALES[np.argmax(result)] if result.max() > 0.003 else 1.0


def scale_wall(plan, factor):
    result = deepcopy(plan)

    def y(v):
        return 860 - round((860 - v) * factor)

    result["wall"][1] = y(plan["wall"][1])
    for o in result["openings"]:
        o[2], o[4] = y(o[2]), y(o[4])
    for d in result["decks"]:
        d[2] = y(d[2])
    if "flight" in result:
        for p in result["flight"][2]:
            p[1] = y(p[1])
    # Returns are constructed after all the connected wall heights are known.
    result.pop("details", None)
    return result


def support(plan, width, view):
    img = cv.imread(str(ROOT / view["tall"]), cv.IMREAD_GRAYSCALE)
    density = 480 / (width + 8) / 100
    grad = np.minimum(
        1, np.abs(cv.Sobel(cv.GaussianBlur(img, (5, 5), 1), cv.CV_32F, 0, 1)) / 170
    )
    filtered = cv.GaussianBlur(grad, (11, 11), 2.6)
    l, t, r, _ = plan["wall"]
    edges = [(l, r, t)] * 2
    for _, a, b, c, d in plan["openings"]:
        edges.extend([(a, c, b), (a, c, b - 20)])
        if d < 815:
            edges.append((a, c, d))
    scores = []
    for f in SCALES:
        hits = []
        for a, c, h in edges:
            y = round(img.shape[0] - 44 - (860 - h) * density * f)
            x = round(240 + (a - (r + l) / 2) * density)
            end = round(240 + (c - (r + l) / 2) * density)
            hits.append(
                float(filtered[y, x:end].mean()) if 0 <= y < len(img) and end > x else 0
            )
        scores.append(np.mean(hits))
    return scores


def fit(folder):
    rows = load(folder / "input.json")
    source = load(folder / "drawings.json")
    plans = {}
    scales = {}
    for key, r in working(rows).items():
        plan = source[key]["plan"]
        scores = np.array([support(plan, r["width"], v) for v in r["views"]])
        scales[key] = choose_scale(scores) if plan["openings"] else 1.0
        plans[key] = scale_wall(plan, scales[key])
    data = assemble(rows, plans)
    meshes = [compile_mesh(r, data[r["id"]]) for r in rows]
    freeze(
        folder / "fitted.json",
        {k: {**source[k], "plan": p, "scale": scales[k]} for k, p in data.items()},
    )
    render(folder / "fit", rows, meshes, held=True)
    save(
        folder / "fit-edges.json",
        {
            r["id"]: (
                photo_score(folder / "fit", r, r["reserved"])[0]
                if r["reserved"]
                else None
            )
            for r in rows
        },
    )
    print(sum(v != 1 for v in scales.values()), "adjusted walls")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    fit(parser.parse_args().folder)
