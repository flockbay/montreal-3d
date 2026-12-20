"""Choose shared municipal views for a first look and a separated second angle."""

import argparse
import heapq
import json
from collections import defaultdict
from pathlib import Path

import numpy as np

from neighbourhood import coverage_district as district
from neighbourhood import coverage_plan as base


def choose(groups, cached):
    """Cover the most outstanding requests per downloaded image, breaking ties by ID."""
    requests = defaultdict(set)
    for i, group in enumerate(groups):
        if not group:
            raise ValueError("No image for request")
        if group.isdisjoint(cached):
            for key in group:
                requests[key].add(i)
    queue = [(-len(items), key) for key, items in requests.items()]
    heapq.heapify(queue)
    chosen = []
    while queue:
        negative, key = heapq.heappop(queue)
        items = requests[key]
        if not items:
            continue
        if -negative != len(items):
            heapq.heappush(queue, (-len(items), key))
            continue
        chosen.append(key)
        for i in tuple(items):
            for other in groups[i]:
                requests[other].discard(i)
    return chosen


def supplements(offsets, selected):
    existing = [x for k, x in offsets.items() if k in selected]
    if max(existing) - min(existing) >= 4:
        return []
    choices = {
        k
        for k, x in offsets.items()
        if max(existing) - x >= 4 or x - min(existing) >= 4
    }
    if choices:
        return [choices]
    # A head-on view can be too close to both ends of a short baseline.
    return [
        {k for k, x in offsets.items() if x == edge}
        for edge in (min(offsets.values()), max(offsets.values()))
    ]


def plan(root=base.ROOT, *, reuse=True):
    def read(path):
        return json.loads((root / path).read_bytes())

    index = read(district.PILOT)
    pilot = index["panoramas"]
    cached = set(pilot) if reuse else set()
    path = district.OUTPUT.relative_to(base.ROOT)
    rows = read(path / "candidates.json")
    if any(row["status"] == "unknown" for row in rows):
        raise ValueError("Requires complete metadata")
    photos = read(path / "panoramas.json")
    lon, lat = np.array([(p["lon"], p["lat"]) for p in photos.values()]).T
    e, n = base.MTM.transform(lon, lat)
    positions = dict(
        zip(photos, np.column_stack((e - 295300, 5045000 - n)), strict=True)
    )
    fronts = base.fronts(read(district.GEOMETRY)["buildings"])
    axes = {(roof, address): axis for roof, address, _, axis, _, _ in fronts}
    groups = [
        set(row["frontal_ids"] or row["candidate_ids"])
        for row in rows
        if row["candidate_ids"]
    ]
    first = choose(groups, cached)
    selected = cached.union(first)
    if any(group.isdisjoint(selected) for group in groups):
        raise ValueError("Uncovered first view")
    second = []
    pairs = []
    for row in rows:
        if row["two_stations"]:
            axis = axes[row["roof"], row["address"]]
            offsets = {k: float(positions[k] @ axis) for k in row["candidate_ids"]}
            second.extend(supplements(offsets, selected))
            pairs.append(offsets)
    extra = choose(second, selected)
    selected.update(extra)
    for offsets in pairs:
        values = [x for k, x in offsets.items() if k in selected]
        if max(values) - min(values) < 4:
            raise ValueError("Missing second angle")
    sections = list(index["facades"].values())
    average = sum(item["bytes"] for item in pilot.values()) / len(pilot)
    return {
        "coverage": {
            "one": len(groups),
            "frontal": sum(bool(row["frontal_ids"]) for row in rows),
            "pair": len(pairs),
        },
        "cached": len(cached),
        "comparison": {
            "sections": len(sections),
            "pilot_images": len(selected.intersection(pilot)),
            "ranked_hit": sum(
                any(v["key"] in selected for v in s["views"]) for s in sections
            ),
            "screened_total": sum(bool(s["screened"]) for s in sections),
            "screened_hit": sum(
                bool(selected.intersection(s["screened"])) for s in sections
            ),
        },
        "first": first,
        "additional": extra,
        "first_GB": round(len(first) * average / 1e9, 2),
        "combined_GB": round((len(first) + len(extra)) * average / 1e9, 2),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=base.ROOT)
    parser.add_argument(
        "--blind",
        action="store_true",
        help="Ignore cached Drolet images during selection",
    )
    args = parser.parse_args()
    result = plan(args.root, reuse=not args.blind)
    output = (
        args.root
        / district.OUTPUT.relative_to(base.ROOT)
        / ("blind.json" if args.blind else "selection.json")
    )
    output.write_text(json.dumps(result, indent=2) + "\n")
    print({k: len(v) if isinstance(v, list) else v for k, v in result.items()})
