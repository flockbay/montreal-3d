"""How the camera sits on each car of the city's drives, for the photos whose own tilt was recorded wrong.

Some long stretches of a drive are recorded as upright although the camera leans by about 50 degrees throughout.
"""

import json
import math
import sys
from collections import defaultdict
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood.block_projection import camera_rotation

SAVED = Path(__file__).with_name("camera_mounts.json")
STEADY = 20  # leant photos that settle how a camera sits on its car
AGREED = 0.6  # share of them that must sit alike
SWAY = 9  # degrees a car leans or turns within one drive


def turn(heading):
    """The rotation of a level camera facing `heading` degrees."""
    c, s = math.cos(math.radians(heading)), math.sin(math.radians(heading))
    return np.array([[c, -s, 0], [0, 0, -1], [s, c, 0]])


def mount(drive, tilts):
    """How the camera sits on its car, and how far its measured heading is from the car's compass.

    None where too few records of the drive agree.
    """
    leant = [k for k in drive if tilts[k][2, 2] < 0.9]
    if len(leant) < STEADY:
        return None
    turns = np.stack([tilts[k] for k in leant])
    apart = np.degrees(np.arccos(((np.einsum("aij,bij->ab", turns, turns) - 1) / 2).clip(-1, 1)))
    centre = int(np.argmin(np.median(apart, axis=1)))
    held = apart[centre] < SWAY
    if held.mean() < AGREED:
        return None
    gaps = [
        (float(drive[k]["computed_compass_angle"]) - float(drive[k]["compass_angle"]) + 180) % 360 - 180
        for k, h in zip(leant, held) if h
    ]
    return turns[centre], float(np.median(gaps))


def saved():
    return {k: (np.array(v["lean"]), v["gap"]) for k, v in json.loads(SAVED.read_bytes()).items()}


def by_drive(records):
    drives = defaultdict(dict)
    for k, m in records.items():
        if m.get("model") == "Pilot Era" and m["sequence"]:
            drives[m["sequence"]][k] = m
    return drives


def remounted(records, seats=None):
    """Give each photo whose recorded tilt left its drive's steady one that tilt back."""
    seats, put = saved() if seats is None else seats, {}
    for name, drive in by_drive(records).items():
        tilts = {k: camera_rotation(m) for k, m in drive.items()}
        seat = seats.get(name) or mount(drive, tilts)
        if not seat:
            continue
        lean, gap = seat
        for k, m in drive.items():
            off = math.degrees(math.acos(np.clip((np.sum(tilts[k] * lean) - 1) / 2, -1, 1)))
            if off > SWAY:
                heading = (float(m["compass_angle"]) + gap) % 360
                rotation = cv.Rodrigues(lean.astype(float) @ turn(heading))[0].ravel().tolist()
                put[k] = {**m, "computed_rotation": json.dumps(rotation), "computed_compass_angle": heading}
    return put


def main():
    """Save the mount of every drive found in a file of camera records."""
    records = json.loads(Path(sys.argv[1]).read_bytes())
    found = {}
    for name, drive in sorted(by_drive(records).items()):
        seat = mount(drive, {k: camera_rotation(m) for k, m in drive.items()})
        if seat:
            found[name] = {"lean": np.round(seat[0], 5).tolist(), "gap": round(seat[1], 2)}
    SAVED.write_text(json.dumps(found, indent=1) + "\n")
    print(len(found), "drives")


if __name__ == "__main__":
    main()
