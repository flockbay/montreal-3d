"""Measure the pointed gables of the homes whose first reading saw one: the apex and where both slopes end."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2 as cv

from neighbourhood.house_trim import merged
from neighbourhood.house_reader import NUMBER, ask, choice, many, picture, text, thing

MODEL = "claude-sonnet-5-6"
TEXT = {"type": "string"}
SPOT = {"type": "array", "items": NUMBER, "description": "[x, y]"}
SCHEMA = thing(
    gables=many(
        thing(
            kind=choice("wall_gable", "parapet", "porch", "dormer"), apex=SPOT, left_foot=SPOT, right_foot=SPOT,
            edge=TEXT, face=TEXT, sure={"type": "boolean"},
        )
    )
)
WIDE = 1300


def pointed(reading):
    """Whether the first reading saw anything come to a point, or a window above the edge of the roof."""
    roof = (reading.get("edges") or {}).get("roof")
    trim = reading.get("trim") or {}
    raised = trim.get("roofline", {}).get("raised", [])
    return (
        any(p["shape"] == "peak" for p in raised)
        or any(c["kind"] == "gable" for c in trim.get("covers", []))
        or bool(porches(reading))
        or roof is not None and any(o["box"][3] <= roof for o in reading["openings"])
        or ((reading.get("site") or {}).get("roof") or {}).get("kind") == "gable_to_street"
    )


def porches(reading):
    return [p for p in (reading.get("parts") or {}).get("porches", []) if p["roof"] == "gable"]


def crop(image, edges, low=()):
    """The front down to its lowest pointed porch, or its upper part, with ticks at the home's ends, and how to get back to the photo."""
    h, w = image.shape[:2]
    left = edges["left"] if edges["left"] is not None else 0
    right = edges["right"] if edges["right"] is not None else w
    side = 0.18 * (right - left)
    x0, x1 = round(max(0, left - side)), round(min(w, right + side))
    reach = [p["top"] + 0.9 * (p["right"] - p["left"]) for p in low]
    y1 = round(min(h, max(edges["roof"] + 0.62 * (edges["ground"] - edges["roof"]), *reach, 0)))
    s = min(3, WIDE / max(x1 - x0, y1))
    shown = cv.resize(image[:y1, x0:x1], None, fx=s, fy=s, interpolation=cv.INTER_CUBIC)
    for x in (left, right):
        for y in (0, shown.shape[0] - 26):
            at = round((x - x0) * s)
            cv.rectangle(shown, (at - 3, y), (at + 3, y + 26), (0, 230, 255), -1)
    return shown, lambda p: [round(p[0] / s + x0, 1), round(p[1] / s, 1)]


def read(folder, reading, model=MODEL):
    shown, back = crop(cv.imread(str(folder / "front.jpg")), reading["edges"], porches(reading))
    answer, _ = ask(
        Path(__file__).with_suffix(".md").read_text(),
        [picture(shown), text(f"The picture is {shown.shape[1]} by {shown.shape[0]} pixels. Measure the gables of the home between the ticks.")],
        SCHEMA, model, effort="low",
    )
    return [{**g, **{k: back(g[k]) for k in ("apex", "left_foot", "right_foot")}} for g in answer["gables"]]


def run(root, workers=10, model=MODEL):
    done = root.with_name(root.name + "-run")
    readings = merged(done)
    out = done / "gables"
    out.mkdir(exist_ok=True)

    def one(key):
        path = out / f"{key}.json"
        if path.exists():
            return
        try:
            gables = read(root / key, readings[key], model)
        except RuntimeError as err:
            print(key, "failed", str(err)[:200], flush=True)
            return
        path.write_text(json.dumps(gables, indent=1))
        print(root.name, key, [g["kind"] for g in gables], flush=True)

    with ThreadPoolExecutor(workers) as pool:
        list(pool.map(one, [k for k, r in readings.items() if pointed(r)]))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("roots", type=Path, nargs="+", help="house folders, each with a matching `-run` folder")
    parser.add_argument("--workers", type=int, default=10)
    args = parser.parse_args()
    for root in args.roots:
        run(root, args.workers)
