"""Infer a crest from disjoint municipal camera pairs through tree cover."""

from collections import Counter
from itertools import combinations
from statistics import median

from neighbourhood import kit_district as dk
from neighbourhood import kit_parapet, kit_parapet_trial


def vote(pairs):
    if len(pairs) < 3 or not any(
        set(a).isdisjoint(b) for a, b in combinations(pairs, 2)
    ):
        return
    shapes = Counter(p["shape"] for p in pairs.values())
    shape, count = shapes.most_common(1)[0]
    if count <= len(pairs) / 2:
        return
    crest = {"shape": shape}
    for name, tolerance in [
        ("base", 18),
        ("center", 28),
        ("span", 48),
        ("rise", 30),
        ("spring", 25),
    ]:
        values = [p[name] for p in pairs.values()]
        if max(values) - min(values) > tolerance:
            return
        crest[name] = round(median(values))
    return crest


def fit(row, record):
    views = []
    crop = [0, kit_parapet.TOP, dk.crop(row)[2], 960]
    ids = [v["id"] for v in record["views"]]
    if row["reserved"] in ids or len(set(ids)) != len(ids):
        raise ValueError("Unexpected roof camera")
    for saved in record["views"]:
        v = dk.camera(row["face"], saved["id"]) | saved
        views.append(
            v | {"registered": True, "image": kit_parapet_trial.image(row, v, crop)}
        )
    return vote(
        {
            (a["id"], b["id"]): part
            for a, b in combinations(views, 2)
            if (part := kit_parapet.fit(row["width"], [a, b]))
        }
    )
