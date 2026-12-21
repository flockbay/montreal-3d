"""Fit external flights and ground fences in the shared district frame."""

import itertools
import math

import shapely as sh


def point(row, local):
    a, b = row["a"], row["b"]
    length = math.dist(a, b)
    dx, dz = (a[0] - b[0]) / length, (a[1] - b[1]) / length
    x, _, z = local
    return (
        (a[0] + b[0]) / 2 + x * dx - (z + 0.21) * dz,
        (a[1] + b[1]) / 2 + x * dz + (z + 0.21) * dx,
    )


def fence_runs(row):
    """Recognize paired ground rails with end posts from block_architect.rail."""
    rods = row["rods"]
    for i, (a, b, width, color) in enumerate(rods[:-3]):
        if (
            width != 0.02
            or a[2] != b[2]
            or a[2] < 1.5
            or b[0] <= a[0]
            or max(a[1], b[1]) > 0.55
        ):
            continue
        c, d, thickness, _ = rods[i + 1]
        if (
            not math.isclose(thickness, 0.036)
            or c[::2] != a[::2]
            or d[::2] != b[::2]
            or not 0.4 < c[1] - a[1] < 1.0
            or not math.isclose(d[1] - b[1], c[1] - a[1])
        ):
            continue
        for j in range(i + 2, len(rods)):
            start, stop, *_ = rods[j]
            if start[::2] != stop[::2] or stop[2] != a[2]:
                break
            if stop == d:
                yield i, j + 1, a, b, c[1] - a[1] + 0.1, color
                break


def strip(row, a, b):
    return sh.Polygon(
        [
            point(row, a),
            point(row, b),
            point(row, [b[0], 0, 9]),
            point(row, [a[0], 0, 9]),
        ]
    )


def sidewalk_depth(row, walks, x):
    ray = sh.LineString([point(row, [x, 0, 0]), point(row, [x, 0, 14])])
    origin = sh.Point(ray.coords[0])
    return min(
        (
            origin.distance(walks.geometries[k].intersection(ray))
            for k in walks.query(ray, predicate="intersects")
        ),
        default=math.inf,
    )


def stair_exit(row, walks):
    """Keep turning room at the foot. Reserve a diagonal only when the exit is unknown."""
    previous, foot = row["flight"][-2:]
    dx, dz = [sum(p[i] - q[i] for p, q in zip(foot, previous)) / 2 for i in (0, 2)]
    length = math.hypot(dx, dz)
    exit_points = [point(row, p) for p in foot]
    if length > 0:
        # Keep a metre clear for turning at the foot of a lateral flight.
        exit_points.extend(
            point(row, [x + dx / length, 0, z + dz / length]) for x, _, z in foot
        )
    if walks is not None:
        depth = sidewalk_depth(row, walks, 0)
        if math.isfinite(depth) and depth > max(p[2] for p in foot):
            for x, _, _ in foot:
                exit_points.append(point(row, [x, 0, depth]))
            # A paving strip starting on the final tread already locates the exit.
            direct = False
            for index in (
                [row["path"], *row.get("paths", [])] if "path" in row else []
            ):
                x, _, z, w, _, run, *_ = row["boxes"][index]
                if abs(z - run / 2 - min(p[2] for p in foot)) < 0.02 and all(
                    abs(p[0] - x) <= w / 2 + 0.01 for p in foot
                ):
                    direct = True
                    break
            if not direct:
                exit_points.extend(point(row, [x, 0, depth]) for x in (-0.55, 0.55))
    return sh.MultiPoint(exit_points).convex_hull


def corridors(rows, walks=None):
    """Use the full path width, the lower stair treads and a clear exit to the street."""
    for row in rows:
        for index in ([row["path"], *row.get("paths", [])] if "path" in row else []):
            x, _, _, w, *_ = row["boxes"][index]
            yield strip(row, [x - w / 2, 0, 0], [x + w / 2, 0, 0])
        flight = row["flight"]
        if flight and flight[-1][0][1] < 0.01:
            low = [point(row, p) for pair in flight if pair[0][1] < 1.6 for p in pair]
            yield sh.MultiPoint(low).convex_hull
            yield strip(row, *flight[-1])
            if len(flight) > 1:
                yield stair_exit(row, walks)


def elevation(heights, x, z):
    """The street mesh splits each 8 m tile at its NE-SW diagonal."""
    x, z = 256 + x / 8, 224 + z / 8
    i, j = math.floor(x), math.floor(z)
    s, t = x - i, z - j
    n = i + 513 * j
    if s + t <= 1:
        return (
            heights[n] * (1 - s - t) + heights[n + 1] * s + heights[n + 513] * t
        ) / 100
    return (
        heights[n + 514] * (s + t - 1)
        + heights[n + 1] * (1 - t)
        + heights[n + 513] * (1 - s)
    ) / 100


def fit_flight(row, walks):
    """Move a stair toward the wall only if its original steps still fit."""
    flight = row["flight"]
    if not flight or flight[-1][0][1] > 0.01:
        return None
    delta = 0.0
    overlap = 0.0
    n = len(flight) - 1
    for i, pair in enumerate(flight):
        for x, _, z in pair:
            edge = sidewalk_depth(row, walks, x)
            overlap = max(overlap, z - edge)
            # Keep a two-centimetre margin for the rails at each stair edge.
            if i:
                delta = max(delta, (z - edge + 0.02) * n / i)
            elif z > edge:
                delta = math.inf
    if not overlap:
        return None
    report = {"overlap": round(overlap, 3), "shift": 0.0}
    if not math.isfinite(delta):
        report["review"] = "landing reaches sidewalk"
        return report
    proposal = [
        [[x, y, z - delta * i / n] for x, y, z in pair] for i, pair in enumerate(flight)
    ]

    def runs(pairs):
        centres = [((a[0] + b[0]) / 2, (a[2] + b[2]) / 2) for a, b in pairs]
        return [math.dist(a, b) for a, b in itertools.pairwise(centres)]

    before = runs(flight)
    after = runs(proposal)
    # Conservative limits on movement, total run loss and individual tread compression.
    if (
        delta > 0.25 * sum(before)
        or sum(after) < 0.88 * sum(before)
        or any(b < max(0.17, 0.75 * a) for a, b in zip(before, after))
        or min(p[2] for pair in proposal for p in pair) < 0
    ):
        report["review"] = "insufficient stair run"
        return report
    row["flight"] = proposal
    report["shift"] = round(delta, 3)
    return report


def section(row, a, left, right, height, color, base, ground, direction=(1, 0)):
    def post(t, h):
        distance = left + (right - left) * t
        p = [a[0] + direction[0] * distance, 0, a[2] + direction[1] * distance]
        p[1] = ground(point(row, p)) - base + h
        return p

    for h, w in [(0.1, 0.02), (height, 0.036)]:
        yield [post(0, h), post(1, h), w, color]
    count = max(1, round((right - left) / 0.13))
    for i in range(count + 1):
        edge = i in (0, count)
        yield [
            post(i / count, -0.08 if edge else 0.1),
            post(i / count, height),
            0.036 if edge else 0.0125,
            color,
        ]


def clear_entrances(rows, district):
    walks = sh.STRtree([sh.Polygon(p[0], p[1:]) for p in district["walk"]])
    report = {}
    for row in rows:
        status = fit_flight(row, walks)
        if status:
            report[row["name"]] = status

    paths = sh.union_all(list(corridors(rows, walks))).buffer(0.08)
    paving = sh.STRtree(
        [sh.Polygon(p[0], p[1:]) for p in district["walk"] + district["road"]]
    )

    def ground(pt):
        return elevation(district["heights"], *pt)

    for row in rows:
        for start, end, a, b, height, color in reversed(list(fence_runs(row))):
            line = sh.LineString([point(row, a), point(row, b)])
            clear = line.difference(paths)
            for index in paving.query(line, predicate="intersects"):
                clear = clear.difference(paving.geometries[index])
            base = ground([(x + y) / 2 for x, y in zip(row["a"], row["b"])])
            rods = []
            for run in sh.get_parts(clear):
                if run.length < 0.3:
                    continue
                left, right = [
                    line.project(sh.Point(pt)) for pt in [run.coords[0], run.coords[-1]]
                ]

                rods.extend(section(row, a, left, right, height, color, base, ground))
            row["rods"][start:end] = rods
    return report


def gardens(rows, records, district):
    """Place observed yard features against the pavement, outside every route."""
    walks = sh.STRtree([sh.Polygon(p[0], p[1:]) for p in district["walk"]])
    paving = sh.STRtree(
        [sh.Polygon(p[0], p[1:]) for p in district["walk"] + district["road"]]
    )
    paths = sh.union_all(
        list(corridors(rows, walks))
        + [
            strip(row, [-x - w / 2, 0, 0], [-x + w / 2, 0, 0])
            for row in rows
            for x, w in row.get("paving", [])
        ]
    )
    placed = {}

    def ground(pt):
        return elevation(district["heights"], *pt)

    for row in rows:
        spec = records[row["name"][:4]].get("garden")
        if not spec:
            continue
        if spec.get("sidePanel") and "path" not in row:
            spec = dict(spec, bounds=spec["sidePanel"], gates=[])
        width = math.dist(row["a"], row["b"])
        base = ground([(x + y) / 2 for x, y in zip(row["a"], row["b"])])
        count_before = len(row["rods"])
        depth = (
            min(sidewalk_depth(row, walks, u * width) for u in (-0.5, 0, 0.5)) - 0.14
        )
        gate = open_gate(row, spec, width, depth, paths, paving, base, ground)
        if "fence" in spec and (0.5 if spec.get("shallow") else 1.5) < depth < 10:
            a, b = [(u * width, 0, depth) for u in (-0.5, 0.5)]
            line = sh.LineString([point(row, a), point(row, b)])
            clear = line.difference(paths.buffer(0.09))
            if "bounds" not in spec or any(
                not 0 <= l < r <= 1 for l, r in spec["bounds"]
            ):
                raise ValueError(
                    f"Missing or invalid garden panel limits at {row['name']}"
                )
            if not spec["bounds"]:
                clear = sh.LineString()
            else:
                from shapely.ops import substring

                spans = [
                    substring(line, l, r, normalized=True) for l, r in spec["bounds"]
                ]
                clear = clear.intersection(sh.union_all(spans).buffer(0.001))
            for i in paving.query(line, predicate="intersects"):
                clear = clear.difference(paving.geometries[i])
            for part in sh.get_parts(clear):
                if part.length > 0.26:
                    lo, hi = sorted(
                        line.project(sh.Point(p))
                        for p in (part.coords[0], part.coords[-1])
                    )
                    row["rods"].extend(
                        section(
                            row,
                            a,
                            lo,
                            hi,
                            spec["fence"],
                            spec.get("paint", row["iron"]),
                            base,
                            ground,
                        )
                    )
                    reach = min(spec.get("returns", 0), depth - 2.5)
                    if reach < 0.3:
                        continue
                    for side, offset in zip(("left", "right"), (lo, hi)):
                        edges = spec.get("returnEdges", ())
                        at_boundary = (
                            abs(offset - (0 if side == "left" else width)) < 0.03
                        )
                        if side not in edges and not (
                            at_boundary and side + "Boundary" in edges
                        ):
                            continue
                        x = a[0] + offset
                        end = [x, 0, depth]
                        side = sh.LineString(
                            [point(row, end), point(row, [x, 0, depth - reach])]
                        )
                        if side.distance(paths) < 0.07 or len(
                            paving.query(side, predicate="intersects")
                        ):
                            continue
                        row["rods"].extend(
                            section(
                                row,
                                end,
                                0,
                                reach,
                                spec["fence"],
                                spec.get("paint", row["iron"]),
                                base,
                                ground,
                                (0, -1),
                            )
                        )
        plants = []
        for left, right, h in spec["beds"]:
            count = math.floor((right - left) * width / 0.39)
            for index in range(count * spec.get("rows", 1)):
                j, i = divmod(index, count)
                u = width * (
                    left + (right - left) * (i + 0.5 + 0.33 * (j % 2)) / count - 0.5
                )
                depth = (
                    sidewalk_depth(row, walks, u)
                    - 0.55
                    - 0.14 * math.sin(4 * index)
                    - j * 0.54
                )
                if not spec.get("clearance", 1.6) < depth < 10:
                    continue
                if any(abs(u - x) < w / 2 + 0.4 for x, w in row.get("paving", [])):
                    continue
                p = sh.Point(point(row, [u, 0, depth]))
                if (paths.is_empty or p.distance(paths) > 0.41) and not len(
                    paving.query(p.buffer(0.39), predicate="intersects")
                ):
                    plants.append([p.x, p.y, h * (1 + 0.21 * math.sin(index * 3.7))])
        if plants:
            row["hedges"] = plants
        lot = placed.setdefault(row["name"][:4], dict(plants=0, rods=0, gate=None))
        lot["plants"] += len(plants)
        lot["rods"] += len(row["rods"]) - count_before
        lot["gate"] = gate or lot["gate"]
    return placed


def yard_specs(rows, records, sites, results):
    """Keep measured plantings, admit corroborated proposals, and retain the source IDs."""
    import json
    from pathlib import Path

    veto = json.loads(
        Path(__file__).with_name("avenue_garden_review.json").read_bytes()
    )
    output = {}
    for row in rows:
        k = row["name"][:4]
        site = sites[k]
        result = results[k]
        if (
            set(result["views"]) != set(site["cameras"])
            or site["check"] in result["sources"]
        ):
            raise ValueError("Incomplete garden evidence")
        prior = records[k].get("garden")
        record = output[k] = dict(records[k], gardenSources=[])
        if site["split"] or not 1.25 < site["depth"] < 10:
            continue
        spec = dict(prior) if prior else {"beds": [], "clearance": 1.1, "rows": 2}

        def proposals(group):
            for item in result[group]:
                if group in veto.get(k, {}) or f"{group}:{item['start']}" in veto.get(
                    k, {}
                ):
                    continue
                if group != "gates":
                    if len(item["support"]) < 3 or item["check"] < 0.25:
                        continue
                    if (item["end"] - item["start"]) * site["width"] < 0.95:
                        continue
                yield item

        used = []
        if not prior:
            for group in ["beds", "ground"]:
                for item in proposals(group):
                    a, b = item["start"], item["end"]
                    if any(a < r and l < b for l, r, _ in spec["beds"]):
                        continue
                    height = item.get("height", 0.31)
                    if site["depth"] < 2.5 or len(item["support"]) == 3:
                        height = min(0.63, height)
                    spec["beds"].append([a, b, height])
                    used.append(item)
            if site["depth"] > 2.45 and not list(fence_runs(row)):
                rails = [
                    v
                    for v in proposals("fences")
                    if (v["end"] - v["start"]) * site["width"] > 1.6
                ]
                if rails:
                    spec.update(
                        fence=0.79,
                        paint="#302d29",
                        bounds=[[v["start"], v["end"]] for v in rails],
                    )
                    used.extend(rails)
        for item in ([] if "gates" in spec else proposals("gates")):
            if item["kind"] == "iron" and not (
                "fence" in spec or list(fence_runs(row))
            ):
                continue
            spec["gates"] = [item]
            used.append(item)
        if used:
            record["garden"] = spec
            record["gardenSources"] = sorted(
                {camera for item in used for camera in item["support"]}
            )
    return output


def open_gate(row, spec, width, depth, paths, paving, base, ground):
    """Swing the leaf into the yard alongside a known walk and clear of paving."""
    for gate in spec.get("gates", []):
        center = width * ((gate["start"] + gate["end"]) / 2 - 0.5)
        if not 1 < depth < 10:
            continue
        span = min(1.15, width * (gate["end"] - gate["start"]), depth - 0.16)
        front = sh.LineString(
            [point(row, [x, 0, depth]) for x in (-width / 2, width / 2)]
        )
        for part in sh.get_parts(front.intersection(paths)):
            if part.length < 0.65:
                continue
            ends = sorted(front.project(sh.Point(p)) - width / 2 for p in part.coords)
            if (
                min(ends[-1], center + span / 2) - max(ends[0], center - span / 2)
                < 0.12
            ):
                continue
            hinges = {"left": ends[0] - 0.09, "right": ends[-1] + 0.09}
            for offset in (
                [hinges[gate["hinge"]]]
                if "hinge" in gate
                else [hinges["right"], hinges["left"]]
            ):
                if part.length > 2 and abs(offset - center) > 1.1:
                    continue
                if abs(offset) > width / 2 - 0.06:
                    continue
                a = [offset, 0, depth]
                swing = (
                    math.copysign(span * 0.39, offset - sum(ends) / 2)
                    if gate["kind"] == "panel"
                    else 0
                )
                if abs(offset + swing) > width / 2 - 0.06:
                    continue
                reach = math.sqrt(span**2 - swing**2)
                line = sh.LineString(
                    [point(row, a), point(row, [offset + swing, 0, depth - reach])]
                )
                if line.distance(paths) < 0.055 or len(
                    paving.query(line.buffer(0.04), predicate="intersects")
                ):
                    continue
                if gate["kind"] == "panel":
                    count = math.ceil(span / 0.10)
                    for j in range(count):
                        z = depth - (j + 0.5) * reach / count
                        x = offset + (j + 0.5) * swing / count
                        h = 1.75 + 0.15 * math.sin((j + 0.5) * math.pi / count)
                        y = ground(point(row, [x, 0, z])) - base
                        row["boxes"].append(
                            [
                                x,
                                y + 0.06 + h / 2,
                                z,
                                0.064,
                                h,
                                reach / count - 0.001,
                                "#795b47",
                            ]
                        )
                    for height in (0.24, 1.45):
                        y = ground(point(row, a)) - base
                        row["rods"].append(
                            [
                                [offset - 0.038, y + height, depth],
                                [offset + swing - 0.038, y + height, depth - reach],
                                0.06,
                                "#493b2d",
                            ]
                        )
                else:
                    row["rods"].extend(
                        section(
                            row,
                            a,
                            0,
                            span,
                            0.81,
                            gate.get("paint", "#302d29"),
                            base,
                            ground,
                            (0, -1),
                        )
                    )
                return gate["kind"]
    return None
