"""Compare opening counts across opposite sides of the Drolet catalogue."""

import json
from collections import Counter, defaultdict
from dataclasses import dataclass
from pathlib import Path
from statistics import mean, median

RUNS = Path(__file__).resolve().parents[1] / "runs"
GROUPS = {
    "default": (),
    "storeys": ("floors",),
    "storeys_and_range": ("floors", "multiple"),
}


@dataclass(frozen=True)
class Frontage:
    address: str
    side: str
    floors: int
    counts: tuple[int, int]

    @property
    def multiple(self):
        return "–" in self.address


def drolet():
    def read(name):
        return json.loads((RUNS / name).read_text())

    floors = defaultdict(set)
    for building in read("district/public/district.json")["buildings"]:
        for face in building["faces"]:
            floors[face["address"]].add(face["floors"])

    catalogue = read("district/mobile/publish/catalogue/index.json")
    counts = Counter((item["lot"], item["kind"]) for item in catalogue["items"])
    addresses = {
        lot: row["address"] for lot, row in read("opposite/phone.json").items()
    }
    for i, row in enumerate(read("entries/block/trial/block.json")["buildings"], 1):
        addresses[f"odd-{i:03}"] = row["addresses"].replace("-", "–")

    rows = []
    for lot, address in addresses.items():
        levels = floors.get(address + " rue Drolet")
        if not levels or len(levels) != 1 or 0 in levels:
            continue
        windows, doors = counts[lot, "Window"], counts[lot, "Door"]
        # Missing assets cannot distinguish a blank wall from incomplete extraction.
        if windows and doors:
            rows.append(
                Frontage(address, lot.split("-")[0], min(levels), (windows, doors))
            )
    return rows


def choose(target, rows, fields):
    donors = [r for r in rows if r.side != target.side and r.address != target.address]
    matches = [
        r for r in donors if all(getattr(r, k) == getattr(target, k) for k in fields)
    ]
    group = matches or donors
    center = tuple(map(median, zip(*(r.counts for r in group))))
    return min(
        group,
        key=lambda r: (sum(abs(a - b) for a, b in zip(r.counts, center)), r.address),
    )


def score(rows, fields):
    exact = Counter(odd=0, even=0)
    errors = []
    fallback = 0
    for row in rows:
        donor = choose(row, rows, fields)
        fallback += any(getattr(row, k) != getattr(donor, k) for k in fields)
        exact[row.side] += donor.counts == row.counts
        errors.append(sum(abs(a - b) for a, b in zip(row.counts, donor.counts)))
    return {
        "n": len(rows),
        "exact": sum(exact.values()),
        "exact_by_side": dict(exact),
        "mean_total_absolute_error": round(mean(errors), 3),
        "fallback": fallback,
    }


if __name__ == "__main__":
    rows = drolet()
    print(
        json.dumps(
            {
                "samples": Counter(r.side for r in rows),
                "scores": {
                    name: score(rows, fields) for name, fields in GROUPS.items()
                },
            },
            indent=2,
        )
    )
