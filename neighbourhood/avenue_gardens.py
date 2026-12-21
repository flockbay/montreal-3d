"""Measure front yards from the sidewalk plane of municipal street panoramas."""

from collections import defaultdict
import gzip
import json
import math
from pathlib import Path
import cv2 as cv
import numpy as np
import shapely as sh
from neighbourhood.avenue_access import point, sidewalk_depth
from neighbourhood.avenue_views import OUT, read, photos, projection, WORK

CACHE = WORK / "gardens"
SCALE = 96
HEIGHT = 288


def sites():
    public = Path(__file__).resolve().parents[1] / "street/public/district/district.bin"
    with gzip.open(public) as f:
        district = json.load(f)
    walks = sh.STRtree([sh.Polygon(p[0], p[1:]) for p in district["walk"]])
    inventory = read(OUT / "inventory.json")
    groups = defaultdict(list)
    for roof in district["buildings"]:
        for face in roof["faces"]:
            name = face["address"]
            if name.endswith("avenue De Chateaubriand") and name[:4] in inventory:
                groups[name[:4]].append(face)
    study = {}
    for k, faces in sorted(groups.items()):
        row = inventory[k]
        a, b = max(
            ((f["a"], g["b"]) for f in faces for g in faces),
            key=lambda t: math.dist(*t),
        )
        width = math.dist(a, b)
        face = dict(a=a, b=b)
        rays = [
            sidewalk_depth(face, walks, width * u) for u in [-0.4, -0.2, 0, 0.2, 0.4]
        ]
        visible = [z for z in rays if 0 < z < 12]
        depth = float(np.median(visible)) if visible else 0
        study[k] = dict(
            **face,
            width=width,
            depth=depth,
            cameras=row["review"] + [row["check"]],
            check=row["check"],
            split=len(faces) > 1,
        )
    return study


def extract(study):
    files = photos()
    jobs = defaultdict(list)
    CACHE.mkdir(exist_ok=True)
    for k, site in study.items():
        for camera in site["cameras"]:
            jobs[camera].append((k, site))
    for camera, batch in jobs.items():
        src = files[camera]
        meta = read(src)
        pose, heading = projection.camera(meta)
        full = cv.imread(str(src.with_suffix(".jpg")))
        if full is None:
            raise ValueError(camera)
        for k, site in batch:
            width = site["width"]
            line = [
                point(site, [x, 0, site["depth"] - 0.32])
                for x in [-width / 2, width / 2]
            ]
            xy = np.linspace(*line, round(width * SCALE))
            h = (240 - np.arange(HEIGHT)) / SCALE
            u, v = projection.project(xy, h[:, None], pose, heading)
            crop = projection.sample(
                full,
                *projection.source_uv(
                    np.broadcast_to(u, v.shape).astype("f"),
                    v.astype("f"),
                    projection.camera_rotation(meta),
                ),
            )
            if not cv.imwrite(str(CACHE / f"{k}-{camera}.jpg"), crop):
                raise OSError(camera)
            normal = np.subtract(line[1], line[0]) / width
            delta = pose[:2] - np.mean(line, axis=0)
            distance = float(np.linalg.norm(delta))
            cosine = max(0, float(delta @ [-normal[1], normal[0]] / distance))
            site.setdefault("views", {})[camera] = dict(
                distance=distance,
                cosine=cosine,
                ppm=full.shape[1] / (2 * math.pi) * cosine / distance,
            )
    (CACHE / "sites.json").write_text(json.dumps(study))


from functools import lru_cache


@lru_cache
def examples():
    return read(Path(__file__).with_name("avenue_garden_examples.json"))


def pixels(k, camera):
    p = CACHE / f"{k}-{camera}.jpg"
    if not p.is_file():
        raise FileNotFoundError(p)
    return cv.imread(str(p))


def texture(image, x, y):
    """Local colour, texture direction and repeated upright edges in metric patches."""
    im = image.astype("f")
    b, g, r = cv.split(im)
    gray = cv.cvtColor(im, cv.COLOR_BGR2GRAY)
    dx = cv.Sobel(gray, cv.CV_32F, 1, 0)
    dy = cv.Sobel(gray, cv.CV_32F, 0, 1)

    def blur(m, w, h):
        return cv.blur(m, (w, h))

    fine = abs(gray - blur(gray, 5, 5))
    coarse = abs(gray - blur(gray, 13, 13))
    horizontal = abs(blur(dy, 27, 1))
    vertical = abs(blur(dx, 1, 27))
    bars = (vertical > np.maximum(10, 0.7 * blur(abs(dx), 1, 27))).astype("f")
    channels = np.stack(
        [
            gray,
            b - r,
            2 * g - r - b,
            abs(dx),
            abs(dy),
            fine,
            coarse,
            horizontal,
            vertical,
            bars,
        ],
        axis=2,
    )
    features = []
    for w, h in [(37, 29), (85, 57)]:
        avg = blur(channels, w, h)[y, x]
        sd = np.sqrt(np.maximum(0, blur(channels**2, w, h)[y, x] - avg**2))
        f = avg.T
        features.extend(
            [
                avg,
                sd,
                np.stack(
                    [
                        f[3] / (1 + f[4]),
                        f[5] / (1 + f[6]),
                        f[7] / (1 + f[4]),
                        f[8] / (1 + f[3]),
                        sd[:, 0] / (1 + f[5]),
                    ],
                    axis=1,
                ),
            ]
        )
    return np.hstack(features)


@lru_cache
def samples(k):
    camera, *boxes = examples()[k]
    img = pixels(k, camera)
    xs, ys, labels = [], [], []
    for code, l, r, t, b in boxes:
        for i in range(
            round(l * img.shape[1] / 100), round(r * img.shape[1] / 100), 10
        ):
            for j in range(t, b, 9):
                xs.append(i)
                ys.append(j)
                labels.append([int(c in code) for c in "BFGO"])
    return texture(img, xs, ys), np.array(labels, dtype=np.int32)


@lru_cache(maxsize=3)
def learn(keys):
    x, y = [np.vstack(v) for v in zip(*(samples(k) for k in keys))]
    from sklearn.ensemble import ExtraTreesClassifier

    return ExtraTreesClassifier(
        n_estimators=80, min_samples_leaf=2, random_state=127
    ).fit(x, y)


LEVELS = np.arange(190, 44, -25)


def scores(img, n, models):
    xx, yy = np.meshgrid((np.arange(n) + 0.5) * img.shape[1] / n, LEVELS)
    data = texture(img, xx.astype(int).ravel(), yy.ravel())
    votes = [p[:, 1] for p in models.predict_proba(data)]
    return np.stack(votes, axis=1).reshape(len(LEVELS), n, 4)


def spans(mask):
    diff = np.diff(np.r_[0, mask.astype(int), 0])
    return zip(np.flatnonzero(diff == 1), np.flatnonzero(diff == -1))


def detect(k, site):
    keys = tuple(
        key
        for key, value in examples().items()
        if key != k and value[0] != site["check"]
    )
    models = learn(keys)
    n = round(site["width"] * 6)
    views = {}
    for camera in site["cameras"]:
        im = pixels(k, camera)
        score = scores(im, n, models)
        visibility = 1 - score[:, :, 3]
        weights = min(1, (site["views"][camera]["ppm"] / 70) ** 2)
        views[camera] = (
            np.stack(
                [
                    np.max(score[:4, :, 0] * visibility[:4], axis=0),
                    np.max(score[:4, :, 1] * visibility[:4], axis=0),
                    np.max(score[:2, :, 2] * visibility[:2], axis=0),
                    np.max(score[4:, :, 0] * visibility[4:], axis=0),
                ]
            )
            * weights
        )
    train = [i for i in views if i != site["check"]]
    stack = np.array([views[i] for i in train])
    consensus = np.sort(stack, axis=0)[-2:].mean(axis=0)
    result = dict(
        views=list(views), sources=[], beds=[], fences=[], gates=[], ground=[]
    )
    for channel, name, threshold in [
        (0, "beds", 0.44),
        (1, "fences", 0.46),
        (2, "ground", 0.47),
    ]:
        profile = consensus[channel]
        mask = np.convolve(profile, [0.25, 0.5, 0.25], "same") >= threshold
        mask = cv.morphologyEx(
            mask.astype("uint8")[None, :], cv.MORPH_CLOSE, np.ones((1, 3), "uint8")
        )[0]
        for left, right in spans(mask):
            if right - left < 4:
                continue
            support = [
                i
                for i in train
                if views[i][channel, left:right].mean() >= threshold * 0.65
            ]
            if len(support) < 2:
                continue
            run = dict(
                start=round(float(left / n), 3),
                end=round(float(right / n), 3),
                support=support,
                check=round(float(views[site["check"]][channel, left:right].mean()), 2),
            )
            if name == "beds":
                run["height"] = 1.65 if consensus[3, left:right].mean() > 0.42 else 1.02
            result[name].append(run)
    result["gates"] = gates(k, site, train, views)
    result["sources"] = sorted(
        {
            i
            for name in ("beds", "fences", "ground", "gates")
            for span in result[name]
            for i in span["support"]
        }
    )
    result["profile"] = consensus.round(2).tolist()
    return result


def gate_frames(img):
    """Find post pairs with a rail on each end of a metal leaf, or a solid panel in a hedge."""
    gray = cv.cvtColor(img, cv.COLOR_BGR2GRAY).astype("f")
    width = gray.shape[1]
    line = gray[114:196]
    dark = cv.blur(line, (17, 1)) - cv.blur(line, (3, 1))
    uprights = (dark > 8).mean(axis=0) * np.maximum(0, dark.mean(axis=0))
    peaks = np.where(
        (uprights > 4)
        & (
            uprights.astype("f")
            == cv.dilate(uprights.astype("f"), np.ones((1, 17), "uint8")).ravel()
        )
    )[0]
    candidates = []
    for left in peaks:
        for right in peaks:
            if not 73 <= right - left <= 145:
                continue
            band = gray[92:210, left + 5 : right - 5]
            contrast = cv.blur(band, (1, 13)) - cv.blur(band, (1, 2))
            rails = contrast.mean(axis=1)
            top = np.argmax(rails[:55])
            bottom = np.argmax(rails[66:]) + 66
            if bottom - top < 37 or min(rails[top], rails[bottom]) < 6:
                continue
            if min((contrast[top] > 4).mean(), (contrast[bottom] > 4).mean()) < 0.55:
                continue
            # Heavy posts enclose the lighter pedestrian crossing.
            middle = gray[184:207, left + 10 : right - 10]
            sides = np.hstack(
                [
                    gray[184:207, max(0, left - 62) : left],
                    gray[184:207, right : right + 62],
                ]
            )
            if sides.size and np.median(middle) > np.median(sides) + 4:
                weight = min(uprights[left], uprights[right]) * min(
                    rails[top], rails[bottom]
                )
                candidates.append((weight, left, right, "iron"))
    texture = abs(gray - cv.blur(gray, (5, 5)))[50:192].mean(axis=0)
    smooth = cv.blur(texture[None, :], (39, 1))[0]
    for left, right in spans(smooth < 2.35):
        if not 74 <= right - left <= 159:
            continue
        panel = gray[40:184, left:right]
        neighbours = np.hstack(
            [gray[40:184, max(0, left - 80) : left], gray[40:184, right : right + 80]]
        )
        if (
            neighbours.size
            and np.median(panel) > np.median(neighbours) + 10
            and np.median(panel) < 132
        ):
            candidates.append(
                (np.median(panel) - np.median(neighbours), left, right, "panel")
            )
    return candidates


def gates(k, site, train, views):
    proposals = []
    for key in train:
        if site["views"][key]["ppm"] < 40:
            continue
        img = pixels(k, key)
        candidates = sorted(gate_frames(img), reverse=True)
        for weight, l, r, kind in candidates:
            if kind == "iron" and (
                l < 55
                or r > img.shape[1] - 55
                or weight < max(110, candidates[0][0] * 0.64)
            ):
                continue
            feature = views[key][1 if kind == "iron" else 3]
            a, b = [round(len(feature) * v / img.shape[1]) for v in [l, r]]
            context = feature[max(0, a - 8) : b + 8]
            if context.max() > 0.42 and context.mean() > 0.2:
                proposals.append((key, float(l), float(r), kind, float(weight)))
    found = []
    for key, l, r, kind, weight in sorted(proposals, key=lambda v: -v[4]):
        nearby = {}
        for camera, a, b, label, w in proposals:
            if (
                label == kind
                and abs(a + b - l - r) < 45
                and w > nearby.get(camera, (0, 0, 0))[2]
            ):
                nearby[camera] = (a, b, w)
        if len(nearby) < 2 or (kind == "iron" and weight < 220):
            continue
        start, end, _ = np.median(list(nearby.values()), axis=0)
        width = round(site["width"] * SCALE)
        if any(abs((g["start"] + g["end"]) * width - start - end) < 170 for g in found):
            continue
        found.append(
            dict(
                start=round(float(start / width), 3),
                end=round(float(end / width), 3),
                kind=kind,
                support=sorted(nearby),
            )
        )
    return found[:1]


def benchmark(k, result, baseline):
    """Compare 1D occupied frontage against a separate, previously rendered model."""
    from neighbourhood.avenue_access import fence_runs

    with gzip.open(baseline) as f:
        row = next(
            d
            for d in json.load(f)
            if d["name"].startswith(k) and d["name"].endswith("avenue De Chateaubriand")
        )
    width = math.dist(row["a"], row["b"])
    axis = np.subtract(row["a"], row["b"]) / width
    u = (np.arange(1000) + 0.5) / 1000
    observed = {name: np.zeros(len(u), bool) for name in ["beds", "fences"]}
    for x, z, _ in row.get("hedges", []):
        offset = axis @ np.subtract([x, z], row["b"])
        observed["beds"] |= abs(u * width - offset) < 0.35
    for _, _, a, b, *_ in fence_runs(row):
        observed["fences"] |= (u >= a[0] / width + 0.5) & (u <= b[0] / width + 0.5)
    comparison = {}
    for name, prior in observed.items():
        proposed = np.zeros(len(u), bool)
        for run in result[name]:
            proposed |= (u >= run["start"]) & (u < run["end"])
        comparison[name] = dict(
            observed=len(list(spans(prior))),
            prior=[[int(i) / 1000, int(j) / 1000] for i, j in spans(prior)],
            iou=round(
                float((prior & proposed).sum() / max(1, (prior | proposed).sum())), 3
            ),
        )
    return comparison


def scan(study):
    cv.setNumThreads(2)
    records = {}
    for k, site in study.items():
        result = detect(k, site)
        records[k] = result
        (CACHE / f"{k}.json").write_text(json.dumps(result))
        print(
            k,
            *(len(result[t]) for t in ("beds", "ground", "fences", "gates")),
            flush=True,
        )
    (CACHE / "detections.json").write_text(json.dumps(records, indent=2))
    return records


if __name__ == "__main__":
    study = sites()
    extract(study)
    scan(study)
