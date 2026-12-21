"""Record block proposals first, before loading any reference drawings."""

import json
from pathlib import Path

import cv2 as cv

from neighbourhood import block_architect, kit_drawing

ROOT = Path("runs/assemblies/architect")
SNAPSHOT = Path(__file__).with_name("kit_drawing_fits.json")


def proposals(folder, source):
    output = {}
    for k, row in source.items():
        if len(row["views"]) != 2 or len({v["id"] for v in row["views"]}) != 2:
            raise ValueError("Two independent working views required")
        pair = []
        for i, view in enumerate(row["views"]):
            path = folder / f"{k}-{i}.jpg"
            if not path.is_file():
                raise FileNotFoundError(path)
            pair.append(view | {"image": cv.imread(str(path))})
        plan = kit_drawing.draw(row["width"], pair, row["height"])
        if plan:
            block_architect.construct(plan, row["width"])
        output[k] = {
            "width": row["width"],
            "working": [v["id"] for v in pair],
            "plan": plan,
        }
    return output


if __name__ == "__main__":
    folder = ROOT / "avenue"
    source = json.loads((folder / "source.json").read_text())
    out = ROOT / "drawing" / "fits.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    output = proposals(folder, source)
    out.write_text(json.dumps(output, allow_nan=False, indent=2) + "\n")
