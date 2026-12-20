"""Compare fitted façade rectangles against the checked depth-only study."""

import csv
import json
from collections import Counter
from copy import deepcopy
from pathlib import Path

import numpy as np

from neighbourhood import block_plane_report as report
from neighbourhood import block_planes as planes
from neighbourhood.block_shape import Scene, bounds, panel

cal = planes.cal
OUT = planes.OUT / "shape"
PILOT = "7469–7471 avenue De Chateaubriand"


def assess(scene, check, prior, box, deck, stable):
    before = scene.score(prior, deck)
    after = scene.score(box, deck)
    gains = [
        b - a
        for a, b in zip(before, after, strict=True)
        if a is not None and b is not None
    ]
    wins = sum(g > 0.04 for g in gains)
    old = check.score(prior, deck)[0] if check else None
    new = check.score(box, deck)[0] if check else None
    delta = None if old is None or new is None else round(new - old, 4)
    status, reason = "keep", "weak fit"
    if wins >= 3 and wins >= len(gains) * 0.55 and np.median(gains) > 0.062:
        if delta is not None and delta < -0.04:
            reason = "worse check"
        elif not stable:
            status, reason = "trial", "view sensitivity"
        elif delta is not None and delta > 0.06 and new > 0.25:
            status, reason = "checked", "edge agreement"
        else:
            status, reason = "trial", "no confirming angle"
    return {
        "status": status,
        "reason": reason,
        "wins": wins,
        "views": len(gains),
        "before": old,
        "after": new,
        "gain": delta,
    }


def resize_frame(model, old, new):
    for b in model["boxes"]:
        u, y, z, w, h, d = b[:6]
        if (
            abs(u - old["u"]) > old["w"] / 2 + 0.001
            or abs(y - old["y"]) > old["h"] / 2 + 0.105
        ):
            continue
        if (
            z not in (0.149, 0.15, 0.154, 0.155, 0.163, 0.171, 0.172, 0.212)
            or d > 0.235
        ):
            continue
        sx = new["w"] / old["w"]
        sy = new["h"] / old["h"]
        b[0] = new["u"] + (u - old["u"]) * sx
        b[1] = new["y"] + (y - old["y"]) * sy
        if abs(y - old["y"]) > old["h"] / 2 + 0.001:
            b[1] = (
                y
                + (new["y"] - old["y"])
                + np.sign(y - old["y"]) * (new["h"] - old["h"]) / 2
            )
        if w > 0.16:
            b[3] = w + new["w"] - old["w"] if w >= old["w"] else w * sx
        if h > 0.22:
            b[4] = h * sy


def rebuild(original, rows, w, h):
    m = deepcopy(original)
    cuts = []
    for row in sorted(rows, key=lambda r: r["kind"] == "balcony"):
        if "box" not in row:
            cuts.append(row)
            continue
        i = row["ids"][0]
        p = m["panels"][i]
        new = panel(p, w, row["box"])
        if p["kind"] == "balcony":
            resize_deck(m, p, new, row["depth"])
        else:
            if "run" in row:
                start, end = row["run"]
                for b in m["boxes"][start:end]:
                    b[0] += new["u"] - p["u"]
            resize_frame(m, p, new)
            cuts.append(row)
        m["panels"][i] = new
    return report.remodel(m, cuts, w, h)


def resize_deck(m, p, new, depth):
    import subprocess

    slab = planes.slab(m, p)
    start = m["boxes"].index(slab)
    end = start + 1
    for b in m["boxes"][end:]:
        if (
            abs(b[0] - p["u"]) > p["w"] / 2 + 0.001
            or not slab[1] - 0.06 <= b[1] <= slab[1] + 1.25
            or b[2] < 0.09
        ):
            break
        if b[4] == 0.165 or b[2] == 0.15:
            break
        end += 1
    new["depth"] = depth
    script = """
    import {furnish} from "./street/app/villeray/elevation.ts";
    import {readFileSync} from "node:fs";
    const [deck,color]=JSON.parse(readFileSync(0,"utf8")),boxes=[];
    furnish((...args)=>boxes.push(args),[deck],deck.w,deck.y+5,deck.depth+1,2,()=>0,null,color);
    process.stdout.write(JSON.stringify(boxes.slice(2)));
    """
    boxes = json.loads(
        subprocess.check_output(
            ["node", "--input-type=module", "-e", script],
            cwd=cal.ROOT,
            input=json.dumps([new, m["boxes"][start + 1][6]]),
            text=True,
        )
    )
    boxes[0][6] = slab[6]
    m["boxes"][start:end] = boxes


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


def reference(model, depths, width):
    base = deepcopy(model)
    for p in base["panels"]:
        if p["kind"] == "balcony" and (slab := planes.slab(base, p)):
            p["h"] = float(np.clip(p["h"], 0.85, 1.15))
            p["y"] = slab[1] + 0.083 + p["h"] / 2
    approved = [r for r in depths if r["status"] == "checked"]
    return base, approved


def repeatability(guess, alternatives, deck):
    tolerance = np.array(
        [0.46, 0.46, 0.17, 0.23, 0.19] if deck else [0.13, 0.13, 0.14, 0.14, 0.13]
    )
    matching = [
        a is not None and np.all(abs(a - guess) <= tolerance) for a in alternatives
    ]
    return any(matching), all(matching)


def review(row, camera, veto):
    if veto and veto["camera"] != camera:
        raise ValueError("Review camera changed")
    reason = veto.get("panels", {}).get(str(row["ids"][0]))
    return dict(row, status="keep", reason=reason) if reason else row


def sync_pairs(rows):
    for r in rows:
        if "other" not in r:
            continue
        sibling = rows[r["other"]]
        if r["status"] == sibling["status"]:
            continue
        status = "keep" if "keep" in (r["status"], sibling["status"]) else "trial"
        for part in (r, sibling):
            if part["status"] != status:
                part.update(status=status, reason="paired door constraint")


def search(job, model, depths, reg):
    _, c, face, *_ = job
    w, h = c["house"]["width"], face["h"]
    train, check = planes.views_for(job, reg)
    scene = Scene(train, w, h)
    verify = Scene([check], w, h) if check else None
    subsets = []
    for k in [0, 1]:
        sub = Scene([], w, h)
        sub.views = scene.views[k::2]
        subsets.append(sub)
    base, approved = reference(model, depths, w)
    prior = report.remodel(base, approved, w, h)
    panels = prior["panels"]
    pairs = {}
    for ids in planes.groups(panels):
        if len(ids) != 2:
            continue
        parts = [panels[j] for j in ids]
        guesses = [
            view.pair(parts, parts[0].get("plane", 0.13)) for view in [scene, *subsets]
        ]
        for k, idx in enumerate(ids):
            pairs[idx] = (
                ids[1 - k],
                [g[k] if g is not None else None for g in guesses],
            )
    results = []
    for i, p in enumerate(panels):
        deck = p["kind"] == "balcony"
        slab = planes.slab(prior, p) if deck else None
        z = slab[5] if slab else p.get("plane", 0.13)
        old = bounds(p, w, z)
        row = {
            "ids": [i],
            "kind": p["kind"],
            "prior": z,
            "original": old.tolist(),
            "status": "keep",
            "reason": "no stable outline",
        }
        results.append(row)
        if deck and (
            not slab
            or prior.get("flight")
            or p.get("accessSide")
            or any(
                q["kind"] == "door"
                and abs(q["y"] - q["h"] / 2 - old[2]) < 0.35
                and abs(q["u"] - p["u"]) < p["w"] / 2
                for q in panels
            )
        ):
            row["reason"] = "connected deck"
            continue
        if i in pairs:
            row["other"], solutions = pairs[i]
            guess = solutions[0]
        else:
            guess = scene.fit(p, z)
        if guess is None:
            continue
        if deck:
            if guess[4] > face["setback"] - 0.08:
                continue
            guess[3] = guess[2] + np.clip(guess[3] - guess[2], 0.85, 1.15)
        elif p["kind"] == "door":
            guess[2] = old[2]
            if abs(guess[3] - old[3]) > 0.32:
                continue
            if old[2] < 2.12:
                run = approach(model, p)
                if run:
                    row["run"] = run
                elif abs(sum(guess[:2] - old[:2])) > 0.16:
                    row["reason"] = "fixed approach"
                    continue
        if not deck and guess[4] < 0.035 and guess[4] >= 0:
            guess[4] = -0.02
        if max(abs(guess[:4] - old[:4])) < 0.055:
            continue
        row.update(box=guess.tolist(), depth=float(guess[4]))
        if np.ptp(guess[:2]) < 0.43 or (
            not deck and min(old[1] - old[0], old[3] - old[2]) < 0.48
        ):
            row["reason"] = "fragment"
            continue
        alternatives = (
            pairs[i][1][1:] if i in pairs else [sub.fit(p, z) for sub in subsets]
        )
        repeated, stable = repeatability(guess, alternatives, deck)
        row.update(assess(scene, verify, old, guess, deck, stable))
        if row["status"] == "trial" and not repeated:
            row.update(status="keep", reason="no repeat in camera subsets")
        row["split"] = [a.tolist() if a is not None else None for a in alternatives]
    sync_pairs(results)
    guard(results, prior, w)
    sync_pairs(results)
    return results


def guard(rows, model, w):
    panels = deepcopy(model["panels"])
    for r in sorted(
        rows, key=lambda row: (row["status"] != "checked", -(row.get("gain") or 0))
    ):
        if r["status"] == "keep":
            continue
        i = r["ids"][0]
        p = panels[i]
        new = panel(p, w, r["box"])
        panels[i] = new
        deck = p["kind"] == "balcony"
        if deck:
            conflict = any(
                j != i
                and q["kind"] == "balcony"
                and abs(q["y"] - new["y"]) < (q["h"] + new["h"]) / 2
                and abs(q["u"] - new["u"]) < (q["w"] + new["w"]) / 2
                for j, q in enumerate(panels)
            )
        else:
            conflict = report.conflicts(panels, [i])
        if "run" in r:
            span = model["boxes"][r["run"][0]][3]
            if abs(new["u"]) + span / 2 > w / 2 or new["w"] > span - 0.08:
                conflict = True
            for j, q in enumerate(panels):
                if (
                    j != i
                    and q["kind"] == "door"
                    and q["y"] - q["h"] / 2 < 2.12
                    and abs(q["u"] - new["u"]) < (span + max(q["w"] + 0.32, 1.18)) / 2
                ):
                    conflict = True
        if conflict:
            panels[i] = p
            r.update(status="keep", reason="geometry conflict")


def versions(m, depths, rows, w, h):
    base, approved = reference(m, depths, w)
    models = [report.remodel(base, approved, w, h)]
    for status in ["checked", "trial"]:
        changes = [r for r in rows if r["status"] == "checked" or r["status"] == status]
        ids = {r["ids"][0] for r in changes}
        unchanged = [r for r in approved if not ids.intersection(r["ids"])]
        models.append(
            rebuild(base, unchanged + changes, w, h)
            if any(r["status"] == status for r in changes)
            else {}
        )
    return models


def dims(box):
    l, r, b, t, z = box
    return [round(x, 3) for x in (r - l, t - b, (l + r) / 2, (b + t) / 2, z)]


def comparison(job, m, depths, rows, reg):
    _, c, face, *_ = job
    w, h = c["house"]["width"], face["h"]
    active = [r for r in rows if r["status"] != "keep"]
    if not active:
        return
    models = versions(m, depths, rows, w, h)
    train, check = planes.views_for(job, reg)
    views = [(train[0], "Reference")]
    if check:
        views.append((check, "Check view"))
    for side in [-1, 1]:
        matches = [v for v in train[1:] if (v[0]["pose"][0] - w / 2) * side > 0]
        if matches:
            views.append(
                (
                    min(matches, key=lambda v: abs(v[0]["pose"][0] - w / 2)),
                    "Other angle",
                )
            )
    photos = [report.shot(cam, active, models, w, h, title) for cam, title in views]
    deck = next((r for r in active if r["kind"] == "balcony"), None)
    notes = []
    for stage in ("keep", "checked", "trial"):
        subset = [r for r in active if stage == "trial" or r["status"] == stage]
        parts = Counter(r["kind"] for r in subset)
        if deck and (not subset or deck in subset):
            l, r, b, t, z = deck["box"] if deck in subset else deck["original"]
            notes.append(
                f"Balcony {r - l:.2f} m wide · {t - b:.2f} m rail · {z:.2f} m deep"
            )
        else:
            notes.append(
                " · ".join(
                    f"{n} {kind}" + ("s" if n != 1 else "") for kind, n in parts.items()
                )
                or "Original dimensions with checked depths"
            )
    name = face["address"]
    return {
        "name": name,
        "width": w,
        "height": h,
        "color": c["house"]["color"],
        "grade": True,
        "access": "Façade fit",
        "inspection": notes[-1],
        "models": models,
        "photos": photos,
        "planes": {
            "shape": True,
            "pilot": name == PILOT,
            "checked": bool(models[1]),
            "trial": bool(models[2]),
            "notes": notes,
            "focus": [0, h * 0.52, w * 0.94, h * 0.92],
        },
    }


def run(pilot=False, reuse=False):
    OUT.mkdir(exist_ok=True)
    path = OUT / ("pilot.json" if pilot else "street.json")
    name = "Montreal3D-Shape" + ("-Pilot" if pilot else "")
    dest = Path.home() / "Downloads"
    reg = cal.read(cal.CACHE / "street.json")
    depths = cal.read(planes.OUT / "Montreal3D-Planes.json")
    models = planes.models()
    jobs = {
        j[2]["address"]: j
        for j in cal.inputs()
        if not pilot or j[2]["address"] == PILOT
    }
    if reuse:
        scores = cal.read(path)
    else:
        scores = {}
        for address, job in jobs.items():
            rows = search(job, models[address], depths[address], reg[address])
            scores[address] = rows
            print(address[:4], Counter(r["status"] for r in rows), flush=True)
        path.write_text(json.dumps(scores, indent=2))
    exclusions = cal.read(Path(__file__).with_name("block_shape_review.json"))
    scores = {
        n: [review(r, reg[n]["audit"], exclusions.get(n, {})) for r in rows]
        for n, rows in scores.items()
    }
    for rows in scores.values():
        sync_pairs(rows)
    (OUT / (name + ".json")).write_text(json.dumps(scores, indent=2))
    houses = []
    for address, job in jobs.items():
        item = comparison(
            job, models[address], depths[address], scores[address], reg[address]
        )
        if item:
            houses.append(item)
    houses.sort(
        key=lambda a: (not a["planes"]["pilot"], not a["planes"]["checked"], a["name"])
    )
    report.gallery(houses, dest / (name + ".html"))
    keys = ["width", "height", "centre from left", "centre above base", "depth"]
    with (dest / (name + ".csv")).open("w", encoding="utf-8-sig", newline="") as fp:
        writer = csv.writer(fp)
        writer.writerow(
            [
                "Address",
                "Panel",
                "Part",
                "Decision",
                "Reason",
                *[s + " " + k + " m" for s in ("Prior", "Fit") for k in keys],
                "Views stronger",
                "Views compared",
                "Check before",
                "Check after",
                "Change",
            ]
        )
        for address, rows in scores.items():
            if not rows:
                writer.writerow(
                    [address, None, None, "keep", "No separate panel geometry"]
                )
            for r in rows:
                writer.writerow(
                    [
                        address,
                        r["ids"][0],
                        r["kind"],
                        r["status"],
                        r["reason"],
                        *dims(r["original"]),
                        *(dims(r["box"]) if "box" in r else [None] * 5),
                        *[
                            r.get(k)
                            for k in ["wins", "views", "before", "after", "gain"]
                        ],
                    ]
                )
    print(
        len(scores),
        "addresses",
        len(houses),
        "comparisons",
        sum(h["planes"]["checked"] for h in houses),
        "checked",
    )
    print(Counter((r["status"], r["kind"]) for rows in scores.values() for r in rows))


if __name__ == "__main__":
    import argparse
    import os

    os.umask(0o077)
    args = argparse.ArgumentParser()
    args.add_argument("--pilot", action="store_true")
    args.add_argument("--reuse", action="store_true")
    run(**vars(args.parse_args()))
