"""Register an untouched street using metadata and score private development drawings."""

import argparse
import json
import math
from collections import Counter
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

        def angle(key, wall=face):
            (x, y), (u, v) = wall["a"], wall["b"]
            photo = photos[key]
            east, north = mtm.transform(photo["lon"], photo["lat"])
            dx, dy = east - 295300 - (x + u) / 2, 5045000 - north - (y + v) / 2
            return abs(dx * (u - x) + dy * (v - y)) / math.hypot(dx, dy), key

        targets.append(
            {
                "name": row["address"],
                "roof": row["roof"],
                "cameras": sorted(row["frontal_ids"], key=angle)[:6],
            }
        )
    sources = {p.name: digest(p) for p in (district, candidates, panoramas)}
    ids = sorted({k for row in targets for k in row["cameras"]})
    SOURCES.mkdir(mode=0o700, parents=True, exist_ok=True)
    dest = SOURCES / "registration.json"
    freeze(
        dest,
        {
            "street": street,
            "targets": targets,
            "cached": sorted(cached),
            "sources": sources,
            "ids": ids,
        },
    )
    print(street, len(targets), len(ids), digest(dest))


def cameras(faces, prior):
    result = {}
    used, checks = set(), set()
    for face in faces:
        views = [v["id"] for v in face["views"]]
        check = face["reserved"]["id"]
        if (
            not views
            or not check
            or len(views) != len(set(views))
            or face["id"] in result
        ):
            raise ValueError("Missing or duplicate camera or target")
        used.update(views)
        checks.add(check)
        result[face["id"]] = {
            "name": face["name"],
            "roof": face["roof"],
            "views": views,
            "reserved": check,
        }
    if used & checks or prior.intersection(used | checks):
        raise ValueError("Reused camera")
    return result


def seal():
    from neighbourhood.blind_inputs import DISTRICT, fronts, inventory, split

    registration = read(SOURCES / "registration.json")
    faces = fronts(read(DISTRICT)["buildings"], registration["street"], 7300, 7499)
    if [(f["name"], f["roof"]) for f in faces] != [
        (r["name"], r["roof"]) for r in registration["targets"]
    ]:
        raise ValueError("Target list changed")
    poses, paths = inventory([SOURCES / "images"])
    if paths.keys() != set(registration["ids"]):
        raise ValueError("Camera inventory differs from registration")
    for face, (work, check) in zip(faces, split(faces, poses), strict=True):
        face.update(views=work, reserved=check)
    links = cameras(faces, set(registration["cached"]))
    dest = SOURCES / "split.json"
    freeze(
        dest,
        {
            "links": links,
            "metadata": {k: digest(p) for k, p in paths.items()},
            "originals": {k: digest(p.with_suffix(".jpg")) for k, p in paths.items()},
        },
    )
    print(len(faces), "fronts", len(paths), "images", digest(dest))


def openings(plan):
    if plan is None:
        return []
    left, top, right, bottom = plan["wall"]
    w, h = right - left, bottom - top
    if min(w, h) <= 0:
        raise ValueError("Invalid wall dimensions")
    return [
        [kind, (a - left) / w, (b - top) / h, (c - left) / w, (d - top) / h]
        for kind, a, b, c, d in plan["openings"]
    ]


def compare(reference, plan):
    from neighbourhood.kit_trial import match

    def counts(expected, found):
        return {
            "reference": expected,
            "predicted": found,
            "exact": int(plan is not None and found == expected),
            "under": max(0, expected - found),
            "over": max(0, found - expected),
        }

    out = {}
    for role, result in match(openings(reference), openings(plan)).items():
        matched = result["correct"]
        missed, extra = result["missed"], result["extra"]
        out[role] = dict(
            counts(matched + missed, matched + extra),
            matched=matched,
            missed=missed,
            extra=extra,
        )

    def balconies(drawing):
        return sum(
            d[-1] in ("plain", "scroll", "access") for d in drawing.get("decks", [])
        )

    guess = plan or {}
    out["balcony"] = counts(balconies(reference), balconies(guess))
    out["flight"] = counts(
        int(bool(reference.get("flight"))), int(bool(guess.get("flight")))
    )
    return out


def evaluate(faces, references, predictions):
    links = cameras(faces, set())
    if predictions.keys() - links.keys():
        raise ValueError("Unknown prediction IDs")
    if {(f["name"], f["roof"]) for f in faces} != references.keys() or len(
        references
    ) != len(faces):
        raise ValueError("Different frontages in reviewed and automatic set")
    rows = {}
    totals = {}
    for key, face in links.items():
        prediction = predictions.get(key, {})
        evidence = set(prediction.get("evidence", []))
        if (prediction.get("plan") is not None and not evidence) or evidence.difference(
            face["views"]
        ):
            raise ValueError(f"Unexpected evidence for {key}")
        plan = prediction.get("plan")
        results = compare(references[face["name"], face["roof"]], plan)
        rows[key] = dict(
            name=face["name"], roof=face["roof"], covered=plan is not None, **results
        )
        for role, metrics in results.items():
            totals.setdefault(role, Counter()).update(metrics)
    for role in ("window", "door", "garage"):
        t = totals[role]
        denominator = t["reference"] + t["predicted"]
        t["f1"] = 2 * t["matched"] / denominator if denominator else None
    coverage = sum(r["covered"] for r in rows.values())
    return {
        "summary": dict(fronts=len(rows), coverage=coverage, **totals),
        "rows": rows,
    }


def verify_choices(raw, selected):
    """Do not attribute a selected plan to a different inference run."""
    for key, row in selected.items():
        if row.get("plan") is None:
            continue
        proposal = raw.get(key, {})
        options = [proposal.get("plan"), *proposal.get("alternatives", [])]
        index = row.get("choice", 0)
        if not 0 <= index < len(options) or options[index] != row["plan"]:
            raise ValueError(f"Selection differs from the supplied drawings at {key}")


def report(folder):
    historical = ROOT / "runs/chateau/provenance.json"
    records = read(historical)["records"]
    refs = {(r["name"], r["roof"]): r["plan"] for r in records.values()}
    faces = read(folder / "input.json")
    result = {
        "reference": "Reviewed De Chateaubriand plans, development comparison only",
        "sha256": {
            historical.name: digest(historical),
            "input.json": digest(folder / "input.json"),
        },
    }
    drawings = {
        stage: read(folder / f"{stage}.json") for stage in ("plans", "selected")
    }
    verify_choices(drawings["plans"], drawings["selected"])
    for stage, predictions in drawings.items():
        path = folder / f"{stage}.json"
        result["sha256"][path.name] = digest(path)
        result[stage] = evaluate(faces, refs, predictions)
        print(stage, json.dumps(result[stage]["summary"]))
    (folder / "benchmark.json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, nargs="?", default=WORK / "train")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--register", action="store_true")
    mode.add_argument("--seal", action="store_true")
    args = parser.parse_args()
    if args.register:
        register()
    elif args.seal:
        seal()
    else:
        report(args.folder)
