"""Check the readings of shop fronts before anything is drawn from them."""

import json
import re
import sys
from pathlib import Path

ONE_OF = {
    "photo": ("A", "B"),
    "seen": ("clear", "partly", "no"),
    "same": ("yes", "no", "unsure"),
}
MATERIALS = ("brick", "stone", "tile", "metal", "wood", "stucco", "panel")
BAYS = ("window", "door", "double_door", "flat_door", "pier", "shutter")
COVERS = ("none", "film", "posters", "curtain", "blinds", "paper")
SIGNS = ("board", "box", "letters", "window", "blade", "awning")
FONTS = ("sans", "light", "condensed", "heavy", "slab", "serif", "script", "hand")
SHAPES = ("sloped", "box", "dome", "folded")
LAMPS = ("gooseneck", "spot", "lantern", "strip")
OUTSIDE = ("tables", "parasol", "bench", "planter", "stall", "board", "platform", "fence")
CLAIMS = re.compile(r"\d{3}[\s.-]\d{4}|\$|\d\s*%|\b\d{1,2}\s*[hH]\s*\d{0,2}\b")


def number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def color(v):
    return isinstance(v, str) and bool(re.fullmatch(r"#[0-9a-fA-F]{6}", v))


def faults(r):
    """What is wrong with one reading, in words that its reader can act on."""
    found = []

    def need(ok, what):
        if not ok:
            found.append(what)

    for key, values in ONE_OF.items():
        if key == "same" and r.get("seen") == "no":
            continue
        need(r.get(key) in values, f"{key} must be one of {values}")
    if r.get("seen") == "no":
        return found
    need(number(r.get("ground")), "ground must be a number")
    span = r.get("span")
    if not (isinstance(span, list) and len(span) == 2 and all(map(number, span)) and 1.2 < span[1] - span[0] < 40):
        return [*found, "span must be [left, right] in metres"]
    frame = r.get("frame")
    need(isinstance(frame, dict) and color(frame.get("color")), "frame needs a color")
    for key in ("cladding", "fascia"):
        v = r.get(key)
        need(v is None or (color(v.get("color")) and v.get("material") in MATERIALS), f"{key} needs color and material")
    if r.get("fascia"):
        need(number(r["fascia"].get("bottom")) and number(r["fascia"].get("top")), "fascia needs bottom and top")
    bays = r.get("bays") or []
    need(any(b.get("kind") != "pier" for b in bays), "bays need at least one opening")
    last = None
    for i, b in enumerate(bays):
        at = f"bay {i}"
        need(b.get("kind") in BAYS, f"{at}: kind must be one of {BAYS}")
        if not all(number(b.get(k)) for k in ("left", "right", "bottom", "top")):
            found.append(f"{at}: left, right, bottom and top must be numbers")
            continue
        need(b["right"] > b["left"] and b["top"] > b["bottom"], f"{at}: right > left and top > bottom")
        need(last is None or b["left"] >= last - 0.12, f"{at} overlaps the one before")
        last = b["right"]
        if b.get("kind") != "pier":
            need(b.get("cover", "none") in COVERS, f"{at}: cover must be one of {COVERS}")
        for k in ("leaf", "base", "cover_color"):
            need(b.get(k) is None or color(b[k]), f"{at}: {k} must be #rrggbb or null")
    for i, s in enumerate(r.get("signs") or []):
        at = f"sign {i}"
        need(s.get("type") in SIGNS, f"{at}: type must be one of {SIGNS}")
        need(s.get("font") in FONTS, f"{at}: font must be one of {FONTS}")
        need(color(s.get("ink")), f"{at}: ink must be #rrggbb")
        need(s.get("board") is None or color(s["board"]), f"{at}: board must be #rrggbb or null")
        ok = all(number(s.get(k)) for k in ("left", "right", "bottom", "top"))
        need(ok and s["right"] > s["left"] and s["top"] > s["bottom"], f"{at}: needs left < right and bottom < top")
        need(isinstance(s.get("text"), str) and s["text"].strip(), f"{at}: text is empty, leave the sign out or read it")
        need(not CLAIMS.search(" ".join([s.get("text") or "", s.get("small") or ""])), f"{at}: no phone number, price or hours")
    a = r.get("awning")
    if a:
        need(a.get("shape") in SHAPES and color(a.get("color")), f"awning needs a color and a shape of {SHAPES}")
        need(all(number(a.get(k)) for k in ("left", "right", "bottom", "top", "out")), "awning needs left, right, bottom, top, out")
    lamps = r.get("lamps")
    need(not lamps or (lamps.get("kind") in LAMPS and number(lamps.get("count"))), f"lamps need count and a kind of {LAMPS}")
    for o in r.get("outside") or []:
        need(o.get("kind") in OUTSIDE and number(o.get("left")) and number(o.get("right")), f"outside: kind of {OUTSIDE}, left, right")
    return found


if __name__ == "__main__":
    batch, answers = (json.loads(Path(p).read_bytes()) for p in sys.argv[1:3])
    known = {r.get("slug"): r for r in answers}
    wrong = {u["slug"]: ["missing"] for u in batch if u["slug"] not in known}
    wrong |= {k: f for k, r in known.items() if (f := faults(r))}
    for k, f in wrong.items():
        print(k, *f, sep="\n  ")
    print(len(known) - len([k for k in wrong if k in known]), "of", len(batch), "correct")
