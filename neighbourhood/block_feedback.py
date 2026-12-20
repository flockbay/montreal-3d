"""Propose bounded changes, re-render, validate, then score the untouched camera."""

import argparse
import os

import cv2 as cv
import numpy as np

from neighbourhood import block_visual as visual
from neighbourhood.block_visual import rails, read, residual, rgb


def delta(errors, feature):
    if len(errors) < 2 or any(e is None for e in errors):
        return None
    if np.max(np.ptp(errors, axis=0)) > 35:
        return None
    d = np.mean(errors, axis=0)
    if np.linalg.norm(d) < 10:
        return None
    if feature == "door":
        return np.clip(d * 1.4, -55, 70)
    # Limit brightness transfer from shadows on masonry.
    return np.clip((d - d.mean()) * 0.9 + np.clip(d.mean() * 0.45, -15, 15), -26, 26)


def outcome(scores):
    a, b = scores
    if a is None or b is None:
        return "unscored"
    if abs(a - b) < 1e-5:
        return "unchanged"
    return "better" if b > a else "worse"


def projected(h, v, mid, w, y, z):
    x0, y0, d = v["pose"]
    left = round(128 * ((mid - w / 2) * d - x0 * z) / (d - z) / h["width"])
    right = round(128 * ((mid + w / 2) * d - x0 * z) / (d - z) / h["width"])
    top = round(128 * (1 - (y * d - y0 * z) / (d - z) / h["height"]))
    return max(0, left), min(128, right), top


def edge(image):
    return np.abs(cv.Sobel(cv.cvtColor(image, cv.COLOR_RGB2GRAY), cv.CV_32F, 0, 1))


def best_view_gain(scores):
    ranked = [
        (min(s), i)
        for i, s in enumerate(scores)
        if len(s) >= 2 and all(x is not None and x > 0 for x in s)
    ]
    return max(ranked)[1] if ranked else None


def photometric(v, image):
    valid = v["valid"]
    if valid.sum() < 400:
        return None
    return float(np.abs(image[valid].astype(float) - v["rgb"][valid]).mean())


def canopy(h, m, views, fraction=1):
    if len(views) < 2 or not m.get("shared"):
        return None
    mid, floor, width, z = m["shared"]["deck"]
    z *= fraction
    heads = [
        p["y"] + p["h"] / 2
        for p in m["panels"]
        if p["kind"] == "door" and abs(p["y"] - p["h"] / 2 - floor) < 0.05
    ]
    if not heads:
        return None
    choices = []
    for y in np.arange(
        max(heads) + 0.12, min(h["height"] - 0.22, max(heads) + 0.78), 0.04
    ):
        scores = []
        for v in views:
            l, r, t = projected(h, v, mid, width, y, z)
            if r - l < 12 or t < 2 or t > 125:
                break
            values = edge(v["rgb"])[t - 1 : t + 2, l:r].max(0)
            scores.append(float(np.mean(np.minimum(values, 110))))
        if len(scores) == len(views) and min(scores) > 30:
            choices.append((min(scores), float(y)))
    if not choices:
        return None
    _, y = max(choices)
    u = h["width"] / 2 - mid
    boxes = [
        [u, y + 0.065, z / 2, width, 0.06, z, "#515754", -0.09],
        [u, y, z, width, 0.105, 0.085, "#545c56", 0],
    ]
    for s in (-1, 1):
        boxes.append(
            [
                u + s * (width / 2 - 0.08),
                y - 0.22,
                z / 2,
                0.032,
                0.035,
                z * 1.06,
                "#434943",
                -0.36,
            ]
        )
    return dict(m, boxes=m["boxes"] + boxes), (mid, width, y, z)


def edge_match(h, v, raw, span):
    l, r, t = projected(h, v, *span)
    if r - l < 10 or t < 2 or t > 125:
        return None
    roi = np.s_[max(0, t - 4) : min(128, t + 5), l:r]
    a, b = [
        np.minimum(edge(im)[roi], 110) * v["valid"][roi] for im in (v["rgb"], rgb(raw))
    ]
    if np.linalg.norm(a) < 100:
        return None
    return float((a * b).sum() / max(1, np.linalg.norm(a) * np.linalg.norm(b)))


def header_strength(h, m, v):
    edges = edge(v["rgb"])
    values = []
    for p in m["panels"]:
        if p["kind"] != "door" or p["y"] <= 3.5:
            continue
        top = visual.region(h, p)[0].start
        cols = visual.region(h, p, 0.1)[1]
        band = np.s_[max(0, top - 1) : top + 2, cols]
        if edges[band].size and v["valid"][band].mean() > 0.6:
            values.append(float(np.minimum(edges[band].max(axis=0), 160).mean() / 160))
    return np.mean(values) if len(values) >= 2 else None


def gain(a, b):
    return None if a is None or b is None else float(b - a)


def material_error(h, m, v, raw, feature):
    e = residual(h, m, v, raw, feature)
    return float(np.linalg.norm(e)) if e is not None else None


def review_one(c, dst, render):
    h = c["house"]
    record = read(dst / "review.json")
    fit = c["views"]["dense"]
    check = c["views"]["check"]
    audit = c["views"]["audit"]
    views = fit + check
    before = h["before"]
    model = before
    color = h["color"]
    frames = render(h, model, views)
    flags = []
    for k, v in record["photo"].items():
        other = record["render"][k]
        if v != other and "unclear" not in [v, other]:
            flags.append(k)
    if not before["flight"] and record["photo"]["stair"] in ("left", "right", "center"):
        flags.append("stairCheck")
    extra = visual.extra_windows(h, before["panels"], fit)
    uneven = visual.unequal(before["panels"])
    if extra:
        flags.append("windowOnWall")
    if uneven:
        flags.append("unevenHeads")
    log = []

    def attempt(kind, new, newcolor, score, minimum):
        nonlocal frames, model, color
        trial = render(h, new, views, newcolor)
        gains = [
            gain(score(model, v, a), score(new, v, b))
            for v, a, b in zip(views, frames, trial, strict=True)
        ]
        passed = visual.accept(gains[: len(fit)], gains[-1] if check else None, minimum)
        log.append({"kind": kind, "gains": gains, "accepted": bool(passed)})
        if passed:
            frames, model, color = trial, new, newcolor
        return passed

    if len(fit) >= 2 and check:
        if (extra or uneven) and before != h["current"]:
            # The historic correction is only eligible when the photo check flags the original.
            def structure(m, v, raw):
                windows = visual.overlap(h, m, v)
                if windows is None:
                    return None
                if not uneven:
                    return windows
                strength = header_strength(h, m, v)
                return (
                    None
                    if strength is None
                    else float(0.85 * windows + 0.15 * strength)
                )

            attempt("layout", h["current"], color, structure, 0.004)
        if "awning" in flags and record["photo"]["awning"] == "yes":
            options = []
            scores = []
            for fraction in (0.5, 2 / 3, 5 / 6, 1.0):
                proposed = canopy(h, model, fit, fraction)
                if proposed is None:
                    continue
                new, span = proposed
                trial = render(h, new, fit, color)
                options.append(proposed)
                scores.append(
                    [
                        gain(edge_match(h, v, a, span), edge_match(h, v, b, span))
                        for v, a, b in zip(fit, frames[: len(fit)], trial, strict=True)
                    ]
                )
            best = best_view_gain(scores)
            if best is not None:
                candidate, span = options[best]
                attempt(
                    "canopy",
                    candidate,
                    color,
                    lambda m, v, b: edge_match(h, v, b, span),
                    0.01,
                )
                log[-1]["depth"] = round(span[-1], 3)
        for feature in ("wall", "door"):
            if feature == "door" and "doorColor" not in flags:
                continue
            for _ in range(2):
                errors = [
                    residual(h, model, v, b, feature)
                    for v, b in zip(fit, frames[: len(fit)], strict=True)
                ]
                step = delta(errors, feature)
                if step is None:
                    break
                trial = model
                tint = color
                if feature == "wall":
                    if not color:
                        break
                    tint = visual.corrected(color, step)
                else:
                    if (step.mean() > 0) != (record["photo"]["doorColor"] == "light"):
                        break
                    trial = dict(
                        model,
                        door=visual.corrected(model.get("door") or "#553f32", step),
                    )

                def score(m, v, b, kind=feature):
                    value = material_error(h, m, v, b, kind)
                    return -value if value is not None else None

                if not attempt(feature, trial, tint, score, 2):
                    break
    # The final camera is opened only after the last edit decision.
    held = {}
    if audit:
        v = audit[0]
        a = render(h, before, audit)[0]
        b = render(h, model, audit, color)[0]
        for label, raw in (("audit-before", a), ("audit-after", b)):
            (dst / (label + ".jpg")).write_bytes(raw)
        held["rgb"] = [photometric(v, rgb(raw)) for raw in (a, b)]
        held["overlap"] = [visual.overlap(h, m, v) for m in [before, model]]
        for feature in ("wall", "door"):
            held[feature] = [
                material_error(h, m, v, raw, feature)
                for m, raw in [(before, a), (model, b)]
            ]
    (dst / "after.jpg").write_bytes(frames[0])
    rails.save(dst / "proposal.json", {"color": color, "model": model})
    return {
        "name": h["name"],
        "flags": flags,
        "extra": extra,
        "steps": log,
        "held": held,
        "changed": [s["kind"] for s in log if s["accepted"]],
    }


def deck_warning(h, m, photo):
    if not m.get("shared") or photo["upperDoors"] == "unclear":
        return None
    mid, y, width, _ = m["shared"]["deck"]
    count = sum(
        p["kind"] == "door"
        and abs(p["y"] - p["h"] / 2 - y) < 0.04
        and abs(h["width"] / 2 - p["u"] - mid) < width / 2
        for p in m["panels"]
    )
    if photo["upperDoors"] != str(min(3, count)) + ("+" if count >= 3 else ""):
        return f"{photo['upperDoors']} in photo, {count} on model landing"
    return None


def preference(first, second):
    return {("A", "B"): "before", ("B", "A"): "after"}.get(
        (first, second), "inconclusive"
    )


def judge(folder):
    cases = read(folder / "inputs.json")
    results = {}
    report = read(folder / "report.json")
    with visual.critic(folder) as infer:
        for i, (c, r) in enumerate(zip(cases, report, strict=True)):
            if not r["changed"] or not c["views"]["audit"]:
                continue
            dst = folder / f"{i:03}"
            paths = [
                visual.ROOT / c["views"]["audit"][0]["file"],
                dst / "audit-before.jpg",
                dst / "audit-after.jpg",
            ]
            images = [
                cv.resize(cv.imread(str(p)), (384, 384), interpolation=cv.INTER_AREA)
                for p in paths
            ]
            choices = []
            for j, k in ((1, 2), (2, 1)):
                strip = cv.hconcat([images[0], images[j], images[k]])
                body = visual.request([cv.imencode(".jpg", strip)[1].tobytes()])
                body["messages"][0]["content"][-1]["text"] = (
                    "Three panels. Left is a street photograph. Middle is 3D model A. Right is 3D model B. Which model matches the real building better? Prioritize opening layout, entrance details, facade and door colour. Ignore vegetation and illumination. Answer tie if unclear."
                )
                body["max_tokens"] = 100
                body["response_format"]["json_schema"]["schema"] = {
                    "type": "object",
                    "properties": {
                        "closer": {"type": "string", "enum": ["A", "B", "tie"]}
                    },
                    "required": ["closer"],
                    "additionalProperties": False,
                }
                try:
                    choices.append(infer(body)["closer"])
                except ValueError:
                    choices.append("incomplete")
            results[r["name"]] = {"votes": choices, "preference": preference(*choices)}
            rails.save(folder / "judgments.json", results)
            print(r["name"], results[r["name"]], flush=True)


def run(folder):
    cases = read(folder / "inputs.json")
    visual.load_views(cases)
    report = []
    with visual.renderer() as render:
        for i, c in enumerate(cases):
            dst = folder / f"{i:03}"
            if not c["views"]["dense"]:
                raise ValueError("Missing review photo")
            row = review_one(c, dst, render)
            report.append(row)
            print(i, row["flags"], row["changed"], flush=True)
    rails.save(folder / "report.json", report)


if __name__ == "__main__":
    os.umask(0o077)
    ap = argparse.ArgumentParser()
    ap.add_argument("folder")
    ap.add_argument("--judge", action="store_true")
    args = ap.parse_args()
    (judge if args.judge else run)(visual.OUT / args.folder)
