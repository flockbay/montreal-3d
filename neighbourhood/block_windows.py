"""Check single-camera window detections for displaced copies of known bays."""

from collections import defaultdict

import cv2 as cv
import numpy as np

from neighbourhood import block_features as bf
from neighbourhood import block_landings as landing
from neighbourhood import block_railings as rails

OUT = landing.base.OUT / "windows"


def center(rect):
    x, y, w, h = rect
    return x + w / 2, y + h / 2


def box(p):
    return np.array([p[k] for k in "xywh"])


def offset(view, anchors, width, height):
    """Estimate horizontal drift from a one-to-one match of opening centres."""
    hits = [h["rect"] for h in view["hits"] if h["kind"] != "balcony"]
    deltas = []
    for i, rect in enumerate(hits):
        x, y = center(rect)
        for j, p in enumerate(anchors):
            u, v = center(p)
            if abs(y - v) * height <= 0.65 and abs(x - u) * width <= 1.65:
                deltas.append(((x - u) * width, i, j))
    fits = []
    for dx, _, _ in deltas:
        pairs = []
        used = set()
        claimed = set()
        for d, i, j in sorted(deltas, key=lambda item: abs(item[0] - dx)):
            if abs(d - dx) > 0.30 or i in used or j in claimed:
                continue
            used.add(i)
            claimed.add(j)
            pairs.append((d, i, j))
        if (
            len(pairs) >= max(4, len(anchors) * 0.5)
            and np.ptp([center(anchors[j])[0] for j in claimed]) * width >= 2
        ):
            fits.append((len(pairs), float(np.median([d for d, _, _ in pairs])), pairs))
    if not fits:
        return None
    count, shift, pairs = max(fits, key=lambda f: f[0])
    if any(n == count and abs(shift - d) > 0.4 for n, d, _ in fits):
        return None
    return shift, [(hits[i], anchors[j]) for _, i, j in pairs]


def wall_vote(view, rect, dx):
    x, y, w, h = rect
    left, right = round(128 * (x + dx + 0.2 * w)), round(128 * (x + dx + 0.8 * w))
    top, bottom = round(128 * (y + 0.2 * h)), round(128 * (y + 0.8 * h))
    if not 0 <= left < right <= 128 or not 0 <= top < bottom <= 128:
        return False
    region = np.s_[top:bottom, left:right]
    return (view["visibility"][region] & (view["wall"][region] > 0.72)).mean() >= 0.7


def candidate(p):
    return p["kind"] == "window" and p.get("support") == 1


def resolve(openings, views, width, height):
    anchors = [
        box(p) for p in openings if p["kind"] != "balcony" and p.get("support", 0) >= 2
    ]
    unique = {v["key"]: v for v in views}
    aligned = {
        k: fit
        for k, v in unique.items()
        if (fit := offset(v, anchors, width, height)) is not None
    }
    kept = []
    removed = []
    for p in openings:
        if not candidate(p):
            kept.append(p)
            continue
        rect = box(p)
        sources = [
            (key, shift, anchor)
            for key, (shift, matches) in aligned.items()
            for hit, anchor in matches
            if abs(shift) >= 0.55
            and bf.affinity(rect, hit) > 0.85
            and bf.affinity(rect, anchor) < 0.12
        ]
        if len(sources) == 1:
            key, shift, anchor = sources[0]
            walls = [
                k
                for k, (d, _) in aligned.items()
                if k != key and wall_vote(unique[k], rect, d / width)
            ]
            clearer = [
                k
                for k in walls
                if unique[k]["score"] >= 0.5
                and unique[k]["score"] > unique[key]["score"]
            ]
            if len(walls) >= 3 and len(clearer) >= 2:
                removed.append(
                    {
                        "opening": p,
                        "source": key,
                        "shift": round(shift, 4),
                        "anchor": anchor.tolist(),
                        "walls": walls,
                    }
                )
                continue
        kept.append(p)
    return kept, removed


def evidence(group, names):
    rows = [r for r in rails.photo_rows(group) if r["address"] in names]
    targets = rails.targets(group)
    views = {}
    bf.analyze(
        [targets[n] for n in names if n in targets],
        rows,
        bf.ROOT / f"runs/blocks-{group}",
        views,
    )
    if group == "dense":
        paths = {(r["address"], r["id"]): r for r in rows}
        for n, items in views.items():
            for v in items:
                row = paths[n, v["key"]]
                v["score"] = row["score"]
                v["wall"] = np.load(row["semantic"])[:, :, 1].astype("f") / 255
    return views


def trace(p, width, height, top):
    x, y, w, h = box(p)
    return [
        [
            round(float((rails.PAD + u * width) * rails.PPM), 2),
            round(float((top - height + v * height) * rails.PPM), 2),
        ]
        for u, v in ((x, y), (x + w, y), (x + w, y + h), (x, y + h), (x, y))
    ]


def review():
    cases = rails.frozen(OUT, "cases")
    models = {r["address"]: r for r in rails.frozen(OUT, "model")["observations"]}
    photos = {
        n: {"summary": {"duplicates": len(changes)}, "photos": []}
        for n, changes in cases.items()
    }
    for group in ("dense", "check", "audit"):
        targets = rails.targets(group)
        rows = rails.photo_rows(group)
        walls = landing.base.scene(group)
        for n, changes in cases.items():
            sources = {c["source"] for c in changes}
            candidates = sorted(
                [r for r in rows if r["address"] == n], key=lambda r: -r["score"]
            )
            for i, row in enumerate(candidates):
                key = row["id"]
                if group == "dense" and i >= 2 and key not in sources:
                    continue
                w = walls[n]
                top = w["height"] + 0.45
                im = rails.wide(group, targets[n], key, top)
                frame = rails.photograph(im, key, None, {})
                frame["fit"] = group == "dense"
                frame["shifted"] = key in sources
                frame["outline"] = [
                    trace(p, w["width"], w["height"], top)
                    for p in models[n]["openings"]
                    if p["kind"] != "balcony"
                ]
                photos[n]["photos"].append(frame)
    rails.save(OUT / "photos.json", photos)


def run():
    cv.setNumThreads(1)
    OUT.mkdir(exist_ok=True)
    rails.independent([rails.photo_rows(k) for k in ("dense", "check", "audit")])
    source = rails.frozen(landing.OUT, "model")
    rows = source["observations"]
    names = [r["address"] for r in rows if any(map(candidate, r["openings"]))]
    walls = landing.base.scene("dense")
    views = evidence("dense", names)
    cases = {}
    before = {}
    after = {}
    for row in rows:
        n = row["address"]
        if n not in views:
            continue
        w = walls[n]
        kept, removed = resolve(row["openings"], views[n], w["width"], w["height"])
        if removed:
            before[n] = dict(row)
            row["openings"] = kept
            after[n] = row
            cases[n] = removed
    hashes = {
        "baseline": landing.base.read(landing.OUT / "hashes.json")["model"],
        "model": rails.save(OUT / "model.json", source),
        "cases": rails.save(OUT / "cases.json", cases),
    }
    rails.save(OUT / "hashes.json", hashes)
    scores = defaultdict(dict)
    for group in ("check", "audit"):
        for n, items in evidence(group, cases).items():
            for v in items:
                scores[n][v["key"]] = [bf.iou(model[n], v) for model in (before, after)]
    rails.save(OUT / "evaluation.json", scores)
    print(
        len(rows),
        "facades",
        len(names),
        "with candidates",
        len(cases),
        "changed",
        sum(map(len, cases.values())),
        "removed",
    )
    for n, changes in cases.items():
        print(n, len(changes), list(scores[n].values()))


if __name__ == "__main__":
    run()
    review()
