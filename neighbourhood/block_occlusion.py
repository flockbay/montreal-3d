"""Recover mutually visible entrance details from neighbouring municipal panoramas."""

from collections import defaultdict
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood.block_grade import ROOT, WORK, cases, local, projection, read

OUT = WORK / "neighbours"
TOP = 4.3
BOTTOM = -1.5
W = 660


def select(cams, face, original, excluded):
    w = np.linalg.norm(np.subtract(face["a"], face["b"]))
    keys = [key for key in original if key in cams and key not in excluded]
    rank = []
    for key, p in cams.items():
        x, d, _h = local(np.array([p]), face)[0]
        if (
            key in excluded
            or key in keys
            or not 4 < d < 24
            or abs(x - w / 2) > 1.55 * d
        ):
            continue
        rank.append((abs(x - w / 2) / d + d * 0.015, key))
    return keys + [k for _, k in sorted(rank)][:7]


def camera_x(u, z, camera):
    x, _, d = camera
    return (u * d - x * z) / (d - z)


def combine(images, masks):
    # Select source pixels rather than blending incompatible outlines.
    lab = np.stack([cv.cvtColor(i, cv.COLOR_BGR2LAB) for i in images]).astype("f")
    color = lab.copy()
    color[:, :, :, 0] -= np.median(color[:, :, :, 0], axis=(1, 2), keepdims=True)
    good = masks == 1
    support = good.sum(0)
    distance = np.linalg.norm((color - np.median(color, axis=0)) * [0.55, 1, 1], axis=3)
    weight = good.astype("f") * 2.4 - (masks == 2) * 2 - np.minimum(distance / 27, 2)
    weight[0] += 0.32
    scores = np.stack([cv.GaussianBlur(a, (0, 0), 9) for a in weight])
    choice = np.where(support == 0, 0, np.argmax(scores, axis=0))
    return (
        np.take_along_axis(images, choice[None, :, :, None], axis=0)[0],
        choice,
        support,
    )


def targets():
    register = read(WORK / "access.json")
    return {
        i: c
        for i, c in enumerate(cases())
        if register.get(c["house"]["name"], {}).get("status") == "hold"
    }


def inventory():
    files = {}
    for d in (
        "blocks-dense",
        "blocks-check",
        "blocks-audit",
        "blocks",
        "blocks-older",
        "blocks-newer",
        "blocks-crossing",
    ):
        for p in sorted((ROOT / "runs" / d / "images").glob("*.json")):
            if p.stem in files or not p.with_suffix(".jpg").exists():
                continue
            meta = read(p)
            if meta["camera_type"] != "spherical":
                continue
            files[p.stem] = p
    return files


def extract():
    import json

    OUT.mkdir(exist_ok=True)
    files = inventory()
    cams = {k: projection.camera(read(p))[0] for k, p in files.items()}
    faces = {r["address"]: r for r in read(ROOT / "runs/blocks-dense/targets.json")}
    jobs = defaultdict(list)
    index = {}
    for i, c in targets().items():
        name = c["house"]["name"]
        f = faces[name]
        v = c["views"]
        original = [a["id"] for a in v["dense"] + v["check"]]
        audit = {a["id"] for a in v["audit"]}
        keys = select(cams, f, original, audit)
        index[i] = []
        for j, k in enumerate(keys):
            x, d, y = local(np.array([cams[k]]), f)[0]
            index[i].append({"id": k, "pose": [x, y, d], "original": k in original})
            if not all((OUT / f"{i}-{k}.{ext}").exists() for ext in ("jpg", "png")):
                jobs[k].append((i, f))
    for k, batch in jobs.items():
        src = files[k]
        meta = read(src)
        pose, heading = projection.camera(meta)
        tilt = projection.camera_rotation(meta)
        folder = src.parents[1]
        leveled = tilt[2, 2] < 0.95
        mask = folder / ("level-visibility" if leveled else "visibility") / f"{k}.npy"
        if not mask.exists():
            raise FileNotFoundError(mask)
        field = np.load(mask)
        full = cv.imread(str(src.with_suffix(".jpg")))
        for i, f in batch:
            a, b = np.array(f["a"]), np.array(f["b"])
            w = np.linalg.norm(a - b)
            xy = b + (a - b) * (np.arange(W) + 0.5)[:, None] / W
            z = TOP - (np.arange(round((TOP - BOTTOM) * W / w)) + 0.5) * w / W
            u, v = projection.project(xy, z[:, None], pose, heading)
            u, v = np.broadcast_to(u, v.shape).astype("f"), v.astype("f")
            uv = projection.source_uv(u, v, tilt)
            im = projection.sample(full, *uv)
            lab = projection.labels(field, *((u, v) if leveled else uv))
            if not cv.imwrite(str(OUT / f"{i}-{k}.jpg"), im, [1, 95]):
                raise OSError(i)
            if not cv.imwrite(str(OUT / f"{i}-{k}.png"), lab):
                raise OSError(i)
        del full
    (OUT / "views.json").write_text(json.dumps(index))
    print(
        len(index),
        "addresses",
        len({v["id"] for views in index.values() for v in views}),
        "cameras",
        sum(len(a) for a in index.values()),
        "crops",
    )


def fit(width, views, marks, count):
    """Intersect incomplete observations of the landing edge in wall coordinates."""
    if len({m[0] for m in marks}) < 2 or not any(m[3] is not None for m in marks):
        return None
    scale = width / W
    terms = []
    for i, u, lip, foot in marks:
        x, y, d = views[i]["pose"]
        if u is not None:
            u -= views[i].get("shift", [0, 0])[0]
            terms.append([u * scale, (x - u * scale) / d])
    if len(terms) < 2:
        return None
    origins, slopes = np.array(terms).T
    # Two similar camera positions constrain width but say little about depth.
    z = np.arange(0.55, 2.31, 0.01)
    xs = origins[:, None] + slopes[:, None] * z
    residual = np.mean((xs - np.median(xs, axis=0)) ** 2, axis=0)
    choice = np.argmin(residual + (0.072 * (z - 1.32)) ** 2)
    depth = float(z[choice])
    center = float(np.median(xs[:, choice]))
    toe = depth + (count - 1) * 0.278
    tops = []
    bases = []
    for i, _, lip, foot in marks:
        x, y, d = views[i]["pose"]
        dy = views[i].get("shift", [0, 0])[1]
        if lip is not None:
            tops.append((2.45 - (lip - dy) * scale) * (1 - depth / d) + y * depth / d)
        if foot is not None:
            bases.append((2.45 - (foot - dy) * scale) * (1 - toe / d) + y * toe / d)
    if not tops:
        return None
    level = float(np.median(tops))
    rise = (level - float(np.median(bases))) / count
    error = float(np.sqrt(residual[choice]))
    errors = [
        round(
            camera_x(center, depth, views[i]["pose"]) / scale
            + views[i].get("shift", [0, 0])[0]
            - u,
            1,
        )
        for i, u, _, _ in marks
        if u is not None
    ]
    return {
        "horizontalErrorsPx": errors,
        "steps": count,
        "center": round(center, 3),
        "depth": round(depth, 3),
        "toe": round(toe, 3),
        "top": round(level, 3),
        "riser": round(rise, 3),
        "spread": round(error, 3),
        "baseline": round(float(np.ptp(slopes)), 3),
    }


def translation(delta):
    if len(delta) < 6:
        return [0, 0]
    delta = delta[(abs(delta[:, 0]) < 85) & (abs(delta[:, 1]) < 26)]
    if len(delta) < 6:
        return [0, 0]
    cluster = max(
        (np.linalg.norm(delta - d, axis=1) < 11 for d in delta),
        key=lambda group: group.sum(),
    )
    if cluster.sum() < 6 or cluster.mean() < 0.32:
        return [0, 0]
    return np.rint(np.median(delta[cluster], axis=0)).astype(int).tolist()


def register(i, views, record):
    detector = cv.SIFT_create(nfeatures=1200, contrastThreshold=0.012)

    def features(v):
        im = cv.imread(str(OUT / f"{i}-{v['id']}.jpg"), 0)
        points, desc = detector.detectAndCompute(im, None)
        return np.array([p.pt for p in points]), desc

    ref = record.get("marks", [[0]])[0][0]
    base, desc = features(views[ref])
    for j in record["angles"]:
        if j == ref:
            continue
        other, values = features(views[j])
        if desc is None or values is None or len(values) < 2:
            continue
        pairs = cv.BFMatcher().knnMatch(desc, values, k=2)
        delta = np.array(
            [
                other[m.trainIdx] - base[m.queryIdx]
                for m, n in pairs
                if m.distance < 0.78 * n.distance
            ]
        )
        views[j]["shift"] = translation(delta)
    return views


def hold_reason(sol, ground, setback):
    if sol is None:
        return "No verified stair profile"
    if sol["baseline"] < 0.12:
        return "Insufficient angle separation"
    if sol["spread"] > 0.22:
        return "Landing positions disagree"
    if not 0.14 <= sol["riser"] <= 0.22:
        return "Inconsistent tread height"
    if sol["toe"] > setback:
        return "Foot outside setback"
    if ground is None:
        return "Sparse ground returns"
    return None


def original_marks(views, r):
    return [m for m in r.get("marks", []) if views[m[0]]["original"]]


def visibility(i, vv):
    """Coarse wall support only. Railings and stairs need separate depth checks."""

    def small(v, ext):
        path = OUT / f"{i}-{v['id']}.{ext}"
        im = cv.imread(str(path), cv.IMREAD_UNCHANGED)
        return cv.resize(im, None, fx=0.25, fy=0.25, interpolation=cv.INTER_NEAREST)

    images = np.stack([small(v, "jpg") for v in vv])
    masks = np.stack([small(v, "png") for v in vv])
    _, choice, support = combine(images, masks)
    original = np.array([v["original"] for v in vv])
    hidden = ~(masks[original] == 1).any(axis=0)
    return {
        "extraWallFraction": round(float(np.mean(hidden & (support > 0))), 4),
        "suggestedPixelsByView": np.bincount(
            choice.ravel(), minlength=len(vv)
        ).tolist(),
    }


def geometry(c, face, cloud, views, r):
    from neighbourhood.block_grade import face_points, profile

    w = c["house"]["width"]
    if not r.get("marks"):
        return None, None, None, "Review only"
    sol = fit(w, views, r["marks"], r["count"])
    ground = (
        profile(face_points(cloud, face), sol["center"], sol["toe"], face["setback"])
        if sol
        else None
    )
    reason = hold_reason(sol, ground, face["setback"])
    if reason:
        return sol, ground, None, reason
    centers, l, rgt, opening, finish, iron = r["model"]
    start = sol["center"] / w
    l = min(l, start - opening / (2 * w) - 0.02)
    rgt = max(rgt, start + opening / (2 * w) + 0.02)
    if not 0 <= l < rgt <= 1:
        return sol, ground, None, "Flight outside frontage"
    plan = {
        "floors": [sol["top"]],
        "doors": [centers + [r.get("doorWidth", 0.94)]],
        "porch": {
            "entry": start,
            "bounds": [l, rgt],
            "depth": sol["depth"],
            "finish": finish,
            "iron": iron,
            "steps": sol["steps"],
            "opening": opening,
            "grade": sol["top"] - sol["riser"] * sol["steps"],
        },
    }
    return sol, ground, plan, None


def encode(im):
    import base64

    return (
        "data:image/jpeg;base64,"
        + base64.b64encode(cv.imencode(".jpg", im, [1, 91])[1]).decode()
    )


def pair(i, w, vv, spec):
    """Reproject a reviewed neighbour where the primary view is blocked."""
    j, boundary = spec
    main, other = vv[0], vv[j]
    dx, dy = other.get("shift", [0, 0])

    def crop(v):
        return cv.imread(str(OUT / f"{i}-{v['id']}.jpg"))

    a, b = crop(main), crop(other)
    yy, xx = np.indices(a.shape[:2], dtype="f")
    # The obstruction boundary is marked on the primary wall projection.
    cut = (
        np.interp(xx, np.linspace(0, W, len(boundary)), boundary) + (TOP - 2.45) * W / w
    )
    warp_x, warp_y = xx + dx, yy + dy
    warped = cv.remap(b, warp_x, warp_y, cv.INTER_LINEAR)
    valid = (warp_x >= 0) & (warp_x < W - 1) & (warp_y >= 0) & (warp_y < len(b) - 1)
    take = valid & (yy >= cut)
    out = np.where(take[:, :, None], warped, a)
    out[valid & (abs(yy - cut) < 1.3)] = [110, 215, 255]
    return out


def frames(i, c, vv, r, deck):
    from neighbourhood.block_grade import trace
    from neighbourhood.block_terrain import photo

    shots = []
    width = c["house"]["width"]
    for j in r["angles"]:
        v = vv[j]
        dx, dy = v.get("shift", [0, 0])
        points = trace(deck, v["pose"], width) if deck else []
        for line in points:
            for p in line:
                p[0] += dx
                p[1] += dy + (TOP - 2.45) * W / width
        im = cv.imread(str(OUT / f"{i}-{v['id']}.jpg"))
        shots.append(
            {
                "image": encode(im),
                "camera": v["id"],
                "outline": points,
                "width": W,
                "height": len(im),
                "label": "First view"
                if j == 0
                else "Other angle"
                if v["original"]
                else "New angle",
            }
        )
    if r.get("join"):
        im = pair(i, width, vv, r["join"])
        shots.insert(
            1,
            {
                **shots[0],
                "image": encode(im),
                "label": "Two views joined",
                "outline": [],
                "second": vv[r["join"][0]]["id"],
            },
        )
    audit = c["views"]["audit"]
    if audit:
        assert audit[0]["id"] not in {v["id"] for v in vv}
        check = photo(audit[0], c["house"], None, top=TOP)
        check["label"] = "Check view"
        if deck:
            check["outline"] = trace(deck, audit[0]["pose"], width)
            for line in check["outline"]:
                for p in line:
                    p[1] += (TOP - 2.45) * W / width
        shots.append(check)
    return shots


def run():
    import csv

    from neighbourhood.block_grade import ground_cloud, terrain
    from neighbourhood.block_inspection import add_platform, detailed
    from neighbourhood.block_terrain import gallery, shells
    from neighbourhood.block_visual import OUT as visual
    from neighbourhood.block_visual import rails

    extract()
    idx = read(OUT / "views.json")
    data = read(Path(__file__).with_suffix(".json"))
    faces = {f["address"]: f for f in read(ROOT / "runs/blocks-dense/targets.json")}
    batch = targets()
    cloud = ground_cloud([faces[n] for n in data])
    results = {}
    edits = {}
    jobs = []
    for i, c in batch.items():
        h = c["house"]
        name = h["name"]
        vv = idx[str(i)]
        r = data[name]
        if c["views"]["audit"][0]["id"] != r["audit"]:
            raise ValueError("Check camera changed at " + name)
        if any(vv[int(j)]["id"] != key for j, key in r["cameras"].items()):
            raise ValueError("Changed camera order at " + name)
        vv = register(i, vv, r)
        sol, ground, plan, reason = geometry(c, faces[name], cloud, vv, r)
        baseline = {**r, "marks": original_marks(vv, r)}
        _, _, _, prior_reason = geometry(c, faces[name], cloud, vv, baseline)
        if plan:
            edits[name] = {
                "entranceBand": r.get("band"),
                "centers": plan["doors"][0][:-1],
                "width": plan["doors"][0][-1],
                "top": sol["top"],
            }
        jobs.append((i, c, vv, r, plan))
        results[name] = {
            "check": r.get("outcome"),
            "originalDecision": prior_reason or "Preview",
            "visibility": visibility(i, vv),
            "decision": reason or "Preview",
            "fit": sol,
            "ground": ground,
            "cameras": vv,
            "note": (r["note"] + " " + r.get("check", "")).strip(),
            "joined": bool(r.get("join")),
        }
    models = shells(edits)
    houses = []
    for i, c, vv, r, plan in jobs:
        h = c["house"]
        name = h["name"]
        w = h["width"]
        old = h["current"]
        if i < 10:
            saved = read(visual / f"inspection/layout{i}.json")
            old = dict(detailed(saved["model"]), brick=saved["color"])
        deck = None
        m = old
        result = results[name]
        if plan:
            m = models[name]
            for panel in m["panels"]:
                if (
                    panel.get("porch") is False
                    and panel["kind"] == "door"
                    and r.get("doorColor")
                    and abs(panel["y"] - panel["h"] / 2 - result["fit"]["top"]) < 0.001
                ):
                    panel["finish"] = r["doorColor"]
            add_platform(m, w, plan)
            terrain(m, w, result["ground"])
            deck = m["porch"]
        label = (
            f"{deck['steps']} estimated rises · {r['outcome']}"
            if deck
            else result["decision"]
        )
        houses.append(
            {
                "name": name,
                "width": w,
                "height": h["height"],
                "color": h["color"],
                "access": label,
                "occlusion": True,
                "changed": bool(plan),
                "grade": True,
                "inspection": result["note"],
                "models": [old, {}, m],
                "photos": frames(i, c, vv, r, deck),
            }
        )
    houses.sort(
        key=lambda h: (
            not h["changed"],
            "Aligned" not in h["access"],
            not h["photos"][1].get("second"),
            h["name"],
        )
    )
    out = Path.home() / "Downloads"
    gallery(houses, out / "Montreal3D-Occlusion.html")
    rails.save(OUT / "review.json", results)
    with (out / "Montreal3D-Occlusion.csv").open(
        "w", encoding="utf-8-sig", newline=""
    ) as f:
        writer = csv.writer(f)
        writer.writerow(
            [
                "Address",
                "Decision",
                "Original angles refit",
                "Held-out check",
                "Views screened",
                "Extra views",
                "Additional building mask coverage (percentage points)",
                "Joined photo",
                "Estimated rises in preview",
                "Review",
            ]
        )
        for name, v in sorted(results.items()):
            writer.writerow(
                [
                    name,
                    v["decision"],
                    v["originalDecision"],
                    v["check"],
                    len(v["cameras"]),
                    sum(not j["original"] for j in v["cameras"]),
                    round(v["visibility"]["extraWallFraction"] * 100, 2),
                    v["joined"],
                    v["fit"]["steps"] if name in edits else None,
                    v["note"],
                ]
            )
    print(len(edits), "previews", len(houses), "comparisons")


if __name__ == "__main__":
    import os

    os.umask(0o077)
    run()
