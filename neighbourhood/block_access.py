"""Photographic entrance families on the municipal street sample."""

import math
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood.block_grade import TOP, extended, terrain
from neighbourhood.block_visual import read

reviews = read(Path(__file__).with_suffix(".json"))
stone = "#b8ac97"


def views(c):
    return c["views"]["dense"] + c["views"]["check"]


def descriptor(c):
    """Ground-level gradients by position, with equal weight for each camera."""
    width = c["house"]["width"]
    features = []
    for v in views(c):
        im = extended(v, width)[: round(3.38 * 660 / width)]
        grey = cv.cvtColor(
            cv.resize(im, (144, 72), interpolation=cv.INTER_AREA), cv.COLOR_BGR2GRAY
        )
        x, y = [cv.Sobel(grey, cv.CV_32F, i, 1 - i) for i in (0, 1)]
        mag, angle = cv.cartToPolar(x, y)
        f = np.stack(
            [
                cv.resize(
                    np.minimum(mag, 140)
                    * np.maximum(0, np.cos(2 * (angle - j * math.pi / 6))) ** 3,
                    (12, 6),
                    interpolation=cv.INTER_AREA,
                )
                for j in range(6)
            ],
            axis=2,
        )
        features.append(f / (np.linalg.norm(f) + 1e-6))
    return np.array(features)


def bays(spec, width):
    return [[x / 660, w, TOP - y * width / 660] for x, w, y in spec["doors"]]


def assemble(m, w, s, ground):
    """Construct solid platforms and ironwork in wall coordinates."""
    iron = s.get("iron", "#302d2b")
    kind = s["kind"]
    doors = bays(s, w)
    u, _, top = doors[0]
    depth = s["depth"]
    left, right = [w * f for f in s.get("span", [u - 0.09, u + 0.09])]
    count = s.get("count", int(kind == "single"))
    grade = top - count * s.get("rise", 0.174) - s.get("lip", 0)
    m["edges"] = []
    m["rods"] = []
    cuts = m["recesses"] = []

    def box(x, y, z, a, b, c, tone, angle=0):
        if min(a, b, c) <= 0:
            raise ValueError("Empty entrance solid")
        m["boxes"].append([w / 2 - x, y, z, a, b, c, tone, angle])

    def rail(a, b, height=0.91):
        x, y, z = a
        X, Y, Z = b
        length = math.hypot(X - x, Z - z)
        if length < 0.07:
            return
        for h in (0.12, height):
            m["rods"].append([[x, y + h, z], [X, Y + h, Z], 0.04, iron])
        n = math.ceil(length / 0.15)
        for j in range(n + 1):
            i = j / n
            size = 0.042 if j in (0, n) else 0.019
            box(
                x + i * (X - x),
                y + i * (Y - y) + height / 2,
                z + i * (Z - z),
                size,
                height,
                size,
                iron,
            )

    def line(x, y, z, a):
        m["edges"].append([[x - a / 2, y, z], [x + a / 2, y, z]])

    for i, (fraction, size, level) in enumerate(doors):
        x = w * fraction
        inset = s.get("inset", [0] * len(doors))[i]
        z = -inset
        door = s["tone"] if not i else "#362923"
        if inset:
            cuts.append(
                {
                    "x": x,
                    "width": size + 0.12,
                    "bottom": level - 0.04,
                    "top": level + 2.22,
                    "back": z - 0.03,
                }
            )
            box(x, level - 0.026, z / 2, size + 0.12, 0.058, inset, stone)
            for sign in (-1, 1):
                edge = x + sign * size / 2
                m["edges"].append(
                    [[edge, level, 0], [edge, level, z], [edge, level + 2.1, z]]
                )
        box(x, level + 1.075, z + 0.045, size, 2.15, 0.09, door)
        for sign in (-1, 1):
            box(
                x + sign * (size / 2 - 0.02),
                level + 1.08,
                z + 0.104,
                0.048,
                2.16,
                0.055,
                "#ded7c5",
            )
        pane = size * (0.32 if kind == "ramp" else 0.64)
        glassH = 0.45 if s.get("rail") else 1.25
        box(x, level + 1.43, z + 0.105, pane, glassH, 0.038, "#415051")
        box(x + 0.34 * size, level + 0.96, z + 0.15, 0.061, 0.17, 0.086, "#b48d57")
        if kind == "ramp":
            box(
                x - size * 0.28,
                level + 1.11,
                0.117,
                size * 0.29,
                1.91,
                0.066,
                "#514b46",
            )
            box(x, level + 2.24, 0.3, size + 0.18, 0.14, 0.66, stone)
    center = u * w
    opening = s.get("opening", right - left)
    if not 0 <= left < right <= w or not left <= center <= right:
        raise ValueError("Invalid landing bounds")

    def flight(lip, end, head, n, base):
        run = (end - lip) / (n - 1)
        drop = (head - base) / n
        if not 0 < min(lip, end) < max(lip, end) < w or not 0.1 < drop < 0.24:
            raise ValueError("Invalid side flight")
        for j in range(n + 1):
            x = lip + min(j, n - 1) * run
            y = head - j * drop
            m["edges"].append([[x, y, 0.22], [x, y, depth]])
            if 0 < j < n:
                box(
                    x - run / 2,
                    y - 0.038,
                    (depth + 0.22) / 2,
                    abs(run) + 0.008,
                    0.076,
                    depth - 0.22,
                    "#514139",
                )
        for z in (0.24, depth - 0.02):
            rail([lip, head, z], [end, base + drop, z])
            m["rods"].append(
                [[lip, head - 0.1, z], [end, base + 0.03, z], 0.125, "#534e4b"]
            )

    if kind == "side":
        sign = s["side"]
        lip = left if sign < 0 else right
        end = lip + sign * s["run"]
        opening = depth - 0.22
        center = end + sign * min(0.31, opening * 0.22)
        if center < opening / 2 or center > w - opening / 2:
            raise ValueError("Lateral stairs outside frontage")
        box(
            (left + right) / 2,
            top - 0.1,
            depth / 2,
            right - left,
            0.2,
            depth,
            "#dbd6c9",
        )
        rail([left, top, depth], [right, top, depth])
        far = right if sign < 0 else left
        rail([far, top, 0.1], [far, top, depth])
        flight(lip, end, top, count, grade)
        box(center, grade - 0.03, depth / 2, opening, 0.06, depth, "#bbb2a0")
    elif kind == "ramp":
        mid = (left + right) / 2
        center = mid
        box(mid, (top + grade) / 2, depth / 2, right - left, top - grade, depth, stone)
        for x in (left, right):
            start = [x, grade, depth]
            finish = [x, grade - ground["slope"], ground["walk"]]
            m["edges"].append([start, finish])
            rail(start, finish, 0.78)
        line(mid, top, depth, right - left)
        line(mid, grade, depth, right - left)
        garage = s["garage"]
        border = left if garage < 0 else right
        g = abs(w * (garage + 1) / 2 - border)
        x = border + garage * g / 2
        base = grade - ground["drop"]
        m["garage"] = {"center": x, "width": g, "base": base}
        box(x, base + 1.03, 0.083, g - 0.12, 2.06, 0.14, "#724537")
        for j in range(1, 8):
            box(x, base + j * 0.252, 0.161, g - 0.18, 0.018, 0.02, "#52362e")
        box(x, base + 1.53, 0.17, g * 0.32, 0.18, 0.025, "#595654")
        box(x, base + 2.16, 0.57, g, 0.18, 1.16, stone)
        rail([x - g / 2, base + 2.25, 1.13], [x + g / 2, base + 2.25, 1.13])
    elif kind == "recess":
        for i, (f, size, level) in enumerate(doors):
            n = count - i
            rise = (level - grade) / n
            if not 0.09 < rise < 0.235:
                raise ValueError("Unsupported recess rise")
            for j in range(n):
                lip = depth + j * 0.248
                y = level - j * rise
                box(w * f, (y + grade) / 2, lip / 2, size + 0.23, y - grade, lip, stone)
                line(w * f, y, lip, size + 0.23)
            if i == 0:
                x = w * f + size / 2 + 0.1
                rail([x, level, depth], [x, grade + rise, lip])
        depth += 0.248 * (count - 1)
    elif kind == "single":
        box(
            (left + right) / 2,
            (top + grade) / 2,
            depth / 2,
            right - left,
            top - grade,
            depth,
            stone,
        )
        line(center, top, depth, opening)
        line(center, grade, depth, opening)
        if s.get("rail"):
            for x, k in ((left, -1), (right, 1)):
                rail([x, top, 0.06], [x, top, depth])
                rail([x, top, depth], [center + k * opening / 2, top, depth])
    else:
        raise ValueError("Unrecognized entrance")
    if "upper" in s:
        upper = s["upper"]
        head = upper["height"]
        box(
            (left + right) / 2,
            head - 0.094,
            depth / 2,
            right - left,
            0.188,
            depth,
            "#e3e0da",
        )
        rail([left, head, depth], [right, head, depth])
        box(
            right,
            grade + (head - grade) / 2,
            depth - 0.04,
            0.08,
            head - grade,
            0.08,
            iron,
        )
        x = upper["door"] * w
        box(x, head + 1.095, 0.05, 0.92, 2.19, 0.10, s["tone"])
        box(x, head + 1.38, 0.115, 0.51, 0.75, 0.04, "#475963")
        if upper.get("turn"):
            box(left, (head + grade) / 2, depth - 0.04, 0.08, head - grade, 0.08, iron)
            corner = left + upper["run"]
            span = depth - 0.22
            n = upper["turn"]
            rise = (head - grade) / (n + upper["count"])
            level = grade + n * rise
            flight(left, corner, head, upper["count"], level)
            mid = corner - span / 2
            box(mid, level - 0.06, depth - span / 2, span, 0.12, span, stone)
            rail([corner - span, level, 0.22], [corner - span, level, depth])
            rail([corner - span, level, 0.22], [corner, level, 0.22])
            for j in range(1, n):
                z = depth + j * 0.255
                y = level - rise * j
                box(mid, y - 0.037, z - 0.1275, span, 0.074, 0.26, stone)
                line(mid, y, z, span)
            line(mid, grade, z, span)
            for x in [corner - span, corner]:
                rail([x, level, depth], [x, grade + rise, z])
                m["rods"].append(
                    [[x, level - 0.08, depth], [x, grade + 0.02, z], 0.095, iron]
                )
        else:
            flight(right, right + upper["run"], head, upper["count"], grade)
    m["porch"] = {
        "entry": center,
        "height": top,
        "steps": count,
        "grade": grade,
        "toe": depth,
        "opening": opening,
    }
    terrain(m, w, {**ground, "toe": depth})


def diagonal(c):
    """Look for a long diagonal with the same direction in two wall views."""
    from neighbourhood.block_visual import ROOT

    detector = cv.createLineSegmentDetector(cv.LSD_REFINE_STD)
    votes = []
    for v in views(c):
        im = cv.imread(str(ROOT / v["file"]), cv.IMREAD_GRAYSCALE)
        scale = im.shape[1] / c["house"]["width"]
        crop = im[-round(scale * 4.7) :]
        lines = detector.detect(crop)[0]
        directions = set()
        if lines is not None:
            for a, b, x, y in lines.reshape(-1, 4):
                dx, dy = (x - a) / scale, (y - b) / scale
                if (
                    abs(dx) > 1.2
                    and 0.47 < abs(dy / dx) < 1.19
                    and max(b, y) > crop.shape[0] * 0.42
                ):
                    directions.add(1 if dx * dy > 0 else -1)
        votes.extend(directions)
    winners = [s for s in (1, -1) if votes.count(s) >= 2]
    return winners[0] if len(winners) == 1 else None


def similarity(a, b):
    """Compare façade gradient grids in both orientations to allow mirrored units."""
    scores = []
    for grid in (b, b[:, :, ::-1, :][:, :, :, [0, 5, 4, 3, 2, 1]]):
        corr = a.reshape(len(a), -1) @ grid.reshape(len(grid), -1).T
        scores.append(float(corr.max(axis=1).mean()))
    return max(scores)


def project(points, view, w, top=TOP):
    x, y, d = view["pose"]
    return [
        [
            (u * d - x * z) / (d - z) * 660 / w,
            (top - (h * d - y * z) / (d - z)) * 660 / w,
        ]
        for u, h, z in points
    ]


def driveway(points, width, setback):
    """Separate a driveway from a raised approach where both reach sidewalk grade."""
    from neighbourhood.block_grade import sample

    if setback < 3 or width < 4.5:
        return None
    near = [sample(points, x * width, 1.1) for x in (0.18, 0.82)]
    end = [sample(points, x * width, setback + 0.68) for x in (0.18, 0.82)]
    if any(h is None for h, n in near + end):
        return None
    low = int(near[0][0] > near[1][0])
    high = 1 - low
    if abs(end[0][0] - end[1][0]) > 0.16:
        return None
    if end[low][0] - near[low][0] < 0.38 or near[high][0] - near[low][0] < 0.45:
        return None
    # Use the inside shoulder of the upper path and exclude the garage apron.
    x = width * (0.405 if low else 0.69)
    upper = points[abs(points[:, 2] - near[high][0]) < 0.24]
    path, n = sample(upper, x, 1.1)
    if path is None:
        return None
    return {
        "side": 2 * low - 1,
        "drop": round(path - near[low][0], 3),
        "path": round(path, 3),
        "support": n,
        "apron": near[low][1],
    }


def ramp_template(c, drive, seed):
    """Adapt the surveyed ramp to the garage side and photograph of a second house."""
    w = c["house"]["width"]
    x = 0.59 if drive["side"] > 0 else 0.615
    # A bright sill runs across the base of the entrance frame.
    ys = np.arange(round(660 * 1.43 / w), round(660 * 1.77 / w))
    energy = []
    for v in views(c):
        image = extended(v, w)
        gray = cv.cvtColor(image, cv.COLOR_BGR2GRAY)
        edge = cv.Sobel(gray, cv.CV_32F, 0, 1)
        response = np.clip(
            abs(edge[:, int((x - 0.082) * 660) : int((x + 0.082) * 660)]), 0, 95
        ).mean(1)
        energy.append(np.convolve(response, [0.25, 0.5, 0.25], mode="same")[ys])
    strength = np.sort(energy, axis=0)[-2:].mean(0)
    # The kickplate also makes a horizontal edge. Prefer a strong lower seam
    # when it agrees with the measured threshold in the reference house.
    target = seed["doors"][0][2]
    y = int(ys[np.argmax(strength * np.exp(-0.5 * ((ys - target) / 17) ** 2))])
    return {
        **seed,
        "pilot": False,
        "doors": [[round(x * 660), seed["doors"][0][1], y]],
        "span": [x - 0.134, x + 0.134],
        "garage": drive["side"],
        "note": "LiDAR separates the garage and footpath. Approach width and railings follow the reference entrance.",
    }


def survey(c, s, face, cloud):
    from neighbourhood.block_grade import face_points, profile

    w = c["house"]["width"]
    center = s["doors"][0][0] * w / 660
    toe = s["depth"]
    if s["kind"] == "side":
        center = w * s["span"][int(s["side"] > 0)] + s["side"] * (s["run"] + 0.31)
    if s["kind"] == "recess":
        toe += (s["count"] - 1) * 0.248
    points = face_points(cloud, face)
    if s["kind"] == "ramp":
        from neighbourhood.block_grade import sample

        drive = driveway(points, w, face["setback"])
        if not drive or drive["side"] != s["garage"]:
            return None
        walk = face["setback"] + 0.68
        sidewalk, n = sample(points, center, walk)
        if sidewalk is None:
            return None
        slope = round(drive["path"] - sidewalk, 3)
        if not 0 < slope < 0.36:
            return None
        return {
            **drive,
            "walk": walk,
            "toe": toe,
            "sidewalk": sidewalk,
            "slope": slope,
            "support": [drive["support"], n],
        }
    return profile(points, center, toe, face["setback"])


def comparison(c, s, m, ground):
    from neighbourhood.block_terrain import house_row

    h = c["house"]
    w = h["width"]
    assemble(m, w, s, ground)
    audit = c["views"]["audit"][:1]
    cameras = views(c) + audit
    if len({v["id"] for v in cameras}) != len(cameras):
        raise ValueError("Duplicate camera")
    top = 7.0 if "upper" in s else TOP
    row = house_row(h, cameras, [h["current"], m], s["note"], measured=False, top=top)
    row["access"] = {
        "ramp": "Sloped approach",
        "single": "One rise",
        "side": "Lateral stairs",
        "recess": "Recessed doors",
    }[s["kind"]]
    if "upper" in s:
        row["access"] = "Upper lateral stair"
        row["upper"] = True
    for v, photo in zip(cameras, row["photos"], strict=True):
        photo["outline"] = [project(points, v, w, top) for points in m["edges"]]
        photo["audit"] = v in audit
    return row


def run(street):
    import csv

    from neighbourhood.block_grade import WORK, cases, ground_cloud
    from neighbourhood.block_terrain import gallery, shells
    from neighbourhood.block_visual import ROOT, STREET, rails

    inputs = {
        c["house"]["name"]: c for c in cases() if c["house"]["name"].endswith(STREET)
    }
    faces = {
        f["address"]: f
        for f in read(ROOT / "runs/blocks-dense/targets.json")
        if f["address"] in inputs
    }
    WORK.mkdir(exist_ok=True)
    cloud = ground_cloud(faces.values())
    from neighbourhood.block_terrain import run as rebuild_terrain

    prior = rebuild_terrain(True) if street else {}
    previous = (
        read(WORK / "street.json")
        if street
        else {k: {"note": "", "status": "hold"} for k in inputs}
    )
    refs = {k: s["kind"] for k, s in reviews.items() if s.get("pilot")}
    vectors = {k: descriptor(c) for k, c in inputs.items()}
    from neighbourhood.block_grade import face_points

    seed = next(reviews[k] for k, v in refs.items() if v == "ramp")
    specs = dict(reviews)
    records = {}
    edits = {}
    for k, c in inputs.items():
        s = reviews.get(k)
        w = c["house"]["width"]
        scores = {
            kind: round(similarity(vectors[k], vectors[ref]), 4)
            for ref, kind in refs.items()
            if k != ref
        }
        best = max(scores, key=scores.get)
        record = records[k] = {
            "status": "prior fit" if previous[k]["status"] == "fit" else "hold",
            "scores": scores,
            "match": best,
            "note": previous[k]["note"],
        }
        direction = diagonal(c)
        if direction:
            record.update(diagonal=direction, match="side")
            print("Diagonal", k, direction)
        drive = driveway(face_points(cloud, faces[k]), w, faces[k]["setback"])
        if drive:
            record.update(driveway=drive, match="ramp")
            print("Split grade", k, drive)
            if (
                street
                and not s
                and previous[k]["status"] != "fit"
                and not c["house"]["shop"]
                and 5.6 < w < 7.1
            ):
                specs[k] = s = ramp_template(c, drive, seed)
        if not s or (not street and k not in refs):
            continue
        if previous[k]["status"] == "fit":
            raise ValueError("Would replace accepted stairs")
        ground = survey(c, s, faces[k], cloud)
        record.update(
            kind="side" if s.get("upper") else s["kind"], note=s["note"], ground=ground
        )
        if not ground or len(views(c)) < 2:
            record["status"] = "insufficient support"
            continue
        record["doors"] = s["doors"]
        edit = edits[k] = {"bays": bays(s, w)}
        if "upper" in s:
            up = s["upper"]
            edit["bays"].append([up["door"], 0.94, up["height"]])
            edit["landing"] = s["span"]
        if s["kind"] == "ramp":
            left, right = [w * f for f in s["span"]]
            a, b = (0, left) if s["garage"] < 0 else (right, w)
            edit["garage"] = [(a + b) / 2, b - a, edit["bays"][0][2] - s["lip"] + 1.46]
        record["status"] = (
            "pilot" if k in refs else ("reviewed" if k in reviews else "automatic ramp")
        )
    for kind in refs.values():
        best = sorted(
            [k for k in records if k not in refs],
            key=lambda k: -records[k]["scores"][kind],
        )
        print(kind, [k.split()[0] for k in best[:6]])
    models = shells(edits)
    houses = []
    for k, s in specs.items():
        if k not in edits:
            continue
        houses.append(comparison(inputs[k], s, models[k], records[k]["ground"]))
        print(k, records[k]["ground"]["slope"])
    out = Path.home() / "Downloads"
    if street:
        for k, h in sorted(prior.items()):
            houses.append(dict(h, access="Straight stairs"))
    gallery(
        houses,
        out / ("Montreal3D-Access.html" if street else "Montreal3D-Access-Pilot.html"),
    )
    rails.save(WORK / "access.json", records)
    if street:
        with (out / "Montreal3D-Access.csv").open(
            "w", encoding="utf-8-sig", newline=""
        ) as f:
            writer = csv.writer(f)
            writer.writerow(
                [
                    "Address",
                    "Decision",
                    "Reviewed family",
                    "Nearest example (suggestion only)",
                    "Garage drop (m)",
                    "Diagonal direction",
                    "Review",
                ]
            )
            for k, r in sorted(records.items()):
                writer.writerow(
                    [
                        k,
                        r["status"],
                        r.get("kind"),
                        r["match"] if k not in refs else "",
                        r.get("driveway", {}).get("drop"),
                        r.get("diagonal"),
                        r["note"],
                    ]
                )
    print(len(records), "screened", len(houses), "comparisons")


if __name__ == "__main__":
    import argparse
    import os

    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument("--street", action="store_true")
    run(parser.parse_args().street)
