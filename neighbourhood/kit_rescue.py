"""Wide-baseline registration trial for sparse municipal survey runs."""

import math
import os
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import kit, kit_screen, kit_trial
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK


def cluster(pts, shifts):
    """Vote once per 55 cm tile to keep a single detailed window from dominating."""
    candidates = []
    cells = (pts // 55).astype(int)
    for shift in shifts:
        support = np.linalg.norm(shifts - shift, axis=1) <= 18
        if support.sum() < 4:
            continue
        _, indices = np.unique(cells[support], return_index=True, axis=0)
        center = np.median(shifts[support][indices], axis=0)
        candidates.append((len(indices), center, np.ptp(pts[support], axis=0).min()))
    if not candidates:
        return None
    votes, center, extent = max(candidates, key=lambda c: c[0])
    if votes < 5 or extent < 145:
        return None
    if any(
        n >= 0.7 * votes and math.dist(center, other) > 40 for n, other, _ in candidates
    ):
        return None
    return [*center.round().astype(int).tolist(), votes]


def features(image):
    small = cv.resize(image, None, fx=0.46, fy=0.46, interpolation=cv.INTER_AREA)
    grey = cv.createCLAHE(2, (8, 8)).apply(small)
    pts, desc = cv.SIFT_create(
        contrastThreshold=0.013, nfeatures=2000
    ).detectAndCompute(grey, None)
    if len(pts) < 2:
        return None, None
    return np.float32([p.pt for p in pts]) / 0.46, np.sqrt(
        desc / (desc.sum(1)[:, None] + 1e-6)
    )


def align(a, b):
    x, u = features(a)
    y, v = features(b)
    if u is None or v is None:
        return None
    pairs = [
        (m.queryIdx, m.trainIdx)
        for m, n in cv.BFMatcher().knnMatch(u, v, k=2)
        if m.distance < 0.83 * n.distance
    ]
    if len(pairs) < 5:
        return None
    i, j = np.array(pairs).T
    pts = x[i]
    ds = y[j] - pts
    valid = (
        (abs(ds[:, 0]) < 510)
        & (abs(ds[:, 1]) < 90)
        & (pts[:, 1] > 150)
        & (pts[:, 1] < 1160)
    )
    return cluster(pts[valid], ds[valid])


def survey(sequence):
    previous = dk.examples() | dk.read(
        Path(__file__).with_name("kit_screen_cameras.json")
    )
    excluded = {v["id"] for r in previous.values() for v in r["views"]} | {
        r["reserved"] for r in previous.values()
    }
    records = [
        (int(meta["captured_at"]), cid)
        for cid, path in dk.files().items()
        if cid not in excluded and (meta := dk.read(path))["sequence"] == sequence
    ]
    return [cid for _, cid in sorted(records)]


def select(face, cameras):
    width = math.dist(face["a"], face["b"])
    if not 4 <= width <= 18:
        return None, "Outside working width range"
    working, reserved = [], []
    for i, cid in enumerate(cameras):
        x, _, z = dk.camera(face, cid)["pose"]
        angle = abs(math.degrees(math.atan2(x - width / 2, z)))
        if 5 < z < 23:
            if i % 3 == 1 and angle < 68:
                reserved.append((angle, cid))
            elif i % 3 != 1 and angle < 60:
                working.append((round(angle, 1), cid))
    if len(working) < 2 or not reserved:
        return None, "Insufficient cameras"
    return {
        "face": face,
        "name": face["address"],
        "width": width,
        "height": face["h"],
        "views": [dk.camera(face, cid) for _, cid in sorted(working)[:2]],
        "reserved": min(reserved)[1],
    }, None


def offset(rows, exclude):
    """Infer the common cross-street translation from nearly parallel camera runs."""
    estimates = {}
    for r in rows:
        a, b = r["views"]
        pair = frozenset([a["id"], b["id"]])
        if exclude & pair:
            continue
        x, _, z = a["pose"]
        u, _, d = b["pose"]
        baseline = u - x
        if abs(z - d) > 0.5 or abs(baseline) < 5:
            continue
        ratio = (b["shift"][0] - a["shift"][0]) / (100 * baseline)
        if abs(ratio) > 0.4:
            continue
        # For a parallel baseline B and camera range D, disparity is B*(1-D/true_range).
        correction = (z + d) * 0.5 * ratio / (1 - ratio)
        dx, dy = np.subtract(r["face"]["a"], r["face"]["b"])
        delta = correction * np.array([dy, -dx]) / math.hypot(dx, dy)
        estimates.setdefault(pair, []).append(delta)
    if len(estimates) < 2:
        return None
    values = np.array([np.median(g, axis=0) for g in estimates.values()])
    center = np.median(values, axis=0)
    if np.linalg.norm(values - center, axis=1).max() > 0.55:
        return None
    return center


def recrop(row, controls):
    ids = {v["id"] for v in row["views"]}
    delta = offset(controls, ids)
    if delta is None:
        return False
    face = row["face"].copy()
    for k in ("a", "b"):
        face[k] = np.add(face[k], delta).tolist()
    row.update(
        face=face,
        width=math.dist(face["a"], face["b"]),
        translation=delta.tolist(),
        views=[dk.camera(face, v["id"]) for v in row["views"]],
    )
    return True


def freeze(cross_track=False):
    sealed = (
        dk.read(Path(__file__).with_name("kit_rescue_fits.json"))
        if cross_track
        else None
    )
    prefix = "ct" if cross_track else "br"
    cameras = survey("vOlLeCIfGjN7D5XspdK2UZ")
    rows, records = {}, {}
    for key, face, *_ in kit_screen.pool():
        if face["street"] != "rue Berri":
            continue
        k = prefix + key[-3:]
        row, reason = select(face, cameras)
        record = records[k] = {"name": face["address"], "skip": reason}
        if row is None:
            continue
        if cross_track and not recrop(row, sealed["rows"].values()):
            record["skip"] = "No independent camera correction"
            continue
        dk.save(k, row)
        result = align(*(cv.imread(str(dk.DIST / f"{k}-{j}.jpg"), 0) for j in (0, 1)))
        if result is None or (cross_track and abs(result[0]) > 80):
            record["skip"] = "No dominant displacement"
            continue
        row["tiles"] = result[2]
        for v, shift, label in zip(
            row["views"], [[0, 0], result[:2]], ["Reference", "Side"]
        ):
            v.update(shift=shift, label=label, registered=True)
        rows[k] = row
    dk.validate(rows)
    results = kit_trial.infer(rows)
    for k, r in results.items():
        records[k].update(skip=r["reason"], mode=r["mode"])
        r.update(review=None, library={})
        r["geometry"] = kit.signature(kit_trial.build(rows[k], r))
    frozen = {
        "cameras": cameras,
        "rows": rows,
        "records": records,
        "source": kit.signature(rows),
        "results": results,
        "signature": kit.signature(results),
    }
    kit_trial.verify(rows, frozen)
    if cross_track and cameras != sealed["cameras"]:
        raise ValueError("Changed survey")
    kit_screen.snapshot(
        WORK / ("cross_track.json" if cross_track else "berri_fits.json"), frozen
    )
    print(kit_screen.summary(list(records.values())))


if __name__ == "__main__":
    cv.setNumThreads(2)
    os.umask(0o077)
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--cross-track", action="store_true")
    freeze(parser.parse_args().cross_track)
