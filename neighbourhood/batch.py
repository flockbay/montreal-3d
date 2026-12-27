"""Take the homes of an area from a list of street photos to drawings on the map, one batch at a time.

    AREA=outremont .venv/bin/python -m neighbourhood.batch list             every photo near a home, and the homes cut in batches b01, b02...
    AREA=outremont .venv/bin/python -m neighbourhood.batch photos b01       download its photos and straighten them, home by home
    AREA=outremont .venv/bin/python -m neighbourhood.batch read b01         read every home with Claude
    AREA=outremont .venv/bin/python -m neighbourhood.batch check b01        what holds a home back, and sheets of 40 readings to look at
    AREA=outremont .venv/bin/python -m neighbourhood.batch draw             put the homes of every read batch on the map
    AREA=outremont .venv/bin/python -m neighbourhood.batch pictures b01     photograph its drawn homes on the built map
    AREA=outremont .venv/bin/python -m neighbourhood.batch judge b01        compare those pictures with the photos, and refuse what is wrong
    AREA=outremont .venv/bin/python -m neighbourhood.batch retry b01        after a repair: the next draw takes its refused homes again
    AREA=outremont .venv/bin/python -m neighbourhood.batch report b01       REPORT.md: homes, reasons, tokens

Every command goes on where it stopped. The folders are `runs/areas/<slug>/reader/b01`, with `-run` (answers), `-sharp`,
`-stairs`, `-sheets` and `-shots` beside it. Reading and judging use the Claude subscription that `claude` is signed in with.
"""

import argparse
import contextlib
import gzip
import hashlib
import io
import json
import math
import os
import random
import shutil
import subprocess
import sys
import threading
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2 as cv
import numpy as np
import shapely as sh

from neighbourhood import area, house_reader
from neighbourhood.area import AREA_RUNS, PUBLIC, ROOT

READER = AREA_RUNS / "reader"
REFUSED = READER / "refused.json"
EXAMPLES = ROOT / "runs/reader/examples"
MODEL = "claude-sonnet-5-6"
WORKERS = 8  # requests at the same time
AT_ONCE = 30  # homes straightened in one process, whose memory goes back at its end
SHEET, ROW = 8, 4  # homes on a sheet, and side by side
EYES = 40  # homes to look at after a reading


def beside(root, kind):
    return root.with_name(f"{root.name}-{kind}")


def module(name, *arguments):
    """Run a module in a process of its own and stop where it fails."""
    subprocess.run([sys.executable, "-m", f"neighbourhood.{name}", *map(str, arguments)], cwd=ROOT, check=True)


def prepared(root):
    """The homes of a batch whose photos are straightened."""
    return sorted(p.parent.name for p in root.glob("*/house.json"))


def fronts(root):
    """Every home of a batch by its key."""
    return {r["id"]: r["name"] for r in json.loads((root / "input.json").read_bytes()) if not r.get("parent")}


def parts(items, size):
    return [items[i : i + size] for i in range(0, len(items), size)]


def noting(log, *modules):
    """Write down what every request of these modules used."""
    lock = threading.Lock()
    ask = house_reader.ask
    for m in modules:
        stage = m.__name__.rsplit("_", 1)[-1]

        def noted(system, content, schema, model=MODEL, effort="medium", stage=stage):
            answer, usage = ask(system, content, schema, model, effort)
            with lock, open(log, "a") as f:
                f.write(json.dumps({"stage": stage, **usage}) + "\n")
            return answer, usage

        m.ask = noted


def listed():
    READER.mkdir(parents=True, exist_ok=True)
    pieces = READER / "lot-pieces.json"
    module("photo_list")
    module("lot_fronts", pieces)
    module("photo_batches", READER / "records.json", READER, "--pieces", pieces)


def photos(root):
    module("photo_download", root / "ids.txt", root / "photos")
    left = [k for k in fronts(root) if not (root / k / "house.json").exists()]
    for some in parts(left, AT_ONCE):
        module("house_views", root / "input.json", root, "--images", root / "photos", "--only", *some)
    ready = len(prepared(root))
    print(f"{root.name}: {ready} of {len(fronts(root))} homes have pictures. The others have no photo that shows them well.")


def cut(root, kind):
    """Cut the close pictures of a batch. In a process of its own, since it holds many photos at once."""
    from neighbourhood import house_detail, house_stairs
    from neighbourhood.blind_inputs import inventory

    paths = inventory([root / "photos"])[1]
    if kind == "sharp":
        house_detail.crops(root, beside(root, "sharp"), paths, None)
    else:
        house_stairs.pictures(root, paths, None)


def read(root):
    from neighbourhood import house_detail, house_doors, house_gables, house_stairs, house_steps, house_whole

    looks = (house_doors, house_stairs, house_steps, house_gables)
    out = beside(root, "run")
    out.mkdir(exist_ok=True)
    noting(out / "usage.jsonl", house_whole, house_detail, *looks)
    shown, homes = house_reader.examples(EXAMPLES), prepared(root)
    if not shown:
        raise SystemExit(f"No worked examples in {EXAMPLES}. NEIGHBOURHOOD.md says where they come from.")
    if not homes:
        raise SystemExit(f"No home of {root.name} has pictures yet: run `photos {root.name}` first")
    # The first home leaves the worked examples in the cache for all the others.
    house_whole.run(root, out, shown, MODEL, homes[:1], 1)
    house_whole.run(root, out, shown, MODEL, workers=WORKERS)
    print("whole: done", flush=True)
    module("batch", "cut-sharp", root.name)
    house_detail.run(json.loads((out / "readings.json").read_bytes()), beside(root, "sharp"), out / "detail", None, WORKERS, MODEL)
    print("detail: done", flush=True)
    module("batch", "cut-stairs", root.name)
    for look in looks:
        look.run(root, WORKERS, MODEL)
        print(f"{look.__name__.rsplit('_', 1)[-1]}: done", flush=True)


def checks(root):
    """Per read home, whether the rules of the drawing let it through, or else why not. The map stays as it is."""
    from neighbourhood import house_climb, house_lane, house_release
    from neighbourhood.house_trim import merged

    readings = merged(beside(root, "run"))
    district = json.loads(gzip.decompress((PUBLIC / "district/district.bin").read_bytes()))
    houses = {k: json.loads((root / k / "house.json").read_bytes()) for k in readings}
    homes = [((root, k), houses[k], r) for k, r in readings.items()]
    ends = list(house_release.climbing(root, readings))
    shared = house_climb.shared(ends)
    volumes = [sh.Polygon(b["rings"][0], b["rings"][1:]).buffer(0) for b in district["buildings"]]
    for key, sides in house_climb.walled(ends, volumes).items():
        shared.setdefault(key, set()).update(sides)
    lanes = house_lane.true_lanes(homes, house_release.surveyed([root])), house_lane.lanes(homes)
    held, look = {}, house_release.held_back

    def noted(*arguments):
        held.update(look(*arguments))
        return held

    house_release.held_back = noted
    said = io.StringIO()
    own = [{k: v for (_, k), v in part.items()} for part in (lanes[0], shared, lanes[1])]
    with contextlib.redirect_stdout(said):
        drawn = house_release.drawings(root, readings, {r["id"]: r for r in district["buildings"]}, house_release.District(district), *own)
    house_release.held_back = look
    names = {d["name"] for d in drawn if not d.get("side")}
    half = said.getvalue().split("left out:")[-1].split("\n")[0]
    found = {}
    for k, reading in readings.items():
        name = houses[k]["name"]
        why = held.get(k) or ([] if name in names else ["half the front unread" if name in half else "steps reach the road or not drawn"])
        found[k] = {"name": name, "drawn": name in names, "held": why, "photos": houses[k].get("candidates"), "openings": len(reading["openings"])}
    return found


def labelled(image, *lines, width=620, height=760):
    """A picture fitted in a tile under lines that say what it is."""
    s = min(height / image.shape[0], width / image.shape[1])
    small = cv.resize(image, None, fx=s, fy=s, interpolation=cv.INTER_AREA)
    tile = np.full((height + 46, width, 3), 30, "uint8")
    tile[46 : 46 + small.shape[0], : small.shape[1]] = small[:, :width]
    for i, line in enumerate(lines):
        # The letters of the picture library have no accents.
        cv.putText(tile, line.encode("ascii", "replace").decode()[:75], (6, 18 + 20 * i), 0, 0.5, (255, 255, 255), 1, cv.LINE_AA)
    return tile


def sheets(tiles, out, across=ROW, count=SHEET):
    out.mkdir(exist_ok=True)
    paths = []
    for n, some in enumerate(parts(tiles, count)):
        some += [np.zeros_like(some[0])] * (-len(some) % across)
        paths.append(out / f"{n:02d}.jpg")
        cv.imwrite(str(paths[-1]), np.vstack([np.hstack(row) for row in parts(some, across)]), [cv.IMWRITE_JPEG_QUALITY, 85])
    return paths


def check(root):
    from neighbourhood.house_overlay import draw

    run = beside(root, "run")
    found = checks(root)
    (run / "checks.json").write_text(json.dumps(found, indent=1, ensure_ascii=False))
    n = len(found)
    print(f"{n} read, {sum(v['drawn'] for v in found.values())} through the checks")
    for why, count in Counter(w for v in found.values() for w in v["held"]).most_common():
        print(f"{count:4} {100 * count / n:4.1f}% {why}")
    tiles = []
    for k in sorted(random.Random(root.name).sample(sorted(found), min(EYES, n))):
        reading = json.loads((run / "whole" / f"{k}.json").read_bytes())["reading"]
        note = "drawn" if found[k]["drawn"] else ", ".join(found[k]["held"])
        tiles.append(labelled(draw(cv.imread(str(root / k / "front.jpg")), reading), f"{k} {found[k]['name']}", note))
    print("Look at every home on:", *sheets(tiles, beside(root, "sheets")), sep="\n")


def read_batches():
    return [p for p in sorted(READER.glob("b[0-9][0-9]")) if (beside(p, "run") / "checks.json").exists()]


def drawn():
    from neighbourhood import house_fieldstone, house_surface

    roots = read_batches()
    if not roots:
        raise SystemExit("No batch is read and checked yet")
    if not REFUSED.exists():
        REFUSED.write_text("{}")
    for root in roots:
        if not (beside(root, "run") / "colours.json").exists():
            noting(beside(root, "run") / "usage.jsonl", house_surface)
            house_fieldstone.run(root)
            module("house_colour", root)
    # A drawn front changes the side walls, and those the fronts beside them.
    for steps in (["side_walls"], []):
        module("house_release", *roots, "--refused", REFUSED)
        module("build_area", *steps)


def standing(front, blocks, tree):
    """Where to stand before the drawn walls of a home, as (x, z, heading), as far back as the street allows."""
    longest = max(front, key=lambda d: math.dist(d["a"], d["b"]))
    a, b = np.array(longest["a"]), np.array(longest["b"])
    along = (a - b) / np.linalg.norm(a - b)
    out = np.array([-along[1], along[0]])
    reach = [(np.array(p) - b) @ along for d in front for p in (d["a"], d["b"])]
    middle, width = b + along * (min(reach) + max(reach)) / 2, max(reach) - min(reach)
    far = min(19, max(12, width * 1.05, max(d["height"] for d in front) * 1.45))
    line = sh.LineString([middle + out * 3.5, middle + out * (far + 1)])
    hits = [line.intersection(blocks[k]).distance(sh.Point(middle)) for k in tree.query(line, predicate="intersects")]
    eye = middle + out * min([far] + [h - 1 for h in hits if h > 4.5])
    return [round(float(eye[0]), 2), round(float(eye[1]), 2), round(math.atan2(out[0], out[1]), 4)]


def pictures(root):
    walls = defaultdict(list)
    for d in json.loads(gzip.decompress((PUBLIC / "district/facades.bin").read_bytes())):
        if d.get("boxes") and not d.get("side"):
            walls[d["name"]].append(d)
    district = json.loads(gzip.decompress((PUBLIC / "district/district.bin").read_bytes()))
    blocks = [sh.Polygon(b["rings"][0]).buffer(0) for b in district["buildings"]]
    tree = sh.STRtree(blocks)
    out = beside(root, "shots")
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir()
    wanted = [
        [name, standing(walls[name], blocks, tree), str(out / f"{k}.jpg")]
        for k, name in fronts(root).items() if name in walls and (root / k / "front.jpg").exists()
    ]
    (out / "shots.json").write_text(json.dumps(wanted, ensure_ascii=False))
    (out / "drawings.json").write_text(json.dumps({name: fingerprint(walls[name]) for name, *_ in wanted}, ensure_ascii=False))
    subprocess.run(["npm", "run", "build"], cwd=ROOT / "street", check=True)
    subprocess.run(["node", "home-shots.cjs", str(out / "shots.json")], cwd=ROOT / "street", env={**os.environ, "AREA": area.SLUG}, check=True)


def shot(root):
    """The pictures of drawn homes as (address, photo, picture, what tells the drawing from another one)."""
    folder = beside(root, "shots")
    drawings = json.loads((folder / "drawings.json").read_bytes())
    found = json.loads((folder / "shots.json").read_bytes())
    return [(name, root / Path(path).stem / "front.jpg", Path(path), drawings[name]) for name, _, path in found if Path(path).exists()]


def fingerprint(walls):
    return hashlib.sha256(json.dumps(walls, sort_keys=True).encode()).hexdigest()[:10]


def retry(root):
    """Let the refused homes of a batch on the map again. `judge` only looks at those whose drawing changed."""
    refused = json.loads(REFUSED.read_bytes())
    kept = {name: why for name, why in refused.items() if not str(why.get("key", "")).startswith(f"{root.name}/")}
    REFUSED.write_text(json.dumps(kept, ensure_ascii=False, indent=1))
    print(f"{len(refused) - len(kept)} homes of {root.name} get another chance: now draw, pictures, judge and draw")


def refusal(verdicts):
    """Why a home stays off the map, or nothing. Two verdicts each hold the same picture twice, and all four have to find it sound."""
    looks = [v[side] for v in verdicts for side in ("first", "second")]
    return next((look["worst"] for look in looks if not look["sound"]), None)


def judge(root):
    from neighbourhood import house_choice

    out = beside(root, "run") / "verdicts"
    out.mkdir(exist_ok=True)
    noting(beside(root, "run") / "usage.jsonl", house_choice)

    def one(row):
        name, photo, picture, drawing = row
        path = out / f"{picture.stem}-{drawing}.json"
        if not path.exists():
            try:
                path.write_text(json.dumps(house_choice.judge(photo, picture, picture, MODEL), ensure_ascii=False, indent=1))
            except RuntimeError as err:
                print(name, "was not judged:", str(err)[:200], flush=True)
                return row, None
        return row, json.loads(path.read_bytes())

    with ThreadPoolExecutor(WORKERS) as pool:
        found = [(row, v) for row, v in pool.map(one, shot(root)) if v]
    bad = {row[0]: {"key": f"{root.name}/{row[2].stem}", "reason": why} for row, v in found if (why := refusal(v))}
    REFUSED.write_text(json.dumps({**json.loads(REFUSED.read_bytes()), **bad}, ensure_ascii=False, indent=1))
    print(f"{len(found)} judged, {len(bad)} refused. The next `draw` leaves those out.")
    tiles = [
        np.hstack([labelled(cv.imread(str(p)), f"{picture.stem} {name}", bad.get(name, {}).get("reason", "sound")) for p in (photo, picture)])
        for (name, photo, picture, _), _ in sorted(found, key=lambda f: f[0][0] not in bad)
    ]
    print("Photo beside drawing, the refused ones first:", *sheets(tiles, beside(root, "verdicts"), 2, 6), sep="\n")


def told(root, found, usage, pictured, asked):
    """The report of a batch, as lines."""
    def total(key, rows=usage):
        return sum(u[key] or 0 for u in rows)

    n, good = len(found), sum(c["drawn"] for c in found.values())
    weeks = [u["week"] for u in usage if u.get("week")] or ["unknown"]
    lines = [
        f"# {area.NAME}, {root.name}", "",
        f"- Homes: {asked}. With pictures: {pictured}. Read: {n}. Through the checks: {good}. Held back: {n - good}.",
        f"- Requests: {len(usage)}. Tokens: {total('input') / 1e6:.2f} M in ({total('cached') / 1e6:.2f} M from the cache), {total('output') / 1e6:.2f} M out. "
        f"List price: ${total('list_price'):.2f}, ${total('list_price') / max(n, 1):.3f} a home.",
        f"- Share of the plan's week at the first and the last request: {weeks[0]} and {weeks[-1]}.", "",
        "| step | requests | in | out | list price |", "| --- | ---: | ---: | ---: | ---: |",
    ]
    stages = defaultdict(list)
    for u in usage:
        stages[u["stage"]].append(u)
    for stage, rows in stages.items():
        lines.append(f"| {stage} | {len(rows)} | {total('input', rows) // len(rows):,} | {total('output', rows) // len(rows):,} | ${total('list_price', rows):.2f} |")
    lines += ["", "## Held back", ""]
    lines += [f"- {k} {c['name']}: {', '.join(c['held'])}" for k, c in found.items() if not c["drawn"]]
    return lines


def report(root):
    run = beside(root, "run")
    usage = [json.loads(line) for line in (run / "usage.jsonl").read_text().splitlines()]
    lines = told(root, json.loads((run / "checks.json").read_bytes()), usage, len(prepared(root)), len(fronts(root)))
    (root / "REPORT.md").write_text("\n".join(lines) + "\n")
    print("\n".join(lines[:6]))


ONE = {"photos": photos, "read": read, "check": check, "pictures": pictures, "judge": judge, "retry": retry, "report": report}
CUTS = {f"cut-{kind}": kind for kind in ("sharp", "stairs")}
ALL = {"list": listed, "draw": drawn}

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("what", choices=[*ALL, *ONE, *CUTS], metavar="|".join([*ALL, *ONE]))
    parser.add_argument("batch", nargs="?", help="b01, b02...")
    asked = parser.parse_args()
    if area.PILOT:
        raise SystemExit("Set AREA=<slug>")
    if asked.what not in ALL and (not asked.batch or not (READER / asked.batch / "input.json").exists()):
        raise SystemExit(f"Say which batch: {', '.join(p.parent.name for p in sorted(READER.glob('b*/input.json'))) or 'run `list` first'}")
    try:
        if asked.what in ALL:
            ALL[asked.what]()
        elif asked.what in CUTS:
            cut(READER / asked.batch, CUTS[asked.what])
        else:
            ONE[asked.what](READER / asked.batch)
    except house_reader.UsageLimit as err:
        raise SystemExit(f"The Claude plan has nothing left for now ({err}). Run the same command again once it has: it goes on where it stopped.")
