"""Show a reviewer the photo of a home beside two drawings of it, and keep the closer one.

Each pair is judged twice with the drawings in opposite order, since one verdict alone changes from run to run.
"""

import argparse
import json
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2 as cv

from neighbourhood.house_reader import MODEL, ask, choice, picture, text, thing

DRAWING = thing(sound={"type": "boolean"}, worst={"type": "string"})
SCHEMA = thing(a=DRAWING, b=DRAWING, closer=choice("a", "b", "same"), why={"type": "string"})
PROMPT = """You choose between two 3D drawings, A and B, of the home in a city photo.

The photo is straightened onto the wall. The drawings are seen from the sidewalk, so their angle differs, and the
neighbours show at their sides. Compare only the home itself: its roof line, the number and place of its doors and
windows, balconies, stairs, wall materials and trim. Ignore trees, plants, cars, weather, light, curtains and a
slight shift in the shade of the brick.

For each drawing, `sound` is true when the owner would say "yes, that is my home": the right number of floors, the
doors, windows and balconies where they are, stairs on the right side, the right materials, and nothing broken such
as a hole, a floating part, a blank stretch of wall that is not there or a door that leads nowhere. Small faults in
trim, panes, railings or steps are fine. What the photo hides cannot be wrong. `worst` names its most visible fault
in a few words.

`closer` is the drawing that looks more like the home as a whole, or `same` when you cannot tell.
"""


def judge(photo, first, second, model=MODEL):
    """Two verdicts as [(sound first, sound second, closer, worst first, worst second)]."""
    found = []
    for a, b, names in ((first, second, ("first", "second")), (second, first, ("second", "first"))):
        content = []
        for name, path in (("The photo", photo), ("Drawing A", a), ("Drawing B", b)):
            content += [text(name), picture(cv.imread(str(path)))]
        answer = ask(PROMPT, [*content, text("Judge both. Return every field.")], SCHEMA, model)[0]
        named = dict(zip(("a", "b"), names, strict=True))
        found.append({
            **{named[k]: answer[k] for k in named}, "closer": named.get(answer["closer"], "same"), "why": answer["why"],
        })
    return found


def settle(verdicts):
    """The drawing to keep, the first one when the two are even, and whether both verdicts find it sound."""
    votes = Counter(v["closer"] for v in verdicts)
    kept = "second" if votes["second"] > votes["first"] else "first"
    if votes["second"] == votes["first"]:
        sound = {k: sum(v[k]["sound"] for v in verdicts) for k in ("first", "second")}
        kept = "second" if sound["second"] > sound["first"] else "first"
    return kept, all(v[kept]["sound"] for v in verdicts)


def run(jobs, out, workers=16):
    """Judge homes given as (address, photo, first drawing, second drawing), one saved answer each."""
    out.mkdir(parents=True, exist_ok=True)

    def one(job):
        name, photo, first, second = job
        path = out / f"{Path(second).stem}.json"
        if not path.exists():
            try:
                verdicts = judge(photo, first, second)
            except RuntimeError as err:
                print(name, "failed", str(err)[:200], flush=True)
                return None
            kept, sound = settle(verdicts)
            path.write_text(json.dumps({"name": name, "kept": kept, "sound": sound, "verdicts": verdicts}, indent=1, ensure_ascii=False))
        return json.loads(path.read_bytes())

    with ThreadPoolExecutor(workers) as pool:
        found = [n for n in pool.map(one, jobs) if n]
    print(len(found), "judged", Counter((n["kept"], "sound" if n["sound"] else "not sound") for n in found))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pairs", type=Path, help="JSON list of [address, photo, second drawing]")
    parser.add_argument("before", type=Path, help="folder of the first drawings, under the same file names")
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    rows = json.loads(args.pairs.read_bytes())
    run([(n, p, args.before / Path(d).name, d) for n, p, d in rows if Path(d).exists() and (args.before / Path(d).name).exists()], args.out)
