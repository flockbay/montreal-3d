"""Screen other streets using cached working cameras. Never load the test crops."""

import json
import math
import os
from collections import Counter

import cv2 as cv

from neighbourhood import kit, kit_trial
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK


def pool():
    examples = dk.examples()
    excluded = {v["id"] for r in examples.values() for v in r["views"]} | {
        r["reserved"] for r in examples.values()
    }
    names = {r["name"] for r in examples.values()}
    for i, face in enumerate(dk.targets("dense")):
        if face["address"] in names or "Chateaubriand" in face["street"]:
            continue
        _, left, right = dk.inventory(i)
        yield (
            f"front-{i:03d}",
            face,
            sorted(set(left) - excluded),
            sorted(set(right) - excluded),
        )


def summary(records):
    return {
        "total": len(records),
        "skipped": dict(Counter(r["skip"] for r in records if r["skip"])),
        "drafts": dict(Counter(r["mode"] for r in records if not r["skip"])),
    }


def snapshot(dest, value):
    tmp = dest.with_suffix(".tmp")
    tmp.write_text(json.dumps(value, allow_nan=False, ensure_ascii=False))
    tmp.replace(dest)


def screen():
    directory = WORK / "screen"
    directory.mkdir(parents=True, exist_ok=True)
    inputs = list(pool())
    rows = {}
    records = {}
    for k, face, left, right in inputs:
        records[k] = {"name": face["address"], "skip": None}
        if len(left) < 2 or not right:
            records[k]["skip"] = "Insufficient cameras"
            continue
        if not 4 <= math.dist(face["a"], face["b"]) <= 18:
            records[k]["skip"] = "Outside working width range"
            continue
        path = directory / (k + ".json")
        r = dk.read(path) if path.exists() else dk.pair(face, left, right)
        if not r:
            records[k]["skip"] = "Could not register two angles"
            continue
        if (
            r["face"] != face
            or r["reserved"] not in right
            or any(v["id"] not in left for v in r["views"])
        ):
            raise ValueError("Camera inventory changed for " + k)
        if not path.exists() or not all(
            (dk.DIST / f"{k}-{j}.jpg").exists() for j in [0, 1]
        ):
            dk.save(k, r)
            snapshot(path, r)
        rows[k] = r
        print("registered", k, flush=True)
    dk.validate(rows)
    snapshot(WORK / "streets.json", rows)
    proposals = kit_trial.infer(rows)
    for k, r in proposals.items():
        plan = r["auto"]
        records[k].update(skip=r["reason"], mode=r["mode"])
        if not plan:
            continue
        models = kit_trial.build(rows[k], r | {"review": None, "library": {}})
        records[k].update(
            geometry=kit.signature(models[0]),
            openings=len(plan["openings"]),
            decks=len(plan.get("decks", [])),
        )
    frozen = {
        "source": kit.signature(rows),
        "results": proposals,
        "signature": kit.signature(proposals),
    }
    kit_trial.verify(rows, frozen)
    snapshot(WORK / "streets_fits.json", frozen)
    snapshot(WORK / "screen.json", records)
    print(summary(list(records.values())), flush=True)


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    screen()
