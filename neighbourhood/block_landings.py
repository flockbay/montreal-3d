"""Measure the slab and posts before associating entrances and stair flights."""

import itertools

import cv2 as cv
import numpy as np

from neighbourhood import block_assembly as base
from neighbourhood import block_railings as rails

OUT = base.OUT / "landings"


def members(openings, deck, width, height):
    mid, y, size, _ = deck
    return [
        p
        for p in openings
        if p["kind"] in ("window", "door")
        and p.get("support", 0) >= 2
        and 0.56 <= p["w"] * width <= 1.5
        and p["h"] * height > 1.1
        and 1.80 < (1 - p["y"]) * height - y < 2.86
        and abs((p["x"] + p["w"] / 2) * width - mid) + p["w"] * width / 2 + 0.04
        < size / 2
    ]


def plane(wall, views, x, y, z, channel):
    result = []
    for (cx, cy, d), im, _ in views.values():
        u, v = np.broadcast_arrays(
            (x * d - cx * z) / (d - z) * im.shape[1] / wall["width"],
            (1 - (y * d - cy * z) / (d - z) / wall["height"]) * im.shape[0],
        )
        result.append(
            cv.remap(im[:, :, channel], u.astype("f"), v.astype("f"), cv.INTER_LINEAR)
        )
    return np.stack(result, axis=-1)


def platforms(wall, views):
    # Index the horizontal gradient response by depth, elevation and lateral position.
    w = wall["width"]
    z, y = np.meshgrid(np.arange(1.2, 2.01, 0.1), np.arange(3.1, 5.01, 0.05))
    y, z = y.reshape(-1, 1), z.reshape(-1, 1)
    x = np.arange(0.0, w, 0.05)[None, :]
    slab = np.maximum.reduce(
        [plane(wall, views, x, y + dy, z, 2) for dy in (0, -0.1, -0.2)]
    )
    rail = np.maximum.reduce(
        [plane(wall, views, x, y + dy, z, 2) for dy in (0.9, 1, 1.1)]
    )
    posts = np.mean(
        [plane(wall, views, x, y + dy, z, 0) for dy in np.arange(-1.3, 1, 0.15)], axis=0
    )
    signal = 0.72 * slab + 0.28 * rail
    mean = signal.mean(2)
    integral = np.pad(mean.cumsum(1), ((0, 0), (1, 0)))
    uprights = posts.mean(2)
    options = []
    for size in range(40, min(x.size - 12, 111), 4):
        left = np.arange(1, x.size - 1 - size, 3)
        right = left + size
        inside = (integral[:, right] - integral[:, left]) / size
        l = np.maximum(0, left - 6)
        r = np.minimum(x.size, right + 6)
        outside = 0.5 * (
            (integral[:, left] - integral[:, l]) / (left - l)
            + (integral[:, r] - integral[:, right]) / (r - right)
        )
        rank = (
            inside
            - 0.28 * outside
            + 0.28 * (uprights[:, left] + uprights[:, right])
            + 0.04 * size / 100
        )
        k = np.argsort(-rank.ravel())[:100]
        for a, b in zip(*np.unravel_index(k, rank.shape), strict=True):
            options.append((rank[a, b], a, left[b], right[b]))
    decks = []
    scores = []
    cells = set()
    for quality, a, l, r in sorted(options, reverse=True):
        if quality < 0.14:
            break
        cell = (l // 5, r // 5, round(y[a, 0] * 4), round(z[a, 0] * 3))
        if cell in cells:
            continue
        cells.add(cell)
        decks.append([(l + r) * 0.025, y[a, 0], (r - l) * 0.05, z[a, 0]])
        scores.append(signal[a, l:r].mean(0))
        if len(decks) == 70:
            break
    return np.array(decks), np.array(scores)


def continues(response, gap, width, frame=1.0):
    return (
        0.63 <= width <= 1.46
        and -0.25 < gap <= 0.95
        and frame >= 0.32
        and np.count_nonzero(np.array(response) > (0.27 if gap > 0.6 else 0.20)) >= 2
    )


def jambs(wall, views, p, floor):
    x = p["x"] * wall["width"]
    width = p["w"] * wall["width"]
    x = (
        np.array([x, x + width])[:, None] + np.arange(-0.15, 0.16, 0.04)[None, :]
    ).reshape(1, -1)
    y = floor + np.arange(0.08, 0.56, 0.045)[:, None]
    vertical = plane(wall, views, x, y, 0, 0)
    upper = plane(wall, views, x, y + 1.1, 0, 0)
    frame = upper.reshape(len(y), 2, -1, len(views)).max(2).mean()
    return vertical.reshape(len(y), 2, -1, len(views)).max(2).mean((0, 1)), frame


def separate(openings, width):
    doors = [dict(p) for p in sorted(openings, key=lambda p: p["x"])]
    for a, b in itertools.pairwise(doors):
        overlap = a["x"] + a["w"] - b["x"] + 0.06 / width
        if overlap <= 0:
            continue
        if overlap * width > 0.32:
            return None
        a["w"] -= overlap / 2
        b["w"] -= overlap / 2
        b["x"] += overlap / 2
    if any(p["w"] * width < 0.55 for p in doors):
        return None
    return doors


def decide(options):
    return rails.accept(options)


def extend(deck, side, width):
    adjusted = deck + np.array([side * 0.1, 0, 0.2, 0])
    if adjusted[0] - adjusted[2] / 2 < 0 or adjusted[0] + adjusted[2] / 2 > width:
        return None
    return adjusted


def refine_edges(wall, views, openings, decks, slabs):
    w, h = wall["width"], wall["height"]
    expanded = []
    original = []
    for idx, deck in enumerate(decks):
        count = len(members(openings, deck, w, h))
        for sign in (-1, 1):
            moved = extend(deck, sign, w)
            if moved is not None and len(members(openings, moved, w, h)) > count:
                expanded.append(moved)
                original.append(idx)
    if not expanded:
        return decks, slabs, np.arange(len(decks))
    scores = base.deck_scores(views, wall, np.array(expanded))
    keep = scores.mean(1) >= slabs[original].mean(1) - 0.05
    return (
        np.vstack([decks, np.array(expanded)[keep]]),
        np.vstack([slabs, scores[keep]]),
        np.r_[np.arange(len(decks)), np.array(original)[keep]],
    )


def infer(wall, views, wide_views, openings, span):
    if len(views) < 2:
        return []
    w, h = wall["width"], wall["height"]
    decks, slabs = platforms(wall, views)
    decks, slabs, order = refine_edges(wall, views, openings, decks, slabs)
    eligible = []
    evidence = {}
    for idx, deck in enumerate(decks):
        floor = deck[1]
        doors = []
        for p in members(openings, deck, w, h):
            key = (p["x"], p["y"], floor)
            if key not in evidence:
                evidence[key] = jambs(wall, views, p, floor)
            gap = (1 - p["y"] - p["h"]) * h - floor
            if p["kind"] == "door" or continues(
                evidence[key][0], gap, p["w"] * w, evidence[key][1]
            ):
                doors.append(p)
        if not doors or len(doors) > 3 or not separate(doors, w):
            continue
        # Stronger evidence is needed before two well separated openings share one slab.
        doors.sort(key=lambda p: p["x"])
        if any(
            (b["x"] - a["x"] - a["w"]) * w > 0.65 for a, b in itertools.pairwise(doors)
        ):
            continue
        bonus = 0.05 * min(3, len(doors)) - 0.0009 * order[idx]
        eligible.append((idx, doors, bonus))
    if not eligible:
        return []
    indexes = [i for i, _, _ in eligible]
    opts = rails.fit_decks(
        wall,
        decks[indexes],
        slabs[indexes],
        span,
        wide_views,
        np.array([bonus for _, _, bonus in eligible]),
    )
    for o in opts:
        o["doors"] = next(
            doors for idx, doors, _ in eligible if decks[idx].tolist() == o["deck"]
        )
    return opts


def header_profiles(wall, views, doors, heights):
    floor = (1 - doors[0]["y"] - doors[0]["h"]) * wall["height"]
    profiles = []
    for door in doors:
        x = wall["width"] * (
            door["x"] + np.linspace(0.06, 0.94, 41)[None, :] * door["w"]
        )
        profiles.append(plane(wall, views, x, floor + heights[:, None], 0, 2).mean(1))
    return np.stack(profiles)


def match_pair(wall, views, doors):
    """Fit a repeated door leaf only when two views support both headers."""
    if len(doors) != 2 or len(views) < 2:
        return doors
    a, b = doors
    w, h = wall["width"], wall["height"]
    gap = (b["x"] - a["x"] - a["w"]) * w
    if not (
        0.059 <= gap <= 0.38
        and abs(a["y"] + a["h"] - b["y"] - b["h"]) < 0.001
        and abs(a["w"] - b["w"]) * w <= 0.10
        and abs(a["h"] - b["h"]) * h <= 0.32
    ):
        return doors
    # The canopy and transom can have much stronger edges than the leaf.
    heights = np.arange(1.86, 2.351, 0.02)
    scores = header_profiles(wall, views, doors, heights)
    joint = scores.min(0)
    peaks = scores.max(1)
    relative = scores / np.maximum(0.01, peaks[:, None, :])
    support = (joint >= 0.20) & (relative.min(0) >= 0.38) & (relative.max(0) >= 0.85)
    best = np.argmax(np.where(support.sum(1) >= 2, joint.mean(1), -1))
    top = heights[best]
    level = a["y"] + a["h"]
    if (
        support[best].sum() < 2
        or top > level * h
        or any(abs(p["h"] * h - top) > 0.32 for p in doors)
    ):
        return doors
    width = (a["w"] + b["w"]) / 2
    return [
        dict(
            p,
            x=p["x"] + (p["w"] - width) / 2,
            w=width,
            h=float(top / h),
            y=float(level - top / h),
        )
        for p in doors
    ]


def connect(row, option, wall, attach, views=None):
    doors = option["doors"]
    changed = separate(doors, wall["width"])
    if not changed:
        raise ValueError("Overlapping thresholds")
    level = 1 - option["deck"][1] / wall["height"]
    independent = [dict(p, kind="door", h=level - p["y"]) for p in changed]
    adjusted = match_pair(wall, views or {}, independent)
    revised = [adjusted[doors.index(p)] if p in doors else p for p in row["openings"]]
    case = dict(option, status="accepted", box=adjusted[0], doors=adjusted)
    result = rails.connect(dict(row, openings=revised), case, wall)
    result["shared"] = {"deck": option["deck"], "doors": adjusted}
    if independent != adjusted:
        result["shared"]["independent"] = independent
    if attach:
        result["shape"] = option["kind"]
        result["steps"] = rails.mesh(option["kind"], option["flight"])
    else:
        result.pop("flight")
    return result


def slab_check(wall, deck, views):
    if not views:
        return []
    variants = np.tile(deck, (3, 1)).astype(float)
    variants[:, 1] += [0.0, -0.6, 0.6]
    scores = base.deck_scores(views, wall, variants)
    return (scores[0] - scores[1:].mean(axis=0)).round(4).tolist()


def freeze():
    OUT.mkdir(exist_ok=True)
    source = rails.frozen(rails.OUT, "model")
    cases = rails.frozen(rails.OUT, "cases")
    targets = rails.targets("dense")
    walls = base.scene("dense")
    rows = rails.photo_rows("dense")
    refs = base.references()
    rails.independent([rows, rails.photo_rows("check"), rails.photo_rows("audit")])
    results = []
    independent = []
    details = {}
    for row in source["observations"]:
        control = row
        n = row["address"]
        if cases[n]["status"] == "ambiguous bays":
            wall = walls[n]
            views, wide_views = rails.training_views(wall, rows, n, targets[n])
            near = base.closest(
                refs, wall["width"], wall["height"], set(wall["cameras"])
            )
            options = (
                infer(
                    wall, views, wide_views, row["openings"], base.prior(near, "span")
                )
                if len(near) == 3
                else []
            )
            status = "unresolved"
            if options:
                attach = decide(options)
                if attach or np.count_nonzero(np.array(options[0]["slab"]) > 0.35) >= 3:
                    row = connect(row, options[0], wall, attach, views)
                    control = (
                        connect(control, options[0], wall, attach)
                        if "independent" in row["shared"]
                        else row
                    )
                    status = "flight" if attach else "deck"
            details[n] = {
                "status": status,
                "alternatives": options,
                "views": list(views),
            }
            print(n, status, len(row.get("shared", {}).get("doors", [])), flush=True)
        results.append(row)
        independent.append(control)
    hashes = {
        "model": rails.save(OUT / "model.json", dict(source, observations=results)),
        "independent": rails.save(
            OUT / "independent.json", dict(source, observations=independent)
        ),
        "cases": rails.save(OUT / "cases.json", details),
        "baseline": base.read(rails.OUT / "hashes.json")["model"],
    }
    rails.save(OUT / "hashes.json", hashes)


def outlines(row, camera, wall):
    shared = row["shared"]
    mid, floor, size, depth = shared["deck"]

    def line(x, y, z):
        a, b = rails.screen(camera, np.array(x), np.array(y), z)
        return np.column_stack([a, b]).round(1).tolist()

    result = [line([mid - size / 2, mid + size / 2], [floor, floor], depth)]
    for door in shared["doors"]:
        x = door["x"] * wall["width"]
        right = x + door["w"] * wall["width"]
        top = (1 - door["y"]) * wall["height"]
        result.append(
            line([x, x, right, right, x], [floor, top, top, floor, floor], 0.0)
        )
    return result


def header_check(wall, views, shared):
    def mean_edges(doors):
        heights = np.array([p["h"] * wall["height"] for p in doors])
        scores = header_profiles(wall, views, doors, heights)
        return scores[[0, 1], [0, 1]].mean(0)

    before = mean_edges(shared["independent"])
    after = mean_edges(shared["doors"])
    return {
        k: [round(float(a), 4), round(float(b), 4)]
        for k, a, b in zip(views, before, after, strict=True)
    }


def review():
    from pathlib import Path

    cases = rails.frozen(OUT, "cases")
    models = rails.frozen(OUT, "model")["observations"]
    labels = base.read(Path(__file__).with_name("block_railings_marks.json"))
    old = base.read(rails.OUT / "competition.json")
    report = {}
    photos = {n: [] for n in cases}
    for group in ("dense", "check", "audit"):
        walls = base.scene(group)
        raw = rails.photo_rows(group)
        targets = rails.targets(group)
        for row in models:
            n = row["address"]
            if n not in cases:
                continue
            case = cases[n]
            wall = walls[n]
            shared = row.get("shared")
            if group == "dense":
                report[n] = {
                    "status": case["status"],
                    "previous": old[n]["selected"] is not None,
                    "side": ("left" if row["flight"][0] < 0 else "right")
                    if "flight" in row
                    else None,
                    "marked": labels.get(n),
                    "doors": len(shared["doors"]) if shared else 0,
                    "slab": {},
                    "rails": {},
                }
                keys = case["views"][:2]
            else:
                views = rails.contrast(wall, [r for r in raw if r["address"] == n], 0.5)
                keys = list(views)
                if views and shared and "independent" in shared:
                    report[n].setdefault("headers", {}).update(
                        header_check(wall, views, shared)
                    )
                if shared:
                    report[n]["slab"].update(
                        zip(keys, slab_check(wall, shared["deck"], views), strict=True)
                    )
            for key in keys:
                camera = wall["cameras"][key]
                im = rails.wide(group, targets[n], key, 8.0)
                offset = im.shape[0] - round(rails.TOP * rails.PPM)
                photo = rails.photograph(im, key, camera, row)
                if group != "dense" and "flight" in row:
                    fields = rails.fragments(
                        cv.cvtColor(im[offset:], cv.COLOR_BGR2GRAY)
                    )
                    report[n]["rails"][key] = rails.compare(
                        row["shape"], row["flight"], [(camera, fields)]
                    )[0]["delta"]
                if shared:
                    photo["outline"] += outlines(row, camera, wall)
                    photo["doorCount"] = len(shared["doors"])
                    for line in photo["outline"]:
                        for point in line:
                            point[1] += offset
                photo["fit"] = group == "dense"
                photos[n].append(photo)
    rails.save(OUT / "evaluation.json", report)
    rails.save(
        OUT / "photos.json",
        {n: {"photos": frames, "summary": report[n]} for n, frames in photos.items()},
    )
    for n, r in report.items():
        print(
            n[:4],
            r["side"],
            r["marked"],
            r["doors"],
            *[list(r[k].values()) for k in ("slab", "rails")],
        )


if __name__ == "__main__":
    cv.setNumThreads(1)
    freeze()
    review()
