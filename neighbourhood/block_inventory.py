"""Validate the municipal image split and list private inputs for the research archive."""

import json
from pathlib import Path

from PIL import Image


def inventory(root):
    files = []
    fit = set()
    seen = set()
    for name in ("blocks", "blocks-dense", "blocks-check"):
        folder = Path("runs") / name
        targets = folder / "targets.json"
        index = folder / "ids.txt"
        files.extend([targets, index])
        ids = set((root / index).read_text().split())
        rows = json.loads((root / targets).read_bytes())
        if ids != {key for row in rows for key in row["candidate_ids"]} or not all(
            k.isdecimal() for k in ids
        ):
            raise ValueError("Target image mismatch")
        if name == "blocks":
            fit = ids
        if name == "blocks-dense" and not fit.issubset(ids):
            raise ValueError("Missing fit views")
        if name == "blocks-check" and seen.intersection(ids):
            raise ValueError("Evaluation image reused in fitting")
        for key in sorted(ids - seen):
            image = folder / "images" / (key + ".jpg")
            meta = image.with_suffix(".json")
            info = json.loads((root / meta).read_bytes())
            if (
                info["id"] != key
                or json.loads(info["creator"])["id"] != "401411729320080"
                or info["camera_type"] != "spherical"
            ):
                raise ValueError(f"Unexpected source {key}")
            with Image.open(root / image) as im:
                if (
                    im.size != (int(info["width"]), int(info["height"]))
                    or im.format != "JPEG"
                ):
                    raise ValueError(f"Unexpected resolution {key}")
                im.verify()
            files.extend([image, meta])
        seen.update(ids)
    return files


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    for file in inventory(root):
        print(file)
