"""Read the few facts that stay visible on homes the photos mostly hide: wall, floors and side of the stair."""

import argparse
import json
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from neighbourhood.house_reader import ask, choice, photos, text, thing
from neighbourhood.house_surface import WALLS

MODEL = "claude-sonnet-5-6"
TEXT = {"type": "string"}
SCHEMA = thing(
    wall=TEXT, material=choice(*WALLS, "unsure"), floors={"type": "integer"},
    stair=choice("left", "right", "middle", "none", "unsure"), balcony={"type": "boolean"}, iron=TEXT,
)
VIEWS = ("front", "left", "right", "other1", "other2")


def read(folder, model=MODEL):
    content = [*photos(folder, VIEWS), text("Report what can be seen of this home.")]
    facts, _ = ask(Path(__file__).with_suffix(".md").read_text(), content, SCHEMA, model, effort="low")
    return facts


def known(facts):
    """The facts a borrowed drawing can take over."""
    found = {}
    if re.fullmatch(r"#[0-9a-fA-F]{6}", facts["wall"]):
        found["brick"] = facts["wall"].lower()
        if facts["material"] in WALLS:
            found["surface"] = WALLS.index(facts["material"])
    if facts["stair"] in ("left", "right", "none"):
        found["stair"] = facts["stair"]
    return found


def carry(district, homes):
    """Note on every wall of a home what its photos show. `homes` maps an address to its facts."""
    for building in district["buildings"]:
        for face in building["faces"]:
            face.pop("seen", None)
            seen = known(homes[face["address"]]) if face["address"] in homes else None
            if seen:
                face["seen"] = seen


def run(root, names, model=MODEL, workers=12):
    out = root.with_name(root.name + "-run") / "facts"
    out.mkdir(exist_ok=True)

    def one(folder):
        path = out / f"{folder.name}.json"
        name = json.loads((folder / "house.json").read_bytes())["name"]
        if path.exists() or name in names:
            return
        try:
            facts = read(folder, model)
        except RuntimeError as err:
            print(name, "failed", str(err)[:200], flush=True)
            return
        path.write_text(json.dumps(facts | {"name": name}, indent=1))
        print(name, facts["wall"], facts["material"], facts["floors"], facts["stair"], flush=True)

    with ThreadPoolExecutor(workers) as pool:
        list(pool.map(one, sorted(p.parent for p in root.glob("*/house.json"))))


def read_back(roots):
    paths = [p for root in roots for p in sorted((root.with_name(root.name + "-run") / "facts").glob("*.json"))]
    return {facts["name"]: facts for facts in (json.loads(p.read_bytes()) for p in paths)}


if __name__ == "__main__":
    import gzip

    from neighbourhood.home_heights import PUBLIC as DISTRICT, save
    from neighbourhood.house_release import PUBLIC

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("roots", type=Path, nargs="+", help="house folders, each with a matching `-run` folder")
    args = parser.parse_args()
    drawn = {d["name"] for d in json.loads(gzip.decompress((PUBLIC / "district/facades.bin").read_bytes()))}
    for root in args.roots:
        run(root, drawn)
    district = json.loads(gzip.decompress(DISTRICT.read_bytes()))
    carry(district, read_back(args.roots))
    save(district)
