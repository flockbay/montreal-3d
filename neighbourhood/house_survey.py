"""Ask a vision model which visible parts of sampled buildings the kit cannot draw, and rank them."""

import argparse
import json
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2 as cv

from neighbourhood.house_reader import ask, choice, many, picture, text, thing

PARTS = {
    "mansard_dormer": "steep roof storey, with or without dormer windows",
    "dormer": "window with its own small roof standing on a sloping roof",
    "arched_opening": "window or door with a round or pointed top",
    "arcade": "row of arches or columns with a walkway behind",
    "enclosed_vestibule": "closed porch of glass, wood or masonry standing in front of the door",
    "enclosed_balcony": "balcony closed in with glass or panels",
    "stair_in_passage": "stair that climbs inside the building behind an opening in the front",
    "two_outside_stairs": "more than one outside stair to upper floors",
    "stair_two_levels": "outside stair that continues to a third floor",
    "fire_escape": "metal emergency stair or ladder on a wall",
    "porte_cochere": "opening for cars or people through the building to the back",
    "setback_storey": "top floor set back from the front",
    "curtain_wall": "large wall of glass and metal frames",
    "corner_entrance": "door on a slanted or rounded corner",
    "rounded_wall": "curved wall",
    "column": "free-standing or half-round column",
    "pilaster": "flat vertical brick or stone pier running up the wall",
    "vertical_fins": "row of thin vertical fins or louvres",
    "awning_windows": "industrial or school window grid with many small panes",
    "large_lettering": "sign with letters, blade sign or painted wall",
    "roof_equipment": "large equipment or stair tower on the roof",
    "ramp": "wheelchair ramp",
    "tower": "church tower, steeple or clock tower",
    "rose_window": "round window",
    "wide_steps": "monumental steps across a large entrance",
    "mural": "large painting on a wall",
    "loading_door": "large industrial or loading door",
    "shutters": "window shutters",
    "wall_ac": "air conditioners in the wall or windows",
    "other": "anything else",
}
SCHEMA = thing(
    visible=choice("good", "partial", "poor"),
    building={"type": "string", "description": "short phrase, e.g. three-storey 1920s triplex"},
    missing=many(
        thing(
            id=choice(*PARTS),
            name={"type": "string"},
            count={"type": "integer"},
            effect=choice("major", "medium", "minor"),
            shape={"type": "string"},
        )
    ),
    side_wall={
        "anyOf": [
            thing(
                openings={"type": "integer"},
                same_material_as_front={"type": "boolean"},
                corner=choice("square", "cut", "rounded"),
                has={"type": "string", "description": "doors, balconies, stairs, shop windows or blank wall"},
            ),
            {"type": "null"},
        ]
    },
    wall_texture=choice(
        "rough_brick", "smooth_brick", "long_brick", "painted_brick", "cut_stone", "rough_stone", "stucco", "siding", "other"
    ),
)


def survey(sheets, key, model):
    content = []
    for path in sorted(sheets.glob(f"{key}-*.jpg"), key=lambda p: ("side" in p.name, p.name)):
        content += [text(f"`{path.stem.partition('-')[2][:-1]}`:"), picture(cv.imread(str(path)))]
    if not content:
        return None
    listed = "\n".join(f"- `{k}`: {v}" for k, v in PARTS.items())
    system = Path(__file__).with_suffix(".md").read_text().replace("{ids}", listed)
    answer, usage = ask(system, [*content, text("Which parts can the kit not draw?")], SCHEMA, model)
    return {"answer": answer, "usage": usage}


def ranked(answers):
    """Buildings per missing part, most noticeable first. Poorly visible buildings are not counted."""
    seen = {k: a for k, a in answers.items() if a["visible"] != "poor"}
    parts = defaultdict(lambda: Counter())
    where = defaultdict(list)
    for key, a in seen.items():
        for name in {m["id"] for m in a["missing"]}:
            worst = min((m["effect"] for m in a["missing"] if m["id"] == name), key=("major", "medium", "minor").index)
            parts[name][worst] += 1
            where[name].append(key)
    order = sorted(parts, key=lambda k: (-3 * parts[k]["major"] - parts[k]["medium"], k))
    return len(seen), [(k, dict(parts[k]), sorted(where[k])) for k in order]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sheets", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--model", default="claude-sonnet-5-6")
    parser.add_argument("--workers", type=int, default=10)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)

    def one(key):
        target = args.out / f"{key}.json"
        if not target.exists() and (found := survey(args.sheets, key, args.model)):
            target.write_text(json.dumps(found, indent=1, ensure_ascii=False))

    with ThreadPoolExecutor(args.workers) as pool:
        list(pool.map(one, sorted({p.name.partition("-")[0] for p in args.sheets.glob("*.jpg")})))
    answers = {p.stem: json.loads(p.read_bytes())["answer"] for p in sorted(args.out.glob("q*.json"))}
    count, rows = ranked(answers)
    print(count, "of", len(answers), "buildings visible")
    for name, effect, keys in rows:
        print(f"{name:20} {len(keys):3} {effect} {' '.join(keys[:9])}")
