"""List every mapped wall of a street stretch, with one check camera kept out per front."""

import argparse
import json
from pathlib import Path

from neighbourhood.blind_inputs import DISTRICT, fronts, inventory, split
from neighbourhood.blind_planes import segments


def build(street, first, last, folders):
    buildings = json.loads(DISTRICT.read_bytes())["buildings"]
    roofs = {b["id"]: b["faces"] for b in buildings}
    faces = fronts(buildings, street, first, last)
    poses, _ = inventory(folders)
    rows = []
    for face, (work, check) in zip(faces, split(faces, poses), strict=True):
        rows.append({**face, "views": work, "reserved": check})
        for wall in segments(face, roofs[face["roof"]]):
            rows.append({**wall, "views": [], "reserved": None})
    return rows


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("street")
    parser.add_argument("first", type=int)
    parser.add_argument("last", type=int)
    parser.add_argument("out", type=Path)
    parser.add_argument("--images", type=Path, action="append", required=True)
    args = parser.parse_args()
    rows = build(args.street, args.first, args.last, args.images)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(rows, indent=1, ensure_ascii=False))
    print(len({r["name"] for r in rows}), "addresses", len(rows), "walls")
