"""Register an untouched street using metadata and score private development drawings."""

import argparse
from collections import Counter
import json
import math
from pathlib import Path

from neighbourhood.avenue_review import ROOT, digest, freeze, read

WORK = ROOT / "runs/blind"
SOURCES = WORK / "sources"


def choose(rows, cached):
    """Rank streets district-wide, then retain every frontage in the training band."""
    excluded = set()
    coverage = Counter()
    for row in rows:
        street = row["address"].split(" ", 1)[1]
        if cached.intersection(row["candidate_ids"]):
            excluded.add(street)
        if len(row["candidate_ids"]) >= 3:
            coverage[street] += 1
    street = min(coverage.keys() - excluded, key=lambda s: (-coverage[s], s))
    sample = [
        row
        for row in rows
        if row["address"].split(" ", 1)[1] == street
        and row["address"][:2] in ("73", "74")
    ]
    return street, sorted(sample, key=lambda row: row["address"])


def register():
    from pyproj import Transformer

    district = ROOT / "runs/district/public/district.json"
    coverage = ROOT / "runs/coverage-plan/district"
    candidates, panoramas = coverage / "candidates.json", coverage / "panoramas.json"
    photos = read(panoramas)
    buildings = {b["id"]: b for b in read(district)["buildings"]}
    cached = {
        p.stem
        for pattern in ("*/images/*.jpg", "assemblies/architect/**/images/*.jpg")
        for p in (ROOT / "runs").glob(pattern)
    }
    street, rows = choose(read(candidates), cached)
    mtm = Transformer.from_crs(4326, 2950, always_xy=True)
    targets = []
    for row in rows:
        building = buildings[row["roof"]]
        face = max(
            (f for f in building["faces"] if f["address"] == row["address"]),
            key=lambda f: math.dist(f["a"], f["b"]),
        )
        (x, y), (u, v) = face["a"], face["b"]

        def angle(key):
            photo = photos[key]
            east, north = mtm.transform(photo["lon"], photo["lat"])
            dx, dy = east - 295300 - (x + u) / 2, 5045000 - north - (y + v) / 2
            return abs(dx * (u - x) + dy * (v - y)) / math.hypot(dx, dy), key

        targets.append(
            dict(
                name=row["address"],
                roof=row["roof"],
                cameras=sorted(row["frontal_ids"], key=angle)[:6],
            )
        )
    sources = {p.name: digest(p) for p in (district, candidates, panoramas)}
    ids = sorted({k for row in targets for k in row["cameras"]})
    SOURCES.mkdir(mode=0o700, parents=True, exist_ok=True)
    dest = SOURCES / "registration.json"
    freeze(
        dest,
        dict(
            street=street,
            targets=targets,
            cached=sorted(cached),
            sources=sources,
            ids=ids,
        ),
    )
    print(street, len(targets), len(ids), digest(dest))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--register", action="store_true")
    args = parser.parse_args()
    if args.register:
        register()
