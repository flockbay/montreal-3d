"""Build the public comparison file from municipal measurements only."""

import argparse
import json
import re
from collections import defaultdict
from pathlib import Path

from neighbourhood.block_targets import ROOT


def prepare(rows, targets, examples=None):
    by_address = {t["address"]: t for t in targets}
    seen = set()
    sources = {}
    observations = []
    groups = defaultdict(list)
    for row in rows:
        name = row["address"]
        target = by_address[name]
        if name in seen or not set(row["views"]).issubset(target["candidate_ids"]):
            raise ValueError("Ambiguous façade or unknown image")
        seen.add(name)
        color = row["color"]
        score = row["confidence"]
        trim = row.get("trimColor")
        if any(
            v is not None and not re.fullmatch("#[0-9a-fA-F]{6}", v)
            for v in (color, trim)
        ):
            raise ValueError("Expected a wall colour")
        if not 0 <= score <= 1:
            raise ValueError("Invalid confidence")
        if not score or not row["views"] or not (color or row["openings"]):
            continue
        boxes = []
        for o in row["openings"]:
            if o["kind"] not in ("window", "door", "balcony"):
                raise ValueError("Unknown opening")
            rect = {k: float(o[k]) for k in ("x", "y", "w", "h")}
            if not all(0 <= v <= 1 for v in rect.values()):
                raise ValueError("Invalid projection")
            boxes.append(
                {**rect, "kind": o["kind"], "support": int(o.get("support", 1))}
            )
        sources[name] = row["views"][0]
        observations.append(
            {
                "address": name,
                "openings": boxes,
                "color": color,
                "trimColor": trim,
                "confidence": score,
            }
        )
        if len(boxes) >= 3 and color:
            strength = (
                score
                + min(len(boxes), 8) * 0.025
                + len({b["kind"] for b in boxes}) * 0.06
            )
            groups[target["street"]].append((strength, name))
    if examples is None:
        best = [sorted(group, reverse=True) for group in groups.values()]
        examples = [group[i][1] for i in range(2) for group in best if len(group) > i]
    if not examples or set(examples) - sources.keys():
        raise ValueError("No observation for requested stop")
    return {"observations": observations, "sources": sources, "examples": examples}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--work", type=Path, default=ROOT / "runs/blocks")
    parser.add_argument("--examples", type=Path)
    args = parser.parse_args()
    examples = json.loads(args.examples.read_bytes()) if args.examples else None
    data = prepare(
        *[
            json.loads((args.work / name).read_bytes())
            for name in ("features.json", "targets.json")
        ],
        examples,
    )
    path = args.work / "trial.json"
    path.write_text(
        json.dumps(data, allow_nan=False, separators=(",", ":"), ensure_ascii=False)
        + "\n"
    )
    ids = sorted(
        {
            key
            for row in json.loads((args.work / "targets.json").read_bytes())
            for key in row["candidate_ids"]
        }
    )
    (args.work / "credits.txt").write_text(
        "\nFour-street façade study. Ville de Montréal (VdM) on Mapillary, CC BY-SA 4.0.\n"
        "Projected building colours and estimated opening layouts, adapted under CC BY-SA 4.0.\n"
        "https://creativecommons.org/licenses/by-sa/4.0/\n"
        + "".join(
            f"https://www.mapillary.com/app/?pKey={key}&focus=photo\n" for key in ids
        )
    )
    print(len(data["observations"]), path.stat().st_size, data["examples"])
