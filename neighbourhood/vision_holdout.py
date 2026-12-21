"""Choose a complete civic band from metadata and lock its cameras before inference."""

import re
from collections import defaultdict

from neighbourhood.avenue_review import ROOT, digest, freeze, read
from neighbourhood.blind_inputs import DISTRICT, candidates, fronts

WORK = ROOT / "runs/vision"
SOURCE = WORK / "sources"
IMAGES = SOURCE / "images"
REG = SOURCE / "registration.json"
SPLIT = SOURCE / "split.json"


def select(rows, photos, cached):
    groups = defaultdict(list)
    seen = set()
    for r in rows:
        number, street = r["address"].split(" ", 1)
        if cached.intersection(r["candidate_ids"]):
            seen.add(street)
        if re.match(r"(7[0-9]|8[0-4])\d{2}(?!\d)", number):
            groups[street, int(number[:2]) * 100].append(r["frontal_ids"])
    eligible = {}
    for (street, first), views in groups.items():
        if street in seen or not 12 <= len(views) <= 24 or min(map(len, views)) < 4:
            continue
        diversity = min(len({photos[k]["sequence"] for k in ids}) for ids in views)
        eligible[street, first] = (
            -diversity,
            -sum(len(ids) >= 6 for ids in views),
            -len(views),
            street,
            first,
        )
    return min(eligible, key=eligible.get)


def register():
    from pyproj import Transformer

    coverage = ROOT / "runs/coverage-plan/district"
    locations, metadata = coverage / "candidates.json", coverage / "panoramas.json"
    rows, photos = read(locations), read(metadata)
    cached = {
        p.stem
        for pattern in (
            "*/images/*.jpg",
            "assemblies/architect/**/images/*.jpg",
            "blind/sources/images/*.jpg",
        )
        for p in (ROOT / "runs").glob(pattern)
    }
    street, first = select(rows, photos, cached)
    faces = fronts(read(DISTRICT)["buildings"], street, first, first + 99)
    choices = {(r["address"], r["roof"]): r["frontal_ids"] for r in rows}
    mtm = Transformer.from_crs(4326, 2950, always_xy=True)
    targets = []
    for face in faces:
        poses = {}
        for k in choices[face["name"], face["roof"]]:
            east, north = mtm.transform(photos[k]["lon"], photos[k]["lat"])
            poses[k] = [east - 295300, 5045000 - north, 2.4]
        ids = [p["id"] for p in candidates(face, poses)[:8]]
        if len(ids) < 4:
            raise ValueError("Sparse camera coverage")
        targets.append({"name": face["name"], "roof": face["roof"], "cameras": ids})
    ids = sorted({k for r in targets for k in r["cameras"]})
    sources = {p.name: digest(p) for p in (DISTRICT, locations, metadata)}
    SOURCE.mkdir(parents=True, exist_ok=True)
    freeze(
        REG,
        {
            "street": street,
            "first": first,
            "last": first + 99,
            "targets": targets,
            "ids": ids,
            "sources": sources,
            "cached": sorted(cached),
        },
    )
    print(street, first, len(targets), len(ids), digest(REG))


def fingerprint(reg, folder):
    """Derive all assignments from poses. The original JPEGs stay encoded."""
    from neighbourhood.blind_benchmark import cameras
    from neighbourhood.blind_inputs import allowed, inventory, split

    poses, paths = inventory([folder], set(reg["ids"]))
    faces = fronts(
        read(DISTRICT)["buildings"], reg["street"], reg["first"], reg["last"]
    )
    allowed(reg, reg["street"], faces)
    if digest(DISTRICT) != reg["sources"]["district.json"]:
        raise ValueError("District changed")
    for face, (work, check) in zip(faces, split(faces, poses), strict=True):
        face.update(views=work, reserved=check)
    return {
        "links": cameras(faces, set(reg["cached"])),
        "metadata": {k: digest(path) for k, path in paths.items()},
        "jpeg": {k: digest(path.with_suffix(".jpg")) for k, path in paths.items()},
    }


def verify(expected, actual):
    if actual != expected:
        raise ValueError("Cameras or sources differ from the preregistered material")


def seal():
    seal_data = {"registration": digest(REG), **fingerprint(read(REG), IMAGES)}
    freeze(SPLIT, seal_data)
    print(len(seal_data["links"]), len(seal_data["jpeg"]), digest(SPLIT))


def project():
    from neighbourhood import blind_inputs, blind_planes
    from neighbourhood.blind_benchmark import cameras

    reg = read(REG)
    expected = read(SPLIT)
    verify(expected, {"registration": digest(REG), **fingerprint(reg, IMAGES)})
    direct = WORK / "test"
    planes = WORK / "test-planes"
    if direct.exists() or planes.exists():
        raise FileExistsError("A holdout projection folder already exists")
    blind_inputs.build(reg["street"], reg["first"], reg["last"], direct, [IMAGES], REG)
    verify(expected["links"], cameras(read(direct / "input.json"), set(reg["cached"])))
    blind_planes.build(direct, planes)


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    actions = {"register": register, "seal": seal, "project": project}
    parser.add_argument("stage", choices=actions)
    args = parser.parse_args()
    actions[args.stage]()
