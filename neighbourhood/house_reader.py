"""Ask a vision model for measured openings, balconies and stairs of one house at a time."""

import argparse
import base64
import json
import re
import subprocess
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2 as cv

HERE = Path(__file__).parent
MODEL = "claude-opus-5-6"
VIEWS = ("front", "left", "right", "other1", "other2", "merged")
WINDOWS = ("window", "two_pane_window", "three_pane_window", "large_window", "stairwell_glass", "shop_window")
DOORS = ("glass_door", "solid_door", "door_with_sidelight", "double_door", "sliding_door")
NUMBER = {"type": "number"}
MAYBE = {"type": ["number", "null"]}


def thing(**fields):
    return {
        "type": "object",
        "properties": fields,
        "required": list(fields),
        "additionalProperties": False,
    }


def many(item):
    return {"type": "array", "items": item}


def choice(*values):
    return {"type": "string", "enum": list(values)}


CORNERS = {"type": ["array", "null"], "items": MAYBE, "description": "[left x, right x]"}
SCHEMA = thing(
    edges=thing(left=MAYBE, right=MAYBE, roof=NUMBER, ground=NUMBER),
    openings=many(
        thing(
            id={"type": "string"},
            floor={"type": "integer"},
            kind=choice(*WINDOWS, *DOORS, "garage"),
            role=choice("window", "entrance", "balcony", "garage", "unsure"),
            box={"type": "array", "items": NUMBER, "description": "[left, top, right, bottom]"},
            seen=choice("clear", "partly", "inferred"),
        )
    ),
    balconies=many(
        thing(
            left=NUMBER,
            right=NUMBER,
            level=NUMBER,
            raised_patio={"type": "boolean", "description": "ground-floor platform without public steps"},
            front_corners=thing(front=CORNERS, left=CORNERS, right=CORNERS),
        )
    ),
    entrance_steps=many(
        thing(
            door={"type": "string"},
            risers={"type": "integer"},
            steps_x=MAYBE,
            landing_left=MAYBE,
            landing_right=MAYBE,
        )
    ),
    upper_stairs=many(
        thing(
            head_x=NUMBER,
            level=NUMBER,
            foot_x=NUMBER,
            shape=choice("straight", "curved", "turning"),
            foot_direction=choice("left", "right", "toward_street"),
        )
    ),
    finish=thing(
        wall={"type": "string"},
        lower_wall={"type": ["string", "null"]},
        lower_wall_top=MAYBE,
        foundation={"type": ["string", "null"]},
        foundation_top=MAYBE,
        trim={"type": "string"},
        railing={"type": "string"},
        door={"type": "string"},
        garage={"type": ["string", "null"]},
        stone_lintels={"type": "boolean"},
        roof_edge=choice("plain", "sloped_band", "bracketed_cornice"),
        roof_edge_color={"type": "string"},
        roof_edge_bottom=MAYBE,
        open_steps={"type": "boolean"},
        balcony_posts={"type": "boolean"},
    ),
    hidden={"type": "string"},
)


def picture(image):
    ok, data = cv.imencode(".jpg", image, [cv.IMWRITE_JPEG_QUALITY, 88])
    if not ok:
        raise OSError("Could not encode picture")
    return {
        "type": "image",
        "source": {
            "type": "base64",
            "media_type": "image/jpeg",
            "data": base64.b64encode(data).decode(),
        },
    }


def text(value):
    return {"type": "text", "text": value}


def photos(folder, names=VIEWS, factor=1):
    parts = []
    for name in names:
        path = folder / f"{name}.jpg"
        if path.exists():
            image = cv.imread(str(path))
            if factor != 1:
                image = cv.resize(image, None, fx=factor, fy=factor, interpolation=cv.INTER_AREA)
            h, w = image.shape[:2]
            parts += [text(f"`{name}` ({w} x {h} pixels):"), picture(image)]
    return parts


def resized(reading, factor):
    """Scale every pixel measurement of a reading. Counts and flags are untouched."""

    def number(v):
        return v if v is None else round(v * factor)

    r = json.loads(json.dumps(reading))
    r["edges"] = {k: number(v) for k, v in r["edges"].items()}
    for o in r["openings"]:
        o["box"] = [number(v) for v in o["box"]]
    for b in r["balconies"]:
        for k in ("left", "right", "level"):
            b[k] = number(b[k])
        b["front_corners"] = {
            k: v and [number(x) for x in v] for k, v in b["front_corners"].items()
        }
    for s in r["entrance_steps"]:
        for k in ("steps_x", "landing_left", "landing_right"):
            s[k] = number(s[k])
    for s in r["upper_stairs"]:
        for k in ("head_x", "level", "foot_x"):
            s[k] = number(s[k])
    for k in ("foundation_top", "lower_wall_top", "roof_edge_bottom"):
        r["finish"][k] = number(r["finish"][k])
    return r


class UsageLimit(Exception):
    """The plan has nothing left for now. Asking again only fails again."""


# Set by the first refused request, so that no other one is sent.
stopped = threading.Event()


def refused(lines, result):
    limits = [v["rate_limit_info"] for v in lines if v.get("type") == "rate_limit_event"]
    said = str(result.get("result") or "")
    return any(v.get("status") == "rejected" for v in limits) or bool(re.search(r"hit your .*limit|usage limit", said, re.I))


def share(lines):
    """How much of the week's plan is used, as the last answer tells it."""
    limits = [v["rate_limit_info"] for v in lines if v.get("type") == "rate_limit_event"]
    week = limits[-1].get("unifiedWindows", {}).get("seven_day", {}) if limits else {}
    return week.get("utilization")


def ask(system, content, schema, model=MODEL, effort="medium"):
    """One isolated request: no tools, no project files, no saved session."""
    message = {"type": "user", "message": {"role": "user", "content": content}}
    command = ["claude", "-p", "--model", model, "--effort", effort]
    command += ["--input-format", "stream-json", "--output-format", "stream-json", "--verbose"]
    command += ["--no-session-persistence", "--setting-sources", "", "--strict-mcp-config"]
    command += ["--tools", "", "--system-prompt", system, "--json-schema", json.dumps(schema)]
    start = time.monotonic()
    problem = ""
    for attempt in range(3):
        if stopped.is_set():
            raise UsageLimit("stopped")
        try:
            run = subprocess.run(
                command, input=json.dumps(message) + "\n", capture_output=True, text=True, timeout=600
            )
        except subprocess.TimeoutExpired:
            problem = "no answer in ten minutes"
            continue
        lines = [json.loads(v) for v in run.stdout.splitlines() if v.startswith("{")]
        result = next((v for v in lines if v.get("type") == "result"), {})
        if result.get("structured_output"):
            usage = result["usage"]
            return result["structured_output"], {
                "model": model,
                "seconds": round(time.monotonic() - start, 1),
                "input": sum(v for k, v in usage.items() if k.endswith("input_tokens")),
                "cached": usage.get("cache_read_input_tokens", 0),
                "output": usage["output_tokens"],
                "list_price": round(result["total_cost_usd"], 4),
                "week": share(lines),
            }
        problem = result.get("result") or run.stderr[-300:]
        if refused(lines, result):
            stopped.set()
            raise UsageLimit(problem)
        time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"No reading: {problem}")


def examples(folder):
    """Finished readings of other buildings, shown before the one to measure."""
    parts = []
    if not folder or not folder.exists():
        return parts
    for i, path in enumerate(sorted(folder.glob("*/answer.json")), 1):
        parts.append(text(f"# Worked example {i}: a different building"))
        parts += photos(path.parent, ("front", "left"), 0.6)
        answer = resized(json.loads(path.read_bytes()), 0.6)
        parts.append(text("Correct answer:\n" + json.dumps(answer, separators=(",", ":"))))
        note = path.with_name("note.txt")
        if note.exists():
            parts.append(text("Why: " + note.read_text().strip()))
    if parts:
        # Every home is asked about after the same examples, which are kept for an hour and cost a tenth from then on.
        parts[-1] = {**parts[-1], "cache_control": {"type": "ephemeral", "ttl": "1h"}}
    return parts


def read(folder, shown=(), views=VIEWS, model=MODEL):
    content = [
        *shown,
        text("# The building to measure"),
        *photos(folder, views),
        text("Measure this building. Return every field."),
    ]
    return ask((HERE / "house_reader.md").read_text(), content, SCHEMA, model)


def run(root, out, shown, views=VIEWS, model=MODEL, only=None, workers=8):
    folders = [p.parent for p in sorted(root.glob("*/house.json"))]
    folders = [f for f in folders if not only or f.name in only]
    (out).mkdir(parents=True, exist_ok=True)

    def one(folder):
        target = out / f"{folder.name}.json"
        if target.exists():
            return None
        reading, usage = read(folder, shown, views, model)
        target.write_text(json.dumps({"reading": reading, "usage": usage}, indent=1))
        return folder.name, len(reading["openings"]), usage["seconds"], usage["list_price"]

    with ThreadPoolExecutor(workers) as pool:
        for line in pool.map(one, folders):
            if line:
                print(*line, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("houses", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--examples", type=Path)
    parser.add_argument("--views", nargs="+", default=VIEWS)
    parser.add_argument("--model", default=MODEL)
    parser.add_argument("--only", nargs="*")
    parser.add_argument("--workers", type=int, default=8)
    args = parser.parse_args()
    run(args.houses, args.out, examples(args.examples), args.views, args.model, args.only, args.workers)
