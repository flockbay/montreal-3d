"""Read where each upper stair meets the ground, from pictures that reach down to the sidewalk.

One photo gives a direction, not a distance. The height of the bottom step in the picture does:
the farther a step stands from the wall, the lower it is seen.
"""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import house_views
from neighbourhood.house_reader import NUMBER, ask, choice, picture, text, thing

MODEL = "claude-sonnet-5-6"
YES = {"type": "boolean"}
SCHEMA = thing(
    foot_x=NUMBER, foot_y=NUMBER, foot_seen=YES, course=choice("along", "out", "curve", "corner"),
    side=choice("left", "right", "ahead"), leaves=choice("left_end", "right_end", "front"), bend=NUMBER,
    treads={"type": "string"}, rails={"type": "string"}, closed=YES, sure=YES,
)
# Metres shown beside the house and below its ground line.
MARGIN, BELOW = 5.0, 2.6
LONGEST = 1500


def placed(move, factor, offset):
    """The move of a small crop onto the first reading's crop, for a wider and sharper copy of it."""
    turn, shift = move[:, :2], move[:, 2]
    o = np.array(offset, dtype=float)
    return np.column_stack([turn, factor * (shift + o - turn @ o)])


def widen(walls, home, photo, meta, seen, factor):
    """The front photo with more ground and more wall beside the house, or None where it cannot be lined up.

    A mark at (x, y) in the first reading's crop is at ((x + offset) * factor, y * factor) here.
    """
    cv.setNumThreads(1)
    plan = house_views.layout(walls)
    if home.get("plane") is not None:
        walls = [house_views.set_back(walls[0], home["plane"]), *walls[1:]]
    usual = house_views.scale(plan)
    image, seen = cv.imread(str(photo.with_suffix(".jpg"))), cv.imread(str(seen))
    small = house_views.brighten(house_views.crop(walls, plan, meta, image, usual))
    move = house_views.register(house_views.features(seen), house_views.features(small))
    if move is None:
        return None
    wide = house_views.brighten(house_views.crop(walls, plan, meta, image, usual * factor, MARGIN, BELOW))
    offset = (MARGIN - house_views.MARGIN) * usual
    return cv.warpAffine(wide, placed(move, factor, (offset, 0)), wide.shape[1::-1]), offset


def pictures(root, paths, only=None, factor=2):
    """Write the wide front photo of every home with an outside stair."""
    out = root.with_name(root.name + "-stairs")
    readings = json.loads((root.with_name(root.name + "-run") / "readings.json").read_bytes())
    groups = house_views.houses(json.loads((root / "input.json").read_bytes()))
    wanted = {}
    for key, reading in readings.items():
        if not reading["upper_stairs"] or (only and key not in only) or (out / f"{key}.json").exists():
            continue
        home = json.loads((root / key / "house.json").read_bytes())
        if home["views"].get("front", {}).get("id") in paths:
            wanted[key] = home
    if not wanted:
        return
    out.mkdir(exist_ok=True)
    ids = {key: home["views"]["front"]["id"] for key, home in wanted.items()}
    records = house_views.located(house_views.oriented(paths), paths, set(ids.values()))
    with ProcessPoolExecutor(5) as pool:
        jobs = {
            key: pool.submit(widen, groups[key], home, paths[ids[key]], records[ids[key]], root / key / "front.jpg", factor)
            for key, home in wanted.items()
        }
        for key, job in jobs.items():
            found = job.result()
            if found is None:
                print(key, "does not line up", flush=True)
                continue
            cv.imwrite(str(out / f"{key}.jpg"), found[0], [cv.IMWRITE_JPEG_QUALITY, 92])
            (out / f"{key}.json").write_text(json.dumps({"factor": factor, "offset": found[1]}))


def window(shape, stair, factor, offset, scale):
    """The part of the wide picture around the stair: left, top, right, bottom."""
    h, w = shape[:2]
    xs = [(stair[k] + offset) * factor for k in ("head_x", "foot_x")]
    metre = scale * factor
    left, right = max(0, min(xs) - 4 * metre), min(w, max(xs) + 4 * metre)
    return round(left), round(max(0, stair["level"] * factor - 1.6 * metre)), round(right), h


def marked(root, key, reading):
    """The stair in the wide picture under its two crosses, with how to turn its pixels back into the crop's."""
    place = root.with_name(root.name + "-stairs")
    image, given = cv.imread(str(place / f"{key}.jpg")), json.loads((place / f"{key}.json").read_text())
    factor, offset = given["factor"], given["offset"]
    home = json.loads((root / key / "house.json").read_bytes())
    stair = reading["upper_stairs"][0]
    l, t, r, b = window(image.shape, stair, factor, offset, home["scale"])
    shown = image.copy()
    for x, y, color in (
        (stair["head_x"], stair["level"], (0, 0, 255)),
        (stair["foot_x"], reading["edges"]["ground"], (255, 80, 0)),
    ):
        cv.drawMarker(shown, (round((x + offset) * factor), round(y * factor)), color, cv.MARKER_CROSS, 34, 3)
    shown = shown[t:b, l:r]
    size = min(1.6, LONGEST / max(shown.shape))
    shown = cv.resize(shown, None, fx=size, fy=size, interpolation=cv.INTER_AREA if size < 1 else cv.INTER_CUBIC)
    return shown, lambda x, y: (round((l + x / size) / factor - offset, 1), round((t + y / size) / factor, 1))


def read(root, key, reading, model=MODEL):
    shown, back = marked(root, key, reading)
    tall, wide = shown.shape[:2]
    content = [text(f"The home from the front, {wide} pixels wide and {tall} pixels high:"), picture(shown)]
    for name in ("left", "right"):
        other = root / key / f"{name}.jpg"
        if other.exists():
            content += [text(f"The same home, from further to the {name}:"), picture(cv.imread(str(other)))]
    found, usage = ask(
        Path(__file__).with_suffix(".md").read_text(), [*content, text(f"Describe the stair at the red cross. Give the foot in pixels of the first picture ({wide} x {tall}).")], SCHEMA, model,
        effort="low",
    )
    if not (0 <= found["foot_x"] <= wide and 0 <= found["foot_y"] <= tall):
        found["sure"] = found["foot_seen"] = False
    # Back to pixels of the first reading's crop.
    found["foot_x"], found["foot_y"] = back(found["foot_x"], found["foot_y"])
    return found, usage


def run(root, workers=10, model=MODEL, only=None):
    done = root.with_name(root.name + "-run")
    readings = json.loads((done / "readings.json").read_bytes())
    out = done / "stairs"
    out.mkdir(exist_ok=True)

    def one(key):
        path = out / f"{key}.json"
        if path.exists() or not (root.with_name(root.name + "-stairs") / f"{key}.json").exists():
            return
        try:
            found, usage = read(root, key, readings[key], model)
        except RuntimeError as err:
            print(key, "failed", str(err)[:200], flush=True)
            return
        path.write_text(json.dumps(found, indent=1))
        print(key, found["course"], found["side"], found["foot_seen"], found["sure"], usage["input"], usage["output"], flush=True)

    with ThreadPoolExecutor(workers) as pool:
        list(pool.map(one, [k for k in readings if readings[k]["upper_stairs"] and (not only or k in only)]))


if __name__ == "__main__":
    from neighbourhood.blind_inputs import inventory

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("roots", type=Path, nargs="+", help="house folders, each with a matching `-run` folder")
    parser.add_argument("--photos", type=Path, nargs="+", default=[Path("runs/photos"), Path("runs/older-photos/images")])
    parser.add_argument("--only", nargs="*")
    parser.add_argument("--workers", type=int, default=10)
    args = parser.parse_args()
    _, photos = inventory(args.photos)
    for root in args.roots:
        pictures(root, photos, args.only)
        run(root, args.workers, only=args.only)
