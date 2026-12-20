"""Rank short one-side field checks for conflicting storefront records."""

import json
import math
from collections import defaultdict

from neighbourhood.district import WORK
from neighbourhood.shops import civic, compile_shops, normalize


def shared_words(name, operators):
    """A shared word can explain a disagreement, but never verifies a sign."""
    common = {
        "cafe",
        "coffee",
        "shop",
        "boulangerie",
        "patisserie",
        "depanneur",
        "restaurant",
        "resto",
        "bistro",
        "tabagie",
        "pharmacie",
        "boucherie",
        "epicerie",
        "marche",
        "montreal",
        "villeray",
        "chez",
        "pizzeria",
        "express",
    }
    tokens = {word for word in normalize(name).split() if len(word) >= 4} - common
    return sorted(tokens.intersection(normalize(" ".join(operators)).split()))


def routes(conflicts, limit=250):
    sides = defaultdict(dict)
    for r in conflicts:
        number, _, street = civic(r["address"])
        if street and number:
            sides[street, number % 2].setdefault(
                number, dict(r, overlap=shared_words(r["name"], r["operators"]))
            )
    choices = []
    for side in sides.values():
        rows = [side[k] for k in sorted(side)]
        for i, first in enumerate(rows):
            stops = [first]
            span = 0
            for row in rows[i + 1 :]:
                gap = math.dist(stops[-1]["point"], row["point"])
                if span + gap > limit:
                    break
                span += gap
                stops.append(row)
            if len(stops) > 1:
                choices.append(
                    {
                        "span": round(span, 1),
                        "stops": stops,
                        "priority": sum(not r["overlap"] for r in stops),
                    }
                )
    choices.sort(key=lambda c: (-c["priority"], -len(c["stops"]), c["span"]))
    distinct = []
    seen = set()
    for choice in choices:
        keys = {r["key"] for r in choice["stops"]}
        if not keys & seen:
            seen.update(keys)
            distinct.append(choice)
    return distinct


if __name__ == "__main__":
    conflicts = compile_shops()["conflicts"]
    choices = routes(conflicts)
    target = WORK / "field"
    target.mkdir(parents=True, exist_ok=True)
    (target / "signs.json").write_text(
        json.dumps(
            {"conflicts": conflicts, "routes": choices}, ensure_ascii=False, indent=2
        )
    )
    for c in choices:
        print(c["priority"], c["span"], "m", [r["address"] for r in c["stops"]])
