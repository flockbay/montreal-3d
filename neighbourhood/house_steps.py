"""Measure how wide the steps to each ground-floor door are, and count them again from a sharp photo."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2 as cv

from neighbourhood.house_reader import NUMBER, ask, choice, many, picture, text, thing

MODEL = "claude-sonnet-5-6"
SCHEMA = thing(
    doors=many(
        thing(
            door={"type": "string"}, kind=choice("steps", "shared", "level", "hidden"), left=NUMBER, right=NUMBER,
            low_left=NUMBER, low_right=NUMBER, risers=NUMBER, sure={"type": "boolean"},
        )
    )
)
SIDES = ("left", "right", "low_left", "low_right")
# Metres of wall shown beside the landings and above the lowest sill.
BESIDE, OVER = 1.6, 1.5
LONGEST = 1100


def window(shape, reading, metre):
    """The part of the photo around all entrance steps, in its own pixels: left, top, right, bottom."""
    doors = {o["id"]: o["box"] for o in reading["openings"]}
    boxes = [doors[s["door"]] for s in reading["entrance_steps"] if s["door"] in doors]
    if not boxes:
        return None
    ends = [v for s in reading["entrance_steps"] for v in (s["landing_left"], s["landing_right"]) if v is not None]
    left, right = min([b[0] for b in boxes] + ends), max([b[2] for b in boxes] + ends)
    top = min(b[3] for b in boxes)
    h, w = shape
    return round(max(0, left - BESIDE * metre)), round(max(0, top - OVER * metre)), round(min(w, right + BESIDE * metre)), h


def read(root, key, reading, model=MODEL):
    sharp = root.with_name(root.name + "-sharp") / key
    factor = json.loads((sharp / "scale.json").read_text())
    image, small = cv.imread(str(sharp / "front.jpg")), cv.imread(str(root / key / "front.jpg"))
    found = window(small.shape[:2], reading, json.loads((root / key / "house.json").read_bytes())["scale"])
    if not found:
        return []
    l, t, r, b = (round(v * factor) for v in found)
    shown = image[t:b, l:r]
    size = min(1.5, LONGEST / max(shown.shape))
    shown = cv.resize(shown, None, fx=size, fy=size, interpolation=cv.INTER_AREA if size < 1 else cv.INTER_CUBIC)
    names = {s["door"] for s in reading["entrance_steps"]}
    for o in reading["openings"]:
        if o["id"] in names:
            x0, x1, y = ((v * factor - at) * size for v, at in ((o["box"][0], l), (o["box"][2], l), (o["box"][3], t)))
            cv.line(shown, (round(x0), round(y)), (round(x1), round(y)), (0, 230, 0), 2)
            cv.putText(shown, o["id"], (round(x0), round(y) - 8), cv.FONT_HERSHEY_SIMPLEX, 0.8, (0, 230, 0), 2, cv.LINE_AA)
    tall, wide = shown.shape[:2]
    content = [text(f"The lower half of the home, {wide} pixels wide and {tall} pixels high:"), picture(shown)]
    answer, _ = ask(
        Path(__file__).with_suffix(".md").read_text(),
        [*content, text(f"Measure the steps of these doors: {', '.join(sorted(names))}. Return every field.")], SCHEMA, model, effort="low",
    )
    doors = [d for d in answer["doors"] if d["door"] in names]
    for d in doors:
        # Back to pixels of the first reading's crop.
        d.update({k: round((l + d[k] / size) / factor, 1) for k in SIDES})
    return doors


def run(root, workers=10, model=MODEL, only=None):
    done = root.with_name(root.name + "-run")
    readings = json.loads((done / "readings.json").read_bytes())
    out = done / "steps"
    out.mkdir(exist_ok=True)

    def one(key):
        path = out / f"{key}.json"
        if path.exists() or not (root.with_name(root.name + "-sharp") / key / "scale.json").exists():
            return
        try:
            doors = read(root, key, readings[key], model)
        except RuntimeError as err:
            print(key, "failed", str(err)[:200], flush=True)
            return
        path.write_text(json.dumps(doors, indent=1))
        print(key, [(d["kind"], round(d["right"] - d["left"]), d["risers"]) for d in doors], flush=True)

    wanted = [k for k in readings if any(s["risers"] for s in readings[k]["entrance_steps"]) and (not only or k in only)]
    with ThreadPoolExecutor(workers) as pool:
        list(pool.map(one, wanted))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("roots", type=Path, nargs="+", help="house folders, each with matching `-run` and `-sharp` folders")
    parser.add_argument("--only", nargs="*")
    parser.add_argument("--workers", type=int, default=10)
    args = parser.parse_args()
    for root in args.roots:
        run(root, args.workers, only=args.only)
