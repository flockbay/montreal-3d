"""Joint frontage proposals from municipal wall and ground projections."""

from collections import defaultdict
from functools import lru_cache
import json
import cv2 as cv
import numpy as np
from neighbourhood.avenue_gardens import CACHE, WORK, read, projection, photos

OUT = WORK / "yards"
SCALE = 64


def planes(site, full, meta):
    width = site["width"]
    count = round(width * SCALE)
    xy = np.linspace(site["b"], site["a"], count)
    dx, dy = (xy[-1] - xy[0]) / width
    pose, heading = projection.camera(meta)
    rot = projection.camera_rotation(meta)

    def crop(xy, z):
        u, v = projection.project(xy, z, pose, heading)
        return projection.sample(
            full,
            *projection.source_uv(
                np.broadcast_to(u, v.shape).astype("f"), v.astype("f"), rot
            ),
        )

    wall = crop(xy, (256 - np.arange(288))[:, None] / SCALE)
    d = np.arange(max(1, round((site["depth"] + 0.21) * SCALE))) / SCALE
    ground = crop(xy[None, :, :] + (d[:, None] * np.array([-dy, dx]))[:, None, :], 0.03)
    return np.vstack([wall, ground])


def extract(study):
    OUT.mkdir(exist_ok=True)
    files = photos()
    jobs = defaultdict(list)
    for k, site in study.items():
        for camera in site["cameras"]:
            dest = OUT / f"{k}-{camera}.jpg"
            if not dest.exists():
                jobs[camera].append((site, dest))
    for camera, jobs_for_view in jobs.items():
        p = files[camera]
        meta = read(p)
        full = cv.imread(str(p.with_suffix(".jpg")))
        if full is None:
            raise ValueError(camera)
        for site, dest in jobs_for_view:
            if not cv.imwrite(str(dest), planes(site, full, meta)):
                raise OSError(dest)


def signals(image):
    """Paired vertical jambs, horizontal tread edges and clear paving in metric strips."""
    gray = cv.cvtColor(image, cv.COLOR_BGR2GRAY).astype("f")
    wall = cv.GaussianBlur(gray[:288], (5, 5), 1)
    gradient = np.abs(cv.Sobel(wall, cv.CV_32F, 1, 0, ksize=3) / 8)
    bands = []
    for band in np.array_split(gradient[60:192], 4):
        vertical = cv.dilate(band, np.ones((1, 5), "uint8"))
        bands.append(np.minimum(vertical / 12, 1).mean(axis=0))
    stable = np.array(bands)
    jamb = (stable.mean(axis=0) + stable.min(axis=0)) / 2
    pairs = np.zeros_like(jamb)
    for half in range(24, 38, 2):
        a, b = jamb[: -2 * half], jamb[2 * half :]
        score = 0.7 * np.minimum(a, b) + 0.3 * np.maximum(a, b)
        pairs[half:-half] = np.maximum(pairs[half:-half], score)
    wires = cv.blur(jamb[None, :], (35, 1))[0]
    door = np.maximum(0, pairs - 0.35 * wires)
    tread = cv.blur(wall, (38, 1))
    edges = np.abs(tread[4:] - tread[:-4])
    ground = image[288:]
    sat = cv.cvtColor(ground, cv.COLOR_BGR2HSV)[:, :, 1]
    roughness = np.abs(gray[288:] - cv.blur(gray[288:], (9, 9)))
    paving = (
        (sat < 50) & (roughness < 6) & (gray[288:] > 65) & (gray[288:] < 218)
    ).astype("f")
    return (
        cv.GaussianBlur(door[None, :], (15, 1), 3)[0],
        edges,
        cv.blur(paving, (32, 1)).mean(axis=0),
    )


@lru_cache(maxsize=128)
def obstruction(k, check, camera):
    from neighbourhood.avenue_gardens import pixels, examples, scores, learn

    keys = tuple(i for i, v in examples().items() if i != k and v[0] != check)
    return scores(pixels(k, camera), 28, learn(keys))[:4, :, 3].mean(axis=0)


def evidence(site, k):
    views = {}
    for camera in site["cameras"]:
        if camera == site["check"]:
            continue
        img = cv.imread(str(OUT / f"{k}-{camera}.jpg"))
        if img is None:
            raise ValueError(camera)
        reliability = min(1, (site["views"][camera]["ppm"] / 65) ** 1.5)
        door, steps, walk = signals(img)
        if site["views"][camera]["ppm"] >= 40:
            occlusion = obstruction(k, site["check"], camera)
            walk = walk * np.interp(
                np.linspace(0, 27, len(walk)),
                np.arange(28),
                np.clip(1.5 - occlusion * 2, 0, 1),
            )
        views[camera] = (door * reliability, steps * reliability, walk * reliability)
    return views


def openings(views):
    """Vote across cameras, allowing small horizontal errors in the wall position."""
    profiles = np.stack([v[0] for v in views.values()])
    near = cv.dilate(profiles, np.ones((1, 25), "uint8"))
    confidence = np.sort(0.35 * profiles + 0.65 * near, axis=0)[-4:].mean(axis=0)
    steps = np.stack([v[1][145:260] for v in views.values()])
    walk = np.sort(np.stack([v[2] for v in views.values()]), axis=0)[-3:].mean(axis=0)
    candidates = []
    for i in range(26, len(confidence) - 26, 4):
        if confidence[i] < 0.36:
            continue
        good = np.flatnonzero(near[:, i] > 0.35)
        if len(good) < 2:
            continue
        # Each nosing advances towards the camera, increasing apparent rise.
        profile = np.minimum(steps[good, :, i - 6 : i + 7].mean(axis=2) / 28, 1)
        peaks = cv.dilate(profile, np.ones((1, 7), "uint8"))
        support = np.sort(peaks, axis=0)[-4:].mean(axis=0)
        # Repeated horizontal lines with a common pitch, below the door sill.
        options = []
        for pitch in range(13, 19):
            for n in range(1, 5):
                start = np.arange(max(0, 83 - n * pitch), min(87, 115 - n * pitch))
                if not len(start):
                    continue
                sequence = support[start[:, None] + np.arange(n + 1) * pitch]
                scores = sequence.mean(axis=1) + 0.35 * sequence.min(axis=1) + 0.018 * n
                options.append((float(max(scores)), n))
        edge, count = max(options)
        score = 0.69 * confidence[i] + 0.18 * edge + 0.13 * walk[i]
        candidates.append(
            dict(
                u=round(i / len(confidence), 4),
                score=round(float(score), 3),
                views=[list(views)[j] for j in good],
                risers=count,
                edge=round(edge, 2),
                walk=round(float(walk[i]), 2),
            )
        )
    return candidates


def routes(width, depth, doors, beds, gates):
    if depth < 1.25 or depth > 10:
        return []
    gaps = []
    end = 0
    for a, b, *_ in sorted(beds) + [[1, 1]]:
        if 0.78 <= (a - end) * width <= 2.25:
            gaps.append((end, a))
        end = max(end, b)
    candidates = []
    for door in doors:
        u = door["u"]
        nearby = [(a, b) for a, b in gaps if a <= u <= b]
        gate = next(
            (
                g
                for g in gates
                if abs((g["start"] + g["end"]) / 2 - u) * width < 0.54
                and len(g["support"]) >= 2
            ),
            None,
        )
        if gate:
            nearby = [(gate["start"], gate["end"])]
        walk = 1.04
        quality = door["score"]
        if nearby:
            a, b = nearby[0]
            walk = min(1.35, max(0.85, (b - a) * width - 0.1))
            quality += 0.19 - 0.32 * abs((a + b) / 2 - u) * width
        if gate:
            quality += 0.08
        half = walk / width / 2
        u = max(half, min(1 - half, u))
        overlap = sum(max(0, min(u + half, b) - max(u - half, a)) for a, b, *_ in beds)
        quality -= 0.28 * overlap / (2 * half)
        if (
            not nearby
            and len(door["views"]) >= 4
            and door["edge"] >= 0.95
            and door["walk"] >= 0.55
        ):
            # For an open yard a strong frame near the central bay can stand alone.
            quality += max(0, 0.14 - 0.12 * abs(u - 0.5) * width)
        if quality < 0.72:
            continue
        n = door["risers"]
        landing = min(1.42, depth - 0.45 - 0.28 * (n - 1))
        if landing < 0.7:
            continue
        candidates.append(
            dict(
                door,
                center=u,
                width=walk,
                left=u - half,
                right=u + half,
                landing=landing,
                gate=gate,
                quality=round(quality, 3),
            )
        )
    chosen = []
    for item in sorted(candidates, key=lambda d: -d["quality"]):
        if all(
            item["left"] >= r["right"] + 0.18 / width
            or item["right"] <= r["left"] - 0.18 / width
            for r in chosen
        ):
            chosen.append(item)
    return sorted(chosen, key=lambda d: d["u"])


def trim(spans, routes, width):
    for a, b, *extra in spans:
        for route in routes:
            if a < route["left"] and (min(b, route["left"]) - a) * width >= 0.3:
                yield [a, min(b, route["left"]), *extra]
            a = max(a, route["right"])
        if (b - a) * width >= 0.3:
            yield [a, b, *extra]


def plantings(beds):
    edges = sorted({x for a, b, _ in beds for x in (a, b)})
    result = []
    for left, right in zip(edges, edges[1:]):
        height = max((h for a, b, h in beds if a <= left and right <= b), default=0)
        if not height:
            continue
        if result and result[-1][1] == left and result[-1][2] == height:
            result[-1][1] = right
        else:
            result.append([left, right, height])
    return result


def levels(fitted, views):
    """Look for aligned frame and panel edges above the car occlusion band."""
    for r in fitted:
        r.update(rise=17 * r["risers"], levelViews=[])
    if len(fitted) != 2:
        return
    matching = []
    for camera, (door, edges, _) in views.items():
        lines = []
        for route in fitted:
            x = round(route["center"] * len(door))
            band = edges[12:131, x - 9 : x + 10].mean(axis=1)
            peaks = cv.dilate(band[:, None], np.ones((15, 1), "uint8")).ravel()
            lines.append(np.flatnonzero((peaks == band) & (band > 14)))
        a, b = lines
        common = [i for i in a if np.any(abs(b - i) <= 4)]
        if len(common) >= 3 and common[-1] - common[0] > 44:
            matching.append(camera)
    if len(matching) >= 2:
        count = round(np.mean([r["risers"] for r in fitted]))
        for route in fitted:
            route.update(
                levelViews=matching,
                independentRisers=route["risers"],
                rise=17 * count,
                risers=count,
            )


def landings(routes, views, width):
    """Join adjacent pads where a horizontal slab edge spans the space between doors."""
    for r in routes:
        r.update(deckStart=r["left"], deckEnd=r["right"])
    if len(routes) != 2 or not routes[0]["levelViews"]:
        return []
    l, r = routes
    if (r["left"] - l["right"]) * width > 3:
        return []
    matching = []
    for camera in l["levelViews"]:
        _, edges, _ = views[camera]
        a, b = [round(v * edges.shape[1]) for v in (l["right"], r["left"])]
        band = edges[161:226, a:b]
        if band.size and (band > 12).mean(axis=1).max() > 0.72:
            matching.append(camera)
    if len(matching) >= 2:
        # Put the return next to the outer walk, leaving the larger deck inboard.
        side = l["right"] if l["left"] < 1 - r["right"] else r["left"]
        l["deckEnd"] = r["deckStart"] = side + np.sign(0.5 - side) * 0.1 / width
    return matching


def fit(k, site, detection):
    views = evidence(site, k)
    if (
        set(views) != set(detection["views"]) - {site["check"]}
        or site["check"] in detection["sources"]
    ):
        raise ValueError("Mismatched views")
    width = site["width"]
    beds = [
        [b["start"], b["end"], b.get("height", 0.31)]
        for key in ("beds", "ground")
        for b in detection[key]
    ]
    bounds = [[b["start"], b["end"]] for b in detection["fences"]]
    beds = plantings(beds)
    fitted = routes(width, site["depth"], openings(views), beds, detection["gates"])
    levels(fitted, views)
    return dict(
        slabViews=landings(fitted, views, width),
        sources=list(views),
        routes=fitted,
        beds=list(trim(beds, fitted, width)),
        bounds=list(
            trim(
                align_fences(bounds, beds, detection["profile"][1], width),
                fitted,
                width,
            )
        ),
        gates=[r["gate"] for r in fitted if r["gate"]],
    )


def align_fences(intervals, beds, profile, width):
    """Extend a partially obscured rail to a nearby bed edge with continuous support."""

    def supported(a, b):
        signal = profile[round(len(profile) * a) : round(len(profile) * b)]
        return (
            (b - a) * width < 1
            and bool(signal)
            and min(signal) >= 0.30
            and np.mean(signal) >= 0.35
        )

    fitted = []
    for a, b in intervals:
        for l, r, _ in beds:
            if l < a < r and supported(l, a):
                a = l
            if l < b < r and supported(b, r):
                b = r
        if fitted and fitted[-1][1] >= a:
            fitted[-1][1] = max(fitted[-1][1], b)
        else:
            fitted.append([a, b])
    return fitted


def scan(study):
    cv.setNumThreads(2)
    extract(study)
    detections = read(CACHE / "detections.json")
    results = {}
    for k, s in study.items():
        results[k] = fit(k, s, detections[k])
        print(k, len(results[k]["routes"]), flush=True)
    return results


def paving_views(key, site, x, width, start, end):
    support = []
    for camera in site["cameras"]:
        if camera == site["check"]:
            continue
        file = OUT / f"{key}-{camera}.jpg"
        im = cv.imread(str(file))
        if im is None:
            raise ValueError(file)
        cx = im.shape[1] / 2 + x * SCALE
        radius = width * 0.35 * SCALE
        # Exclude the sidewalk itself and sample both halves of the connection.
        patch = im[
            288 + round((start + 0.21) * SCALE) : 288 + round((end + 0.09) * SCALE),
            max(0, round(cx - radius)) : round(cx + radius),
        ]
        if min(patch.shape[:2]) < 6:
            continue
        gray = cv.cvtColor(patch, cv.COLOR_BGR2GRAY).astype("f")
        saturation = cv.cvtColor(patch, cv.COLOR_BGR2HSV)[:, :, 1]
        smooth = np.abs(gray - cv.blur(gray, (9, 9))) < 6
        clear = smooth & (saturation < 53) & (gray > 55) & (gray < 214)
        if (
            site["views"][camera]["ppm"] >= 40
            and min(p.mean() for p in np.array_split(clear, 2)) > 0.65
        ):
            position = round(28 * (0.5 + x / site["width"]))
            occlusion = obstruction(key, site["check"], camera)
            if occlusion[max(0, position - 3) : position + 3].mean() < 0.5:
                support.append(camera)
    return support


def connect(rows, sites, district, confirmed=None):
    """Extend front-facing stair feet with corroborated paving to the sidewalk."""
    import shapely as sh
    from neighbourhood.avenue_access import sidewalk_depth, point

    walks = sh.STRtree([sh.Polygon(p[0], p[1:]) for p in district["walk"]])
    roads = sh.STRtree([sh.Polygon(p[0], p[1:]) for p in district["road"]])
    added = {}
    for row in rows:
        k = row["name"][:4]
        site = sites[k]
        evidence = (confirmed or {}).get(k)
        if not row["flight"] or (site["split"] and not evidence) or "rampRails" in row:
            continue
        a, b = row["flight"][-1]
        if max(abs(a[1]), abs(b[1])) > 0.01 or abs(a[2] - b[2]) > 0.2:
            continue
        width = max(0.8 if evidence else 0, abs(a[0] - b[0]))
        x = (a[0] + b[0]) / 2
        if not 0.75 <= width <= 1.45 or abs(x) + width / 2 > site["width"] / 2:
            continue
        occupied = [(-u, w) for u, w in row.get("paving", [])]
        for i in ([row["path"], *row.get("paths", [])] if "path" in row else []):
            box = row["boxes"][i]
            occupied.append((box[0], box[3]))
        if any(abs(u - x) < (w + width) / 2 + 0.05 for u, w in occupied):
            continue
        start = min(a[2], b[2])
        xs = [x - width / 2, x, x + width / 2]
        ends = [sidewalk_depth(row, walks, u) for u in xs]
        end = min(ends)
        if not 0.36 < end - start < 4 or max(ends) - end > 0.3:
            continue
        points = [point(row, [u, 0, z]) for u, t in zip(xs, ends) for z in (start, t)]
        if len(roads.query(sh.MultiPoint(points).convex_hull, predicate="intersects")):
            continue
        support = evidence or paving_views(k, site, x, width, start, end)
        if len(support) < 2:
            continue
        index = len(row["boxes"])
        if "path" in row:
            row.setdefault("paths", []).append(index)
        else:
            row["path"] = index
        row["boxes"].append(
            [x, -0.01, (start + end) / 2, width, 0.03, end - start, "#b3ac9c"]
        )
        added[k] = dict(support=support, length=end - start, x=x, width=width)
    return added


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--address")
    args = parser.parse_args()
    study = read(CACHE / "sites.json")
    if args.address:
        study = {args.address: study[args.address]}
    result = scan(study)
    (OUT / f"{args.address or 'fits'}.json").write_text(json.dumps(result, indent=2))
