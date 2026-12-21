"""Compare frozen yard fits to existing drawings, in private only."""

import gzip
import json
from neighbourhood.avenue_yards import OUT, WORK, read
from neighbourhood.avenue_access import gardens
from neighbourhood.avenue_export import render
from neighbourhood.avenue_release import PUBLIC
from neighbourhood.kit_batch import doors


def trial_plan(plan, yard, width):
    shell = {
        k: plan[k]
        for k in (
            "wall",
            "brick",
            "stone",
            "iron",
            "trim",
            "diamonds",
            "sashTrim",
            "glass",
            "sashColors",
            "fascia",
            "railHeight",
        )
        if k in plan
    }
    l, _, r, g = plan["wall"]
    scale = (r - l) / width
    shell.update(
        openings=[
            o for o in plan["openings"] if o not in doors(plan) or o[4] < g - 205
        ],
        decks=[d for d in plan["decks"] if d[-1] != "low"],
        details=[],
        approaches=[],
    )
    for route in yard["routes"]:
        x = round(l + (r - l) * route["center"])
        half = round(0.43 * scale)
        rise = route["rise"]
        y = g - rise
        w = round(route["width"] * scale) - 20
        shell["openings"].append(["panel", x - half, y - 236, x + half, y])
        shell["approaches"].append([x, w, route["risers"]])
        shell["decks"].append(
            [
                round(l + route["deckStart"] * (r - l)),
                round(l + route["deckEnd"] * (r - l)),
                y,
                route["landing"],
                "low",
            ]
        )
    return shell


def preview(key):
    yard = read(OUT / f"{key}.json")[key]
    record = read(WORK / "provenance.json")["records"][key]
    district = json.loads(
        gzip.decompress((PUBLIC / "district/district.bin").read_bytes())
    )
    rows = json.loads(gzip.decompress((OUT / "before.bin").read_bytes()))
    row = next(d for d in rows if d["name"] == record["name"])
    face = {k: row[k] for k in ("a", "b", "roof")}
    plan = trial_plan(record["plan"], yard, record["width"])
    replacement = render(dict(face, address=row["name"]), plan, {})
    for k in ("upper", "remaining"):
        if k in row:
            replacement[k] = row[k]
    rows[rows.index(row)] = replacement
    specs = {r["name"][:4]: {} for r in rows}
    specs[key] = dict(
        garden=dict(
            beds=yard["beds"],
            bounds=yard["bounds"],
            rows=2,
            fence=0.79,
            returns=1.15,
            gates=yard["gates"],
        )
    )
    print(gardens(rows, specs, district))
    target = OUT / "pilot/district/facades.bin"
    target.write_bytes(
        gzip.compress(json.dumps(rows, allow_nan=False).encode(), mtime=0)
    )
