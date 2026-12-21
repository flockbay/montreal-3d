"""Count a set of house readings against independent photo counts or reviewed drawings."""

import argparse
import json
from collections import Counter, defaultdict
from pathlib import Path

from neighbourhood import house_drawing
from neighbourhood.blind_benchmark import compare
from neighbourhood.blind_inputs import ROOT

ROLES = ("door", "window", "balcony", "flight", "garage")


def above_basement(plan):
    """Leave out small foundation windows, which the independent photo counts ignored."""
    bottom = plan["wall"][3]

    def foundation(o):
        return o[0] in ("sash", "pair", "triple", "picture") and o[4] - o[2] < 100 and bottom - o[2] < 190

    return {**plan, "openings": [o for o in plan["openings"] if not foundation(o)]}


def counted(plans, patios=False):
    """Features of a whole house, summed over its walls. Ground-floor patios are optional."""
    total = Counter()
    for plan in map(above_basement, plans):
        for role, v in compare(plan if patios else house_drawing.upper_balconies(plan), None).items():
            total[role] += v["reference"]
    return {k: total[k] for k in ROLES}


def against(observed, houses, patios=False):
    table = {r: Counter() for r in ROLES}
    wrong = defaultdict(dict)
    for key, plans in houses.items():
        found = counted(plans, patios)
        for role in ROLES:
            expected = observed.get(key, {}).get(role)
            if expected is None:
                continue
            table[role]["scored"] += 1
            table[role]["exact"] += found[role] == expected
            table[role]["true"] += expected
            table[role]["error"] += abs(found[role] - expected)
            if found[role] != expected:
                wrong[key][role] = [expected, found[role]]
    return table, wrong


def observations(street):
    if street == "u":
        return json.loads((ROOT / "runs/vision/papineau-audit.json").read_bytes())
    if street == "c":
        return json.loads((ROOT / "runs/blind/audit.json").read_bytes())["observed"]
    path = ROOT / f"runs/reader/{street}/audit.json"
    if path.exists():
        return json.loads(path.read_bytes())
    rows = json.loads((ROOT / "runs/reader/a/input.json").read_bytes())
    records = json.loads((ROOT / "runs/chateau/provenance.json").read_bytes())["records"].values()
    plans = {(r["name"], r["roof"]): r["plan"] for r in records}
    return {
        r["id"]: counted([plans[r["name"], r["roof"]]]) for r in rows if not r.get("parent")
    }


def previous(street):
    """The first AI architect's drawings of the same houses."""
    drawings = json.loads((ROOT / f"runs/vision/{street}/fitted.json").read_bytes())
    groups = defaultdict(list)
    for key, item in drawings.items():
        groups[key.split("p")[0]].append(item["plan"])
    return groups


def measured(root, source):
    data = json.loads(source.read_bytes()) if source.is_file() else {
        p.stem: json.loads(p.read_bytes())["reading"] for p in sorted(source.glob("*.json"))
    }
    homes = {k: json.loads((root / k / "house.json").read_bytes()) for k in data}
    level = house_drawing.street_level(homes, data)
    return {k: list(house_drawing.draw(homes[k], r, level)[0].values()) for k, r in data.items()}


def show(label, table, wrong, verbose):
    print(label, {r: f"{t['exact']}/{t['scored']} err {t['error']} of {t['true']}" for r, t in table.items()})
    if verbose:
        for key, roles in wrong.items():
            print("  ", key, "[expected, found]", roles)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("street")
    parser.add_argument("readings", type=Path, nargs="+")
    parser.add_argument("-v", action="store_true")
    args = parser.parse_args()
    # The reviewed De Chateaubriand drawings list ground-floor patios with the balconies.
    truth = observations(args.street)
    if args.street in "auc":
        show("previous AI", *against(truth, previous(args.street), args.street == "a"), args.v)
    for path in args.readings:
        show(str(path), *against(truth, measured(ROOT / "runs/reader" / args.street, path), args.street == "a"), args.v)
