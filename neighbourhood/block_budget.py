"""Allocate panorama downloads by viewing angle, distance and season before decoding any images."""

import argparse
import heapq
import json
import math
from pathlib import Path

from neighbourhood.block_targets import ROOT, weighted_views


def allocate(rows, limit=None):
    photos = json.loads(
        (ROOT / "runs/coverage-plan/district/panoramas.json").read_bytes()
    )
    ordered = sorted(rows, key=lambda t: t["address"])
    values = weighted_views(ordered, [r["candidate_ids"] for r in ordered], photos)
    totals = [0.0] * len(rows)
    order = []

    # A first viewpoint matters more than an extra angle on a neighbouring wall.
    def priority(k):
        return (
            -sum(totals[i] == 0 for i in values[k]),
            -sum(math.log1p(w / (totals[i] + 0.2)) for i, w in values[k].items()),
            -int(k),
            k,
        )

    # Scores only decrease. Refresh a stale upper bound when it reaches the front.
    queue = [priority(k) for k in values]
    heapq.heapify(queue)
    while queue and (limit is None or len(order) < limit):
        previous = heapq.heappop(queue)
        key = previous[-1]
        current = priority(key)
        if current != previous:
            heapq.heappush(queue, current)
            continue
        for i, w in values.pop(key).items():
            totals[i] += max(w, 1e-6)
        order.append(key)
    return order


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("budget", type=int)
    parser.add_argument("work", type=Path)
    args = parser.parse_args()
    source = ROOT / "runs/blocks-dense"
    rows = json.loads((source / "targets.json").read_bytes())
    order = allocate(rows)
    if not 0 < args.budget <= len(order):
        parser.error("Budget must be within available views")
    selected = set(order[: args.budget])
    crops = [
        r
        for r in json.loads((source / "crops.json").read_bytes())
        if r["id"] in selected
    ]
    for row in rows:
        row["candidate_ids"] = sorted(selected.intersection(row["candidate_ids"]))
    args.work.mkdir(parents=True)
    (args.work / "ids.txt").write_text("\n".join(order[: args.budget]) + "\n")
    for key, data in [("targets", rows), ("crops", crops)]:
        (args.work / f"{key}.json").write_text(
            json.dumps(data, ensure_ascii=False) + "\n"
        )
    (args.work / "masks").symlink_to(source / "masks", target_is_directory=True)
    print(
        len(selected),
        len(crops),
        sum((source / "images" / f"{k}.jpg").stat().st_size for k in selected),
    )
