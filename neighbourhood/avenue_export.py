"""Compile the municipal photo studies into candidate façades and a private audit."""

import gzip
import json
import math
from collections import defaultdict
from pathlib import Path

from neighbourhood import (
    avenue_wings,
    blend,
    kit,
    kit_batch,
    kit_public,
    kit_review,
    stairwell,
)
from neighbourhood import avenue_audit, avenue_grade
from neighbourhood import block_architect as arch
from neighbourhood import block_architect_report as report
from neighbourhood import block_avenue as avenue
from neighbourhood import block_visual_grades as grades

OUT = report.ROOT / "runs/chateau"
OBSERVATIONS = report.read(Path(__file__).with_name("avenue_observations.json"))


def studies():
    """Use photographed corrections, keeping the original on ties or hidden views."""
    regs = report.read(report.cal.CACHE / "street.json")
    jobs = {j[2]["address"][:4]: j for j in report.cal.inputs()}
    visual = grades.records()
    for k, original in arch.plans().items():
        job = jobs[k]
        name = job[2]["address"]
        plan = grades.revise(original, visual[k])
        detail = OBSERVATIONS.get(k, {})
        plan = plan | detail.get("changes", {})
        sources = [v["id"] for v in report.cameras(job, original, regs[name])]
        yield (
            name,
            plan,
            {},
            {
                "sources": sources,
                "choice": "visual",
                "verdict": "development",
                "note": visual[k]["note"],
            },
        )

    fits = report.read(kit_review.FROZEN)
    checked = report.read(kit.WORK / "reviewed.json")
    scores = avenue.results()
    for k, row in avenue.frozen().items():
        verdict = scores[k]["choice"]
        parts = {
            family: fits[k]["parts"][family]
            for family, status in checked[k]["decisions"].items()
            if status == "Fit closer"
        }
        sources = [*row["working"], row["reserved"]]
        if parts:
            plan, _ = kit_review.rebuild(row, fits[k])
            model = kit.construct(plan, row["width"], parts)
            if kit.signature(model) != kit.signature(checked[k]["model"]):
                raise ValueError(f"Component check changed for {k}")
            sources.append(kit.RESERVED[k])
        elif verdict == "revised":
            plan = row["first"] | row["changes"]
        else:
            plan = row["first"]
        choice = "revised" if verdict == "revised" or parts else "first"
        detail = OBSERVATIONS.get(k, {})
        if "changes" in detail:
            plan = plan | detail["changes"]
            choice = detail["choice"]
        if direction := detail.get("turn"):
            # The two working views show independent descents. They start
            # parallel at the shared wall, then turn towards their own gardens.
            count, width, route = plan["flight"]
            x, y, z = route[0]
            grade = plan["wall"][-1]
            # Reserve half the flight, the lower approach and clearances for rails.
            door, approach_width, _ = plan["entry"]
            turn = min(
                194, direction * (door - x) - approach_width / 2 - width / 2 - 14
            )
            if turn < 90:
                raise ValueError(f"Insufficient space for paired turns at {k}")
            fence = list(plan["fence"])
            fence[2 if direction < 0 else 3] = door - direction * (
                approach_width / 2 + 10
            )
            fence[3 if direction < 0 else 2] = plan["wall"][2 if direction < 0 else 0]
            plan = plan | {
                "flight": [
                    count,
                    width,
                    [
                        [x, y, z],
                        [x, y + 130, z + 116],
                        [x + direction * 21, y + 196, z + 174],
                        [x + direction * min(68, turn * 0.35), y + 252, z + 222],
                        [x + direction * turn, grade, z + 288],
                    ],
                ],
                "fence": fence,
            }
            choice = "paired turns"
        yield (
            jobs[k][2]["address"],
            plan,
            parts,
            {
                "sources": sources,
                "choice": choice,
                "verdict": verdict,
                "note": row["note"],
            },
        )


def span(face):
    return math.dist(face["a"], face["b"])


def approach(d, plan):
    """Expose the ramp top, footprint and rails for the terrain fit in the viewer."""
    _, _, top, start, _ = next(deck for deck in plan["decks"] if deck[-1] == "low")
    end = 4.78
    index = next(
        i
        for i, b in enumerate(d["boxes"])
        if len(b) == 8 and b[5] > end - start and math.isclose(b[2], (start + end) / 2)
    )
    slab = d["boxes"][index]
    slab[1] = (plan["wall"][3] - top - 14) / 100 - slab[4] / 2
    slab[5] = end - start
    slab.pop()
    d["path"] = index
    rails = d["rods"]
    # The drawing builder emits both handrails after the last landing.
    first = next(
        i
        for i, (a, b, *_) in enumerate(rails)
        if math.isclose(a[2], start) and math.isclose(b[2], end)
    )
    d["rampRails"] = [first, len(rails)]


def panels(plan, split):
    """Separate the two elevations at a masonry return between complete openings."""
    left, top, right, base = plan["wall"]
    if any(o[1] < split < o[3] for o in plan["openings"]) or any(
        o[0] < split < o[1] for o in plan["decks"]
    ):
        raise ValueError("Split intersects an opening or deck")
    for lo, hi in [(left, split), (split, right)]:
        piece = plan | {
            "wall": [lo, top, hi, base],
            "openings": [o for o in plan["openings"] if lo <= o[1] and o[3] <= hi],
            "decks": [o for o in plan["decks"] if lo <= o[0] and o[1] <= hi],
            "details": [o for o in plan["details"] if lo <= o[0] < hi],
        }
        if not piece["decks"]:
            for key in ("entry", "flight", "fence"):
                piece.pop(key, None)
        yield piece


def render(face, plan, parts):
    width = span(face)
    m = kit.construct(plan, width, parts)
    d = kit_public.drawing(face, face["address"], width, m)
    if plan.get("ramp"):
        approach(d, plan)
    return d


def drawings(key, plan, faces, parts, roof):
    detail = OBSERVATIONS.get(key, {})
    if "split" in detail:
        # The porch and brick pier map to separate front planes. Face b is photo left.
        left, right = panels(plan, detail["split"])
        back, front = sorted(faces, key=lambda f: -f["setback"])
        return [render(back, left, {}), render(front, right, {})]
    (face,) = faces
    if "extension" in detail:
        # The narrow entrance projects beyond the labelled edge on the same roof.
        left, right = panels(plan, detail["extension"])
        main = render(face, left, {})
        ring = roof["rings"][0]
        i = next(i for i, p in enumerate(ring) if math.dist(p, face["a"]) < 0.02)
        tip, edge = ring[i - 1], ring[i - 2]
        depth = math.dist(tip, face["a"])
        width = math.dist(tip, edge)
        if not (1.2 < depth < 1.4 and 2.2 < width < 2.4):
            raise ValueError("Entrance return changed")
        bay = render(face | {"a": edge, "b": tip}, right, {})
        shift = (span(face) + width) / 2
        for x, y, z, w, h, d, c in bay["boxes"]:
            main["boxes"].append([shift + x, y, depth + z, w, h, d, c])
        for l, r, b, t in bay["wall"]:
            main["boxes"].append(
                [
                    shift + (l + r) / 2,
                    (t + b) / 2,
                    depth - 0.145,
                    r - l,
                    t - b,
                    0.29,
                    bay["brick"],
                ]
            )
        return [main]
    return [render(face, plan, parts)]


def divide_landing(plan, divider, approach):
    """A cross rail splits a low slab into independently accessible landings."""
    decks = plan["decks"]
    (deck,) = [d for d in decks if d[-1] == "low"]
    a, b, y, depth, style = deck
    x, w, count = plan["entry"]
    entrances = []
    unrailed = []
    pieces = []
    if not a < divider < b or plan.get("ramp") or plan.get("entrySide"):
        raise ValueError("Invalid landing divider")
    for start, end in [(a, divider), (divider, b)]:
        (centre,) = [
            (l + r) / 2
            for _, l, _, r, base in kit_batch.doors(plan)
            if start <= l < r <= end and abs(base - y) < 20
        ]
        if start <= x - w / 2 and x + w / 2 <= end:
            entry = plan["entry"]
        else:
            entry = [
                centre,
                min(
                    approach.get("width", w),
                    2 * (centre - start - 4),
                    2 * (end - centre - 4),
                ),
                approach.get("risers", count),
            ]
            if not approach.get("rails", True):
                unrailed.append(centre)
        if entry[1] < 75:
            raise ValueError("Insufficient independent stair width")
        entrances.append(entry)
        pieces.append([start, end, y, depth, style])
    return plan | {
        "decks": [d for d in decks if d != deck] + pieces,
        "approaches": entrances,
        "unrailedAt": unrailed,
    }


def thresholds(plan):
    """Support low openings without a deck. Rise count and going are estimates."""
    left, _, right, grade = plan["wall"]
    blocks = []
    supported = []
    for door, (_, a, _, b, y) in zip(
        avenue_grade.access(plan), kit_batch.doors(plan), strict=True
    ):
        if door["role"] != "street" or door["deck"]:
            continue
        x = door["x"]
        rise = grade - y
        if not 10 < rise <= 135:
            continue
        # Keep a drawn run if visible nosings already locate the steps.
        drawn = sorted(
            (z - d / 2, t - h / 2)
            for u, t, w, h, z, d, _ in plan.get("details", [])
            if abs(u - x) < w / 2 and t > y and z > 20 and d >= 15
        )
        landing = drawn[0][0] if drawn else 37
        count = 1 if drawn else max(1, round(rise / 19))
        width = min(b - a + 16, 2 * (x - left), 2 * (right - x))
        for i in range(count):
            depth = landing if i == 0 else 25
            z = landing / 2 if i == 0 else landing + (i - 0.5) * depth
            top = y + rise * i / count
            h = grade - top
            blocks.append([x, top + h / 2, width, h, z, depth, "#756d61"])
            blocks.append([x, top + 2, width + 3, 4, z + depth / 2, 5, "#a79985"])
        supported.append(
            {"x": x, "height": rise / 100, "risers": None if drawn else count}
        )
    return plan | {"details": plan.get("details", []) + blocks}, supported


def export():
    with gzip.open(kit_public.PUBLIC / "district/district.bin") as file:
        district = json.load(file)
    faces = defaultdict(list)
    roofs = {r["id"]: r for r in district["buildings"]}
    for roof in roofs.values():
        for f in roof["faces"]:
            faces[f["address"]].append(f | {"roof": roof["id"]})
    connected = avenue_wings.assemble(
        [
            next(
                group[0]
                for name, group in faces.items()
                if name.startswith(k + "–") and name.endswith("avenue De Chateaubriand")
            )
            for k in stairwell.TEST
        ]
    )
    records = {}
    rows = []
    for name, plan, parts, info in studies():
        k = name[:4]
        detail = OBSERVATIONS.get(k, {})
        if observed := detail.get("return"):
            from neighbourhood.avenue_views import measurements

            info["return"] = measurements(name, plan, observed)
            info["sources"] = sorted(set(info["sources"]) | set(observed["marks"]))
        if "divider" in detail:
            from neighbourhood.avenue_views import photos

            approach = detail["approach"]
            if approach["source"] not in photos():
                raise ValueError("Missing entrance photo")
            info["approachSource"] = approach["source"]
            info["sources"] = sorted(set(info["sources"]) | {approach["source"]})
            plan = divide_landing(plan, detail["divider"], approach)
            info["note"] = detail["evidence"]
            plan["note"] = detail["evidence"]
        if "garden" in detail:
            info["garden"] = detail["garden"]
            if ids := detail.get("gardenViews"):
                info["sources"] = sorted(set(info["sources"]) | set(ids))
        plan = avenue_audit.adjust(k, plan, info)
        matches = faces[name]
        (roof_id,) = {f["roof"] for f in matches}
        roof = roofs[roof_id]
        additions = []
        if k not in connected:
            plan, additions = thresholds(plan)
        pieces = (
            [connected[k]]
            if k in connected
            else drawings(k, plan, matches, parts, roof)
        )
        for piece in pieces:
            avenue_audit.finishes(piece)
            avenue_grade.fit(piece, plan)
        width = sum(span(f) for f in matches)
        l, t, r, g = plan["wall"]
        if k in connected:
            info["sources"] = sorted(
                {
                    v
                    for key in stairwell.TEST
                    for v in [*stairwell.SOURCES[key]["working"], stairwell.TEST[key]]
                }
            )
            info["sources"] = sorted(
                set(info["sources"]) | set(avenue_audit.study[k]["evidence"])
            )
            info["choice"] = "connected"
            parts = {"shared wings": True}
            flags = ["compressed recess"]
        else:
            flags = kit_batch.flags(plan)
        scale = width * 100 / (r - l)
        if "approaches" in plan:
            flags.append("estimated rise count")
        if additions:
            flags.append("inferred threshold")
            info["thresholds"] = additions
        if not 0.85 <= scale <= 1.15:
            flags.append("width mismatch")
        if any(f["projected"] for f in matches):
            flags.append("projected face")
        if info["verdict"] == "hidden":
            flags.append("obscured check")
        if k in records:
            raise ValueError(name)
        offsets = [
            blend.height(
                district["heights"], *[(x + y) / 2 for x, y in zip(f["a"], f["b"])]
            )
            - blend.height(district["heights"], *roof["center"])
            for f in matches
        ]
        evidence = {
            "wall": (
                "municipal projection"
                if "projected face" in flags
                else "municipal span"
            ),
            "openings": "interpreted from municipal images",
            "depth": (
                "survey and photos, compressed against shell"
                if k in connected
                else "estimated from images"
            ),
            "thresholds": (
                "includes inferred steps" if additions else "drawing estimates"
            ),
            "finish": "estimated colours",
        }
        if detail:
            info["observation"] = detail["evidence"]
        records[k] = info | {
            "sourceType": "municipal",
            "inputSignature": kit.signature(
                [matches, info["sources"], plan, parts, detail]
            ),
            "evidence": evidence,
            "spans": [
                {**f, "gradeOffset": delta}
                for f, delta in zip(matches, offsets, strict=True)
            ],
            "gradeOffset": sum(offsets) / len(offsets),
            "exportedHeight": max(d["height"] for d in pieces),
            "name": name,
            "roof": roof_id,
            "parts": sorted(parts),
            "flags": flags,
            "status": "partial" if flags else "candidate",
            "width": width,
            "drawnWidth": (r - l) / 100,
            "municipalHeight": roof["h"],
            "drawnHeight": (g - t) / 100,
            "plan": plan,
            "signature": kit.signature(pieces),
        }
        rows.extend(pieces)
    sources = sorted({v for r in records.values() for v in r["sources"]})
    if not all(v.isdigit() for v in sources):
        raise ValueError("Unexpected panorama ID")

    def order(row):
        number = int(row["name"][:4])
        return (0, number) if number % 2 else (1, -number)

    return sorted(rows, key=order), {"sources": sources, "records": records}


if __name__ == "__main__":
    rows, evidence = export()
    OUT.mkdir(parents=True, exist_ok=True)
    for name, data in [("avenue", rows), ("provenance", evidence)]:
        (OUT / (name + ".json")).write_text(json.dumps(data, allow_nan=False))
