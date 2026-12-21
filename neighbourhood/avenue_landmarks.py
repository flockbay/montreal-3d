"""Estimate signed wall steps from symmetric camera matches on adjoining façades."""

from collections import defaultdict
from itertools import combinations
import json
import math
from functools import lru_cache

import cv2 as cv
import numpy as np

from neighbourhood.avenue_views import OUT, photos, projection, read
from neighbourhood.avenue_review import WORK

CACHE = WORK / "landmarks"
SCALE = 58
W, H = 840, 420


def pairs(rows):
    for l in rows:
        axis = np.subtract(l["a"], l["b"]) / math.dist(l["a"], l["b"])
        for r in rows:
            if l["name"] == r["name"] or l["roof"] != r["roof"]:
                continue
            delta = np.subtract(r["b"], l["a"])
            if (
                -0.15 <= axis @ delta <= 1.6
                and np.linalg.norm(delta) < 4.5
                and axis @ np.subtract(r["a"], r["b"])
                > 0.97 * math.dist(r["a"], r["b"])
            ):
                yield l["name"][:4], r["name"][:4]


def cameras(l, r, inventory):
    check = {inventory[k]["check"] for k in (l, r)} - {None}
    return set(inventory[l]["review"] + inventory[r]["review"]) - check, check


@lru_cache
def inputs():
    return read(WORK / "avenue.json"), read(OUT / "inventory.json"), photos()


def frame(l, r):
    rows, _, _ = inputs()
    left, right = min(
        (
            (a, b)
            for a in rows
            if a["name"].startswith(l)
            for b in rows
            if b["name"].startswith(r)
        ),
        key=lambda pair: math.dist(pair[0]["a"], pair[1]["b"]),
    )
    axis = np.subtract(left["a"], left["b"]) / math.dist(left["a"], left["b"])
    basis = np.array([axis, [-axis[1], axis[0]]])
    origin = (np.array(left["a"]) + right["b"]) / 2
    return origin, basis, float(basis[1] @ np.subtract(right["b"], left["a"]))


def prepare(links, refresh=False):
    """Decode each spherical image once across all requested wall pairs."""
    _, inventory, files = inputs()
    CACHE.mkdir(exist_ok=True)
    jobs = defaultdict(list)
    for l, r in links:
        origin, basis, _ = frame(l, r)
        train, checks = cameras(l, r, inventory)
        for key in sorted(train | checks):
            dest = CACHE / f"{l}-{r}-{key}.jpg"
            if refresh or not dest.exists():
                jobs[key].append((origin, basis, dest))
    for key, batch in jobs.items():
        source = files[key]
        meta = read(source)
        pose, heading = projection.camera(meta)
        full = cv.imread(str(source.with_suffix(".jpg")), 0)
        if full is None:
            raise ValueError(key)
        for origin, basis, dest in batch:
            x = (np.arange(W) - W / 2) / SCALE
            heights = 9.1 - np.arange(H) / SCALE
            xy = origin + basis[0] * x[:, None]
            u, v = projection.project(xy, heights[:, None], pose, heading)
            im = projection.sample(
                full,
                *projection.source_uv(
                    np.broadcast_to(u, v.shape).astype("f"),
                    v.astype("f"),
                    projection.camera_rotation(meta),
                ),
            )
            if not cv.imwrite(str(dest), im):
                raise OSError(dest)


def triangulate(x, y, a, b):
    """Intersect the two horizontal rays in the local wall frame."""
    with np.errstate(divide="ignore", invalid="ignore"):
        return (x - y) / ((x - a[0]) / a[1] - (y - b[0]) / b[1])


def features(path):
    img = cv.imread(str(path), 0)
    points, desc = cv.SIFT_create(
        nfeatures=1450, contrastThreshold=0.012
    ).detectAndCompute(img, None)
    if desc is None:
        return None
    xy = np.array([p.pt for p in points])
    return xy, np.sqrt(desc / np.maximum(desc.sum(axis=1, keepdims=True), 1))


def match(first, second, a, b):
    if first is None or second is None or min(len(first[0]), len(second[0])) < 2:
        return
    x, u = first
    y, v = second
    matcher = cv.BFMatcher()
    reverse = {
        m.queryIdx: m.trainIdx
        for m, n in matcher.knnMatch(v, u, k=2)
        if m.distance < 0.9 * n.distance
    }
    ij = [
        (m.queryIdx, m.trainIdx)
        for m, n in matcher.knnMatch(u, v, k=2)
        if m.distance < 0.9 * n.distance and reverse.get(m.trainIdx) == m.queryIdx
    ]
    if len(ij) < 6:
        return
    i, j = np.array(ij).T
    p, q = x[i], y[j]
    xs = (p[:, 0] - W / 2) / SCALE
    ys = (q[:, 0] - W / 2) / SCALE
    depth = triangulate(xs, ys, a, b)
    with np.errstate(invalid="ignore"):
        along = xs + (a[0] - xs) * depth / a[1]
    mask = (
        (abs(depth) < 3.6)
        & (abs(p[:, 1] - q[:, 1]) < 38)
        & (abs(along) > 0.95)
        & (abs(along) < 6.1)
    )
    high = (np.maximum(p[:, 1], q[:, 1]) < 242) & (np.minimum(p[:, 1], q[:, 1]) > 76)
    lower = np.minimum(p[:, 1], q[:, 1]) >= 294
    return [votes(p, q, depth, along, mask & band) for band in [high, lower]]


def votes(p, q, depth, along, mask):
    results = []
    for sign in [-1, 1]:
        ok = np.where(mask & (sign * along > 0))[0]
        if len(ok) < 2:
            return
        # A localized burst of SIFT orientations counts as one vote.
        cells = np.floor(p[ok] / 12).astype(int)
        ok = ok[np.unique(cells, axis=0, return_index=True)[1]]
        if len(ok) < 2:
            return
        z = depth[ok]
        distance = abs(z[:, None] - z)
        best = np.argmax(np.maximum(0, 1 - (distance / 0.28) ** 2).sum(axis=1))
        chosen = ok[distance[best] < 0.26]
        if len(chosen) < 2 or np.linalg.norm(np.ptp(p[chosen], axis=0)) < 42:
            return
        results.append(
            dict(
                depth=round(float(np.median(depth[chosen])), 3),
                count=len(chosen),
                points=np.column_stack([p[chosen], q[chosen]])
                .round()
                .astype(int)
                .tolist(),
            )
        )
    return results


def measure(l, r):
    _, inventory, files = inputs()
    train, check = cameras(l, r, inventory)
    origin, basis, mapped = frame(l, r)
    descriptors = {}
    poses = {}
    for key in sorted(train | check):
        pose, _ = projection.camera(read(files[key]))
        poses[key] = basis @ (pose[:2] - origin)
        descriptors[key] = features(CACHE / f"{l}-{r}-{key}.jpg")
    fit, validation, lower = [], [], []
    for i, j in combinations(sorted(poses), 2):
        a, b = poses[i], poses[j]
        baseline = abs(a[0] / a[1] - b[0] / b[1])
        if baseline < 0.32 or baseline > 2.6 or min(a[1], b[1]) < 3 or {i, j} <= check:
            continue
        matches = match(descriptors[i], descriptors[j], a, b)
        if not matches:
            continue
        for sides, records in zip(
            matches,
            [
                fit if {i, j} <= train else validation,
                lower if {i, j} <= train else None,
            ],
        ):
            if sides and records is not None:
                records.append(
                    dict(
                        ids=[i, j],
                        step=round(sides[1]["depth"] - sides[0]["depth"], 3),
                        sides=sides,
                    )
                )
    depths = [s["step"] for s in fit]
    photo = round(float(np.median(depths)), 3) if fit else None
    used = sorted({i for s in fit for i in s["ids"]})
    return dict(
        left=l,
        right=r,
        mapped=round(mapped, 3),
        photo=photo,
        used=used,
        eligible=len(train),
        checks=sorted(check),
        lower=lower,
        fit=fit,
        validation=validation,
    )


def assess(row, exclude=()):
    """Count distinct cameras and check the estimate against reserved views."""
    fit = [v for v in row["fit"] if not set(v["ids"]).intersection(exclude)]
    validation = [v["step"] for v in row["validation"]]
    photo = float(np.median([v["step"] for v in fit])) if fit else None
    held = float(np.median(validation)) if validation else None
    inliers = [v for v in fit if abs(v["step"] - photo) <= 0.25]
    sources = sorted({i for v in fit for i in v["ids"]})
    support = {i for v in inliers for i in v["ids"]}
    stable = len(support) >= 4 and len(inliers) >= max(3, 0.60 * len(fit))
    supported = stable and len(validation) >= 2 and abs(held - photo) <= 0.30
    return dict(
        left=row["left"],
        right=row["right"],
        mapped=row["mapped"],
        photo=photo,
        check=held,
        sources=sources,
        votes=len(fit),
        inliers=len(inliers),
        validations=len(validation),
        stable=stable,
        supported=supported,
    )


def joint(rows):
    """A shared recess must explain both wall steps with both checks withheld."""
    by_left = {v["left"]: v for v in rows}
    proposals = {}
    for first in rows:
        middle = first["right"]
        second = by_left.get(middle)
        if not second:
            continue
        exclude = set(first["checks"] + second["checks"])
        a, b = [assess(v, exclude) for v in [first, second]]
        if not (a["supported"] and b["supported"]):
            continue
        x, y = a["mapped"] - a["photo"], b["photo"] - b["mapped"]
        depth = round((x + y) / 2, 3)
        if not (0.18 < depth < 0.75 and abs(x - y) < 0.18):
            continue
        for v, delta in [(a, -depth), (b, depth)]:
            v["fitted"] = round(v["mapped"] + delta, 3)
        if all(
            abs(v["check"] - v["fitted"]) + 0.10 < abs(v["check"] - v["mapped"])
            for v in (a, b)
        ):
            proposals[middle] = dict(
                recess=depth,
                edges=[a, b],
                sources=sorted(set(a["sources"] + b["sources"])),
            )
    return proposals


def evidence(row):
    """Show the same measured details in two rectified photographs."""
    if not row["fit"]:
        return None
    median = row["photo"]
    vote = max(
        row["fit"],
        key=lambda m: (
            abs(m["step"] - median) < 0.15,
            min(s["count"] for s in m["sides"]),
            -abs(m["step"] - median),
        ),
    )
    panels = []
    for index, camera in enumerate(vote["ids"]):
        image = cv.imread(str(CACHE / f"{row['left']}-{row['right']}-{camera}.jpg"))
        for side, color in zip(vote["sides"], [(65, 222, 255), (255, 205, 82)]):
            for point in side["points"]:
                xy = point[2 * index : 2 * index + 2]
                cv.circle(image, xy, 6, (29, 32, 32), 4, cv.LINE_AA)
                cv.circle(image, xy, 6, color, 2, cv.LINE_AA)
        cv.rectangle(image, (0, 0), (W, 40), (22, 43, 40), -1)
        label = f"{row['left']} / {row['right']}     Camera {camera}     Pair estimate {vote['step']:+.2f} m"
        cv.putText(
            image,
            label,
            (14, 26),
            cv.FONT_HERSHEY_SIMPLEX,
            0.60,
            (255, 255, 255),
            1,
            cv.LINE_AA,
        )
        panels.append(image)
    return np.vstack(panels), vote["ids"]


def audit(links):
    rows = [read(CACHE / f"{l}-{r}.json") for l, r in links]
    result = dict(
        spans=[[d["name"], d["a"], d["b"]] for d in inputs()[0]],
        pairs=[assess(v) for v in rows],
        adjustments=joint(rows),
    )
    for row, summary in zip(rows, result["pairs"]):
        summary["candidates"] = row["eligible"] + len(row["checks"])
        if proof := evidence(row):
            image, ids = proof
            path = CACHE / f"marks-{row['left']}-{row['right']}.jpg"
            if not cv.imwrite(str(path), image):
                raise OSError(path)
            summary["example"] = path.name
            summary["exampleCameras"] = ids
    (CACHE / "results.json").write_text(json.dumps(result, indent=2))
    return result


def run(links):
    cv.setNumThreads(2)
    prepare(links, refresh=True)
    for l, r in links:
        row = measure(l, r)
        (CACHE / f"{l}-{r}.json").write_text(json.dumps(row))
        print(
            l,
            r,
            row["mapped"],
            row["photo"],
            len(row["used"]),
            len(row["fit"]),
            len(row["validation"]),
            flush=True,
        )
    audit(links)


if __name__ == "__main__":
    run(list(pairs(inputs()[0])))
