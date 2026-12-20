"""Plan a date-separated Villeray audit from metadata without downloading images."""

import json
import math
from datetime import UTC, datetime

from neighbourhood.block_budget import allocate
from neighbourhood.block_targets import ROOT, weighted_views
from neighbourhood.coverage_district import PILOT
from neighbourhood.coverage_selection import choose

work = ROOT / "runs/coverage-plan/district"


def plan(*, separate=False):
    photos = json.loads((work / "panoramas.json").read_bytes())
    rows = json.loads((work / "candidates.json").read_bytes())
    dates = {
        k: datetime.fromtimestamp(r["captured_ms"] / 1000, UTC).date()
        for k, r in photos.items()
    }
    sequences = {k: r["sequence"] for k, r in photos.items()}
    roofs = {
        r["id"]: r
        for r in json.loads((ROOT / "runs/district/public/district.json").read_bytes())[
            "buildings"
        ]
    }
    protected = set()
    seen = set()
    fitted = set(json.loads((ROOT / PILOT).read_bytes())["panoramas"])
    for group in ["dense", "older", "check", "audit", "newer"]:
        base = ROOT / "runs" / ("blocks-" + group)
        seen.update(
            r["address"] for r in json.loads((base / "targets.json").read_bytes())
        )
        keys = (base / "ids.txt").read_text().split()
        (fitted if group in ("dense", "older") else protected).update(keys)

    eligible = []
    unknown = 0
    for row in rows:
        if row["address"] in seen or not row["candidate_ids"]:
            continue
        keys = (
            set(row["frontal_ids"]) - protected or set(row["candidate_ids"]) - protected
        )
        if not keys:
            unknown += 1
            continue
        faces = roofs[row["roof"]]["faces"]
        face = max(
            (f for f in faces if f["address"] == row["address"]),
            key=lambda f: math.dist(f["a"], f["b"]),
        )
        eligible.append(
            {**row, "a": face["a"], "b": face["b"], "candidate_ids": sorted(keys)}
        )
    if separate:
        # Keep one date per wall, choosing the strongest two available angles.
        weights = weighted_views(
            eligible, [r["candidate_ids"] for r in eligible], photos
        )
        for i, row in enumerate(eligible):
            by_day = {}
            for key in row["candidate_ids"]:
                by_day.setdefault(dates[key], []).append(key)

            def strength(keys, index=i):
                return sum(sorted((weights[k][index] for k in keys), reverse=True)[:2])

            row["candidate_ids"] = max(by_day.values(), key=strength)
    order = allocate(eligible, limit=round(len(eligible) * 80 / 193))
    fit = set(order)
    checks = []
    views = []
    covered = 0
    for row in eligible:
        used = fit.intersection(row["candidate_ids"])
        if not used:
            continue
        covered += 1
        days = {dates[k] for k in used}
        visits = {sequences[k] for k in used}
        candidates = {
            k
            for k in row["frontal_ids"]
            if k not in fit
            and k not in fitted
            and k not in protected
            and dates[k] not in days
            and sequences[k] not in visits
        }
        views.append(
            {
                "address": row["address"],
                "roof": row["roof"],
                "fit": sorted(used),
                "check": candidates,
            }
        )
        if candidates:
            checks.append(candidates)
    check = choose(checks, set())
    selected = set(check)
    for view in views:
        view["check"] = sorted(selected.intersection(view["check"]))
    return {
        "views": views,
        "total": len(rows),
        "no_view": sum(not r["candidate_ids"] for r in rows),
        "studied": len(seen),
        "reserved_only": unknown,
        "eligible": len(eligible),
        "covered": covered,
        "independent": len(checks),
        "reuse": len(fit & fitted),
        "fit": order,
        "check": check,
    }


if __name__ == "__main__":
    for key, separate in [("ranked", False), ("by-visit", True)]:
        result = plan(separate=separate)
        (work / f"{key}.json").write_text(
            json.dumps(result, indent=2, ensure_ascii=False) + "\n"
        )
        print(key, {k: len(v) if isinstance(v, list) else v for k, v in result.items()})
