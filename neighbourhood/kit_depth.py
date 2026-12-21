"""Estimate upper balcony depth while preserving the drawn threshold and width.

For each proposed balcony, compare signed changes in brightness at the guard,
fascia and visible posts. A match must also show a side return or supporting
post. Search bounds and contrast thresholds are heuristics in rectified crops
at 100 pixels per wall metre. The interval tracks competing peaks and a nominal
four-pixel disparity error. It is not a statistical confidence interval.
"""

import json

import cv2 as cv
import numpy as np
from scipy.ndimage import gaussian_filter1d

from neighbourhood import block_architect as arch
from neighbourhood import kit, kit_balcony

DEPTHS = np.arange(68, 233, 2) / 100


def sample(field, view, x, y, z):
    u, v = arch.project(x, y, z, view["pose"], view["shift"])
    u, v = np.broadcast_arrays(u, v + 400)
    return cv.remap(field, u.astype("f"), v.astype("f"), cv.INTER_LINEAR)


def field(view):
    gray = cv.cvtColor(view["image"], cv.COLOR_BGR2GRAY)
    gray = cv.GaussianBlur(gray, (7, 7), 1.5)
    dx = cv.Sobel(gray, cv.CV_32F, 1, 0) / 8
    dy = cv.Sobel(gray, cv.CV_32F, 0, 1) / 8
    return dx, dy


def profile(view, gradients, deck, band):
    """One signed horizontal gradient per x coordinate at each trial depth."""
    l, r, y, *_ = deck
    x = np.arange(l, r, 2)
    heights = y + np.arange(*band, 4)
    dx = np.clip(gradients[0], -20, 20)
    stripe = sample(
        dx, view, np.repeat(x, len(heights)), np.tile(heights, len(x)), DEPTHS[:, None]
    )
    return stripe.reshape(len(DEPTHS), len(x), len(heights)).mean(axis=2)


def correlation(a, b):
    return (a * b).mean(axis=1) / np.sqrt(
        (0.7 + (a * a).mean(axis=1)) * (0.7 + (b * b).mean(axis=1))
    )


def return_edge(view, gradients, deck):
    left, right, h, *_ = deck
    z = DEPTHS[:, None]
    dx, dy = gradients
    # For a camera outside one end, the return slopes toward the façade.
    camera_x = view["pose"][0] * 100 + 200
    edge = left if camera_x < left else right
    visible = abs(edge - camera_x) > 120 and (camera_x < left or camera_x > right)
    if visible:
        t = np.linspace(0.08, 0.9, 25)
        back = np.arange(-12, 33, 2)
        heights = h + np.repeat(back, len(t))
        depths = z * np.tile(t, len(back))
        u, v = arch.project(edge, h, z, view["pose"], view["shift"])
        du, dv = u - edge - view["shift"][0], v - h - view["shift"][1]
        length = np.hypot(du, dv)
        rx = sample(dx, view, edge, heights, depths)
        ry = sample(dy, view, edge, heights, depths)
        normal = np.abs((ry * du - rx * dv) / length)
        tangent = np.abs((ry * dv + rx * du) / length)
        side = np.clip((normal - 0.75 * tangent) / 11, 0, 1).reshape(
            len(z), len(back), len(t)
        )
        side = side.mean(axis=2).max(axis=1)
    else:
        side = np.zeros(len(z))
    return side


def infer(stripes, geom, prior, resolution):
    # Horizontal registration noise makes closely spaced peaks indistinguishable.
    stripes = gaussian_filter1d(stripes, 1, axis=1)
    score = np.mean(stripes, axis=0)
    penalty = 0.12 * ((DEPTHS - prior) / 0.30) ** 2
    adjusted = score - penalty
    i = adjusted.argmax()
    j = np.argmin(abs(DEPTHS - prior))
    peak = float(DEPTHS[i])
    remote = abs(DEPTHS - peak) > 0.14
    margin = adjusted[i] - adjusted[remote].max()
    peaks = DEPTHS[(stripes - penalty).argmax(axis=1)]
    low, high = DEPTHS[adjusted > adjusted[i] - 0.05][[0, -1]]
    reason = None
    if i in (0, len(DEPTHS) - 1) or abs(peak - prior) > 0.35:
        reason = "Outside search support"
    elif resolution > 0.16 or margin < 0.05 or high - low > 0.20:
        reason = "Ambiguous disparity"
    elif np.ptp(peaks) > 0.12 or stripes[:, i].min() < 0.06 or score[i] < 0.14:
        reason = "No cross-band agreement"
    elif geom[i] < 0.26:
        reason = "No side return or post"
    elif abs(peak - prior) < max(0.03, resolution) or adjusted[i] - adjusted[j] < 0.025:
        reason = "No resolved change"
    return {
        "prior": prior,
        "peak": peak,
        "selected": prior if reason else peak,
        "reason": reason,
        "interval": [
            round(float(low - resolution), 2),
            round(float(high + resolution), 2),
        ],
        "margin": round(float(margin), 3),
        "peaks": peaks.tolist(),
        "drawing": round(float(score[j]), 3),
        "candidate": round(float(score[i]), 3),
        "bands": [round(float(x), 3) for x in stripes[:, i]],
        "evidence": round(float(geom[i]), 3),
    }, score


def assess(plan, width, views):
    """Return a part and per-stack evidence, including rejected hypotheses."""
    if (
        len(views) != 2
        or any(v["pose"][2] <= 2.5 or not v["registered"] for v in views)
        or abs(views[0]["pose"][0] - views[1]["pose"][0]) < 2
        or (views[0].get("id") is not None and views[0]["id"] == views[1].get("id"))
    ):
        return None, []
    proposal = kit_balcony.fit(plan, width, views)
    if not proposal:
        return None, []
    stacks = {}
    for deck in proposal["decks"]:
        l, r, h, prior, _ = deck["before"]
        stacks.setdefault((l, r, prior), []).append(deck)
    fields = [field(v) for v in views]
    diagnostics = []
    accepted = []
    for (l, r, prior), group in stacks.items():
        decks = [d["before"] for d in group]
        supports = [
            z + t / 2
            for x, y, w, h, z, t, _ in plan.get("details", [])
            if l <= x <= r
            and z > 50
            and h > 170
            and any(y - h / 2 <= d[2] + 18 <= y + h / 2 for d in decks)
        ]
        pairs = list(zip(views, fields, strict=True))
        bands = [(-84, -14), (-12, 36)]
        if supports:
            bands.append((48, 120))
        stripes = np.array(
            [
                np.mean(
                    [
                        correlation(*(profile(v, f, d, band) for v, f in pairs))
                        for d in decks
                    ],
                    axis=0,
                )
                for band in bands
            ]
        )
        geom = np.mean(
            [np.maximum(*(return_edge(v, f, d) for v, f in pairs)) for d in decks],
            axis=0,
        )
        if supports:
            geom = np.maximum(geom, stripes[2])
        mid = (l + r) / 2

        def parallax(z, mid=mid):
            x0, x1 = (arch.project(mid, 0, z, v["pose"], v["shift"])[0] for v in views)
            return x0 - x1

        # Four pixels of relative alignment error, propagated to metres.
        resolution = 0.04 / max(0.01, abs(parallax(prior + 0.01) - parallax(prior)))
        data, score = infer(stripes, geom, prior, resolution)
        raw = group[0]["z"]
        # Ground landings have their own stair and approach dimensions.
        upper = [
            h
            for a, b, h, z, style in plan["decks"]
            if style == "plain"
            and h <= plan["wall"][3] - 190
            and (a, b, z) == (l, r, prior)
        ]
        if len(upper) != len(group):
            data.update(selected=prior, reason="Incomplete upper stack")
        if supports and max(supports) > data["selected"] * 100:
            data.update(selected=prior, reason="Existing support exceeds projection")
        data.update(
            indices=[d["index"] for d in group],
            raw=raw,
            rawScore=round(float(score[np.argmin(abs(DEPTHS - raw))]), 3),
        )
        diagnostics.append(data)
        if data["reason"]:
            continue
        for deck in group:
            before = deck["before"]
            after = [*before[:3], data["selected"], before[-1]]
            accepted.append(
                {
                    "index": deck["index"],
                    "before": before,
                    "after": after,
                    "z": data["selected"],
                    "height": plan.get("railHeight", 87),
                    "confidence": deck["confidence"],
                    "interval": data["interval"],
                }
            )
    if not accepted:
        return None, diagnostics
    best = max(accepted, key=lambda d: d["confidence"])
    l, r, h, z, _ = best["after"]
    floor = (860 - h) / 100
    centre = 2 + width / 2
    proposal.update(
        decks=accepted,
        description="The front slab and guard agree in both working images. The search range includes an allowance for camera alignment.",
        confidence=best["confidence"],
        bounds=[
            l / 100 - centre - 0.2,
            floor - 0.47,
            -0.21,
            r / 100 - centre + 0.2,
            floor + 1.53,
            z + 0.25,
        ],
        parameters={
            "Span": f"{(r - l) / 100:.2f} m",
            "Projection": f"{z:.2f} m",
            "Floor height": f"{floor:.2f} m",
            "Depth range": "–".join(f"{v:.2f}" for v in best["interval"]) + " m",
            "Fitted decks": str(len(accepted)),
        },
    )
    return proposal, diagnostics


def fit(plan, width, views):
    """Return only accepted decks. Confidence describes balcony detection."""
    return assess(plan, width, views)[0]


def freeze(sources):
    """Score the working pair at the drawing, raw fit and selected depth.

    All three depth hypotheses share the drawing's width and height. The
    score uses the nearest 2 cm grid point, including for the drawing.
    """
    kit.check_cameras(sources, kit.RESERVED)
    results = {}
    for key, row in sources.items():
        views = kit.working(key, row)
        plan = row["first"] | row["changes"]
        reason = kit.reason(views, row["width"])
        part, diagnostics = (None, []) if reason else assess(plan, row["width"], views)
        if not reason and not part:
            reason = (
                "No supported depth change"
                if diagnostics
                else "No verified upper balcony"
            )
        parts = {"balcony": part} if part else {}
        model = kit.construct(plan, row["width"], parts)
        results[key] = {
            "source": row["signature"],
            "parts": parts,
            "model": kit.signature(model),
            "reason": reason,
            "diagnostics": diagnostics,
        }
    return results


if __name__ == "__main__":
    results = freeze(kit.avenue.frozen())
    target = kit.WORK.parent / "depth"
    target.mkdir(parents=True, exist_ok=True)
    (target / "fits.json").write_text(
        json.dumps(results, indent=2, allow_nan=False) + "\n"
    )
