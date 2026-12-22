"""List every mapped wall of a street stretch, with one check camera kept out per front."""

import argparse
import json
import math
from pathlib import Path

from neighbourhood.blind_inputs import DISTRICT, ROOT, candidates, fronts, inventory, split
from neighbourhood.blind_planes import segments


PIECES = ROOT / "runs/lot-pieces.json"


def completed(face, pieces):
    """The short walls that `lot_fronts` found beside a home's mapped ones."""
    for k, (a, b) in enumerate(pieces.get((face["roof"], face["name"]), [])):
        # A mapped front runs from the viewer's right end to the left one.
        yield {
            "id": f"{face['id']}q{k}", "parent": face["id"], "piece": True, "a": a, "b": b, "width": math.dist(a, b),
            **{n: face[n] for n in ("roof", "height", "name")}, "views": [], "reserved": None,
        }


def lot_pieces(path=PIECES):
    return {(r["roof"], r["address"]): r["pieces"] for r in json.loads(path.read_bytes())}


def build(street, first, last, folders, reserve=True):
    """Rows of the named fronts and the other walls beside them.

    Without `reserve` every photo goes to the reader. Use it only where an independent record exists.
    """
    buildings = json.loads(DISTRICT.read_bytes())["buildings"]
    roofs = {b["id"]: b["faces"] for b in buildings}
    faces = fronts(buildings, street, first, last)
    poses, _ = inventory(folders)
    pieces = lot_pieces()
    rows = []
    chosen = split(faces, poses) if reserve else [(candidates(f, poses), None) for f in faces]
    for face, (work, check) in zip(faces, chosen, strict=True):
        rows.append({**face, "views": work, "reserved": check})
        for wall in segments(face, roofs[face["roof"]]):
            rows.append({**wall, "views": [], "reserved": None})
        rows += completed(face, pieces)
    return rows


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("street")
    parser.add_argument("first", type=int)
    parser.add_argument("last", type=int)
    parser.add_argument("out", type=Path)
    parser.add_argument("--images", type=Path, action="append", required=True)
    parser.add_argument("--all-photos", action="store_true", help="keep no check camera out")
    args = parser.parse_args()
    rows = build(args.street, args.first, args.last, args.images, not args.all_photos)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(rows, indent=1, ensure_ascii=False))
    print(len({r["name"] for r in rows}), "addresses", len(rows), "walls")
