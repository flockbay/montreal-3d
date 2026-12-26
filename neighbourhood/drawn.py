"""Where the homes drawn from photos and the photos' credits are kept for the area that is being built."""

import gzip
import json

from neighbourhood.area import PILOT, PUBLIC, WORK

# Outside the pilot, `build_area` carries the drawings to the viewer.
DRAWN = PUBLIC / "district/facades.bin" if PILOT else WORK / "drawn.bin"
CREDITS = PUBLIC / "district-sources.txt"


def earlier(path=DRAWN):
    """The homes drawn before, none in an area that has no drawn home yet."""
    return json.loads(gzip.decompress(path.read_bytes())) if path.exists() else []
