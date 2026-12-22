"""Read a whole house in one request: measurements, blocks, recesses, site, surfaces and rarer parts."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from neighbourhood import house_inset, house_parts, house_reader, house_site, house_surface, house_trim
from neighbourhood.house_reader import VIEWS, ask, choice, examples, photos, text, thing
from neighbourhood.wall_textures import SURFACES

MODEL = "claude-sonnet-5-6"


def with_choices(schema, path, *values):
    """A copy of a schema where one listed field offers other values."""
    copy = json.loads(json.dumps(schema))
    node = copy
    for name in path:
        node = node["properties"][name]
        node = node.get("items", node)
    node["enum"] = list(values)
    return copy


TRIM = with_choices(house_trim.SCHEMA, ("zones", "material"), *SURFACES)
TRIM = with_choices(TRIM, ("glazing", "kind"), *house_trim.GLAZING)
SCHEMA = thing(
    **house_reader.SCHEMA["properties"],
    surfaces=thing(wall=choice(*SURFACES), lower_wall=choice(*SURFACES, "none"), foundation=choice(*SURFACES, "none")),
    trim=TRIM,
    insets=house_inset.SCHEMA["properties"]["insets"],
    site=house_site.SCHEMA,
    parts=house_parts.SCHEMA,
)


def system():
    return Path(__file__).with_suffix(".md").read_text().replace("{surfaces}", house_surface.LISTED)


SIDE = (
    "These pictures show the side wall of a corner building, seen from the side street. Its front door is "
    "usually around the corner. Report only what this wall shows. It may have few openings, or none."
)


def read(folder, shown, model=MODEL):
    side = "side" in json.loads((folder / "house.json").read_bytes())
    content = [
        *shown,
        text("The worked examples show the measurements only. For this building fill in every field."),
        text("# The building to measure"),
        *([text(SIDE)] if side else []),
        *photos(folder, (*VIEWS, "close")),
        text("Measure this building. Return every field."),
    ]
    return ask(system(), content, SCHEMA, model)


def run(root, out, shown, model=MODEL, only=None, workers=10):
    folders = [p.parent for p in sorted(root.glob("*/house.json"))]
    folders = [f for f in folders if not only or f.name in only]
    target = out / "whole"
    target.mkdir(parents=True, exist_ok=True)

    def one(folder):
        path = target / f"{folder.name}.json"
        if path.exists():
            return
        try:
            reading, usage = read(folder, shown, model)
        except RuntimeError as err:
            print(folder.name, "failed", err, flush=True)
            return
        path.write_text(json.dumps({"reading": reading, "usage": usage}, indent=1))
        print(folder.name, len(reading["openings"]), usage["seconds"], usage["input"], usage["output"], flush=True)

    with ThreadPoolExecutor(workers) as pool:
        list(pool.map(one, folders))
    readings = {p.stem: json.loads(p.read_bytes())["reading"] for p in sorted(target.glob("*.json"))}
    (out / "readings.json").write_text(json.dumps(readings, indent=1, ensure_ascii=False))
    print(len(readings), "of", len(folders), "homes read")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("houses", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--examples", type=Path)
    parser.add_argument("--model", default=MODEL)
    parser.add_argument("--only", nargs="*")
    parser.add_argument("--workers", type=int, default=10)
    args = parser.parse_args()
    run(args.houses, args.out, examples(args.examples), args.model, args.only, args.workers)
