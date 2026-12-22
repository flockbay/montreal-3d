"""Check from the photos whether the walls the map sets back really stand at another depth.

A wall that stands behind the main one slides sideways between photos taken from different
places. The municipal outline is simplified, so a mapped step can be a flat front.
"""

import argparse
import json
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from itertools import pairwise
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import block_projection as projection
from neighbourhood.blind_inputs import candidates, inventory
from neighbourhood.house_views import ABOVE, BELOW, MARGIN, brighten, crop, houses, layout, oriented, scale

CAMERAS = 24
REACH = 2
TILE = 1
ALIKE = 0.6
STEP = 0.6
PAIRS = 3


def slide(x, depth, eye):
    """How far a point `depth` metres in front of the main plane appears moved along it."""
    return (x - eye["x"]) * depth / (eye["z"] - depth)


def offset(first, second, box, reach):
    """Sideways move of one patch between two photos in pixels, and how alike they look."""
    x0, y0, x1, y1 = box
    patch = first[y0:y1, x0:x1]
    band = second[max(0, y0 - reach // 2) : y1 + reach // 2, max(0, x0 - reach) : x1 + reach]
    if patch.std() < 8 or band.shape[0] < patch.shape[0] or band.shape[1] < patch.shape[1]:
        return 0, 0
    found = cv.matchTemplate(band, patch, cv.TM_CCOEFF_NORMED)
    _, best, _, (u, _) = cv.minMaxLoc(found)
    return u + max(0, x0 - reach) - x0, float(best)


def solved(pairs, step):
    """Depth between the two walls that best explains the difference of their moves."""
    trial = np.linspace(-1.5 * abs(step) - 0.5, 1.5 * abs(step) + 0.5, 121)
    error = np.median(
        [
            np.abs([slide(x, d, b) - slide(x, d, a) - moved for d in trial])
            for x, a, b, moved in pairs
        ],
        axis=0,
    )
    return float(trial[error.argmin()]), float(error.min())


def edges(image):
    """Vertical edges tell where a wall is and ignore the light."""
    grey = cv.GaussianBlur(cv.cvtColor(image, cv.COLOR_BGR2GRAY), (5, 5), 0)
    return cv.convertScaleAbs(cv.Sobel(grey, cv.CV_32F, 1, 0, ksize=3))


def measure(key, walls, sources, records, held):
    """Depth of every extra wall in metres from the main one, positive toward the street."""
    cv.setNumThreads(1)
    plan = layout(walls)
    poses = {k: projection.camera(m)[0] for k, m in records.items()}
    eyes = [c for c in candidates(walls[0], poses) if c["id"] not in held]
    eyes = sorted(eyes[:CAMERAS], key=lambda c: c["x"] / c["z"])
    photos = [
        edges(brighten(crop(walls, plan, records[c["id"]], cv.imread(str(sources[c["id"]].with_suffix(".jpg"))))))
        for c in eyes
    ]
    s, tall = scale(plan), photos[0].shape[0]
    ground, top = tall - BELOW * s, ABOVE * s * 0.8
    size = round(TILE * s)

    def moves(wall, i, j):
        """Middle move of the patches of one wall that the two photos agree on, in metres."""
        left, right = (round((MARGIN + v) * s) for v in (wall[1] + 0.1, wall[2] - 0.1))
        found = [
            offset(photos[i], photos[j], (x, y, x + size, y + size), round(REACH * s))
            for x in range(left, right - size + 1, size // 2)
            for y in range(round(top), round(ground) - 2 * size, size // 2)
        ]
        found = np.array([m / s for m, alike in found if alike > ALIKE])
        if len(found) < 3:
            return None
        middle = np.median(found)
        near = np.abs(found - middle) < 0.12
        return float(np.median(found[near])) if near.sum() >= max(3, len(found) / 3) else None

    main = next(w for w in plan["walls"] if w[0] == walls[0]["id"])
    result = {}
    for wall in plan["walls"]:
        if wall is main:
            continue
        pairs = []
        for i, a in enumerate(eyes):
            for j in range(i + 1, len(eyes)):
                b = eyes[j]
                if not 1 < abs(b["x"] - a["x"]) < 14:
                    continue
                this, base = moves(wall, i, j), moves(main, i, j)
                if this is not None and base is not None:
                    pairs.append((plan["origin"] + (wall[1] + wall[2]) / 2, a, b, this - base))
        found = {"mapped": round(wall[3], 2), "pairs": len(pairs)}
        if len(pairs) >= PAIRS:
            depth, error = solved(pairs, wall[3])
            found |= {"depth": round(depth, 2), "error": round(error, 3)}
        result[wall[0]] = found
    return key, result


def verdict(walls):
    """What the photos say of the steps the map draws: flat, stepped or None when unclear."""
    steps = [w for w in walls.values() if abs(w["mapped"]) >= STEP]
    clear = [w for w in steps if "depth" in w and w["error"] < 0.12]
    if any(abs(w["depth"] - w["mapped"]) < 0.4 for w in clear):
        return "stepped"
    if steps and len(clear) == len(steps) and all(abs(w["depth"]) < 0.35 * abs(w["mapped"]) for w in steps):
        return "flat"
    return None


def settled(found, streets):
    """Homes to draw as one flat front. An unclear step follows its street.

    One outline runs along a street, so its false steps come together and have the same size.
    """
    said = {k: verdict(walls) for k, walls in found.items()}

    def deepest(k):
        return max(abs(w["mapped"]) for w in found[k].values())

    result = {}
    for k in found:
        votes = Counter(
            said[o] for o in found if streets[o] == streets[k] and abs(deepest(o) - deepest(k)) <= 0.3
        )
        street = votes["flat"] >= 3 and votes["flat"] >= 4 * votes["stepped"]
        result[k] = said[k] == "flat" or (said[k] is None and deepest(k) >= STEP and street)
    return result


def split(walls):
    """Whether the map leaves a hole between two walls that stand on one plane."""
    return any(b[1] - a[2] > 0.5 and abs(a[3] - b[3]) < 0.3 for a, b in pairwise(walls))


def run(root, folders):
    rows = json.loads((root / "input.json").read_bytes())
    _, paths = inventory(folders)
    records = oriented(paths)
    held = {r["reserved"]["id"] for r in rows if r["reserved"]}
    with ProcessPoolExecutor(8) as pool:
        jobs = [
            pool.submit(measure, k, walls, paths, records, held)
            for k, walls in houses(rows).items()
            if len(walls) > 1 and (root / k / "house.json").exists()
        ]
        found = dict(job.result() for job in jobs)
    streets = {r["id"]: r["name"].partition(" ")[2] for r in rows}
    for key, one in settled(found, streets).items():
        path = root / key / "house.json"
        house = json.loads(path.read_bytes())
        one = one or split(house["walls"])
        house |= {"flat": one, "measured": found[key]}
        path.write_text(json.dumps(house, indent=1, ensure_ascii=False))
        print(key, "flat" if one else "as mapped", verdict(found[key]), found[key], flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("houses", type=Path, help="prepared street folder")
    parser.add_argument("--images", type=Path, action="append", required=True)
    args = parser.parse_args()
    run(args.houses, args.images)
