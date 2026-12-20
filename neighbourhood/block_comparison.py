"""Package the private visual review with its photo and render evidence."""

import argparse
import base64
import json
import os
from pathlib import Path

import cv2 as cv

from neighbourhood.block_feedback import deck_warning
from neighbourhood.block_visual import OUT, ROOT, read


def summary(rows):
    tally = {
        "total": len(rows),
        "changed": sum(bool(r["edits"]) for r in rows),
        "better": 0,
        "worse": 0,
        "same": 0,
        "missing": 0,
    }
    for r in rows:
        pair = r["error"]
        if pair is None or None in pair:
            tally["missing"] += 1
        elif pair[0] == pair[1]:
            tally["same"] += 1
        elif pair[0] > pair[1]:
            tally["better"] += 1
        else:
            tally["worse"] += 1
    return tally


def image(path):
    im = cv.imread(str(path))
    if max(im.shape) > 540:
        scale = 540 / max(im.shape)
        im = cv.resize(im, None, fx=scale, fy=scale, interpolation=cv.INTER_AREA)
    return (
        "data:image/jpeg;base64,"
        + base64.b64encode(cv.imencode(".jpg", im, [1, 87])[1]).decode()
    )


def scorable(held):
    if None in held.get("overlap", [None]):
        return None
    return held.get("rgb")


def collect(folder):
    cases = read(folder / "inputs.json")
    judgments = (
        read(folder / "judgments.json") if (folder / "judgments.json").exists() else {}
    )
    rows = []
    for i, (c, r) in enumerate(zip(cases, read(folder / "report.json"), strict=True)):
        dst = folder / f"{i:03}"
        if r["name"] != c["house"]["name"]:
            raise ValueError("Mismatched review")
        review = read(dst / "review.json")
        row = {
            "name": r["name"],
            "error": scorable(r["held"]),
            "raw": r["held"].get("rgb"),
            "flags": r["flags"],
            "edits": list(dict.fromkeys(r["changed"])),
            "findings": {
                k: [review["photo"][k], review["render"][k]]
                for k in r["flags"]
                if k in review["photo"]
            },
            "attempts": len(r["steps"]),
            "overlap": r["held"].get("overlap"),
        }
        row["warning"] = deck_warning(c["house"], c["house"]["before"], review["photo"])
        row["vote"] = judgments.get(r["name"], {}).get("preference")
        for label, group, files in [
            ("fit", "dense", ("before0", "after")),
            ("audit", "audit", ("audit-before", "audit-after")),
        ]:
            views = c["views"][group]
            if views:
                row[label] = [
                    image(ROOT / views[0]["file"]),
                    *[image(dst / (s + ".jpg")) for s in files],
                    views[0]["id"],
                ]
        rows.append(row)
    return rows


def write(dest, street=None):
    rows = collect(OUT / "pilot")
    if street:
        rows.extend(collect(OUT / street))
    if len(rows) != len({r["name"] for r in rows}):
        raise ValueError("Duplicate address")
    template = Path(__file__).with_name("block_comparison.html").read_text()
    payload = json.dumps({"rows": rows, "street": street}, ensure_ascii=False).replace(
        "<", "\\u003c"
    )
    dest.write_text(template.replace("/*evidence*/", payload))
    print("Pilot", summary(rows[:10]))
    if street:
        print(street, summary([r for r in rows if r["name"].endswith(" " + street)]))


if __name__ == "__main__":
    os.umask(0o077)
    ap = argparse.ArgumentParser()
    ap.add_argument("dest", type=Path)
    ap.add_argument("--street")
    args = ap.parse_args()
    write(args.dest, args.street)
