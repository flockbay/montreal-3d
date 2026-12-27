"""Corrections identified by comparing the street renders with the camera inventory."""

from functools import cache
from hashlib import sha256
from pathlib import Path
from neighbourhood.avenue_review import read, WORK

study = read(Path(__file__).with_suffix(".json"))

@cache
def inventory():
    """The cameras of every front of the avenue, which only the machine of the pilot has."""
    return read(WORK / "angles/inventory.json")


def coverage(views):
    return sha256(",".join([*views["review"], views["check"]]).encode()).hexdigest()


def validate(row, views):
    cameras = set(row["evidence"])
    if (
        len(cameras) < 2
        or not cameras.issubset(views["review"])
        or row["coverage"] != coverage(views)
        or not row["note"].strip()
    ):
        raise ValueError("Incomplete or stale street review")


def adjust(k, plan, info):
    item = study[k]
    validate(item, inventory()[k])
    info["sources"] = sorted(set(info["sources"]) | set(item["evidence"]))
    info["audit"] = item["note"]
    plan = plan | item.get("plan", {})
    if item.get("removeFence"):
        plan.pop("fence", None)
    if "garden" in item:
        info["garden"] = item["garden"]
    return plan


def finishes(drawing):
    colors = study[drawing["name"][:4]].get("finishes", {})
    for key in ["brick", "iron"]:
        drawing[key] = colors.get(drawing[key], drawing[key])
    for key, index in [("boxes", 6), ("rods", 3)]:
        for part in drawing[key]:
            part[index] = colors.get(part[index], part[index])
