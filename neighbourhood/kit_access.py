"""Connect an observed entrance route to a fitted three-storey façade."""

import copy
import os
import re
from pathlib import Path

from neighbourhood import kit, kit_crosscheck, kit_review, kit_trial
from neighbourhood import kit_district as dk
from neighbourhood.block_architect_report import read, write_gallery

HERE = Path(__file__).parent


def inputs():
    rows = read(HERE / "kit_screen_cameras.json")
    frozen = kit_trial.verify(rows, read(HERE / "kit_screen_fits.json"))
    notes = read(HERE / "kit_access.json")
    if set(notes) != {
        k for k, r in frozen.items() if r["mode"] == "Paired and triple doors"
    }:
        raise ValueError("Missing route observations")
    return rows, frozen, notes


def place(source, row, note):
    plan = copy.deepcopy(source)
    marks = [[l, y - 400, r, y - 400] for l, y, r in note["corners"]]
    slab = dk.slab(row, marks)
    if not slab:
        raise ValueError("Inconsistent landing corners")
    a, b, h, depth, _ = slab["deck"]
    upper, landing = plan["decks"]
    if abs(h - landing[2]) > 65 or not 240 <= h - upper[2] <= 390:
        raise ValueError("Landing does not meet the door group")
    for o in plan["openings"]:
        if o[0] == "glazed" and o[-1] == landing[2]:
            o[-1] = h
    (door,) = [o for o in plan["openings"] if o[0] == "double"]
    return connect(plan, [a, b, upper[2], depth, "plain"], slab["deck"], door[4], note)


def connect(plan, upper, landing, threshold, note):
    a, b, h, depth, _ = landing
    z = round(depth * 100)
    mid = (a + b) // 2
    g = threshold + 17 * note["rises"]
    plan["wall"][3] = g
    route = note["route"]
    span = 92
    length = g - h
    rises = round(length / 17.8)
    half = round(z / 2)
    if route == "front":
        x = mid - 22
        access = [x - span // 2, x + span // 2]
        path = [
            [x, h, z],
            [x + 30, h + 92, z + 96],
            [x + 212, g - 97, z + 187],
            [x + 230, g, z + 274],
        ]
    elif route in {"left", "right"}:
        side = -1 if route == "left" else 1
        x = a if side < 0 else b
        bend = x + side * 171
        path = [
            [x, h, half],
            [x + side * 117, h + 105, half],
            [bend, h + 173, half + 54],
            [bend, g, half + 273],
        ]
        access = route
    else:
        raise ValueError("Unknown approach")
    front = mid + note["offset"]
    plan.update(
        decks=[
            upper,
            [a, b, h, depth, "access"],
            [a, b, threshold, depth, "low"],
        ],
        access=access,
        posts=True,
        entry=[front, 148, note["rises"]],
        flight=[rises, span, path],
        base=note["trim"],
        iron=note["rail"],
        guard=note["rail"],
        trim=note["trim"],
        handrail=note["rail"],
        fascia=note["trim"],
        brick=note["brick"],
        open=True,
        postHeight=84,
        plainLintel=True,
    )
    return plan


def cards():
    rows, frozen, notes = inputs()
    output = []
    for key, n in notes.items():
        row = rows[key]
        w = row["width"]
        source = frozen[key]["auto"]
        plan = place(source, row, n)
        test, _ = kit_crosscheck.reserve(key, row)
        views = [
            v | {"photo": kit_review.encode(dk.DIST / f"{key}-{i}.jpg")}
            for i, v in enumerate(row["views"])
        ]
        views.append(test)
        x1, x2, _, z, _ = plan["decks"][1]
        direction = {
            "left": "From the left",
            "right": "From the right",
            "front": "Across the front",
        }[n["route"]]
        output.append(
            {
                "name": row["name"],
                "width": w,
                "height": row["height"],
                "crop": dk.crop(row),
                "views": views,
                "models": [kit.construct(p, w, {}) for p in (source, plan)],
                "grades": ["Automatic layout", direction],
                "note": "Two doors upstairs, three at the landing and one entrance below. The step counts and the curve of the stair are estimates.",
                "review": [
                    [
                        "Automatic layout",
                        "6 door openings · 6 windows",
                        "I checked the pattern visually. A paired entrance counts as one opening.",
                    ],
                    [
                        "Middle landing",
                        f"{(x2 - x1) / 100:.2f} m wide · {z:.2f} m deep",
                        "I marked the two front corners in each working photo. Both other platforms share this footprint by assumption.",
                    ],
                    [
                        "Exterior stair",
                        direction,
                        f"{plan['flight'][0]} estimated rises above the sidewalk. The lower entrance has {n['rises']} estimated rises.",
                    ],
                ],
            }
        )
    return output


def gallery():
    dest = Path.home() / "Downloads/Montreal3D-Entrances.html"
    write_gallery(cards(), dest)
    html = dest.read_text().replace('first + " → " + (grade ?? "pending")', "first")
    html = html.replace('"First pass"', '"Layout"').replace(
        '"Revised"', '"With stairs"'
    )
    html = html.replace('v.name.split(" ")[0]', "v.name").replace(
        "Façade study", "Five matching entrances"
    )
    html = html.replace(
        'orbit ? "Free orbit" : "Registered camera"',
        'orbit ? "Free orbit" : v.registered ? "Registered camera" : "Approximate camera"',
    )
    html = html.replace("</style>", " #jump{max-width:min(54vw,365px)} </style>")
    html = re.sub(
        '(<details id="features".*?<p>).*?</p>',
        r"\1The detector selected these five façades before review. I chose each stair route and colours after seeing all three photos. Only the layout had an independent check. Approximate cameras can drift.</p>",
        html,
        flags=re.DOTALL,
        count=1,
    )
    dest.write_text(html)


if __name__ == "__main__":
    os.umask(0o077)
    gallery()
