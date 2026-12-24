"""Choose the wall surfaces of drawn homes from their straightened photos."""

import argparse
import gzip
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2 as cv

from neighbourhood.house_reader import ask, choice, picture, text, thing
from neighbourhood.wall_textures import SURFACES

CHOICES = {
    "smooth_brick": "regular, even brick of one colour, usual from about 1950",
    "rough_brick": "older brick with small irregularities and slight colour differences",
    "mixed_brick": "brick where single bricks clearly differ in colour: reds, browns, purples and near blacks side by side",
    "long_brick": "thin and long modern units, about 40 cm by 6 cm",
    "painted_brick": "brick under an even coat of paint",
    "cut_stone": "smooth rectangular blocks, about 30 cm high",
    "rough_stone": "rough split-face stone laid in level rows, or moulded imitation of it",
    "fieldstone": "irregular flat stones of many shapes and sizes fitted like a puzzle, no level rows, wide mortar joints, often grey, pink and brown together",
    "stucco": "render, plaster or plain concrete without joints",
    "siding": "horizontal boards of wood, vinyl or metal",
    "panel": "large flat panels with straight joints",
}
# Other tiles, such as deck boards, are not walls.
WALLS = tuple(CHOICES)
if not set(WALLS) <= set(SURFACES):
    raise ValueError("Every wall needs its tile")
LISTED = "\n".join(f"- `{k}`: {v}" for k, v in CHOICES.items())
SCHEMA = thing(
    main_wall=choice(*WALLS),
    lower_wall=choice(*WALLS, "none"),
    foundation=choice(*WALLS, "none"),
    sure={"type": "boolean"},
)
SYSTEM = f"""You choose the surface of the walls of ONE Montréal building from a straightened photo and a closer crop of the same photo. The building is centred between the yellow ticks. Ignore the neighbours, windows, balconies and trees.

{LISTED}

`main_wall` is the material that covers most of the upper floors. `lower_wall` is a second facing on the ground floor, or `none`. `foundation` is the strip between that and the ground, or `none`. `sure` is false when leaves or shade hide the wall."""


def closer(image, share=0.34):
    """The middle of the wall at twice its size."""
    h, w = image.shape[:2]
    side = round(min(h, w) * share)
    x, y = w // 2, round(h * 0.55)
    part = image[max(0, y - side) : y + side, max(0, x - side) : x + side]
    return cv.resize(part, None, fx=2, fy=2, interpolation=cv.INTER_CUBIC)


def read(folder, model):
    image = cv.imread(str(folder / "front.jpg"))
    path = folder / "close.jpg"
    sharp = cv.imread(str(path)) if path.exists() else None
    content = [text("The building:"), picture(image), text("Closer:"), picture(closer(image) if sharp is None else sharp)]
    return ask(SYSTEM, content, SCHEMA, model, "low")


def run(folders, out, model="claude-sonnet-5-6", workers=12):
    out.mkdir(parents=True, exist_ok=True)

    def one(folder):
        path = out / f"{folder.name}.json"
        if not path.exists():
            answer, usage = read(folder, model)
            path.write_text(json.dumps({"surface": answer, "usage": usage}, indent=1))

    with ThreadPoolExecutor(workers) as pool:
        list(pool.map(one, folders))


def dressed(drawings, names):
    """Put the chosen surface on each drawing by name."""
    return [
        {**d, "surface": SURFACES.index(names[d["name"]]["main_wall"])} if d["name"] in names else d for d in drawings
    ]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("houses", type=Path, help="prepared street folder")
    parser.add_argument("out", type=Path, help="its run; answers go to <out>/surface")
    parser.add_argument("--dress", type=Path, help="set the main wall of the drawings in this file")
    args = parser.parse_args()
    folders = [p.parent for p in sorted(args.houses.glob("*/house.json"))]
    run(folders, args.out / "surface")
    if args.dress:
        names = {
            json.loads((f / "house.json").read_bytes())["name"]: json.loads((args.out / "surface" / f"{f.name}.json").read_bytes())["surface"]
            for f in folders
        }
        rows = dressed(json.loads(gzip.decompress(args.dress.read_bytes())), names)
        args.dress.write_bytes(gzip.compress(json.dumps(rows, allow_nan=False, separators=(",", ":")).encode(), mtime=0))
        print(sum("surface" in r for r in rows), "of", len(rows), "drawings have a surface")
