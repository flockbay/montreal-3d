"""Check the roof plane, high front edge and possible canopy against local LiDAR."""

import os

import numpy as np

from neighbourhood import kit_mansard


def cover(x, z, h, roof):
    # Ignore roof overhangs and require a reasonably flat, continuous patch.
    valid = (z > 0.5) & (z < 3.4) & (h > roof - 2.5) & (h < roof - 0.35)
    if valid.sum() < 18:
        return
    valid &= abs(h - np.median(h[valid])) < 0.22
    if valid.sum() < 18 or np.ptp(x[valid]) < 1.8 or np.ptp(z[valid]) < 0.8:
        return
    depths = z[valid]
    end = np.quantile(depths, 0.95)
    edge = x[valid][depths > end - 0.24]
    if len(edge) < 4 or np.ptp(edge) < 1.2:
        return
    return {
        "extent": round(float(end), 2),
        "height": round(float(np.median(h[valid])), 2),
        "samples": int(valid.sum()),
    }


def measure(points, width, setback):
    x, z, h, code = points.T
    within = (x > 0.25) & (x < width - 0.25)
    ground = h[within & (z > setback + 0.1) & (z < setback + 1.4) & (code == 2)]
    if len(ground) < 8 or np.median(abs(ground - np.median(ground))) > 0.18:
        return
    x, z, h, _ = points[within & (code == 6)].T
    h = h - np.median(ground)
    inside = (z >= -4) & (z < -1.2)
    if inside.sum() < 30 or np.ptp(x[inside]) < width * 0.55:
        return
    roof = np.median(h[inside])
    if roof < 3 or np.median(abs(h[inside] - roof)) > 0.35:
        return
    # A percentile describes the high band, not the apex of a narrow crest.
    lip = (z >= -1.1) & (z < 0.5) & (h > roof - 0.6)
    front = None
    if lip.sum() >= 25 and np.ptp(x[lip]) >= width * 0.55:
        front = round(float(np.quantile(h[lip], 0.9)), 2)
    return {
        "groundSamples": len(ground),
        "roof": round(float(roof), 2),
        "roofSamples": int(inside.sum()),
        "front": front,
        "edgeSamples": int(lip.sum()),
        "cover": cover(x, z, h, roof),
    }


def survey(faces):
    return {
        face["address"]: measure(points, width, face["setback"])
        for face, width, points in kit_mansard.local_returns(faces)
    }


if __name__ == "__main__":
    from neighbourhood import kit_batch, kit_trial
    from neighbourhood import kit_district as dk
    from neighbourhood.kit_probe import WORK
    from neighbourhood.kit_screen import snapshot

    os.umask(0o077)
    rows, _, _ = kit_batch.cohort()
    drawings = kit_trial.verify(rows, dk.read(WORK / "selected-drawings.json"))
    profiles = survey([row["face"] for row in rows.values()])
    results = {}
    for k, row in rows.items():
        data = profiles.get(row["name"])
        _, top, _, bottom = drawings[k]["plan"]["wall"]
        results[k] = {
            "address": row["name"],
            "envelope": row["height"],
            "wall": (bottom - top) / 100,
            "survey": data,
        }
    snapshot(WORK / "roof-heights.json", results)
    print(
        len(results),
        "addresses",
        sum(bool(r["survey"]) for r in results.values()),
        "profiles",
    )
