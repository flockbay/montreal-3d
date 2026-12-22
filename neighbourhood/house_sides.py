"""List the side walls that corner homes show to another street, as fronts of their own."""

import argparse
import json
from pathlib import Path

from neighbourhood.blind_inputs import DISTRICT, candidates, inventory
from neighbourhood.house_corners import District, side_walls

VIEWS = 2


def rows(streets, folders):
    """One row per visible side wall of every home in the prepared `streets`."""
    district = District(json.loads(DISTRICT.read_bytes()))
    poses, _ = inventory(folders)
    found = []
    for street in streets:
        listed = json.loads((street / "input.json").read_bytes())
        held = {r["reserved"]["id"] for r in listed if r.get("reserved")}
        for row in listed:
            if row.get("parent"):
                continue
            for side, wall in side_walls(row, district).items():
                face = {**{k: row[k] for k in ("name", "roof", "height")}, **{k: wall[k] for k in ("a", "b", "width")}}
                views = [v for v in candidates(face, poses) if v["id"] not in held]
                if len(views) >= VIEWS:
                    found.append({
                        "id": f"s{len(found):03d}", **face, "side": side, "piece": True, "views": views, "reserved": None,
                    })
    return found


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path)
    parser.add_argument("streets", nargs="+", type=Path)
    parser.add_argument("--images", type=Path, action="append", required=True)
    args = parser.parse_args()
    result = rows(args.streets, args.images)
    args.out.write_text(json.dumps(result, indent=1, ensure_ascii=False))
    print(len(result), "side walls at", len({r["name"] for r in result}), "homes")
