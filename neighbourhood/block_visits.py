"""Reserve another survey date on three streets outside the façade study."""

import json
from datetime import UTC, datetime

from neighbourhood.block_budget import allocate
from neighbourhood.block_targets import ROOT, targets

STREETS = ["rue Boyer", "rue Saint-Hubert", "avenue De Gaspé"]


def visits():
    rows = targets(streets=STREETS)
    inputs = ROOT / "runs/coverage-plan/district"
    photos = json.loads((inputs / "panoramas.json").read_bytes())
    candidates = {
        r["address"]: r["frontal_ids"]
        for r in json.loads((inputs / "candidates.json").read_bytes())
    }
    groups = [[], []]
    for row in rows:
        by_day = {}
        for key in candidates[row["address"]]:
            day = datetime.fromtimestamp(photos[key]["captured_ms"] / 1000, UTC).date()
            by_day.setdefault(day, []).append(key)
        if len(by_day) < 2:
            continue
        for group, day in zip(groups, (min(by_day), max(by_day)), strict=True):
            group.append({**row, "candidate_ids": sorted(by_day[day])})
    for group in groups:
        selected = set(allocate(group)[: round(len(group) * 80 / 193)])
        for row in group:
            row["candidate_ids"] = sorted(selected.intersection(row["candidate_ids"]))
    return groups


if __name__ == "__main__":
    for name, rows in zip(["older", "newer"], visits(), strict=True):
        work = ROOT / "runs" / ("blocks-" + name)
        work.mkdir(exist_ok=True)
        ids = sorted({k for row in rows for k in row["candidate_ids"]})
        (work / "targets.json").write_text(
            json.dumps(rows, ensure_ascii=False, indent=2) + "\n"
        )
        (work / "ids.txt").write_text("\n".join(ids) + "\n")
        print(name, len(rows), len(ids))
