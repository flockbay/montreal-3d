"""Read a home again beside its finished drawing and a reviewer's notes, and correct what is wrong."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2 as cv

from neighbourhood import house_detail, house_doors, house_stairs, house_steps, house_whole
from neighbourhood.house_reader import MODEL, VIEWS, ask, many, photos, picture, text, thing
from neighbourhood.house_trim import merged

HERE = Path(__file__).parent
SCHEMA = thing(
    **house_whole.SCHEMA["properties"],
    detail=house_detail.SCHEMA,
    doors=house_doors.SCHEMA["properties"]["doors"],
    stairs=many(house_stairs.SCHEMA),
    steps=house_steps.SCHEMA["properties"]["doors"],
)
CLOSER = {"detail": house_detail, "doors": house_doors, "stairs": house_stairs, "steps": house_steps}


def passes(note):
    """Whether a reviewer found the drawing close enough to its photo to publish."""
    return note["likeness"] >= 4 and all(d["weight"] < 3 for d in note["differences"])


def faults(note):
    """The differences a new reading can mend. Brick colour is measured and gardens grow by themselves."""
    return [d for d in note["differences"] if d["part"] not in ("wall_colour", "garden")]


def closed(reading):
    """A reading as the request writes it, with lists where the drawing uses names."""
    return {**reading, "stairs": [reading["stairs"]] if reading.get("stairs") else [], "steps": list(reading.get("steps", {}).values())}


def opened(answer):
    reading = {k: v for k, v in answer.items() if k != "stairs"} | {"steps": {s["door"]: s for s in answer["steps"]}}
    return reading | ({"stairs": answer["stairs"][0]} if answer["stairs"] else {})


def settled(first, again):
    """The corrected reading with the stair of the first one, where a close photo showed it clearly."""
    stair = first.get("stairs")
    return {**again, "stairs": stair} if stair and stair["sure"] and again["upper_stairs"] else again


def system():
    closer = "".join(f"\n\n# The field `{k}`\n\n{Path(m.__file__).with_suffix('.md').read_text()}" for k, m in CLOSER.items())
    return house_whole.system() + (HERE / "house_second.md").read_text() + closer


def correct(root, key, reading, note, drawing, model=MODEL):
    content = [text("# The building"), *photos(root / key, (*VIEWS, "close"))]
    large = root.with_name(root.name + "-sharp") / key / "front.jpg"
    if large.exists():
        content += [text("`large`, for looking only:"), picture(cv.imread(str(large)))]
    content += [
        text("The drawing made from the reading:"), picture(cv.imread(str(drawing))),
        text("The reading:\n" + json.dumps(closed(reading), separators=(",", ":"))),
        text("The reviewer's notes:\n" + json.dumps(faults(note), indent=1, ensure_ascii=False)),
        text("Return the complete corrected reading."),
    ]
    answer, usage = ask(system(), content, SCHEMA, model)
    return settled(reading, opened(answer)), usage


def run(jobs, model=MODEL, workers=6):
    """Correct homes given as (house folder, home, note, drawing)."""
    before = {root: merged(root.with_name(root.name + "-run")) for root in {j[0] for j in jobs}}

    def one(job):
        root, key, note, drawing = job
        path = root.with_name(root.name + "-run") / "second" / f"{key}.json"
        if path.exists():
            return
        try:
            reading, usage = correct(root, key, before[root][key], note, drawing, model)
        except RuntimeError as err:
            print(root.name, key, "failed", str(err)[:200], flush=True)
            return
        path.parent.mkdir(exist_ok=True)
        path.write_text(json.dumps({"reading": reading, "usage": usage}, indent=1))
        print(root.name, key, usage["seconds"], usage["input"], usage["output"], flush=True)

    with ThreadPoolExecutor(workers) as pool:
        list(pool.map(one, jobs))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pairs", type=Path, help="the audited list of [address, photo, drawing]")
    parser.add_argument("notes", type=Path, help="the reviewer's notes, one file a drawing")
    parser.add_argument("--workers", type=int, default=6)
    args = parser.parse_args()
    jobs = []
    for _, photo, drawing in json.loads(args.pairs.read_bytes()):
        note = args.notes / f"{Path(drawing).stem}.json"
        if note.exists() and any(d["weight"] > 1 for d in faults(json.loads(note.read_bytes()))):
            home = Path(photo).parent
            jobs.append((home.parent, home.name, json.loads(note.read_bytes()), Path(drawing)))
    print(len(jobs), "homes to correct", flush=True)
    run(jobs, workers=args.workers)
