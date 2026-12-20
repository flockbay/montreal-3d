"""Local, image-only inspection of municipal photo and Three.js render pairs."""

import argparse
import base64
import hashlib
import itertools
import json
import os
import secrets
import socket
import subprocess
import tempfile
import time
import urllib.request
from contextlib import contextmanager
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import block_features as bf
from neighbourhood import block_railings as rails
from neighbourhood.block_assembly import OUT as ASSEMBLIES
from neighbourhood.block_assembly import ROOT, read, scene

OUT = ASSEMBLIES / "visual"
STREET = "avenue De Chateaubriand"
PILOT = [
    s + " " + STREET
    for s in ("7353–7357", "7391–7395", "7394–7396", "7403–7405", "7458–7460")
] + [
    s + " rue Saint-Denis"
    for s in ("7403–7409", "7411–7417", "7430–7434", "7466–7470", "7472–7476")
]
FIELDS = {
    "upperLeftWindows": ["0", "1", "2", "3+", "unclear"],
    "upperDoors": ["0", "1", "2", "3+", "unclear"],
    "doorHeight": ["equal", "unequal", "no pair", "unclear"],
    "stair": ["left", "right", "center", "absent", "unclear"],
    "awning": ["yes", "no", "unclear"],
    "doorColor": ["light", "dark", "other", "unclear"],
    "balcony": ["yes", "no", "unclear"],
}
PROMPT = """Inspect two images of the same facade. First is the street photo. Second is a 3D rendering. Read each independently. In each image, count upper doors on the first balcony above ground and count the full window openings to the LEFT of those doors on that floor, excluding glass panes inside a frame. Compare the top edges of adjacent door leaves. Identify the side of the exterior stair up to the balcony, any canopy or awning above its doors, door finish brightness and presence of a projecting balcony. Ignore vegetation, foreground wires and shadows. Use unclear if you cannot tell. Report the most obvious difference in one short sentence."""


def request(images):
    fields = {k: {"type": "string", "enum": v} for k, v in FIELDS.items()}
    level = {
        "type": "object",
        "properties": fields,
        "required": list(fields),
        "additionalProperties": False,
    }
    schema = {
        "type": "object",
        "properties": {
            "photo": level,
            "render": level,
            "difference": {"type": "string"},
        },
        "required": ["photo", "render", "difference"],
        "additionalProperties": False,
    }
    content = [
        {
            "type": "image_url",
            "image_url": {
                "url": "data:image/jpeg;base64," + base64.b64encode(b).decode()
            },
        }
        for b in images
    ]
    content.append({"type": "text", "text": PROMPT})
    return {
        "messages": [{"role": "user", "content": content}],
        "temperature": 0,
        "max_tokens": 300,
        "response_format": {
            "type": "json_schema",
            "json_schema": {"name": "inspection", "strict": True, "schema": schema},
        },
    }


def structured(body):
    from copy import deepcopy

    retry = deepcopy(body)
    schema = retry["response_format"]["json_schema"]["schema"]
    schema["required"].remove("difference")
    del schema["properties"]["difference"]
    retry["messages"][0]["content"][-1]["text"] = PROMPT.split(" Report the most")[0]
    return retry


def separate(groups):
    seen = set()
    for group in groups:
        if seen.intersection(group):
            raise ValueError("Camera shared between review and evaluation")
        seen.update(group)


def freeze(folder, street=None):
    scenes = json.loads(
        subprocess.check_output(
            ["node", "street/facade-review.mjs", "--list"], cwd=ROOT
        )
    )
    selected = {
        h["name"]: h
        for h in scenes
        if (
            h["name"].endswith(" " + street) and h["name"] not in PILOT
            if street
            else h["name"] in PILOT
        )
    }
    if not selected or (not street and set(selected) != set(PILOT)):
        raise ValueError("Missing buildings")
    groups = ("dense", "check", "audit")
    photos = {g: rails.photo_rows(g) for g in groups}
    separate([{r["id"] for r in photos[g]} for g in groups])
    walls = {g: scene(g) for g in groups}
    cases = []
    for n in sorted(selected) if street else PILOT:
        cameras = {}
        for g in groups:
            rows = sorted(
                [r for r in photos[g] if r["address"] == n], key=lambda r: -r["score"]
            )
            cameras[g] = [
                {
                    "id": r["id"],
                    "file": r["file"],
                    "mask": r["mask"],
                    "pose": walls[g][n]["cameras"][r["id"]],
                }
                for r in rows
                if walls[g][n]["cameras"][r["id"]][2] > 3
            ][: 2 if g == "dense" else 1]
        cases.append({"house": selected[n], "views": cameras})
    folder.mkdir(exist_ok=True, parents=True)
    manifest = folder / "inputs.json"
    raw = json.dumps(cases, ensure_ascii=False, allow_nan=False).encode()
    if manifest.exists() and manifest.read_bytes() != raw:
        raise ValueError("Input changed. Use a fresh experiment directory.")
    if not manifest.exists():
        manifest.write_bytes(raw)
    print(folder.name, len(cases), hashlib.sha256(raw).hexdigest(), flush=True)
    return cases


@contextmanager
def renderer():
    with subprocess.Popen(
        ["node", "street/facade-review.mjs"],
        cwd=ROOT,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        text=True,
    ) as proc:

        def render(house, model, views, color=None):
            payload = {
                "house": {
                    "width": house["width"],
                    "height": house["height"],
                    "color": color or house["color"],
                    "models": [None, {}, model],
                },
                "poses": [v["pose"] for v in views],
            }
            proc.stdin.write(json.dumps(payload) + "\n")
            proc.stdin.flush()
            return [base64.b64decode(b) for b in json.loads(proc.stdout.readline())]

        yield render


@contextmanager
def critic(folder):
    weights = ROOT / "runs/row/vision/models"
    with tempfile.TemporaryDirectory() as tmp, (folder / "vision.log").open("a") as log:
        key = secrets.token_hex(32)
        path = Path(tmp) / "key"
        path.write_text(key)
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        cmd = [
            "llama-server",
            "--host",
            "127.0.0.1",
            "--port",
            str(port),
            "--api-key-file",
            str(path),
            "-m",
            str(next(weights.glob("Qwen3VL-4B*.gguf"))),
            "--mmproj",
            str(next(weights.glob("mmproj-Qwen3VL*.gguf"))),
            "-np",
            "1",
            "-c",
            "6144",
            "--image-min-tokens",
            "512",
            "--image-max-tokens",
            "1024",
        ]
        base = f"http://127.0.0.1:{port}"
        headers = {"Content-Type": "application/json", "Authorization": "Bearer " + key}
        with subprocess.Popen(cmd, stdout=log, stderr=log) as server:
            try:
                for _ in range(100):
                    if server.poll() is not None:
                        raise RuntimeError("Local vision server stopped")
                    try:
                        with urllib.request.urlopen(
                            urllib.request.Request(base + "/health", headers=headers),
                            timeout=1,
                        ):
                            break
                    except OSError:
                        time.sleep(0.3)
                else:
                    raise TimeoutError("Local model failed to load")

                def infer(body):
                    req = urllib.request.Request(
                        base + "/v1/chat/completions",
                        json.dumps(body).encode(),
                        headers,
                    )
                    with urllib.request.urlopen(req, timeout=150) as response:
                        reply = json.load(response)["choices"][0]
                    if reply["finish_reason"] == "length":
                        raise ValueError("Incomplete assessment")
                    return json.loads(reply["message"]["content"])

                yield infer
            finally:
                server.terminate()


def inspect(folder, cases):
    with renderer() as render, critic(folder) as infer:
        for i, c in enumerate(cases):
            h = c["house"]
            dst = folder / f"{i:03}"
            dst.mkdir(exist_ok=True)
            views = c["views"]["dense"]
            if not views:
                continue
            frames = render(h, h["before"], views)
            body = request([(ROOT / views[0]["file"]).read_bytes(), frames[0]])
            digest = hashlib.sha256(json.dumps(body).encode()).hexdigest()
            path = dst / "review.json"
            if path.exists() and read(path)["digest"] == digest:
                continue
            for j, b in enumerate(frames):
                (dst / f"before{j}.jpg").write_bytes(b)
            try:
                answer = infer(body)
            except ValueError:
                answer = infer(structured(body))
                answer["difference"] = "Structured retry"

            rails.save(path, dict(digest=digest, **answer))
            print(i, h["name"], answer["difference"], flush=True)


def accept(gains, check, threshold):
    return (
        len(gains) >= 2
        and all(x is not None and x > 0 for x in gains)
        and np.mean(gains) > threshold
        and check is not None
        and check > 0
    )


def region(h, p, shrink=0.0):
    x = 0.5 - p["u"] / h["width"]
    y = 1 - p["y"] / h["height"]
    a = (0.5 - shrink) * p["w"] / h["width"]
    b = (0.5 - shrink) * p["h"] / h["height"]
    return np.s_[
        max(0, round((y - b) * 128)) : max(0, round((y + b) * 128)),
        max(0, round((x - a) * 128)) : max(0, round((x + a) * 128)),
    ]


def extra_windows(h, panels, views):
    flagged = []
    for i, p in enumerate(panels):
        if p["kind"] != "window":
            continue
        r = region(h, p, 0.2)
        votes = [(v["valid"][r] & (v["wall"][r] > 0.60)) for v in views]
        if len(votes) >= 2 and all(a.size and a.mean() > 0.62 for a in votes):
            flagged.append(i)
    return flagged


def unequal(panels):
    doors = sorted([p for p in panels if p["kind"] == "door"], key=lambda p: p["u"])
    return any(
        abs(a["y"] - a["h"] / 2 - b["y"] + b["h"] / 2) < 0.06
        and abs(a["h"] - b["h"]) > 0.12
        and b["u"] - a["u"] - (a["w"] + b["w"]) / 2 < 0.4
        for a, b in itertools.combinations(doors, 2)
    )


def load_views(cases):
    for group in ["dense", "check", "audit"]:
        rows = [v for case in cases for v in case["views"][group]]
        if not rows:
            continue
        bf.masks(ROOT / ("runs/blocks-" + group), rows)
        for v in rows:
            label = cv.resize(
                cv.imread(str(ROOT / v["mask"]), 0),
                (128, 128),
                interpolation=cv.INTER_NEAREST,
            )
            prob = np.load(v.pop("semantic")).astype("f") / 255
            v["valid"] = (label == 1) & (prob[:, :, 5] < 0.35) & (v["rgb"].max(2) > 12)
            v["wall"] = prob[:, :, 1]
            v["opening"] = prob[:, :, 2:4].sum(2)
            v["rgb"] = cv.resize(
                cv.imread(str(ROOT / v["file"])),
                (128, 128),
                interpolation=cv.INTER_AREA,
            )[:, :, ::-1]


def footprint(h, m):
    mask = np.zeros((128, 128), bool)
    for p in m["panels"]:
        if p["kind"] in ("window", "door"):
            mask[region(h, p)] = True
    return mask


def overlap(h, m, v):
    a = footprint(h, m)
    b = v["opening"] > 0.44
    ok = v["valid"]
    if (ok & b).sum() < 80:
        return None
    return float((a & b & ok).sum() / ((a | b) & ok).sum())


def rgb(raw):
    return cv.resize(
        cv.imdecode(np.frombuffer(raw, np.uint8), 1),
        (128, 128),
        interpolation=cv.INTER_AREA,
    )[:, :, ::-1]


def mask(h, m, v, feature):
    if feature == "wall":
        return v["valid"] & (v["wall"] > 0.8) & ~footprint(h, m)
    result = np.zeros((128, 128), bool)
    for p in m["panels"]:
        if p["kind"] == "door" and p["y"] > 3.5:
            result[region(h, p, 0.12)] = True
    return result & v["valid"]


def swatch(image, valid):
    return np.percentile(image[valid], 60, axis=0)


def residual(h, m, v, raw, feature):
    valid = mask(h, m, v, feature)
    if valid.sum() < (320 if feature == "wall" else 80):
        return None
    return swatch(v["rgb"], valid) - swatch(rgb(raw), valid)


def corrected(color, delta):
    base = np.array(list(bytes.fromhex(color[1:])))
    return "#" + bytes(np.clip(np.rint(base + delta), 18, 235).astype("uint8")).hex()


if __name__ == "__main__":
    os.umask(0o077)
    ap = argparse.ArgumentParser()
    ap.add_argument("--street")
    args = ap.parse_args()
    folder = OUT / (Path(args.street).name if args.street else "pilot")
    inspect(folder, freeze(folder, args.street))
