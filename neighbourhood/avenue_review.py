"""Assemble private municipal comparison sheets in the given anonymous A/B order."""

import argparse
import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ASSEMBLIES = ROOT / "runs/assemblies"
SOURCES = ASSEMBLIES / "architect"
CALIBRATION = ASSEMBLIES / "visual/terrain/calibration/street.json"
VISITS = ROOT / "runs/coverage-plan/district/by-visit.json"
WORK = ROOT / "runs/chateau"


def read(path):
    return json.loads(path.read_bytes())


def references():
    cases = {}
    calibration = {s[:4]: r for s, r in read(CALIBRATION).items()}
    for k, row in read(Path(__file__).with_name("block_architect.json")).items():
        r = calibration[k]
        frame = "_".join(map(str, row.get("crop", [0, -20, 1120, 980])))
        ids = [r["ids"][i] for i in row["views"] if str(i) in r["shifts"]]
        second = r["audit"] if r["check"] else ids[1]
        cases[k] = {
            "reference": SOURCES / f"{k}-{ids[0]}-{frame}.jpg",
            "alternate": SOURCES / f"{k}-{second}-{frame}.jpg",
            "kind": "development",
        }

    # Check photos were used to judge the earlier study, so they are familiar.
    folder = SOURCES / "avenue"
    for k, row in read(Path(__file__).with_name("block_avenue.json")).items():
        cid = row["reserved"]
        ids, shifts, offset = read(folder / f"cal-{k}-{cid}.json")
        first, other = row["working"][:2]
        if str(ids.index(first)) not in shifts:
            raise ValueError(f"Unregistered reference at {k}")
        if offset is None:
            cid = other if str(ids.index(other)) in shifts else None
        cases[k] = {
            "reference": folder / f"crop-{k}-{first}.jpg",
            "alternate": folder / f"crop-{k}-{cid}.jpg" if cid else None,
            "kind": "earlier check" if offset is not None else "working only",
        }
    return dict(sorted(cases.items()))


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def pair(folder, k):
    return {letter: digest(folder / f"{k}-{letter}.png") for letter in "AB"}


def freeze(path, data):
    if path.exists():
        if read(path) != data:
            raise ValueError(f"Comparison inputs differ from {path}")
        return
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")


def reserve():
    return [
        r
        for r in read(VISITS)["views"]
        if r["address"].startswith("72") and r["address"].endswith(" rue Boyer")
    ]


def decisions(lines, cases):
    result = {}
    for line in lines:
        key, choice, reason = line.split(maxsplit=2)
        if key in result or choice not in ("A", "B", "tie", "hidden"):
            raise ValueError(line)
        result[key] = {"choice": choice, "reason": reason}
    if set(result) != set(cases):
        raise ValueError("Address list differs from the frozen comparison")
    return result


def sheets(dest, renders=None):
    cases = references()
    inventory = {}
    for k, case in cases.items():
        inventory[k] = {
            "source": case["kind"],
            "crops": {
                path.name: digest(path)
                for path in (case["reference"], case["alternate"])
                if path
            },
        }

    name = "comparison" if renders else "sources"
    dest.mkdir(mode=0o700, parents=True, exist_ok=True)
    freeze(dest / "sources.json", inventory)
    if renders:
        for k in cases:
            inventory[k].update(pair(renders, k))
        freeze(dest / "comparison.json", inventory)
    keys = list(cases)
    for i in range(0, len(keys), 4):
        inputs = []
        for k in keys[i : i + 4]:
            case = cases[k]
            inputs += ["-label", k, case["reference"]]
            inputs += [
                "-label",
                case["kind"] if case["alternate"] else "No second view",
                case["alternate"] or "null:",
            ]
            if renders:
                for letter in "AB":
                    inputs += ["-label", letter, renders / f"{k}-{letter}.png"]
        subprocess.run(
            [
                "magick",
                "montage",
                "-font",
                "AvantGarde-Demi",
                "-pointsize",
                "16",
                "-background",
                "#191919",
                "-fill",
                "white",
                *inputs,
                "-geometry",
                "365x355+3+3",
                "-tile",
                "4x" if renders else "2x",
                "-quality",
                "93",
                dest / f"{name}-{i // 4:02d}.jpg",
            ],
            check=True,
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--renders", type=Path)
    parser.add_argument("--dest", type=Path, default=WORK / "review")
    parser.add_argument(
        "--scores",
        type=Path,
        help="One civic number, A/B/tie/hidden and reason per line",
    )
    parser.add_argument(
        "--reserve",
        action="store_true",
        help="Freeze future Boyer sample from metadata",
    )
    args = parser.parse_args()
    if args.scores:
        data = read(args.dest / "comparison.json")
        scores = decisions(args.scores.read_text().splitlines(), data)
        freeze(args.dest / "decisions.json", scores)
    else:
        sheets(args.dest, args.renders)
    if args.reserve:
        freeze(args.dest / "reserved-boyer.json", reserve())
