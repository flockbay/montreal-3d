"""First readings of anonymous municipal elevations, with a separate render stage."""

import argparse
import hashlib
import re
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood.avenue_review import freeze
from neighbourhood.blind_review import (
    ROOT,
    compile_mesh,
    load,
    photo_score,
    render,
    save,
    working,
)


def anonymous(rows):
    return working(rows)


def prepare(source, out):
    from neighbourhood.vision_cameras import rank

    rows = load(source / "input.json")
    public = anonymous(rows)
    out.mkdir(parents=True, exist_ok=True)
    save(out / "input.json", rows)
    manifest = {}
    panels = []
    for i, (k, r) in enumerate(public.items()):
        vs = rank(r["views"])
        if sorted(v["id"] for v in vs) != sorted(v["id"] for v in r["views"]):
            raise ValueError("Missing view")
        label = f"{i:03d}"
        manifest[label] = {"key": k, "views": vs}
        slots = []
        for j, v in enumerate(vs):
            src = cv.imread(str(ROOT / v["tall"]))
            # Keep the photographed neighbours in context. White ticks delimit the target.
            img = src[74:494] if r["width"] >= 5 else src[20:500]
            size = 233 if j == 0 else 125
            thumb = (
                cv.resize(img, (size, 218), interpolation=cv.INTER_AREA)
                if not j
                else cv.resize(img, (size, 122), interpolation=cv.INTER_AREA)
            )
            thumb = cv.LUT(
                thumb,
                np.clip(255 * (np.arange(256) / 255) ** 0.72, 0, 255).astype("uint8"),
            )
            for x in [4, r["width"] + 4]:
                pos = round(size * x / (r["width"] + 8))
                for y in (0, len(thumb) - 10):
                    cv.line(thumb, (pos, y), (pos, y + 9), (0, 235, 255), 2)
            slots.append(thumb)
        panel = np.full((224, 930, 3), 32, np.uint8)
        panel[:218, :233] = slots[0]
        for j, img in enumerate(slots[1:]):
            panel[40:162, 238 + j * 128 : 363 + j * 128] = img
        cv.putText(
            panel,
            f"{label}   {r['width']:.1f}m",
            (245, 27),
            cv.FONT_HERSHEY_SIMPLEX,
            0.72,
            (210, 235, 245),
            2,
        )
        panels.append(panel)
    for i in range(0, len(panels), 6):
        if not cv.imwrite(str(out / f"sheet{i}.jpg"), np.vstack(panels[i : i + 6])):
            raise OSError(out)
    save(out / "sheets.json", manifest)


MATERIAL = {
    "b": "#814c38",
    "r": "#a45237",
    "y": "#c49c6b",
    "s": "#a79481",
    "c": "#d3c3a4",
    "g": "#7c7771",
    "x": "#553a34",
    "o": "#b8754c",
    "w": "#ddd7bf",
}
PARTS = {
    "w": ("sash", 99),
    "p": ("pair", 151),
    "t": ("triple", 214),
    "v": ("picture", 262),
    "d": ("glazed", 97),
    "l": ("light", 99),
    "k": ("dark", 99),
    "u": ("wood", 99),
    "a": ("side", 146),
    "m": ("double", 176),
    "g": ("garage", 254),
    "h": ("stair", 142),
}
DOORS = set("dlkuam")


def drawing(reading, width, height):
    spec, layout = reading.split()
    color, steps, flags = re.fullmatch(r"([a-z])([0-9?])([a-z]*)", spec).groups()
    floors = layout.split("/")
    n = len(floors)
    w = round(width * 100)
    count = 0 if steps == "?" else int(steps)
    lift = 17 * count
    rise = min(339, max(292, round((height * 100 - lift - 40) / n)))
    ceiling = (
        max((n - 1) * rise + lift + 280, min(n * rise + lift + 54, round(height * 100)))
        if layout != "-"
        else round(height * 100)
    )
    trim = "#342e2b" if "k" in flags else "#e2daca"
    iron = "#e0ddd3" if "w" in flags else "#302d2a"
    plan = {
        "wall": [200, 860 - ceiling, 200 + w, 860],
        "trim": trim,
        "iron": iron,
        "stone": "#c8bba6",
        "brick": MATERIAL[color],
        "openings": [],
        "decks": [],
        "posts": "p" in flags,
        "plainLintel": "l" not in flags,
        "lintel": "n" not in flags,
        "cornice": "c" in flags,
        "handrail": iron,
        "railFree": count < 2,
        "unrailedSteps": count <= 2,
    }

    def x(pct):
        if not 0 <= int(pct) <= 100:
            raise ValueError(reading)
        return 200 + round(w * int(pct) / 100)

    for j, row in enumerate(floors):
        text, *decks = row.split(":")
        items = re.findall(r"([a-z])(\d+)", text)
        if text != "-" and (not items or "".join(a + b for a, b in items) != text):
            raise ValueError(text)
        level = 860 - lift - j * rise
        centers = [x(v) for _, v in items]
        for i, (kind, _) in enumerate(items):
            name, span = PARTS[kind]
            pos = centers[i]
            left = (centers[i - 1] + pos) // 2 if i else 200
            right = (centers[i + 1] + pos) // 2 if i + 1 < len(items) else 200 + w
            half = min(span // 2, (right - left - 10) // 2)
            pos = max(left + half + 5, min(right - half - 5, pos))
            if half < 14:
                raise ValueError((width, reading, kind))
            bottom = 860 if kind == "g" else level if kind in DOORS else level - 65
            top = level - 215 if kind != "g" else 657
            shaft = next(
                (
                    o
                    for o in plan["openings"]
                    if o[0] == "stair"
                    and abs(o[1] + o[3] - 2 * pos) < 36
                    and 0 < o[2] - bottom < 160
                ),
                None,
            )
            if kind == "h" and shaft:
                shaft[2] = top - 25
                continue
            plan["openings"].append([name, pos - half, top, pos + half, bottom])
            if not j and kind in DOORS and count:
                a, b = max(left, pos - half - 27), min(right, pos + half + 27)
                plan["decks"].append([a, b, level, 1.05 if count >= 3 else 0.70, "low"])
                plan.setdefault("approaches", []).append(
                    [pos, min(114, 2 * min(pos - a, b - pos) - 6), count]
                )
        if not decks:
            continue
        for interval in decks[0].split(","):
            a, b = map(x, interval.split("-"))
            if b - a < 25 or not j:
                raise ValueError(reading)
            plan["decks"].append([a, b, level, 1.36, "plain"])
        if len(decks) > 1:
            if j != 1 or len(decks) != 2 or "flight" in plan:
                raise ValueError(reading)
            start, end = map(x, decks[1].split(">"))
            landing = next(
                d for d in plan["decks"] if d[2] == level and d[0] <= start <= d[1]
            )
            landing[-1] = "access"
            start = max(landing[0] + 45, min(landing[1] - 45, start))
            plan["access"] = [start - 45, start + 45]
            turn = round((start + end) / 2) if "s" not in flags else end
            plan["flight"] = [
                round((860 - level) / 18),
                90,
                [[start, level, 136], [turn, (level + 860) // 2, 278], [end, 860, 410]],
            ]
    return plan


def interpret(rows, manifest, lines):
    from neighbourhood.vision_geometry import assemble

    public = anonymous(rows)
    data = {}
    for line in lines:
        label, obs = line.split(" ", 1)
        if label not in manifest:
            raise ValueError(label)
        k = manifest[label]["key"]
        if k in data:
            raise ValueError("Repeated reading")
        info = public[k]
        evidence = [v["id"] for v in manifest[label]["views"]]
        if sorted(evidence) != sorted(v["id"] for v in info["views"]):
            raise ValueError("Wrong camera set")
        spec, _, note = obs.partition(" ?")
        data[k] = {
            "reading": spec,
            "uncertainty": note.strip(),
            "evidence": evidence,
            "plan": drawing(spec, info["width"], info["height"]),
        }
    plans = assemble(rows, {k: v["plan"] for k, v in data.items()})
    for k, v in data.items():
        v["plan"] = plans[k]
    return data


def build(folder):
    rows = load(folder / "input.json")
    text = (folder / "observations.txt").read_text().splitlines()
    data = interpret(rows, load(folder / "sheets.json"), text)
    meshes = [compile_mesh(r, data[r["id"]]["plan"]) for r in rows]
    freeze(folder / "drawings.json", data)
    freeze(
        folder / "seal.json",
        {
            p: hashlib.sha256((folder / p).read_bytes()).hexdigest()
            for p in ("drawings.json", "observations.txt", "sheets.json", "input.json")
        },
    )
    render(folder / "model", rows, meshes, held=True)
    scores = {
        r["id"]: (
            photo_score(folder / "model", r, r["reserved"])[0]
            if r["reserved"]
            else None
        )
        for r in rows
    }
    save(folder / "edges.json", scores)
    print(
        len(data),
        "walls",
        len([x for x in data.values() if not x["plan"]["openings"]]),
        "empty",
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--prepare", type=Path)
    args = parser.parse_args()
    if args.prepare:
        if (args.folder / "observations.txt").exists():
            raise FileExistsError("Readings already recorded")
        prepare(args.prepare, args.folder)
    else:
        build(args.folder)
