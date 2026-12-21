"""Record block proposals first, before loading any reference drawings."""

import json
from pathlib import Path

import cv2 as cv

from neighbourhood import block_architect, kit_drawing

ROOT = Path("runs/assemblies/architect")
SNAPSHOT = Path(__file__).with_name("kit_drawing_fits.json")


def proposals(folder, source):
    output = {}
    for k, row in source.items():
        if len(row["views"]) != 2 or len({v["id"] for v in row["views"]}) != 2:
            raise ValueError("Two independent working views required")
        pair = []
        for i, view in enumerate(row["views"]):
            path = folder / f"{k}-{i}.jpg"
            if not path.is_file():
                raise FileNotFoundError(path)
            pair.append(view | {"image": cv.imread(str(path))})
        plan = kit_drawing.draw(row["width"], pair, row["height"])
        if plan:
            block_architect.construct(plan, row["width"])
        output[k] = {
            "width": row["width"],
            "working": [v["id"] for v in pair],
            "plan": plan,
        }
    return output


def evaluate(rows, reference):
    """Compare a frozen prediction to the reviewed drawing, including abstentions."""
    from neighbourhood.kit_trial import match

    if set(rows) != set(reference):
        raise ValueError("Unexpected address selection")
    scores = {}
    for k, row in rows.items():
        reviewed = reference[k]
        if (
            row["working"] != reviewed["working"][:2]
            or row["width"] != reviewed["width"]
        ):
            raise ValueError("Mismatched camera pair or wall width")
        truth = reviewed["first"] | reviewed["changes"]
        scores[k] = match(truth["openings"], (row["plan"] or {}).get("openings", []))
    return scores


def compare():
    from neighbourhood import block_avenue

    rows = json.loads(SNAPSHOT.read_text())
    scores = evaluate(rows, block_avenue.frozen())
    totals = {
        name: {key: sum(row[name][key] for row in scores.values()) for key in counts}
        for name, counts in next(iter(scores.values())).items()
    }
    print(json.dumps(totals, indent=2))


def run():
    folder = ROOT / "avenue"
    source = json.loads((folder / "source.json").read_text())
    out = ROOT / "drawing" / "fits.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    output = proposals(folder, source)
    out.write_text(json.dumps(output, allow_nan=False, indent=2) + "\n")


if __name__ == "__main__":
    import argparse

    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument(
        "--compare",
        action="store_true",
        help="Score the frozen block against expert drawings",
    )
    if args.parse_args().compare:
        compare()
    else:
        run()
