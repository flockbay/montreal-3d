"""Count agreement with independently inspected Casgrain strips after the freeze."""

import json
import math
from collections import defaultdict

from neighbourhood.avenue_review import digest, read
from neighbourhood.blind_benchmark import (
    SOURCES,
    WORK,
    cameras,
    compare,
    verify_choices,
)
from neighbourhood.blind_inputs import DISTRICT

LOCKED = {
    "plans": "8126e0223173110fdc4ae1d7df9057d395ec1bc729e3425e9a3b37fb6d091ea9",
    "selected": "8ee3a32b71128868938471a9074045d799b02d0ae1b68cc584bec6af75e465b4",
}


def score(observed, drawings):
    if observed.keys() != drawings.keys():
        raise ValueError("Drawing and audit frontages differ")
    rows = {}
    for key, drawing in drawings.items():
        counts = compare(drawing["plan"], None)
        rows[key] = {role: value["reference"] for role, value in counts.items()}
    summary = {}
    for role in next(iter(rows.values())):
        deltas = [
            rows[k][role] - record[role]
            for k, record in observed.items()
            if record[role] is not None
        ]
        summary[role] = {
            "scored": len(deltas),
            "unscorable": len(rows) - len(deltas),
            "exact": deltas.count(0),
            "under": sum(d < 0 for d in deltas),
            "over": sum(d > 0 for d in deltas),
            "missing": sum(-d for d in deltas if d < 0),
            "extra": sum(d for d in deltas if d > 0),
        }
    return summary, rows


def segments(buildings, faces):
    """Sum mapped segment lengths. Recesses and returns can contribute to the sum."""
    lengths = defaultdict(list)
    for roof in buildings:
        for wall in roof["faces"]:
            lengths[roof["id"], wall["address"]].append(math.dist(wall["a"], wall["b"]))
    rows = {}
    for face in faces:
        widths = lengths[face["roof"], face["name"]]
        if not widths or not math.isclose(max(widths), face["width"]):
            raise ValueError(
                "The selected wall differs from the longest mapped segment"
            )
        rows[face["id"]] = {
            "name": face["name"],
            "roof": face["roof"],
            "segments": len(widths),
            "totalMetres": sum(widths),
            "droppedMetres": sum(widths) - face["width"],
        }
    return {
        "fronts": len(rows),
        "multiple": sum(r["segments"] > 1 for r in rows.values()),
        "totalMetres": sum(r["totalMetres"] for r in rows.values()),
        "droppedMetres": sum(r["droppedMetres"] for r in rows.values()),
        "rows": rows,
    }


def main():
    test = WORK / "test"
    faces = read(test / "input.json")
    if cameras(faces, set()) != read(SOURCES / "split.json")["links"]:
        raise ValueError("Different cameras from the sealed test")
    drawings = {}
    for name, expected in LOCKED.items():
        path = test / f"{name}.json"
        if digest(path) != expected:
            raise ValueError(f"Changed test file {name}")
        drawings[name] = read(path)
    verify_choices(drawings["plans"], drawings["selected"])
    observed = {}
    for offset in (0, 8, 16):
        batch = read(WORK / f"audit{offset}.json")
        if batch.keys() != {f["id"] for f in faces[offset : offset + 8]}:
            raise ValueError(f"Incomplete audit at {offset}")
        observed.update(batch)
    buildings = read(DISTRICT)["buildings"]
    spans = {
        "train": segments(buildings, read(WORK / "train/input.json")),
        "test": segments(buildings, faces),
    }
    result = {"sha256": LOCKED, "observed": observed, "segments": spans, "summary": {}}
    for name, group in drawings.items():
        result["summary"][name], result[name] = score(observed, group)
    (WORK / "audit.json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
    )
    print(json.dumps(result["summary"]))
    for street, stats in spans.items():
        print(street, {k: v for k, v in stats.items() if k != "rows"})


if __name__ == "__main__":
    main()
