"""Fit front-parallel architectural surfaces by parallax in aligned municipal images."""

from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import block_calibration as cal
from neighbourhood.block_occlusion import W

OUT = cal.CACHE / "planes"


def transfer(points, z, anchor, view, width, height):
    """Back-project reference pixels to a depth, then project into a neighbour."""
    scale = W / width
    ax, ay, ad = anchor["pose"]
    bx, by, bd = view["pose"]
    base = points - np.asarray(anchor["shift"])
    xy = base + (np.array([ax, height - ay]) * scale - base) * z / ad
    return (
        xy
        + (xy - np.array([bx, height - by]) * scale) * z / (bd - z)
        + np.asarray(view["shift"])
    )


def patches(panel, width, height):
    deck = panel["kind"] == "balcony"
    scale = W / width
    x = width / 2 - panel["u"]
    y = height - panel["y"]
    xs = x + np.linspace(-0.45, 0.45, 9 if deck else 6) * panel["w"]
    ys = (
        y
        + np.linspace(-0.51 if deck else -0.42, 0.53 if deck else 0.42, 7) * panel["h"]
    )
    centers = np.stack(np.meshgrid(xs, ys), axis=-1).reshape(-1, 2) * scale
    grid = np.arange(-12, 13, 3)
    return centers[:, None, :] + np.stack(np.meshgrid(grid, grid), axis=-1).reshape(
        1, -1, 2
    )


def sample(image, points):
    coords = np.asarray(points, "f")
    values = (
        cv.remap(image, coords.reshape(-1, coords.shape[-2], 2), None, cv.INTER_LINEAR)
        .reshape(points.shape[:-1])
        .astype("f")
    )
    values -= values.mean(-1, keepdims=True)
    length = np.linalg.norm(values, axis=-1, keepdims=True)
    inside = (
        (coords.min(-2) >= 0)
        & (coords.max(-2) < [image.shape[1] - 1, image.shape[0] - 1])
    ).all(-1)
    return np.where(
        inside[..., None] & (length > 27), values / np.maximum(length, 1e-6), 0
    )


def curve(points, depths, anchor, other, width, height):
    reference = sample(anchor[1], points)
    coords = transfer(
        points, depths[:, None, None, None], anchor[0], other[0], width, height
    )
    vectors = sample(other[1], coords)
    return (reference * vectors).sum(-1)


def observations(points, depths, views, width, height):
    anchor = views[0]
    responses = []
    for other in views[1:]:
        travel = transfer(
            points[:, 40], 1, anchor[0], other[0], width, height
        ) - transfer(points[:, 40], 0, anchor[0], other[0], width, height)
        if np.median(abs(travel[:, 0])) < 14:
            continue
        responses.append(curve(points, depths, anchor, other, width, height))
    return np.stack(responses) if responses else None


def choose(cc, depths, deck):
    if cc is None or len(cc) < 2:
        return {"reason": "baseline"}
    rivals = np.median(cc, axis=1, keepdims=True)
    votes = np.maximum(cc - np.maximum(0.32, rivals + 0.13), 0)
    votes *= np.minimum(1, np.maximum(0, cc - 0.3) * 3)
    scores = votes.sum(-1)
    aggregate = scores.mean(0)
    k = int(aggregate.argmax())
    z = depths[k]
    distant = abs(depths - z) > (0.24 if deck else 0.11)
    margin = 1 - float(aggregate[distant].max() / max(aggregate[k], 1e-6))
    supporters = (scores[:, k] >= 0.6 * scores.max(1)) & (scores[:, k] > 0.41)
    points_used = (votes[:, k, :] > 0.12).any(0)
    count = int(supporters.sum())
    reason = "supported"
    if not aggregate[k] or count < 2 or points_used.sum() < 5:
        reason = "weak"
    elif abs(z) < (0.42 if deck else 0.06):
        reason = "wall"
    elif k in (0, len(depths) - 1) or margin < 0.12:
        reason = "ambiguous"
    return {
        "reason": reason,
        "depth": round(float(z), 3),
        "support": count,
        "patches": int(points_used.sum()),
        "margin": round(margin, 3),
        "score": round(float(aggregate[k]), 3),
    }


def door_points(group, width, height):
    # A shared top frame remains visible above a front guard or stair stringer.
    return np.concatenate([patches(p, width, height)[:18] for p in group])


def slab_points(p, image, width, height):
    # Locate the continuous horizontal front edge near the surveyed sill.
    scale = W / width
    x = round(W / 2 - p["u"] * scale)
    y = round((height - p["y"] + p["h"] / 2) * scale)
    span = p["w"] * scale
    dy = np.abs(cv.Sobel(image, cv.CV_32F, 0, 1))
    dx = np.abs(cv.Sobel(image, cv.CV_32F, 1, 0))
    gy = np.minimum(1, np.maximum(0, dy - 0.85 * dx) / 105)
    gy = cv.dilate(gy, np.ones((5, 1), "uint8"))
    lateral = round(0.33 * scale)
    rows = np.arange(
        max(14, y - round(0.56 * scale)), min(len(image) - 14, y + round(0.32 * scale))
    )
    if not len(rows):
        return None
    cols = np.arange(max(0, x - lateral), min(W, x + lateral + 1), 3)
    response = cv.blur(gy, (max(20, round(0.75 * span)), 3))[np.ix_(rows, cols)]
    rank = (
        response
        - 0.09 * ((rows[:, None] - y) / scale) ** 2
        - 0.3 * ((cols - x) / scale) ** 2
    )
    r, c = np.unravel_index(rank.argmax(), rank.shape)
    y0 = rows[r]
    x0 = cols[c]
    # Include the brackets, post bases and underside of the slab.
    centers = np.stack(
        np.meshgrid(
            x0 + span * np.linspace(-0.52, 0.52, 16), y0 + np.array([-10, 0, 10])
        ),
        axis=-1,
    ).reshape(-1, 2)
    return (
        centers[:, None, :]
        + patches(p, width, height)[0]
        - patches(p, width, height)[0, 40]
    )


def views_for(job, registration):
    _, c, face, views, audit, files = job
    w = c["house"]["width"]
    if (
        registration["ids"] != [v["id"] for v in views]
        or registration["audit"] != audit["id"]
    ):
        raise ValueError(face["address"])

    def view(v, shift):
        img = cal.wall(face, v, files)
        return {**v, "shift": shift}, cv.resize(
            img, (W, round(face["h"] * W / w)), interpolation=cv.INTER_CUBIC
        )

    train = [view(views[int(j)], shift) for j, shift in registration["shifts"].items()]
    check = view(audit, registration["check"]) if registration["check"] else None
    return train, check


def groups(panels):
    used = set()
    for j, p in enumerate(panels):
        if j in used:
            continue
        indices = [j]
        if p["kind"] == "door":
            near = []
            for k, q in enumerate(panels):
                if k <= j or k in used or q["kind"] != "door":
                    continue
                gap = abs(p["u"] - q["u"]) - (p["w"] + q["w"]) / 2
                if (
                    -0.08 <= gap < 0.88
                    and abs(p["y"] - q["y"]) < 0.18
                    and abs(p["h"] - q["h"]) < 0.22
                ):
                    near.append((gap, k))
            if near:
                k = min(near)[1]
                used.add(k)
                indices.append(k)
        yield indices


def evaluate(group, train, check, width, height, prior):
    p = group[0]
    deck = p["kind"] == "balcony"
    if deck:
        points = slab_points(p, train[0][1], width, height)
        depths = np.arange(0, 2.46, 0.05)
    elif p["kind"] == "door":
        points = door_points(group, width, height)
        depths = np.arange(-0.9, 0.301, 0.025)
    else:
        points = patches(p, width, height)
        depths = np.arange(-0.45, 0.451, 0.025)
    if points is None:
        return {"reason": "outside", "status": "keep"}
    cc = observations(points, depths, train, width, height)
    fit = choose(cc, depths, deck)
    fit["status"] = "keep"
    if fit["reason"] != "supported":
        return fit
    z = fit["depth"]
    if abs(z - prior) < (0.12 if deck else 0.04):
        return {**fit, "reason": "similar"}
    # The check camera is excluded from the candidate search and its stability test.
    others = [
        choose(np.delete(cc, j, axis=0), depths, deck).get("depth")
        for j in range(len(cc))
    ]
    fit["stable"] = sum(
        d is not None and abs(d - z) < (0.16 if deck else 0.08) for d in others
    )
    fit["omitted"] = len(cc)
    if fit["stable"] < 0.8 * len(cc):
        return {**fit, "reason": "unstable"}

    def contrast(view):
        trial = np.array([prior, 0, z])
        scores = curve(points, trial, train[0], view, width, height)
        means = np.maximum(scores - 0.32, 0).mean(1)
        return round(float(means[2] - max(means[0], means[1])), 4)

    gains = [contrast(v) for v in train[1:]]
    fit["wins"] = sum(g > 0.01 for g in gains)
    if fit["wins"] < 2:
        return {**fit, "reason": "no gain"}
    gain = contrast(check) if check else None
    fit["checkGain"] = gain
    if p["kind"] == "window" and z > 0.2 and p["y"] < 1.7:
        return {**fit, "reason": "possible fence"}
    if gain is not None and gain > 0.02:
        fit["status"] = "checked"
    elif fit["wins"] >= len(cc) * 0.5 and fit["support"] >= 3:
        fit["status"] = "trial"
    else:
        fit["reason"] = "unconfirmed"
    return fit


def models():
    """Reuse the exact private comparison geometry, including previously reviewed stairs."""
    import json

    result = {}
    for key in ("Access", "Occlusion", "Calibration"):
        src = Path.home() / "Downloads" / f"Montreal3D-{key}.html"
        text = src.read_text().split("const data = ", 1)[1]
        rows, _ = json.JSONDecoder().raw_decode(text)
        for row in rows:
            if key == "Calibration" and row["access"] != "Candidate":
                continue
            result[row["name"]] = row["models"][2]
    return result


def approach(m, p):
    """Identify a standalone kit flight between its platform and the final paving slab."""
    if "porch" in p or m.get("flight") or m.get("shared"):
        return None
    start = None
    for i, b in enumerate(m["boxes"]):
        if start is None:
            if (
                abs(b[0] - p["u"]) < 0.001
                and b[4] == 0.122
                and abs(b[1] + 0.061 - p["y"] + p["h"] / 2) < 0.001
            ):
                start = i
        elif b[6] == "#aaa89d" and abs(b[0] - p["u"]) < 0.001:
            end = i + 1
            while (
                end < len(m["boxes"])
                and m["boxes"][end][6] == "#aaa89d"
                and abs(m["boxes"][end][0] - p["u"]) < 0.001
            ):
                end += 1
            return start, end
        elif abs(b[0] - p["u"]) > m["boxes"][start][3] / 2 + 0.01:
            break
    return None


def slab(model, p):
    return next(
        (
            b
            for b in model["boxes"]
            if abs(b[0] - p["u"]) < 0.002
            and abs(b[3] - p["w"]) < 0.002
            and abs(b[4] - 0.165) < 0.002
            and abs(b[1] - p["y"] + p["h"] / 2) < 0.95
        ),
        None,
    )


def scan(pilot):
    import json
    from collections import Counter

    OUT.mkdir(exist_ok=True)
    reg = cal.read(cal.CACHE / "street.json")
    geometry = models()
    results = {}
    for job in cal.inputs():
        _i, c, f, _vs, _a, _files = job
        name = f["address"]
        if pilot and name not in cal.PILOT:
            continue
        w = c["house"]["width"]
        train, check = views_for(job, reg[name])
        model = geometry[name]
        rows = results[name] = []
        for ids in groups(model["panels"]):
            panels = [model["panels"][i] for i in ids]
            p = panels[0]
            deck = p["kind"] == "balcony"
            plate = slab(model, p) if deck else None
            prior = plate[5] if plate else 0.13
            rec = evaluate(panels, train, check, w, f["h"], prior)
            if deck and (
                not plate
                or model.get("flight")
                or rec.get("depth", 0) > f["setback"] - 0.08
            ):
                rec.update(status="keep", reason="connected geometry")
            row = dict(ids=ids, kind=p["kind"], prior=prior, **rec)
            rows.append(row)
            if pilot:
                print(
                    name[:4],
                    ids,
                    row["kind"],
                    row.get("depth"),
                    row["status"],
                    row["reason"],
                    row.get("checkGain"),
                    row.get("wins"),
                )
        if not pilot:
            print(name[:4], Counter(p["status"] for p in rows))
    (OUT / ("pilot.json" if pilot else "street.json")).write_text(
        json.dumps(results, indent=2)
    )
    return results
