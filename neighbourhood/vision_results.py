"""Compare sealed AI readings to the same municipal views and prior automatic drawings."""

import argparse
import json
import random
from collections import Counter, defaultdict
from pathlib import Path
from statistics import mean

import cv2 as cv
import numpy as np

from neighbourhood.avenue_review import digest, freeze
from neighbourhood.blind_audit import score
from neighbourhood.blind_benchmark import WORK as PRIOR
from neighbourhood.blind_benchmark import cameras, evaluate
from neighbourhood.blind_gallery import picture
from neighbourhood.blind_review import ROOT, load, save

WORK = ROOT / "runs/vision"
RUNS = {
    "a": PRIOR / "train-planes",
    "c": PRIOR / "test-planes",
    "u": WORK / "test-planes",
}


def pairs():
    rng = random.Random(872390)
    queue = []
    for label, base in RUNS.items():
        folder = WORK / label
        for r in load(folder / "input.json"):
            if r.get("parent"):
                continue
            name = r["id"] + "-" + r["reserved"]["id"] + ".jpg"
            views = [folder / "fit/angles" / name, base / "selected/angles" / name]
            left = rng.choice([True, False])
            if not left:
                views.reverse()
            info = {"group": label, "key": r["id"], "ai": "L" if left else "R"}
            queue.append((info, [ROOT / r["reserved"]["tall"], *views]))
    rng.shuffle(queue)
    for i, (info, paths) in enumerate(queue):
        yield f"{i:03d}", info, paths


def sheets(out):
    entries = list(pairs())
    out.mkdir(parents=True, exist_ok=True)
    freeze(out.parent / "mapping.json", {tag: data for tag, data, _ in entries})
    for i, (tag, _, paths) in enumerate(entries):
        if i % 5 == 0:
            panels = []
        panel = np.hstack(
            [
                cv.resize(
                    cv.imread(str(v))[60:510], (312, 292), interpolation=cv.INTER_AREA
                )
                for v in paths
            ]
        )
        cv.putText(panel, tag, (6, 26), cv.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 0), 5)
        cv.putText(
            panel, tag, (6, 26), cv.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2
        )
        panels.append(panel)
        if (i % 5 == 4 or i == len(entries) - 1) and not cv.imwrite(
            str(out / f"group{i//5}.jpg"), np.vstack(panels)
        ):
            raise OSError(out)


def verdicts(mapping, lines):
    votes = defaultdict(dict)
    seen = set()
    for line in lines:
        tag, side, reason = line.strip().split(maxsplit=2)
        if tag in seen or side not in {"L", "R", "T", "U"} or tag not in mapping:
            raise ValueError(line)
        seen.add(tag)
        row = mapping[tag]
        votes[row["group"]][row["key"]] = {
            "vote": {"T": "tie", "U": "unclear"}.get(
                side, "architect" if side == row["ai"] else "baseline"
            ),
            "why": reason,
            "aiSide": row["ai"],
        }
    if seen != mapping.keys():
        raise ValueError("Incomplete visual review")
    return votes


def study():
    lines = []
    for path in sorted((WORK / "review").glob("votes*.txt")):
        lines.extend(path.read_text().splitlines())
    votes = verdicts(load(WORK / "mapping.json"), lines)
    summary = {}
    for label, prior in RUNS.items():
        folder = WORK / label
        for name, checksum in load(folder / "seal.json").items():
            if digest(folder / name) != checksum:
                raise ValueError(name)
        rows = load(folder / "input.json")
        if cameras(rows, set()) != cameras(load(prior / "input.json"), set()):
            raise ValueError("Different cameras")
        primary = [r for r in rows if not r.get("parent")]
        ids = {r["id"] for r in primary}
        if votes[label].keys() != ids:
            raise ValueError("Missing address")
        previous = load(prior / "scores.json")
        if previous["frozen"] != digest(prior / "selected.json"):
            raise ValueError("Baseline selection changed")
        ai = load(folder / "fitted.json")
        draft = load(folder / "drawings.json")
        if any(ai[k]["reading"] != draft[k]["reading"] for k in ai):
            raise ValueError("Reading changed")
        old = load(prior / "selected.json")
        scores = {
            "prior": {k: v["selected"] for k, v in previous["rows"].items()},
            "unfitted": load(folder / "edges.json"),
            "selected": load(folder / "fit-edges.json"),
        }
        metrics = {
            "frontages": len(ids),
            "walls": len(rows),
            "preference": Counter(v["vote"] for v in votes[label].values()),
            "edges": {s: mean(values[k] for k in ids) for s, values in scores.items()},
            "wins": sum(scores["selected"][k] > scores["prior"][k] for k in ids),
        }
        notes = {}
        if label == "a":
            refs = {
                (x["name"], x["roof"]): x["plan"]
                for x in load(ROOT / "runs/chateau/provenance.json")["records"].values()
            }
        else:
            notes = (
                load(PRIOR / "audit.json")["observed"]
                if label == "c"
                else load(WORK / "papineau-audit.json")
            )
        for name, drawings in [("baseline", old), ("architect", ai)]:
            proposals = {k: drawings[k] for k in ids}
            metrics[name] = (
                evaluate(primary, refs, proposals)["summary"]
                if label == "a"
                else score(notes, proposals)[0]
            )
        summary[label] = metrics
        paths = {
            "prior": prior / "selected",
            "unfitted": folder / "model",
            "selected": folder / "fit",
        }
        if label == "a":
            paths["reviewed"] = PRIOR / "train/reviewed"
        receipts = {
            k: load(p / "angles/receipt.json")["images"] for k, p in paths.items()
        }
        group = []
        for row in primary:
            k = row["id"]
            reserved = row["reserved"]
            file = f"{k}-{reserved['id']}.jpg"
            renders = {
                variant: picture(path / "angles" / file, receipts[variant][file])
                for variant, path in paths.items()
            }
            group.append(
                {
                    "name": row["name"],
                    "photo": picture(ROOT / reserved["tall"]),
                    "renders": renders,
                    "note": notes.get(k, {}).get("note", ""),
                    "views": [picture(ROOT / v["tall"]) for v in row["views"]],
                    "empty": not ai[k]["plan"]["openings"],
                    "scale": ai[k]["scale"],
                    "uncertain": ai[k]["uncertainty"],
                    **votes[label][k],
                }
            )
        yield group
    save(WORK / "summary.json", summary)


def export(path):
    groups = list(study())
    template = Path(__file__).with_name("blind_gallery.html").read_text()
    path.write_text(
        template.replace(
            '"STUDY_DATA"',
            json.dumps(groups, ensure_ascii=False).replace("<", "\\u003c"),
        )
    )
    path.chmod(0o600)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--sheets", action="store_true")
    args = parser.parse_args()
    if args.sheets:
        sheets(args.output)
    else:
        export(args.output)
