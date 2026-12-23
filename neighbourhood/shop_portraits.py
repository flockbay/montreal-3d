"""Turn the readings of shop fronts into portraits the viewer can build.

A reading is in the rulers of its crop, which can sit a metre off. Here each front is laid on its own
piece of the wall: the measured opening of a drawn wall, or the stretch between its neighbours on a
wall that only the survey knows. Horizontal metres count from the left end of that piece, seen from
the street, and heights from the sidewalk.
"""

import argparse
import gzip
import json
import math
from collections import defaultdict
from pathlib import Path

from neighbourhood.shop_reading import faults
from neighbourhood.shops import along, distance

SURVEYED = "2025-06"  # month of the city's survey of shops
RECESS = 0.3
DEEPEST = 1.6
LEAST = 2.05  # metres of wall that make a front
BESIDE = 0.5  # metres past the ends of a front that its signs and cloth may reach
GLAZED = ("window", "door", "double_door")
LOCAL = "Local vacant"


def r2(v):
    return round(v, 2)


def tidy(reading):
    """The bays in order, without gaps or overlaps, their heights counted from the sidewalk."""
    ground = reading["ground"]
    left, right = reading["span"]
    bays = []
    for b in sorted(reading["bays"], key=lambda b: b["left"]):
        l, r = max(left, b["left"]), min(right, b["right"])
        if bays:
            l = max(l, bays[-1]["right"])
        if r - l < 0.06:
            continue
        bays.append({**b, "left": l, "right": r, "bottom": max(0, b["bottom"] - ground), "top": b["top"] - ground})
    filled, at = [], left
    for b in bays:
        gap = b["left"] - at
        if gap > 0.2:
            filled.append({"kind": "pier", "left": at, "right": b["left"], "bottom": 0, "top": b["top"]})
        elif gap > 0:
            b["left"] = at
        filled.append(b)
        at = b["right"]
    if right - at > 0.2:
        filled.append({"kind": "pier", "left": at, "right": right, "bottom": 0, "top": filled[-1]["top"]})
    else:
        filled[-1]["right"] = right
    return filled


def move(reading, bays, u, v):
    """Everything a portrait keeps of a reading, after the moves `u` and `v` of its coordinates."""

    def rect(s):
        return [r2(u(s["left"])), r2(u(s["right"])), r2(v(s["bottom"])), r2(v(s["top"]))]

    ground = reading["ground"]
    out = {"frame": [reading["frame"]["color"], *([1] if reading["frame"].get("thick") else [])], "bays": []}
    for b in bays:
        row = {"kind": b["kind"], "at": [r2(u(b["left"])), r2(u(b["right"])), r2(max(0, v(b["bottom"] + ground))), r2(v(b["top"] + ground))]}
        if b["kind"] != "pier":
            if (b.get("panes") or 1) > 1:
                row["panes"] = min(12, round(b["panes"]))
            if b.get("rail") and b["bottom"] + ground + 0.5 < b["rail"] < b["top"] + ground - 0.12:
                row["rail"] = r2(v(b["rail"]))
            if (b.get("recess") or 0) >= RECESS:
                row["back"] = r2(min(DEEPEST, b["recess"]))
            if b.get("cover", "none") != "none" and (b.get("share") or 0) > 0.05:
                row["cover"] = [b["cover"], r2(min(1, b["share"])), b.get("cover_color") or "#e8e6df"]
            for k in ("leaf", "base"):
                if b.get(k):
                    row[k] = b[k]
        out["bays"].append(row)
    if reading.get("cladding"):
        out["cladding"] = [reading["cladding"]["material"], reading["cladding"]["color"]]
    if reading.get("fascia"):
        f = reading["fascia"]
        if f["top"] - f["bottom"] > 0.08:
            out["fascia"] = [r2(v(f["bottom"])), r2(v(f["top"])), f["color"], f["material"]]
    signs = []
    for s in reading.get("signs") or []:
        row = {"type": s["type"], "at": rect(s), "ink": s["ink"], "font": s["font"], "text": " ".join(s["text"].split())}
        for k in ("board", "edge", "small"):
            if s.get(k):
                row[k] = s[k]
        signs.append(row)
    if signs:
        out["signs"] = signs
    a = reading.get("awning")
    if a and a["right"] - a["left"] > 0.5:
        out["awning"] = {"at": rect(a), "out": r2(min(2, max(0.3, a["out"]))), "shape": a["shape"], "color": a["color"]}
        if a.get("stripe"):
            out["awning"]["stripe"] = a["stripe"]
    if reading.get("lamps") and reading["lamps"]["count"] > 0:
        lamps = reading["lamps"]
        out["lamps"] = [lamps["kind"], min(8, round(lamps["count"])), lamps.get("color") or "#2a2a2a"]
        if lamps.get("height"):
            out["lamps"].append(r2(v(lamps["height"])))
    stands = [[o["kind"], r2(u(o["left"])), r2(u(o["right"])), o.get("color") or "#5a4a3a"] for o in reading.get("outside") or []]
    if stands:
        out["outside"] = stands
    return out


def renamed(reading, unit, date):
    """Which name counts, and the reading as that name leaves it.

    The newest evidence decides. A sign photographed before the survey belongs to a shop that has
    left: its front stays, and the shop of the survey signs it.
    """
    newer = date[:7] > SURVEYED
    if reading.get("vacant") and newer:
        return LOCAL, {**reading, "signs": [], "outside": []}
    if reading.get("vacant"):
        clear = [{**b, "cover": "none"} for b in reading["bays"]]
        return None, {**reading, "bays": clear, "signs": []}
    if reading.get("same") != "no" or not reading.get("name"):
        return None, reading
    if newer:
        return " ".join(reading["name"].split()), reading
    first = next((s for s in reading.get("signs") or [] if s["type"] in ("board", "box", "letters", "awning")), None)
    signs = [{**first, "text": unit["name"], "small": None}] if first else []
    return None, {**reading, "signs": signs, "outside": []}


def on_drawing(reading, unit):
    """A portrait in the opening that the drawing of the wall measured.

    Without `bays` the reading saw another width, and only its signs and colours are kept.
    """
    width = distance(unit["a"], unit["b"])
    bays = tidy(reading)
    glass = [b for b in bays if b["kind"] in GLAZED or b["kind"] == "shutter"]
    if not glass:
        return None
    left, right = glass[0]["left"], glass[-1]["right"]
    scale = width / (right - left)
    top = max(b["top"] for b in glass) + reading["ground"]

    def v(y):
        return y - top + unit["top"]

    if 0.75 < scale < 1.34:
        inside = [b for b in bays if b["left"] >= left - 1e-6 and b["right"] <= right + 1e-6]
        return move(reading, inside, lambda x: (x - left) * scale, v)
    if min(right, width) - max(left, 0) < 0.5 * width:
        return None
    return {**move(reading, bays, lambda x: x, v), "bays": []}


def spread(rows, length):
    """Final [left, right] of every read front on one wall, in the order they stand."""
    placed = []
    for r in sorted(rows, key=lambda r: sum(r["ends"])):
        l, right = r["ends"]
        slide = max(0, -l) if l > -1.5 else 0
        slide = slide or min(0, length - right) if right < length + 1.5 else slide
        l, right = max(0, l + slide), min(length, right + slide)
        if right - l < LEAST:
            continue
        if placed:
            before = placed[-1]
            over = before["at"][1] - l
            if over > 0.6 * min(right - l, before["at"][1] - before["at"][0]):
                # Two records of one front: the one whose name is on the sign stays.
                if r["reading"].get("same") == "yes" and before["reading"].get("same") != "yes":
                    placed.pop()
                else:
                    continue
            elif over > 0:
                middle = l + over / 2
                if middle - before["at"][0] < LEAST or right - middle < LEAST:
                    continue
                before["at"][1] = l = middle
        placed.append({**r, "slide": slide, "at": [l, right]})
    return placed


def on_wall(row):
    """A portrait on its own stretch of a wall that no drawing covers."""
    l, r = row["at"]
    first = row["start"] + row["slide"]
    reading = row["reading"]
    ground = reading["ground"]
    bays = []
    for b in tidy(reading):
        a, c = max(l, b["left"] + first), min(r, b["right"] + first)
        if c - a > 0.08:
            bays.append({**b, "left": a - first, "right": c - first})
    if not any(b["kind"] in GLAZED for b in bays):
        return None
    bays[0]["left"], bays[-1]["right"] = l - first, r - first
    return move(reading, bays, lambda x: x + first - l, lambda y: y - ground)


def held(portrait, width):
    """The portrait without the signs and cloth that hang on the wall next to its front."""
    signs = [s for s in portrait.get("signs", []) if -BESIDE < (s["at"][0] + s["at"][1]) / 2 < width + BESIDE]
    out = {k: v for k, v in portrait.items() if k not in ("signs", "awning")}
    if signs:
        out["signs"] = signs
    if portrait.get("awning"):
        l, r, b, t = portrait["awning"]["at"]
        l, r = max(l, -BESIDE), min(r, width + BESIDE)
        if r - l > 0.5:
            out["awning"] = {**portrait["awning"], "at": [r2(l), r2(r), b, t]}
    return out


def fitted(portrait, width):
    """The portrait with signs that reach past its own front closed up together to its width."""
    flat = [s["at"] for s in portrait.get("signs", []) if s["type"] in ("board", "box", "letters")]
    left, right = min([0, *(a[0] for a in flat)]), max([width, *(a[1] for a in flat)])
    if right - left < width + 0.02:
        return portrait
    scale = width / (right - left)

    def closed(s):
        l, r, b, t = s["at"]
        return {**s, "at": [r2((l - left) * scale), r2((r - left) * scale), b, t]} if s["at"] in flat else s

    return {**portrait, "signs": [closed(s) for s in portrait["signs"]]}


def left_over(span, taken):
    """The largest part of a survey's span that no read front occupies."""
    parts = [span]
    for a, b in taken:
        parts = [q for l, r in parts for q in ((l, min(r, a)), (max(l, b), r)) if q[1] - q[0] > 0.05]
    return max(parts, key=lambda p: p[1] - p[0], default=(span[0], span[0]))


def compile_portraits(units, readings, shots, stores):
    """Portraits by drawn front and by surveyed shop, and the stores with their new names and places."""
    dates = {k: {letter: s["date"] for letter, s in zip("AB", v)} for k, v in shots.items()}
    drawn, plain = {}, {}
    stores = [dict(s) for s in stores]
    by_key = {s["key"]: s for s in stores}
    walls = defaultdict(list)
    for u in units:
        r = readings.get(u["slug"])
        if not r or r["seen"] == "no" or faults(r):
            continue
        date = dates[u["slug"]].get(r["photo"]) or dates[u["slug"]]["A"]
        name, r = renamed(r, u, date)
        if u["drawn"]:
            p = on_drawing(r, u)
            if p:
                drawn[u["id"]] = {"seen": date[:7], **({"name": name} if name else {}), **held(p, distance(u["a"], u["b"]))}
            continue
        s = by_key[u["id"]]
        start = distance(s["b"], s["faceB"])
        walls[tuple(s["faceA"] + s["faceB"])].append(
            {"store": s, "reading": r, "date": date, "name": name, "start": start, "ends": [start + v for v in r["span"]]}
        )
    for face, rows in walls.items():
        a, b = face[:2], face[2:]
        length = distance(a, b)
        placed = [r for r in spread(rows, length) if (p := on_wall(r)) and r.update(portrait=p) is None]
        for r in placed:
            s, (l, right) = r["store"], r["at"]
            s["a"], s["b"] = along(b, a, right), along(b, a, l)
            plain[s["key"]] = {"seen": r["date"][:7], **fitted(held(r["portrait"], right - l), right - l)}
            if r["name"]:
                s["surveyName"], s["name"] = s["name"], r["name"]
            s["photoDate"] = r["date"][:7]
        taken = [r["at"] for r in placed]
        for s in stores:
            if (*s["faceA"], *s["faceB"]) == face and s["key"] not in plain:
                l, right = left_over((distance(s["b"], b), distance(s["a"], b)), taken)
                s["a"], s["b"] = along(b, a, right), along(b, a, l)
    return drawn, plain, stores


def packed(value):
    text = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    return gzip.compress(text.encode(), 9, mtime=0)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=Path, help="folder with units.json, shots.json and answers/")
    parser.add_argument("stores", type=Path, help="matches.json of neighbourhood.shops")
    parser.add_argument("street", type=Path)
    args = parser.parse_args()
    read = {r["slug"]: r for p in sorted((args.run / "answers").glob("b*.json")) for r in json.loads(p.read_bytes())}
    units, shots = (json.loads((args.run / n).read_bytes()) for n in ("units.json", "shots.json"))
    drawn, plain, stores = compile_portraits(units, read, shots, json.loads(args.stores.read_bytes())["stores"])
    # `homes.mjs` deals the portraits out over the squares that a visitor loads one by one.
    (args.street / "shop-portraits.bin").write_bytes(packed({"drawn": drawn, "plain": plain}))
    (args.street / "public/district/shops.bin").write_bytes(packed(stores))
    print(len(drawn), "portraits on drawn walls,", len(plain), "on others")
    print(len(read), "read,", sum(r["seen"] == "no" for r in read.values()), "not seen,", sum("surveyName" in s for s in stores), "renamed")
