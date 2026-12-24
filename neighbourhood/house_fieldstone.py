"""Look again at every wall read as rough stone, and name the ones laid in irregular fieldstone."""

import argparse
import json
from pathlib import Path

from neighbourhood import house_surface
from neighbourhood.house_trim import merged

LAYERS = {"wall": "main_wall", "lower_wall": "lower_wall", "foundation": "foundation"}


def renamed(surfaces, again):
    """The surfaces of a first reading, with fieldstone wherever a second look saw it in the rough stone."""
    return {
        LAYERS[k]: "fieldstone" if v == "rough_stone" and again[LAYERS[k]] == "fieldstone" else v
        for k, v in surfaces.items()
    }


def run(root):
    done = root.with_name(root.name + "-run")
    rough = {k: v["surfaces"] for k, v in merged(done, colours=False).items() if "rough_stone" in v.get("surfaces", {}).values()}
    house_surface.run([root / k for k in rough if (root / k / "front.jpg").exists()], done / "fieldstone", workers=8)
    found = 0
    for key, surfaces in rough.items():
        path = done / "fieldstone" / f"{key}.json"
        if not path.exists():
            continue
        chosen = renamed(surfaces, json.loads(path.read_bytes())["surface"])
        if "fieldstone" in chosen.values():
            found += 1
            (done / "surface").mkdir(exist_ok=True)
            (done / "surface" / f"{key}.json").write_text(json.dumps({"surface": chosen}, indent=1))
    print(root.name, found, "of", len(rough), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("roots", type=Path, nargs="+", help="house folders, each with its `-run` folder")
    for root in parser.parse_args().roots:
        run(root)
