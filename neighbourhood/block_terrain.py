"""Render private terrain trials and persist the survey behind each decision."""

import argparse
import base64
import json
import os
import subprocess
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood.block_grade import (
    TOP,
    WORK,
    cases,
    entrance,
    extended,
    face_points,
    ground_cloud,
    measure,
    profile,
    step_fit,
    terrain,
    trace,
)
from neighbourhood.block_inspection import add_platform, detailed, plans
from neighbourhood.block_visual import OUT, ROOT, STREET, rails, read


def photo(v, h, deck, top=TOP):
    im = extended(v, h["width"], top=top)
    cut = im[: round((top + 1.41) * 660 / h["width"])]
    image = cv.imencode(".jpg", cut, [1, 91])[1]
    return {
        "camera": v["id"],
        "outline": trace(deck, v["pose"], h["width"]) if deck else [],
        "width": cut.shape[1],
        "height": cut.shape[0],
        "image": "data:image/jpeg;base64," + base64.b64encode(image).decode(),
    }


def gallery(houses, dest):
    script = 'import {bundle} from "./street/entrance-study.mjs"; import {readFileSync} from "node:fs"; process.stdout.write(bundle(JSON.parse(readFileSync(0,"utf8"))))'
    with dest.open("w") as stream:
        dest.chmod(0o600)
        subprocess.run(
            ["node", "--input-type=module", "-e", script],
            cwd=ROOT,
            input=json.dumps(houses),
            text=True,
            stdout=stream,
            check=True,
        )


def trial(c, i, points, face, marks):
    h = c["house"]
    name = h["name"]
    plan = plans[name]
    spec = plan["porch"]
    prior = read(OUT / f"inspection/layout{i}.json")
    width = h["width"]
    views = c["views"]["dense"] + c["views"]["check"]
    center = width * spec["entry"]
    candidate = step_fit(
        [extended(v, width) for v in views],
        [v["pose"] for v in views],
        width,
        center,
        spec["opening"],
        spec["depth"],
    )
    fit = measure(c, plan, marks)
    old = plan["floors"][0]
    before = round(old / 0.175)
    if not fit:
        fit = {"steps": before, "top": old, "riser": old / before}
    toe = spec["depth"] + 0.278 * (fit["steps"] - 1)
    terrain = profile(points, center, toe, face["setback"])
    if terrain is None:
        raise ValueError("Missing LiDAR support for " + name)
    new = entrance(h, plan, fit, terrain)
    history = {
        "name": name,
        "previous": before,
        "reviewed": marks[0],
        "fit": fit,
        "automatic": candidate,
        "profile": terrain,
    }
    models = [dict(detailed(m), brick=prior["color"]) for m in [prior["model"], new]]
    diff = f"{before} → {fit['steps']} rises" if marks[0] else "Step count unresolved"
    note = f"{diff} · Path {terrain['slope'] * 100:+.0f} cm from sidewalk · {marks[-1]}"
    if marks[0]:
        views = [views[marks[1]], views[marks[4]]]
    return history, house_row(h, views, models, note, measured=bool(marks[0]))


def house_row(h, views, models, note, measured=True, top=TOP):
    return {
        "name": h["name"],
        "width": h["width"],
        "height": h["height"],
        "color": h["color"],
        "inspection": note,
        "grade": True,
        "photos": [
            photo(v, h, models[1]["porch"] if measured else None, top) for v in views
        ],
        "models": [models[0], {}, models[1]],
    }


def decision(fit, ground):
    if not fit:
        return "review"
    if ground is None:
        return "ground"
    if fit["error"] > 10 or (
        fit["before"] is not None and fit["error"] >= fit["before"]
    ):
        return "disagreement"
    return "fit"


def proposal(c, face, points, review):
    h = c["house"]
    name, width = h["name"], h["width"]
    views = c["views"]["dense"] + c["views"]["check"]
    doors = [
        p
        for p in h["current"]["panels"]
        if p["kind"] == "door" and p["y"] - p["h"] / 2 < 2.12
    ]
    spec = review.get("porch", {})
    center = (
        spec["entry"] * width
        if spec
        else width / 2 - (min(doors, key=lambda p: abs(p["u"]))["u"] if doors else 0)
    )
    near = min(doors, key=lambda p: abs(width / 2 - p["u"] - center), default=None)
    old = near["y"] - near["h"] / 2 if near else None
    count = max(1, int(old / 0.175 + 0.5)) if old is not None else None
    depth = spec.get("depth", 0.93)
    automatic = None
    if not h["shop"] and (doors or spec) and face["setback"] > 1.2:
        automatic = step_fit(
            [extended(v, width) for v in views],
            [v["pose"] for v in views],
            width,
            center,
            spec.get("opening", 1.4),
            depth,
        )
    plan = {"porch": dict(spec), "floors": [old]}
    marks = review.get("marks")
    fit = measure(c, plan, marks, face["setback"]) if marks else None
    n = fit["steps"] if fit else (automatic or {}).get("steps", count or 2)
    toe = depth + 0.278 * (n - 1)
    support = (
        profile(points, center, toe, face["setback"])
        if toe <= face["setback"]
        else None
    )
    status = decision(fit, support)
    note = marks[-1] if marks else review.get("note", "Needs direct review")
    result = {
        "name": name,
        "previous": count,
        "reviewed": fit and n,
        "fit": fit,
        "automatic": automatic,
        "profile": support,
        "status": status,
        "note": note,
    }
    if status != "fit":
        return result, None
    plan["floors"] = [fit["top"]]
    plan["doors"] = [review["centers"] + [0.94]]
    plan["porch"].update(steps=n, grade=fit["top"] - n * fit["riser"])
    return result, (h, [views[marks[1]], views[marks[4]]], plan)


def shells(edits):
    script = """import {study} from "./street/entrance-study.mjs";
import {readFileSync} from "node:fs";
const edits=JSON.parse(readFileSync(0,"utf8"));
console.log(JSON.stringify(Object.fromEntries(study(true,true,false,true,edits).filter(h=>edits[h.name]).map(h=>[h.name,h.models[2]]))))"""
    models = json.loads(
        subprocess.check_output(
            ["node", "--input-type=module", "-e", script],
            cwd=ROOT,
            input=json.dumps(edits),
            text=True,
        )
    )
    return models


def surveyed(items, faces, cloud, history, houses):
    import csv

    reviews = read(Path(__file__).with_name("block_path_review.json"))
    jobs = {}
    records = {}
    gallery_rows = {}
    for r, h in zip(history, houses, strict=True):
        if not r["name"].endswith(STREET):
            continue
        records[r["name"]] = dict(
            r, status="fit" if r["reviewed"] else "review", note=h["inspection"]
        )
        if r["reviewed"]:
            gallery_rows[r["name"]] = h
    for c in items:
        name = c["house"]["name"]
        face = faces[name]
        r, job = proposal(c, face, face_points(cloud, face), reviews.get(name, {}))
        records[name] = r
        if job:
            jobs[name] = job
    edits = {
        name: {
            "centers": plan["doors"][0][:-1],
            "width": plan["doors"][0][-1],
            "top": plan["floors"][0],
        }
        for name, (_, _, plan) in jobs.items()
    }
    models = shells(edits)
    for name, (h, views, plan) in jobs.items():
        m = models[name]
        r = records[name]
        add_platform(m, h["width"], plan)
        terrain(m, h["width"], r["profile"])
        change = f"{r['previous']} → " if r["previous"] else "Missing → "
        note = f"{change}{r['reviewed']} rises · Path {r['profile']['slope'] * 100:+.0f} cm from sidewalk · {r['note']}"
        gallery_rows[name] = house_row(h, views, [h["current"], m], note)
    output = Path.home() / "Downloads"
    rails.save(WORK / "street.json", records)
    with (output / "Montreal3D-Terrain-Review.csv").open(
        "w", encoding="utf-8-sig", newline=""
    ) as file:
        writer = csv.writer(file)
        writer.writerow(
            [
                "Address",
                "Status",
                "Prior rises",
                "Edge proposal",
                "Reviewed rises",
                "Path minus sidewalk (m, approximate)",
                "Before error (px)",
                "Trial error (px)",
                "Review",
            ]
        )
        for name, r in sorted(records.items()):
            fit = r.get("fit") or {}
            writer.writerow(
                [
                    name,
                    r["status"],
                    r["previous"],
                    (r["automatic"] or {}).get("steps"),
                    r["reviewed"],
                    (r["profile"] or {}).get("slope") if r["reviewed"] else None,
                    fit.get("before"),
                    fit.get("error"),
                    r["note"],
                ]
            )
    print("Street", len(records), "fit", len(gallery_rows), "additional", len(jobs))
    gallery(
        [gallery_rows[k] for k in sorted(gallery_rows)],
        output / "Montreal3D-Terrain-Street.html",
    )
    return gallery_rows


def run(street):
    WORK.mkdir(exist_ok=True)
    items = cases()
    faces = {
        r["address"]: r
        for r in read(ROOT / "runs/blocks-dense/targets.json")
        if r["address"] in {c["house"]["name"] for c in items}
    }
    cloud = ground_cloud(faces.values())
    annotations = read(Path(__file__).with_name("block_rises.json"))
    houses = []
    history = []
    for i, c in enumerate(items[:10]):
        name = c["house"]["name"]
        face = faces[name]
        r, h = trial(c, i, face_points(cloud, face), face, annotations[name])
        houses.append(h)
        history.append(r)
    print("Pilot", [(r["previous"], r["reviewed"]) for r in history])
    print(
        "Check error",
        [
            np.median([r["fit"][k] for r in history if r["reviewed"]])
            for k in ("before", "error")
        ],
    )
    rails.save(WORK / "pilot.json", history)
    gallery(houses, Path.home() / "Downloads/Montreal3D-Terrain.html")

    if street:
        return surveyed(items[10:], faces, cloud, history, houses)


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument("--street", action="store_true")
    run(parser.parse_args().street)
