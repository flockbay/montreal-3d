"""Private, offline comparison of reserved photographs and renderer receipts."""

import argparse
import json
from base64 import b64encode
from hashlib import sha256
from pathlib import Path

from neighbourhood.blind_benchmark import WORK
from neighbourhood.blind_review import ROOT, load


def picture(path, expected=None):
    data = path.read_bytes()
    if expected and sha256(data).hexdigest() != expected:
        raise ValueError(f"Image differs from render receipt {path}")
    return "data:image/jpeg;base64," + b64encode(data).decode()


def cohort(folder, planes=None, notes=None):
    def verified(run):
        scores = load(run / "scores.json")
        if scores["frozen"] != sha256((run / "selected.json").read_bytes()).hexdigest():
            raise ValueError(f"Selection differs from evaluation {run}")
        return scores["rows"]

    scores = verified(folder)
    selected = load(folder / "selected.json")
    variants = {k: folder / k for k in next(iter(scores.values()))}
    children = {}
    if planes:
        verified(planes)
        variants["planes"] = planes / "selected"
        for r in load(planes / "input.json"):
            if r.get("parent"):
                children.setdefault(r["parent"], []).append(r["width"])
    receipts = {
        k: load(p / "angles/receipt.json")["images"] for k, p in variants.items()
    }
    data = []
    for r in load(folder / "input.json"):
        key = r["id"]
        view = r["reserved"]
        filename = f"{key}-{view['id']}.jpg"
        renders = {
            k: picture(p / "angles" / filename, receipts[k][filename])
            for k, p in variants.items()
        }
        widths = [r["width"], *children.get(key, [])]
        data.append(
            {
                "name": r["name"],
                "photo": picture(ROOT / view["tall"]),
                "renders": renders,
                "views": [picture(ROOT / v["tall"]) for v in r["views"]],
                "score": scores[key],
                "empty": not selected[key]["plan"]["openings"],
                "changed": bool(selected[key]["choice"]),
                "note": (notes or {}).get(key, {}).get("note", ""),
                "widths": widths,
            }
        )
    return data


def export(out, planes):
    notes = {}
    for path in WORK.glob("audit[0-9]*.json"):
        notes.update(load(path))
    data = [
        cohort(
            WORK / name,
            WORK / (name + "-planes") if planes else None,
            notes if name == "test" else None,
        )
        for name in ("train", "test")
    ]
    template = Path(__file__).with_suffix(".html").read_text()
    out.write_text(
        template.replace(
            '"STUDY_DATA"', json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")
        )
    )
    out.chmod(0o600)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--planes", action="store_true")
    args = parser.parse_args()
    export(args.output, args.planes)
