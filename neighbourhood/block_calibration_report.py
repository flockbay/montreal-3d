"""Private calibration comparisons and the street decision register."""

import csv
import json
import os
from copy import deepcopy
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import block_calibration as cal
from neighbourhood.block_grade import (
    WORK,
    extended,
    face_points,
    ground_cloud,
    profile,
    terrain,
)
from neighbourhood.block_inspection import add_platform, build, detailed, plans
from neighbourhood.block_occlusion import OUT, TOP, W, encode, read
from neighbourhood.block_terrain import gallery, shells

OUTPUT = Path.home() / "Downloads"


def decision(candidate, ground, change, blocked=False):
    if not candidate:
        return "No supported change"
    if not 0.14 <= candidate["riser"] <= 0.22:
        return "Rise outside range"
    if ground is None:
        return "Missing terrain"
    if change is None:
        return "No check"
    if blocked:
        return "Obstructed"
    if change < 0.01:
        return "Keep baseline"
    return "Candidate"


def sources():
    records = read(Path(__file__).with_name("block_occlusion.json"))
    old = read(OUT / "review.json")
    prior = read(WORK / "street.json")
    paths = read(Path(__file__).with_name("block_path_review.json"))
    specs = {}
    for name, r in old.items():
        if r["decision"] != "Preview":
            continue
        source = records[name]
        centers, left, right, opening, finish, iron = source["model"]
        spec = {
            "doors": [centers + [source.get("doorWidth", 0.94)]],
            "porch": {
                "bounds": [left, right],
                "opening": opening,
                "finish": finish,
                "iron": iron,
            },
        }
        fit = r["fit"]
        specs[name] = (spec, fit, fit["center"], fit["depth"], source)
    for name, r in prior.items():
        if r["status"] != "fit":
            continue
        spec = plans.get(name) or paths[name]
        if name not in plans:
            spec = {**spec, "doors": [spec["centers"] + [0.94]]}
        specs[name] = (spec, r["fit"], None, spec["porch"]["depth"], {})
    return specs


def initial(spec, fit, x, z, width):
    return {
        "entry": x if x is not None else spec["porch"]["entry"] * width,
        "opening": spec["porch"]["opening"],
        "height": fit["top"],
        "riser": fit["riser"],
        "depth": z,
        "toe": round(z + (fit["steps"] - 1) * 0.278, 4),
        "steps": fit["steps"],
    }


def render(name, width, spec, source, deck, ground):
    plan = deepcopy(spec)
    plan.setdefault("floors", [0])[0] = deck["height"]
    p = plan["porch"]
    mid = deck["entry"] / width
    padding = 0.02 if source else 0
    half = deck["opening"] / (2 * width) + padding
    p.update(
        entry=mid,
        steps=deck["steps"],
        depth=deck["depth"],
        tread=(deck["toe"] - deck["depth"]) / (deck["steps"] - 1),
        grade=deck["height"] - deck["steps"] * deck["riser"],
        bounds=[
            max(0, min(p["bounds"][0], mid - half)),
            min(1, max(p["bounds"][1], mid + half)),
        ],
    )
    if name in plans:
        model = detailed(build(width, plan))
        model["brick"] = "#" + plan["palette"][0].lstrip("#")
    else:
        door = plan["doors"][0]
        edit = {
            "centers": door[:-1],
            "width": door[-1],
            "top": deck["height"],
            "entranceBand": source.get("band"),
        }
        model = shells({name: edit})[name]
        for panel in model["panels"]:
            if (
                panel["kind"] == "door"
                and source.get("doorColor")
                and abs(panel["y"] - panel["h"] / 2 - deck["height"]) < 0.001
            ):
                panel["finish"] = source["doorColor"]
        add_platform(model, width, plan)
    terrain(model, width, ground)
    return model


def flight_image(i, v, face, files, width):
    if (OUT / f"{i}-{v['id']}.jpg").exists():
        return cv.imread(str(OUT / f"{i}-{v['id']}.jpg"))
    if "file" in v:
        return extended(v, width, top=TOP)
    src = files[v["id"]]
    meta = read(src)
    pose, heading = cal.projection.camera(meta)
    a, b = np.array(face["a"]), np.array(face["b"])
    xy = b + (a - b) * (np.arange(W) + 0.5)[:, None] / W
    z = TOP - (np.arange(round(5.8 * W / width)) + 0.5) * width / W
    u, t = cal.projection.project(xy, z[:, None], pose, heading)
    uv = cal.projection.source_uv(
        np.broadcast_to(u, t.shape).astype("f"),
        t.astype("f"),
        cal.projection.camera_rotation(meta),
    )
    return cal.projection.sample(cv.imread(str(src.with_suffix(".jpg"))), *uv)


def audit_strength(deck, view, im, w):
    bank = [(view, cal.evidence(cv.cvtColor(im, cv.COLOR_BGR2GRAY)))]
    return float(
        cal.score(
            bank,
            deck,
            w,
            np.array([deck["entry"]]),
            np.array([deck["depth"]]),
            np.array([(deck["toe"] - deck["depth"]) / (deck["steps"] - 1)]),
        )[0, 0]
    )


def run(pilot=False, reuse=False):
    file = cal.CACHE / ("pilot.json" if pilot else "street.json")
    if not reuse:
        cal.register_street(pilot)
    registered = read(file)
    specs = sources()
    labels = read(Path(__file__).with_name("block_calibration.json"))
    jobs = [job for job in cal.inputs() if not pilot or job[2]["address"] in cal.PILOT]
    cloud = ground_cloud([j[2] for j in jobs])
    results = {}
    houses = []
    for i, c, face, views, audit, files in jobs:
        name = face["address"]
        reg = registered[name]
        if reg["ids"] != [v["id"] for v in views] or reg["audit"] != (
            audit and audit["id"]
        ):
            raise ValueError(name)
        shifts = reg["shifts"]
        result = results[name] = {
            "connected": len(shifts),
            "views": len(views),
            "check": reg["check"],
            "wall": reg["validation"],
            "decision": "No straight stair fit",
        }
        if name not in specs:
            continue
        spec, fit, x, z, source = specs[name]
        w = c["house"]["width"]
        old = initial(spec, fit, x, z, w)
        lips = {source["cameras"][str(m[0])]: m[1] for m in source.get("marks", [])}
        photos = []
        bank = []
        for j, v in enumerate(views):
            if str(j) not in shifts:
                continue
            im = flight_image(i, v, face, files, w)
            cam = {**v, "shift": shifts[str(j)], "lip": lips.get(v["id"])}
            photos.append((cam, im))
            bank.append((cam, cv.cvtColor(im, cv.COLOR_BGR2GRAY)))
        new = cal.refine(old, bank, w, face["setback"])
        points = face_points(cloud, face)

        def ground(deck, points=points, face=face):
            return profile(points, deck["entry"], deck["toe"], face["setback"])

        support = ground(new) if new else None
        change = None
        distances = None
        if reg["check"] is not None:
            check = {**audit, "shift": reg["check"]}
            im = extended(audit, w, top=TOP)
            photos.insert(0, (check, im))
            if new:
                change = round(
                    audit_strength(new, check, im, w)
                    - audit_strength(old, check, im, w),
                    4,
                )
                if name in labels:
                    if labels[name]["camera"] != check["id"]:
                        raise ValueError(name)
                    if "edges" in labels[name]:
                        distances = [
                            cal.error(cal.lines(d, cam, w), labels[name]["edges"])
                            for d, cam in [(old, audit), (old, check), (new, check)]
                        ]
        obstruction = labels.get(name, {}).get("obstruction")
        status = decision(new, support, change, blocked=bool(obstruction))
        result.update(
            previous=old,
            proposal=new,
            decision=status,
            edgeGain=change,
            errors=distances,
        )
        print(name[:4], status, change, distances, flush=True)
        if (
            not new
            or support is None
            or not reg["check"]
            or status == "Rise outside range"
        ):
            continue
        models = [
            render(name, w, spec, source, old, ground(old)),
            {},
            render(name, w, spec, source, new, support),
        ]
        shots = []
        for j, (cam, im) in enumerate(photos):
            overlays = [
                cal.lines(d, v, w).round(2).tolist()
                for d, v in [(old, dict(cam, shift=[0, 0])), (old, cam), (new, cam)]
            ]
            shots.append(
                {
                    "image": encode(im),
                    "camera": cam["id"],
                    "width": W,
                    "height": len(im),
                    "stages": overlays,
                    "label": "Check view" if j == 0 else "Fit view",
                }
            )
        note = f"Landing depth {old['depth']:.2f} → {new['depth']:.2f} m. Stair foot {old['toe']:.2f} → {new['toe']:.2f} m from wall."
        if distances:
            note += (
                " Mean tread error "
                + " → ".join(f"{v:.0f}" for v in distances)
                + " px."
            )
        elif obstruction:
            note += " " + obstruction
        elif status != "Candidate":
            note += " The check image gives too little support for this change."
        else:
            note += " The check image supports this estimate."
        houses.append(
            {
                "name": name,
                "width": w,
                "height": c["house"]["height"],
                "color": c["house"]["color"],
                "models": models,
                "photos": shots,
                "grade": True,
                "access": status,
                "calibration": True,
                "inspection": note,
            }
        )
    houses.sort(
        key=lambda h: (
            h["name"] not in cal.PILOT,
            h["access"] != "Candidate",
            h["name"],
        )
    )
    dest = "Montreal3D-Calibration" + ("-Pilot" if pilot else "")
    if houses:
        gallery(houses, OUTPUT / (dest + ".html"))
    (cal.CACHE / (dest + ".json")).write_text(json.dumps(results, indent=2))
    with (OUTPUT / (dest + ".csv")).open("w", encoding="utf-8-sig", newline="") as out:
        writer = csv.writer(out)
        writer.writerow(
            [
                "Address",
                "Fit cameras linked",
                "Fit cameras available",
                "Check offset X px",
                "Check offset Y px",
                "Wall residual before px",
                "Wall residual after px",
                "Stairs",
                "Landing before m",
                "Landing estimate m",
                "Foot before m",
                "Foot estimate m",
                "Check edge score change",
                "Tread error before px",
                "Camera only px",
                "Camera and depth px",
                "Successful omission fits",
                "Foot minimum m",
                "Foot maximum m",
            ]
        )
        for name, r in sorted(results.items()):
            wall = r["wall"] or {}
            before = r.get("previous") or {}
            after = r.get("proposal") or {}
            toes = [
                v["toe"] for v in after.get("omissions", []) if v["toe"] is not None
            ]
            writer.writerow(
                [
                    name,
                    r["connected"],
                    r["views"],
                    *(r["check"] or [None, None]),
                    wall.get("before"),
                    wall.get("after"),
                    r["decision"],
                    before.get("depth"),
                    after.get("depth"),
                    before.get("toe"),
                    after.get("toe"),
                    r.get("edgeGain"),
                    *(r.get("errors") or [None] * 3),
                    len(toes) if after else None,
                    min(toes, default=None),
                    max(toes, default=None),
                ]
            )
    print(len(results), "facades", len(houses), "comparisons")


if __name__ == "__main__":
    import argparse

    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument("--pilot", action="store_true")
    parser.add_argument("--reuse", action="store_true")
    run(**vars(parser.parse_args()))
