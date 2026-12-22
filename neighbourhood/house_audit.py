"""Ask a reviewer what differs between the photo of a home and its drawing in the viewer.

The reviewer changes nothing. Its notes count the common faults, so the shared method can be fixed.
"""

import argparse
import json
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2 as cv

from neighbourhood.house_reader import MODEL, ask, choice, picture, text, thing

PARTS = (
    "wall_colour", "wall_surface", "wall_shape", "opening_missing", "opening_extra", "opening_place", "window_layout",
    "window_colour", "door_style", "door_colour", "head_or_sill", "balcony", "railing", "post", "stairs", "canopy",
    "roof_edge", "bay", "storefront", "sign", "fixture", "garden", "fence", "other",
)
SCHEMA = thing(
    likeness={"type": "integer", "minimum": 1, "maximum": 5},
    differences={
        "type": "array",
        "items": thing(part=choice(*PARTS), weight={"type": "integer", "minimum": 1, "maximum": 3}, note={"type": "string"}),
    },
)
PROMPT = """You compare a city photo of a home with a 3D drawing of the same home.

The photo is straightened onto the wall. The drawing is seen from the sidewalk, so its angle differs, and the
neighbours show at its sides. Compare only the home itself, not trees, cars, weather, light, season or people.
Curtains and reflections do not count.

List what a person living there would notice, most visible first, at most eight. For each give the part, a weight
(3 changes how the home looks, 2 is clearly wrong, 1 is small) and one short sentence saying what the photo shows
and what the drawing shows. Do not list what the drawing hides behind a tree or cuts off.

`likeness`: 5 the same home, 4 clearly this home with small faults, 3 recognisable, 2 the right type of home only,
1 another home.
"""


def compare(photo, drawing, name, model=MODEL):
    content = [text(f"Photo of {name}"), picture(cv.imread(str(photo))), text("Drawing"), picture(cv.imread(str(drawing))), text("Compare them. Return every field.")]
    return ask(PROMPT, content, SCHEMA, model)[0]


def run(pairs, out, workers=8):
    out.mkdir(parents=True, exist_ok=True)

    def one(pair):
        name, photo, drawing = pair
        path = out / f"{Path(drawing).stem}.json"
        if not path.exists():
            try:
                path.write_text(json.dumps({"name": name, **compare(Path(photo), Path(drawing), name)}, indent=1, ensure_ascii=False))
            except RuntimeError as err:
                print(name, "failed", str(err)[:200], flush=True)
                return None
        return json.loads(path.read_bytes())

    with ThreadPoolExecutor(workers) as pool:
        notes = [n for n in pool.map(one, pairs) if n]
    faults = Counter(d["part"] for n in notes for d in n["differences"] if d["weight"] > 1)
    print(len(notes), "of", len(pairs), "homes compared, likeness", sorted(Counter(n["likeness"] for n in notes).items()))
    print("clear faults:", ", ".join(f"{k} {v}" for k, v in faults.most_common()))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pairs", type=Path, help="JSON list of [address, photo, drawing]")
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    run(json.loads(args.pairs.read_bytes()), args.out)
