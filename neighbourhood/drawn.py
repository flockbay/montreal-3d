"""Where the homes drawn from photos and the photos' credits are kept for the area that is being built."""

import gzip
import json

from neighbourhood.area import NAME, PILOT, PUBLIC, WORK

# Outside the pilot, `build_area` carries the drawings to the viewer.
DRAWN = PUBLIC / "district/facades.bin" if PILOT else WORK / "drawn.bin"
CREDITS = PUBLIC / "district-sources.txt"


def earlier(path=DRAWN):
    """The homes drawn before, none in an area that has no drawn home yet."""
    return json.loads(gzip.decompress(path.read_bytes())) if path.exists() else []


def credits(path=CREDITS):
    """The credits written so far, or the heading of a file that has none yet."""
    return path.read_text() if path.exists() else f"{NAME} | Homes drawn from street photos\n"


def undrawn(data):
    """A published list without what the drawings decide: height and walls of each home, and the flower beds beside the doors."""
    return {
        k: [{n: v for n, v in b.items() if n not in ("homes", "faces")} for b in rows] if k == "buildings" else rows
        for k, rows in data.items() if k != "beds"
    }


def walled(data):
    """The same, but with the ends of every wall that has an address."""
    return undrawn(data) | {"walls": [[[f["a"], f["b"]] for f in b["faces"]] for b in data["buildings"]]}


def carried(result, now):
    """What a step that ignores the drawings made of an earlier list, with the drawings of this one. None where it did not ignore them."""
    if "beds" in now:
        return result | {"beds": now["beds"]}
    homes = {b["id"]: b for b in now["buildings"]}
    if [b for b in undrawn(result)["buildings"] if b["id"] in homes] != undrawn(now)["buildings"]:
        return None
    return result | {"buildings": [homes.get(b["id"], b) for b in result["buildings"]]}
