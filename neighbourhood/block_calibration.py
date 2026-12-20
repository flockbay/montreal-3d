"""Joint image-plane registration in a municipal wall frame, with separate stair checks."""

import itertools

import cv2 as cv
import numpy as np
from scipy.optimize import least_squares

from neighbourhood.block_occlusion import (
    OUT,
    ROOT,
    TOP,
    WORK,
    W,
    cases,
    inventory,
    projection,
    read,
)

CACHE = WORK / "calibration"
PILOT = ("7400 avenue De Chateaubriand", "7465–7467 avenue De Chateaubriand")


def solve(n, edges):
    """Solve pairwise displacements together, fixing the first view as origin."""
    connected = {0}
    for _ in range(n):
        for i, j, *_ in edges:
            if i in connected or j in connected:
                connected.update((i, j))
    if len(connected) == 1:
        return {0: [0.0, 0.0]}
    ids = sorted(connected)
    eq = [e for e in edges if e[0] in connected]
    delta = np.array([e[2:4] for e in eq])
    weights = np.sqrt(np.clip([e[-1] for e in eq], 2, 70) / 15)[:, None]
    mat = np.zeros((len(eq), len(ids)))
    for k, (i, j, *_) in enumerate(eq):
        mat[k, ids.index(i)] = -1
        mat[k, ids.index(j)] = 1
    mat = mat[:, 1:]
    initial = np.linalg.lstsq(mat * weights, delta * weights, rcond=None)[0]

    def fun(x):
        return ((mat @ x.reshape(-1, 2) - delta) * weights).ravel()

    result = least_squares(fun, initial.ravel(), loss="soft_l1", f_scale=2.5)
    # A false match is a two-dimensional displacement. Reject both components
    # together so a gross horizontal outlier cannot pull the vertical solution.
    keep = np.linalg.norm(mat @ result.x.reshape(-1, 2) - delta, axis=1) < 15
    if not keep.all():
        return solve(n, [e for e, good in zip(eq, keep, strict=True) if good])
    return dict(
        zip(ids, [[0.0, 0.0]] + result.x.reshape(-1, 2).round(2).tolist(), strict=True)
    )


def peak(points, delta):
    if len(points) < 5:
        return None
    # Limit votes from repeated corners in the same small patch.
    keep = np.unique(np.floor(points / 14), axis=0, return_index=True)[1]
    d = delta[keep]
    if len(d) < 5:
        return None
    support = np.linalg.norm(d[None, :, :] - d[:, None, :], axis=-1) < 9
    counts = support.sum(1)
    best = counts.argmax()
    hit = support[best]
    if hit.sum() < 5 or np.linalg.norm(np.ptp(points[keep][hit], axis=0)) < 96:
        return None
    if np.any(
        (counts >= 0.85 * counts[best]) & (np.linalg.norm(d - d[best], axis=1) > 18)
    ):
        return None
    return [*np.median(d[hit], axis=0).astype(float).tolist(), int(hit.sum())]


def attach(offsets, edges):
    proposals = [
        [*np.add(offsets[i], [dx, dy]), min(weight, 60)]
        for i, _, dx, dy, weight in edges
        if i in offsets
    ]
    if len(proposals) < 2:
        return None
    a = np.array(proposals)
    nearby = np.linalg.norm(a[:, None, :2] - a[None, :, :2], axis=2) < 13
    consensus = nearby[np.argmax(nearby @ a[:, 2])]
    if consensus.sum() < 2 or a[consensus, 2].sum() < 0.55 * a[:, 2].sum():
        return None
    return (
        np.average(a[consensus, :2], weights=a[consensus, 2], axis=0).round(2).tolist()
    )


def error(lines, labels):
    return round(
        float(
            np.mean(
                [
                    np.linalg.norm(np.subtract(lines[j][p], [x, y]))
                    for j, p, x, y in labels
                ]
            )
        ),
        2,
    )


def features(image, height):
    # Restrict the input itself so SIFT descriptor windows cannot see the lower flight.
    crop = image[: round(image.shape[0] * (1 - 3.25 / height))]
    if height < 4 or crop.size == 0:
        return None
    enhanced = cv.createCLAHE(2.5, (8, 8)).apply(crop)
    pts, desc = cv.SIFT_create(
        nfeatures=2000, contrastThreshold=0.009
    ).detectAndCompute(enhanced, None)
    if desc is None or len(pts) < 6:
        return None
    small = cv.resize(
        enhanced,
        (330, round(330 * len(enhanced) / image.shape[1])),
        interpolation=cv.INTER_AREA,
    )
    return np.float32([p.pt for p in pts]) * W / image.shape[1], desc, small


def patches(a, b):
    points = []
    delta = []
    size = 51
    for y in np.linspace(0, len(a) - size, 4, dtype=int):
        if y < 0:
            return None
        for x in np.linspace(0, a.shape[1] - size, 6, dtype=int):
            tile = a[y : y + size, x : x + size]
            if tile.std() < 9:
                continue
            l, r = max(0, x - 121), x + size + 121
            t = max(0, y - 27)
            response = cv.matchTemplate(
                b[t : y + size + 27, l:r], tile, cv.TM_CCOEFF_NORMED
            )
            _, strength, _, (u, v) = cv.minMaxLoc(response)
            if strength < 0.6:
                continue
            response[max(0, v - 5) : v + 6, max(0, u - 5) : u + 6] = 0
            if response.max() > 0.91 * strength:
                continue
            points.append([x, y])
            delta.append([u + l - x, v + t - y])
    return peak(np.array(points) * 2, np.array(delta) * 2)


def matches(a, b):
    if a is None or b is None:
        return None
    points, ad, _ = a
    other, bd, _ = b
    pairs = cv.BFMatcher().knnMatch(ad, bd, k=2)
    ok = [(m.queryIdx, m.trainIdx) for m, n in pairs if m.distance < 0.79 * n.distance]
    if len(ok) < 6:
        return None
    left, right = np.array(ok).T
    delta = other[right] - points[left]
    keep = (abs(delta[:, 0]) < 245) & (abs(delta[:, 1]) < 57)
    return peak(points[left][keep], delta[keep])


def wall_key(face, camera):
    import hashlib

    key = repr((face["a"], face["b"], face["h"])).encode()
    return CACHE / f"wall-{hashlib.sha256(key).hexdigest()[:16]}-{camera}.jpg"


def wall(face, view, files):
    if "file" in view:
        return cv.imread(str(ROOT / view["file"]), 0)
    dst = wall_key(face, view["id"])
    if not dst.exists():
        src = files[view["id"]]
        meta = read(src)
        pose, heading = projection.camera(meta)
        u, v = projection.grid(face, np.array(pose), heading)
        image = cv.imread(str(src.with_suffix(".jpg")), 0)
        im = projection.sample(
            image, *projection.source_uv(u, v, projection.camera_rotation(meta))
        )
        if not cv.imwrite(str(dst), im, [1, 95]):
            raise OSError(dst)
    return cv.imread(str(dst), 0)


def calibrate(face, views, audit, files):
    cameras = views + ([audit] if audit else [])
    points = [features(wall(face, v, files), face["h"]) for v in cameras]
    edges = []
    for i, j in itertools.combinations(range(len(cameras)), 2):
        edge = matches(points[i], points[j])
        if edge is None and points[i] and points[j]:
            edge = patches(points[i][2], points[j][2])
        if edge:
            edges.append((i, j, *edge))
    train = [e for e in edges if e[1] < len(views)]
    check = [e for e in edges if e[1] == len(views)]
    shifts = solve(len(views), train)
    return shifts, attach(shifts, check), train, check


def inputs():
    CACHE.mkdir(exist_ok=True)
    idx = read(OUT / "views.json")
    faces = {r["address"]: r for r in read(ROOT / "runs/blocks-dense/targets.json")}
    from neighbourhood.block_grade import local
    from neighbourhood.block_occlusion import select

    files = inventory()
    cams = {k: projection.camera(read(path))[0] for k, path in files.items()}
    for i, c in enumerate(cases()):
        name = c["house"]["name"]
        if not name.endswith("avenue De Chateaubriand"):
            continue
        raw = c["views"]
        base = raw["dense"] + raw["check"]
        by_id = {v["id"]: v for v in base}
        views = [by_id.get(v["id"], v) for v in idx.get(str(i), base)]
        audit = next(iter(raw["audit"]), None)
        if str(i) not in idx:
            ids = select(
                cams, faces[name], list(by_id), {v["id"] for v in raw["audit"]}
            )
            for k in ids:
                if k in by_id:
                    continue
                x, d, h = local(np.array([cams[k]]), faces[name])[0]
                views.append({"id": k, "pose": [x, h, d]})
        if audit and audit["id"] in {v["id"] for v in views}:
            raise ValueError(name)
        yield i, c, faces[name], views, audit, files


def lines(deck, v, width):
    from neighbourhood.block_grade import trace

    return (
        np.asarray(trace(deck, v["pose"], width))
        + np.array(v.get("shift", [0, 0]))
        + [0, (TOP - 2.45) * W / width]
    )


def evidence(image):
    # Continuous horizontal edges distinguish treads from vertical railing bars.
    gray = cv.GaussianBlur(image, (3, 3), 0.75)
    gy = np.abs(cv.Sobel(gray, cv.CV_32F, 0, 1))
    gx = np.abs(cv.Sobel(gray, cv.CV_32F, 1, 0))
    strength = np.clip((gy - 0.55 * gx) / (25 + cv.blur(gx + gy, (25, 25))), 0, 2)
    field = cv.blur(strength, (9, 3))
    peak = cv.dilate(field, np.ones((11, 1), np.uint8))
    return np.pad(np.cumsum(peak, axis=1), ((0, 0), (1, 0)))


def levels(deck, bank, z, tread):
    # Keep measured image heights at both endpoints when the landing moves.
    if not any(v.get("lip") is not None for v, _ in bank):
        return deck["height"], deck["riser"]
    d = np.median([v["pose"][2] for v, _ in bank])
    y = np.median([v["pose"][1] for v, _ in bank])
    foot = deck["height"] - deck["steps"] * deck["riser"]
    top = y + (deck["height"] - y) * (d - z) / (d - deck["depth"])
    base = y + (foot - y) * (d - z - (deck["steps"] - 1) * tread) / (d - deck["toe"])
    return top, (top - base) / deck["steps"]


def score(bank, deck, width, x, z, tread):
    n = deck["steps"]
    result = []
    top, rise = levels(deck, bank, z, tread)
    scale = W / width
    for v, integral in bank:
        cx, cy, d = v["pose"]
        dx, dy = v["shift"]
        total = np.zeros_like(x, dtype=float)
        for j in range(n):
            depth = z + j * tread
            factor = d / (d - depth)
            mid = (cx + (x - cx) * factor) * scale + dx
            y = np.rint(
                (TOP - cy + (cy - top + rise * j) * factor) * scale + dy
            ).astype(int)
            span = deck["opening"] * factor * scale
            left = np.rint(mid - span * 0.5).astype(int)
            right = np.rint(mid + span * 0.5).astype(int)
            flank = np.rint(span * 0.31).astype(int)

            def sample(u, integral=integral, y=y):
                return integral[y.clip(0, len(integral) - 1), u.clip(0, W)]

            a = sample(left)
            b = sample(right)
            inside = (b - a) / span
            background = (a - sample(left - flank) + sample(right + flank) - b) / (
                2 * flank
            )
            total += np.where(
                (y > 0) & (y < len(integral)) & (left < W) & (right > 0),
                inside - 0.57 * background,
                0,
            )
        result.append(total / n)
    return np.stack(result)


def refine(deck, views, width, setback):
    """Leave out each image and its lip mark, holding the upper-wall solution fixed."""
    result = fit_flight(deck, views, width, setback)
    if result is None:
        return None
    result["omissions"] = []
    for i, (camera, _) in enumerate(views):
        other = fit_flight(deck, views[:i] + views[i + 1 :], width, setback)
        result["omissions"].append(
            {
                "without": camera.get("id", i),
                "toe": other and other["toe"],
                "depth": other and other["depth"],
            }
        )
    return result


def fit_flight(deck, views, width, setback):
    if len(views) < 2:
        return None
    if np.ptp([(v["pose"][0] - deck["entry"]) / v["pose"][2] for v, _ in views]) < 0.16:
        return None
    bank = [(v, evidence(im)) for v, im in views]
    lo = max(0.42, deck["depth"] - 1.25)
    hi = min(2.6, deck["depth"] + 1.25)
    half = deck["opening"] * 0.5
    n = deck["steps"] - 1
    x, z, t = np.mgrid[-0.48:0.481:0.04, lo:hi:0.04, 0.205:0.336:0.015].reshape(3, -1)
    x += deck["entry"]
    ok = (x > half) & (x < width - half) & (z + t * n < setback)
    if not ok.any():
        return None
    x, z, t = x[ok], z[ok], t[ok]
    values = score(bank, deck, width, x, z, t)
    merit = (
        values.mean(0)
        - 0.09 * (x - deck["entry"]) ** 2
        - 0.006 * (z - deck["depth"]) ** 2
        - 1.2 * (t - 0.27) ** 2
    )
    anchors = []
    for v, _ in bank:
        if v.get("lip") is None:
            continue
        cx, _, d = v["pose"]
        q = (v["lip"] - v["shift"][0]) * width / W
        anchors.append(np.hypot(x - (q + (cx - q) * z / d), 0.12) - 0.12)
    if anchors:
        merit -= 0.35 * np.mean(anchors, axis=0)
    best = merit.argmax()
    before = score(
        bank,
        deck,
        width,
        np.array([deck["entry"]]),
        np.array([deck["depth"]]),
        np.array([(deck["toe"] - deck["depth"]) / n]),
    )[:, 0]
    new = values[:, best]
    if (new > 0.11).sum() < 2 or new.mean() < before.mean() + 0.007:
        return None
    level, rise = levels(deck, bank, z[best], t[best])
    return {
        **deck,
        "height": round(float(level), 4),
        "riser": round(float(rise), 4),
        "entry": round(float(x[best]), 4),
        "depth": round(float(z[best]), 4),
        "toe": round(float(z[best] + t[best] * n), 4),
        "support": int((new > 0.11).sum()),
        "gain": round(float((new - before).mean()), 4),
    }


def validation(shifts, links):
    values = []
    for j, (i, _, x, y, _) in enumerate(links):
        if i not in shifts:
            continue
        check = attach(shifts, links[:j] + links[j + 1 :])
        if check is None:
            continue
        expected = np.add(shifts[i], [x, y])
        values.append([np.linalg.norm(expected), np.linalg.norm(check - expected)])
    if not values:
        return None
    before, after = np.median(values, axis=0)
    return {
        "links": len(values),
        "before": round(float(before), 2),
        "after": round(float(after), 2),
    }


def register_street(pilot=False):
    import json

    summary = {}
    for i, c, f, views, audit, files in inputs():
        name = f["address"]
        if pilot and name not in PILOT:
            continue
        shifts, check, edges, links = calibrate(f, views, audit, files)
        summary[name] = {
            "ids": [v["id"] for v in views],
            "shifts": shifts,
            "check": check,
            "audit": audit and audit["id"],
            "pairs": len(edges),
            "anchors": len(links),
            "validation": validation(shifts, links),
        }
        print(name[:4], len(shifts), len(views), check, summary[name]["validation"])
    (CACHE / ("pilot.json" if pilot else "street.json")).write_text(json.dumps(summary))
    return summary
