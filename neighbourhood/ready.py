"""Say what this machine still lacks to build an area, and how to get it.

    AREA=outremont python3 -m neighbourhood.ready

It runs on a bare Python, changes nothing and prints no key. Ends with an error while something is missing.
"""

import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
from collections import namedtuple

from neighbourhood import area
from neighbourhood.area import AREA_RUNS, CITY, PHOTO, ROOT, SLUG

Need = namedtuple("Need", "stage what there how")
STREET = ROOT / "street"
PACKAGES = ("cv2", "geopandas", "lightglue", "mapbox_vector_tile", "numpy", "PIL", "pyproj", "rasterio", "scipy", "shapely", "torch")
NODE = (22, 18)
DISK, MEMORY = 60, 16
SETUP, PACK = "run ./setup.sh", "unpack the archive from Xavier: .venv/bin/python -m neighbourhood.handover unpack <file.zip>"


def said(*command):
    """What a program answers, or nothing where it is absent or refuses."""
    if not shutil.which(command[0]):
        return ""
    done = subprocess.run(command, capture_output=True, text=True, timeout=60)
    return done.stdout.strip() if not done.returncode else ""


def recent(answer, least):
    return tuple(int(n) for n in re.findall(r"\d+", answer)[:2]) >= least


def memory():
    """Gigabytes of memory in this machine."""
    return round(os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / 2**30)


def claimed():
    return json.loads((ROOT / "neighbourhood/claims.json").read_text()).get(SLUG)


def signed_in():
    """Whether the Claude CLI has somebody's subscription to work with."""
    answer = said("claude", "auth", "status")
    try:
        return bool(json.loads(answer).get("loggedIn"))
    except ValueError:
        return False


def needs():
    from neighbourhood.photo_download import written

    free = shutil.disk_usage(ROOT).free // 10**9
    browser = said("node", "-e", f"process.chdir({json.dumps(str(STREET))});console.log(require(require.resolve('playwright',{{paths:['.']}})).chromium.executablePath())")
    packed = [CITY / "faces", CITY / "works/summer/permits.csv", CITY / "works/winter/permits.csv", STREET / "public/district/facades.bin"]
    return [
        Need("machine", f"{DISK} GB free on the disk (there are {free})", free >= DISK, "make room, or delete the photos of batches that are done"),
        Need("machine", f"{MEMORY} GB of memory (there are {memory()})", memory() >= MEMORY, "use a machine with more: some steps take 5 GB"),
        Need("build", "uv", bool(shutil.which("uv")), "https://docs.astral.sh/uv/ or brew install uv"),
        Need("build", f"node {NODE[0]}.{NODE[1]} or later", recent(said("node", "--version"), NODE), "https://nodejs.org or brew install node"),
        Need("build", "the Python packages", sys.prefix != sys.base_prefix and all(map(importlib.util.find_spec, PACKAGES)), f"{SETUP}, then use .venv/bin/python"),
        Need("build", "the packages of the viewer", (STREET / "node_modules/next").exists(), SETUP),
        Need("build", "the files that Xavier hands over", all(p.exists() for p in packed), PACK),
        Need("build", f"the 2018 orthophoto of {area.NAME}", PHOTO.exists() and (AREA_RUNS / "around/ortho.npz").exists(), PACK),
        Need("build", f"a claim on {area.NAME}", bool(claimed()), "write one in neighbourhood/claims.json, as CONTRIBUTING.md says"),
        Need("photos", "a Mapillary key", bool(written()), "create a free one at https://www.mapillary.com/dashboard/developers and write MAPILLARY_KEY=<key> in .env"),
        Need("reading", "claude, signed in", signed_in(), "install Claude Code, then run: claude auth login"),
        Need("reading", "the worked examples", (ROOT / "runs/reader/examples").exists(), PACK),
        Need("pictures", "a browser for pictures of the map", bool(browser) and os.path.exists(browser), SETUP),
        Need("sending", "gh, signed in", bool(said("gh", "auth", "token")), "brew install gh, then run: gh auth login"),
    ]


def told(found):
    lines, stage = [], None
    for need in found:
        if need.stage != stage:
            stage = need.stage
            lines.append(f"{stage}:")
        lines.append(f"{'ok      ' if need.there else 'missing '} {need.what}" + ("" if need.there else f": {need.how}"))
    return lines, sum(not n.there for n in found)


if __name__ == "__main__":
    if area.PILOT:
        raise SystemExit("Say which area: AREA=<slug> python3 -m neighbourhood.ready")
    lines, left = told(needs())
    print("\n".join(lines))
    print(f"{left} missing" if left else f"Ready to build {area.NAME}")
    sys.exit(bool(left))
