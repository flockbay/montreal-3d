"""Estimate registration adjustments from points observed on a common municipal wall."""

import json
from collections import defaultdict
from itertools import combinations
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import block_projection as walls


def intersect(points, cameras, right, shifts):
    dx, dy, dz, angle = np.asarray(shifts).T
    cx, depth, cz = cameras.T
    x, z = points.T
    cos, sin = np.cos(angle), np.sin(angle)
    shift = dx * right[:, 0] + dy * right[:, 1]
    normal = dy * right[:, 0] - dx * right[:, 1]
    ratio = (depth + normal) / (depth * cos - (x - cx) * sin)
    return np.column_stack(
        [
            cx + shift + ((x - cx) * cos + depth * sin) * ratio,
            cz + dz + (z - cz) * ratio,
        ]
    )


def consensus(a, b):
    matrix, passes = cv.estimateAffinePartial2D(
        a, b, ransacReprojThreshold=0.16, confidence=0.997
    )
    none = np.zeros(len(a), bool)
    if (
        matrix is None
        or not 0.55 < np.linalg.norm(matrix[0, :2]) < 1.65
        or abs(matrix[0, 1]) > 0.22
    ):
        return none
    keep = passes.ravel() > 0
    if keep.sum() < 6 or np.linalg.norm(np.ptp(a[keep], axis=0)) < 1:
        return none
    return keep


def detect(entry):
    im = cv.imread(str(walls.ROOT / entry["file"]), cv.IMREAD_GRAYSCALE)
    mask = cv.imread(str(walls.ROOT / entry["mask"]), cv.IMREAD_GRAYSCALE)
    detector = cv.SIFT_create(nfeatures=950, contrastThreshold=0.014)
    key, desc = detector.detectAndCompute(im, np.uint8(mask == 1) * 255)
    if len(key) < 6:
        return None
    desc = np.sqrt(desc / np.maximum(1, desc.sum(axis=1, keepdims=True)))
    xy = np.array([p.pt for p in key]) + 0.5
    x, y = xy.T
    return np.column_stack(
        [(x / im.shape[1] - 0.5) * entry["width"], (1 - y / im.shape[0]) * entry["h"]]
    ), desc


def links(crops):
    groups = defaultdict(list)
    for row in crops:
        if row["building"] > 0.2 and row["cosine"] > 0.35:
            groups[row["address"]].append(row)
    results = []
    for address, rows in groups.items():
        if len(rows) < 2:
            continue
        features = {row["id"]: detect(row) for row in rows}
        for a, b in combinations(features, 2):
            if features[a] is None or features[b] is None:
                continue
            xy1, desc1 = features[a]
            xy2, desc2 = features[b]
            matches = cv.BFMatcher().knnMatch(desc1, desc2, k=2)
            filtered = [
                (p.queryIdx, p.trainIdx)
                for p, q in matches
                if p.distance < 0.77 * q.distance
            ]
            if len(filtered) < 6:
                continue
            i, j = np.array(filtered).T
            keep = consensus(xy1[i], xy2[j])
            if not keep.any():
                continue
            pts = np.stack([xy1[i[keep]], xy2[j[keep]]], axis=1)
            results.append(
                {"address": address, "ids": [a, b], "points": np.round(pts, 4).tolist()}
            )
    return results


def folds(records):
    ids = {
        address: i % 5
        for i, address in enumerate(sorted({r["address"] for r in records}))
    }
    return np.array([ids[r["address"]] for r in records])


def solve(work, records):
    from scipy.optimize import least_squares
    from scipy.sparse import lil_matrix

    rows = {r["address"]: r for r in json.loads((work / "targets.json").read_text())}
    keys = sorted({k for r in records for k in r["ids"]})
    poses = []
    uncertainty = []
    for key in keys:
        meta = json.loads((work / "images" / (key + ".json")).read_bytes())
        xyz, _angle = walls.camera(meta)
        poses.append(xyz)
        uncertainty.append(
            [1.7, 1.7, 0.20, 0.05] if xyz[2] < 2 else [0.22, 0.22, 0.12, 0.01]
        )
    poses = np.asarray(poses)
    ids, coords, right, weight, idx = [], [], [], [], []
    for j, row in enumerate(records):
        wall = rows[row["address"]]
        a, b = np.array([wall["a"], wall["b"]])
        r = (a - b) / np.linalg.norm(a - b)
        keys_i = [keys.index(k) for k in row["ids"]]
        for pair in row["points"]:
            idx.append(j)
            ids.append(keys_i)
            coords.append(pair)
            right.append(r)
            weight.append(min(1, np.sqrt(1 / len(row["points"]))))
    idx, ids, coords, right, weight = map(np.array, (idx, ids, coords, right, weight))
    center = np.array(
        [
            (np.array(rows[t["address"]]["a"]) + rows[t["address"]]["b"]) / 2
            for t in records
        ]
    )[idx]

    def local(i):
        xyz = poses[ids[:, i]]
        xy = xyz[:, :2] - center
        return np.column_stack(
            [
                (xy * right).sum(1),
                xy[:, 1] * right[:, 0] - xy[:, 0] * right[:, 1],
                xyz[:, 2],
            ]
        )

    cam1, cam2 = local(0), local(1)

    def residual(shifts):
        return intersect(coords[:, 0], cam1, right, shifts[ids[:, 0]]) - intersect(
            coords[:, 1], cam2, right, shifts[ids[:, 1]]
        )

    def error(shifts):
        e = np.linalg.norm(residual(shifts), axis=1)
        return np.array([np.median(e[idx == i]) for i in range(len(records))])

    def fit(train):
        active = train[idx]

        free = 4 * len(keys)
        n = active.sum() * 2
        sparsity = lil_matrix((n + free, free))
        sparsity[n:] = np.eye(free)
        for i, (a, b) in enumerate(ids[active]):
            sparsity[i * 2 : i * 2 + 2, a * 4 : a * 4 + 4] = 1
            sparsity[i * 2 : i * 2 + 2, b * 4 : b * 4 + 4] = 1

        def loss(theta):
            shifts = theta.reshape(-1, 4)
            e = residual(shifts)[active]
            attenuation = (1 + (e**2).sum(1) / 0.75**2) ** -0.25
            e *= weight[active, None] * attenuation[:, None] / 0.225
            return np.concatenate((e.ravel(), (shifts / uncertainty).ravel()))

        return least_squares(
            loss, np.zeros(free), loss="linear", jac_sparsity=sparsity, max_nfev=45
        ).x.reshape(-1, 4)

    labels = folds(records)
    raw = error(np.zeros((len(keys), 4)))
    cross = raw.copy()
    for n in np.unique(labels):
        training = labels != n
        cross[~training] = error(fit(training))[~training]
    shifts = fit(np.ones(len(records), bool))
    final = error(shifts)
    print(len(records), "pairs", len({r["address"] for r in records}), "walls")
    print("median raw, heldout, fit", np.median([raw, cross, final], axis=1))
    print("mean raw, heldout, fit", np.mean([raw, cross, final], axis=1))
    print("improved/worse", sum(cross < raw - 0.05), sum(cross > raw + 0.05))
    return {
        "shifts": dict(zip(keys, shifts.tolist())),
        "errors": [
            {"address": k["address"], "ids": k["ids"], "raw": a, "heldout": b, "fit": c}
            for k, a, b, c in zip(records, raw, cross, final)
        ],
    }


def yaw(normals, lengths, bearing, original):
    angles = np.arange(-25, 25.1, 0.2) + original
    offsets = np.deg2rad(bearing - angles)
    eligible = (np.abs(normals[:, 1]) > 0.16) & (np.abs(normals[:, 1]) < 0.997)
    if eligible.sum() < 10:
        return original
    scores = np.zeros_like(angles)
    for delta in (0, np.pi / 2):
        rays = np.array(
            [np.sin(offsets + delta), np.zeros_like(offsets), np.cos(offsets + delta)]
        )
        votes = np.exp(-(((normals[eligible] @ rays) / 0.014) ** 2))
        scores += lengths[eligible] @ votes
    return angles[scores.argmax()]


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("work", type=Path)
    parser.add_argument(
        "--reuse", action="store_true", help="Reuse previously computed image links"
    )
    args = parser.parse_args()
    work = args.work.resolve()
    cv.setNumThreads(2)
    if not args.reuse:
        walls.run(work, True)
        records = links(json.loads((work / "refined.json").read_bytes()))
        (work / "fit-links.json").write_text(json.dumps(records))
    else:
        records = json.loads((work / "fit-links.json").read_bytes())
    output = solve(work, records) if records else {"shifts": {}, "errors": []}
    (work / "registration.json").write_text(json.dumps(output, indent=2))
    walls.run(work, True, output["shifts"], "registered")
