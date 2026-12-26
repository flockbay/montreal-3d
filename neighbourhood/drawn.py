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
