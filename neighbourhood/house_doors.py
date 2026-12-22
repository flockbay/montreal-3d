"""Read the doors of each home from close crops: sidelights, the shape of the glass, panels and colour."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2 as cv

from neighbourhood.house_reader import ask, choice, many, picture, text, thing

MODEL = "claude-sonnet-5-6"
SIDELIGHTS = ("none", "left", "right", "both", "double")
GLASS = ("none", "full", "long", "half", "narrow", "oval", "arched", "fan", "small", "stack", "grid")
FACES = ("panels", "flat", "boards")
YES = {"type": "boolean"}
TEXT = {"type": "string"}
SCHEMA = thing(
    doors=many(
        thing(
            id=TEXT, sidelights=choice(*SIDELIGHTS), glass=choice(*GLASS), face=choice(*FACES), transom=YES, leaf=TEXT,
            screen=YES, sure=YES,
        )
    )
)
TALL = 560


def crops(image, reading, factor):
    """One enlarged picture for every hinged door of a home, by its name."""
    found = {}
    h, w = image.shape[:2]
    for o in reading["openings"]:
        if "door" not in o["kind"] or any(k in o["kind"] for k in ("garage", "sliding", "patio")):
            continue
        l, t, r, b = (v * factor for v in o["box"])
        side, over = max(0.35 * (r - l), 20), 0.08 * (b - t)
        x0, y0, x1, y1 = (round(v) for v in (max(0, l - side), max(0, t - over), min(w, r + side), min(h, b + over)))
        if x1 - x0 < 20 or y1 - y0 < 40:
            continue
        s = min(4, TALL / (y1 - y0))
        found[o["id"]] = cv.resize(image[y0:y1, x0:x1], None, fx=s, fy=s, interpolation=cv.INTER_CUBIC)
    return found


def read(folder, reading, model=MODEL):
    factor = json.loads((folder / "scale.json").read_text())
    shown = crops(cv.imread(str(folder / "front.jpg")), reading, factor)
    if not shown:
        return []
    content = [part for key, image in shown.items() for part in (text(f"Door {key}"), picture(image))]
    answer, _ = ask(
        Path(__file__).with_suffix(".md").read_text(), [*content, text("Describe every door. Return every field.")], SCHEMA, model,
        effort="low",
    )
    return [d for d in answer["doors"] if d["id"] in shown]


def run(root, workers=10, model=MODEL):
    done, sharp = root.with_name(root.name + "-run"), root.with_name(root.name + "-sharp")
    readings = json.loads((done / "readings.json").read_bytes())
    out = done / "doors"
    out.mkdir(exist_ok=True)

    def one(key):
        path = out / f"{key}.json"
        if path.exists() or not (sharp / key / "scale.json").exists():
            return
        try:
            doors = read(sharp / key, readings[key], model)
        except RuntimeError as err:
            print(key, "failed", str(err)[:200], flush=True)
            return
        path.write_text(json.dumps(doors, indent=1))
        print(key, len(doors), flush=True)

    with ThreadPoolExecutor(workers) as pool:
        list(pool.map(one, readings))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("roots", type=Path, nargs="+", help="house folders, each with matching `-run` and `-sharp` folders")
    parser.add_argument("--workers", type=int, default=10)
    args = parser.parse_args()
    for root in args.roots:
        run(root, args.workers)
