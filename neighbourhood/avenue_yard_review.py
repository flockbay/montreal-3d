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


def access_check(rows, district):
    """Test the footprint of every approach that reaches the mapped sidewalk."""
    import shapely as sh
    from neighbourhood.avenue_access import point, sidewalk_depth, fence_runs

    def surface(key):
        return sh.STRtree([sh.Polygon(p[0], p[1:]) for p in district[key]])

    walks, roads = surface("walk"), surface("road")
    plants = sh.STRtree(
        [
            sh.Point(x, z).buffer(0.39)
            for row in rows
            for x, z, _ in row.get("hedges", [])
        ]
    )
    fences = sh.STRtree(
        [
            sh.LineString([point(row, a), point(row, b)])
            for row in rows
            for _, _, a, b, *_ in fence_runs(row)
        ]
    )
    audit = {}
    for row in rows:
        checks = audit.setdefault(row["name"][:4], [])
        if "path" not in row:
            continue
        for i in [row["path"], *row.get("paths", [])]:
            x, _, z, w, _, length, *_ = row["boxes"][i]
            start = z - length / 2
            xs = [x - w / 2, x, x + w / 2]
            ends = [sidewalk_depth(row, walks, u) for u in xs]
            reaches = all(
                start < end <= 14 and end < sidewalk_depth(row, roads, u)
                for u, end in zip(xs, ends)
            )
            blocked = []
            if reaches:
                pts = [point(row, [u, 0, end]) for u, end in zip(xs, ends)]
                pts.extend(point(row, [u, 0, start]) for u in reversed(xs))
                polygon = sh.Polygon(pts)
                for name, obstacles in [("planting", plants), ("fence", fences)]:
                    if len(obstacles.query(polygon, predicate="intersects")):
                        blocked.append(name)
            checks.append(
                dict(
                    reaches=reaches,
                    blocked=blocked,
                    width=w,
                    foot=start,
                    clearance=round(min(ends) - start, 3) if min(ends) <= 14 else None,
                )
            )
    return audit


def compare():
    """Match routes one-to-one before any decisions about what goes in the public model."""
    from neighbourhood.avenue_gardens import CACHE, benchmark
    from neighbourhood.avenue_yards import signals
    import cv2 as cv

    sites = read(CACHE / "sites.json")
    fits = read(OUT / "fits.json")
    before = OUT / "before.bin"
    rows = json.loads(gzip.decompress(before.read_bytes()))
    records = read(WORK / "provenance.json")["records"]
    current = json.loads(
        gzip.decompress((PUBLIC / "district/facades.bin").read_bytes())
    )
    district = json.loads(
        gzip.decompress((PUBLIC / "district/district.bin").read_bytes())
    )
    access = access_check(
        [r for r in current if r["name"].endswith("avenue De Chateaubriand")], district
    )
    results = {}
    for k, site in sites.items():
        yard = fits[k]
        record = records[k]
        width = site["width"]
        previous = []
        plan = record["plan"]
        left, _, right, _ = plan["wall"]
        for row in rows:
            if site["split"] or row["name"] != record["name"]:
                continue
            for i in ([row["path"], *row.get("paths", [])] if "path" in row else []):
                x, _, _, w, *_ = row["boxes"][i]
                previous.append(dict(center=x / width + 0.5, width=w))
            for door in record.get("thresholds", []):
                previous.append(
                    dict(center=(door["x"] - left) / (right - left), width=1.05)
                )
        check = site["check"]
        image = cv.imread(str(OUT / f"{k}-{check}.jpg"))
        if image is None:
            raise ValueError(check)
        jamb = signals(image)[0]
        proposals = yard["routes"]
        pairs = sorted(
            (abs(a["center"] - b["center"]) * width, i, j)
            for i, a in enumerate(proposals)
            for j, b in enumerate(previous)
        )
        matches = {}
        used = set()
        for delta, i, j in pairs:
            if delta <= 0.5 and i not in matches and j not in used:
                matches[i] = round(delta, 3)
                used.add(j)
        routes = []
        for i, r in enumerate(proposals):
            x = round(r["center"] * len(jamb))
            response = float(jamb[max(0, x - 18) : x + 19].max())
            routes.append(
                dict(
                    r,
                    match=i in matches,
                    offset=matches.get(i),
                    checkFrame=response > 0.35,
                )
            )
        spans = {
            kind: [dict(start=a, end=b) for a, b, *_ in yard[n]]
            for kind, n in [("beds", "beds"), ("fences", "bounds")]
        }
        results[k] = dict(
            access=access[k],
            previous=previous,
            check=check,
            routes=routes,
            overlap=benchmark(k, spans, before),
            beds=yard["beds"],
            bounds=yard["bounds"],
            gates=yard["gates"],
            depth=site["depth"],
            width=width,
            split=site["split"],
        )
    return results


if __name__ == "__main__":
    report = compare()
    (OUT / "comparison.json").write_text(json.dumps(report, indent=2))
    print(len(report), "stops")
