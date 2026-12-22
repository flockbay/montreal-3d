"""Read the craft of each home from crops at the photo's own sharpness: panes, stones, ironwork, fixtures and garden."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2 as cv

from neighbourhood import house_views
from neighbourhood.house_reader import NUMBER, ask, choice, many, photos, text, thing

MODEL = "claude-sonnet-5-6"
# A panorama of 8000 pixels holds about this many for each metre of a wall across the street.
SHARP = 150
LONGEST = 2400
VIEWS = ("front", "left", "right")
WINDOW = ("one", "sash", "transom_one", "transom_two", "two", "three", "transom_three", "cross", "grid")
DOOR = ("none", "small", "half", "long", "full")
BEHIND = ("dark", "blind", "half_blind", "curtains", "sheer", "shade", "reflection", "unseen")
HEADS = ("flat_stone", "keystone_and_ends", "raised_centre", "brick_arch", "frame", "none")
RAILS = ("plain", "twisted", "scrolls", "rings", "bowed", "wood", "none")
POSTS = ("twin_bars", "pole", "wood", "scrolled", "none")
FIXTURES = (
    "wall_lamp", "mailbox", "number_plate", "downspout", "air_conditioner", "vent", "hanging_basket", "flag", "meter",
)
PLANTS = (
    "flowers", "shrub", "tall_shrub", "conifer", "grasses", "ground_cover", "lawn", "gravel", "paving", "planter",
)
TEXT = {"type": "string"}
YES = {"type": "boolean"}
SCHEMA = thing(
    openings=many(
        thing(
            id=TEXT, division=choice(*WINDOW, *DOOR), panes=many({"type": "integer"}), transom=YES, frame=TEXT, leaf=TEXT,
            behind=choice(*BEHIND), head=choice(*HEADS), head_color=TEXT, sill=choice("stone", "brick", "none"),
            curved=YES, seen=choice("clear", "partly", "hidden"),
        )
    ),
    wall=thing(
        brick=TEXT, second=TEXT, mix=choice("even", "some", "strong"), mortar=choice("light", "same", "dark"),
        ivy=many(many(NUMBER)),
    ),
    roof_edge=thing(flashing=TEXT, courses={"type": "integer"}, pattern=YES, brackets=YES),
    ironwork=thing(
        style=choice(*RAILS), color=TEXT, floor_edge=TEXT, underside=choice("boards", "panel", "concrete"),
        underside_color=TEXT, posts=choice(*POSTS),
    ),
    fixtures=many(thing(kind=choice(*FIXTURES), x=NUMBER, y=NUMBER, bottom=NUMBER, color=TEXT)),
    garden=many(
        thing(
            kind=choice(*PLANTS), left=NUMBER, right=NUMBER, height_m=NUMBER, color=TEXT,
            depth=choice("wall", "middle", "sidewalk"),
        )
    ),
)


def crops(root, out, paths, only=None):
    """Write the front, left and right photo of every home again, at up to `SHARP` pixels a metre."""
    rows = json.loads((root / "input.json").read_bytes())
    groups = house_views.houses(rows)
    wanted = {}
    for folder in sorted(p.parent for p in root.glob("*/house.json")):
        key = folder.name
        if (only and key not in only) or (out / key / "front.jpg").exists():
            continue
        home = json.loads((folder / "house.json").read_bytes())
        shots = {n: home["views"][n]["id"] for n in VIEWS if n in home["views"] and home["views"][n]["id"] in paths}
        if "front" in shots:
            wanted[key] = home, shots
    near = {i for _, shots in wanted.values() for i in shots.values()}
    if not near:
        return
    used = {i: paths[i] for i in near}
    placed = house_views.located(house_views.oriented(used), used, near)
    usual = house_views.scale
    for key, (home, shots) in wanted.items():
        walls = groups[key]
        plan = house_views.layout(walls)
        if home.get("plane") is not None:
            walls = [house_views.set_back(walls[0], home["plane"]), *walls[1:]]
        before = usual(plan)
        sharp = min(SHARP, LONGEST / max(plan["width"] + 2 * house_views.MARGIN, plan["height"] + 3))
        house_views.scale = lambda _, sharp=sharp: sharp
        try:
            (out / key).mkdir(parents=True, exist_ok=True)
            for name, photo in shots.items():
                image = cv.imread(str(paths[photo].with_suffix(".jpg")))
                view = house_views.brighten(house_views.crop(walls, plan, placed[photo], image))
                cv.imwrite(str(out / key / f"{name}.jpg"), view, [cv.IMWRITE_JPEG_QUALITY, 92])
            (out / key / "scale.json").write_text(json.dumps(sharp / before))
        finally:
            house_views.scale = usual


def listed(reading, factor):
    """The known openings and ends of a home, in the pixels of its sharp crops."""
    rows = [
        {"id": o["id"], "kind": o["kind"], "box": [round(v * factor) for v in o["box"]]} for o in reading["openings"]
    ]
    ends = {k: v if v is None else round(v * factor) for k, v in reading["edges"].items()}
    return json.dumps({"ends": ends, "openings": rows})


def rescaled(detail, factor):
    """Bring every pixel back to the frame of the first reading."""
    d = json.loads(json.dumps(detail))

    def small(v):
        return round(v / factor, 1)

    d["wall"]["ivy"] = [[small(v) for v in box] for box in d["wall"]["ivy"] if len(box) == 4]
    for f in d["fixtures"]:
        f.update({k: small(f[k]) for k in ("x", "y", "bottom")})
    for g in d["garden"]:
        g.update({k: small(g[k]) for k in ("left", "right")})
    return d


def read(folder, reading, model=MODEL):
    factor = json.loads((folder / "scale.json").read_text())
    content = [
        *photos(folder, VIEWS),
        text("The known openings and ends: " + listed(reading, factor)),
        text("Describe the craft of this building. Return every field, with one entry for every known opening."),
    ]
    detail, usage = ask(Path(__file__).with_suffix(".md").read_text(), content, SCHEMA, model)
    return rescaled(detail, factor), usage


def run(readings, sharp, out, only=None, workers=8, model=MODEL):
    out.mkdir(parents=True, exist_ok=True)

    def one(key):
        path = out / f"{key}.json"
        if path.exists() or not (sharp / key / "scale.json").exists():
            return
        try:
            detail, usage = read(sharp / key, readings[key], model)
        except RuntimeError as err:
            print(key, "failed", str(err)[:200], flush=True)
            return
        path.write_text(json.dumps({"detail": detail, "usage": usage}, indent=1))
        print(key, len(detail["openings"]), len(detail["fixtures"]), len(detail["garden"]), usage["seconds"], usage["input"], usage["output"], flush=True)

    with ThreadPoolExecutor(workers) as pool:
        list(pool.map(one, [k for k in readings if not only or k in only]))


if __name__ == "__main__":
    from neighbourhood.blind_inputs import inventory

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("roots", type=Path, nargs="+", help="house folders, each with a matching `-run` folder")
    parser.add_argument("--photos", type=Path, nargs="+", default=[Path("runs/photos"), Path("runs/older-photos/images")])
    parser.add_argument("--only", nargs="*")
    parser.add_argument("--workers", type=int, default=8)
    args = parser.parse_args()
    _, found = inventory(args.photos)
    for root in args.roots:
        done = root.with_name(root.name + "-run")
        crops(root, root.with_name(root.name + "-sharp"), found, args.only)
        run(json.loads((done / "readings.json").read_bytes()), root.with_name(root.name + "-sharp"), done / "detail", args.only, args.workers)
