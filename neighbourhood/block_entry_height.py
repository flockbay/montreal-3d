"""Keep a photo-reviewed rise count separate from an uncertain stair position."""

from copy import deepcopy
from pathlib import Path

import numpy as np

from neighbourhood import block_grade as grade
from neighbourhood import block_planes as planes
from neighbourhood.block_inspection import add_platform
from neighbourhood.block_planes import approach


def rail(cameras, marks, width):
    """Intersect the handrail endpoints from 100 px/m crops with 3 m left margin."""
    rows, observations = [], []
    for key, coords in marks.items():
        view = cameras[key]
        x, y, d = view["pose"]
        dx, dy = np.array(view["shift"]) * width / 660
        for j in range(2):
            u = coords[2 * j] / 100 - 3 - dx
            v = 3.9 - coords[2 * j + 1] / 100 + dy
            for axis, origin, obs in [(0, x, u), (j + 1, y, v)]:
                row = np.zeros(5)
                row[axis] = 1
                row[3 + j] = (obs - origin) / d
                rows.append(row)
                observations.append(obs)
    solution, _, rank, _ = np.linalg.lstsq(rows, observations, rcond=None)
    if rank < 5 or np.max(abs(rows @ solution - observations)) > 0.12:
        raise ValueError("Rail marks do not agree")
    return solution


def strip(m, doors, level):
    # The upper flight is independent of the straight kit flights.
    kit = {**m, "flight": None}
    remove = set()
    for p in doors:
        run = approach(kit, p)
        if not run:
            raise ValueError("No isolated ground flight")
        remove.update(range(*run))
    for p in m["panels"]:
        if p["kind"] != "balcony" or p.get("accessSide"):
            continue
        slab = planes.slab(m, p)
        if not slab or abs(slab[1] + 0.083 - level) > 0.45:
            continue
        first = m["boxes"].index(slab)
        remove.add(first)
        for i, b in enumerate(m["boxes"][first + 1 :], first + 1):
            if (
                b[4] == 0.165
                or b[2] in [0.149, 0.15, 0.172]
                or abs(b[0] - p["u"]) > p["w"] / 2 + 0.001
                or not slab[1] - 0.06 <= b[1] <= slab[1] + 1.25
            ):
                break
            remove.add(i)
    m["boxes"] = [b for i, b in enumerate(m["boxes"]) if i not in remove]


def rebuild(model, spec, width, setback, points):
    if any(key in model for key in ("porch", "terrain", "garage")):
        return None
    m = deepcopy(model)
    doors = [
        p for p in m["panels"] if p["kind"] == "door" and p["y"] - p["h"] / 2 < 2.12
    ]
    levels = [p["y"] - p["h"] / 2 for p in doors]
    if not levels or np.ptp(levels) > 0.14:
        raise ValueError("Separate entry levels")
    if len(doors) > 1 and not spec.get("shared"):
        raise ValueError("Multiple doors require a reviewed shared landing")
    top = min(levels)
    strip(m, doors, top)
    n = spec["count"]
    tread = spec.get("tread", 0.278)
    depth = spec["depth"]
    toe = depth + tread * (n - 1)
    if toe > setback or n < 1:
        raise ValueError("Invalid approach")
    center = spec["entry"]
    rise = n * spec.get("riser", 0.175)
    base = top - rise
    survey = grade.profile(points, center, toe, setback) if points is not None else None
    surface = survey or {
        "toe": toe,
        "walk": max(setback + 0.68, toe + 0.85),
        "slope": 0.0,
        "support": [0, 0],
    }
    lo, hi = spec["bounds"]
    lo = max(
        0,
        min(
            lo * width,
            center - spec["opening"] / 2 - 0.03,
            *[width / 2 - p["u"] - p["w"] / 2 - 0.06 for p in doors],
        ),
    )
    hi = min(
        width,
        max(
            hi * width,
            center + spec["opening"] / 2 + 0.03,
            *[width / 2 - p["u"] + p["w"] / 2 + 0.06 for p in doors],
        ),
    )
    plan = {
        "floors": [top],
        "doors": [[*[0.5 - p["u"] / width for p in doors], min(p["w"] for p in doors)]],
        "porch": {
            **spec,
            "bounds": [lo / width, hi / width],
            "grade": base,
            "steps": n,
            "entry": center / width,
            "guards": n > 1,
        },
    }
    if n == 1:
        m["boxes"].append(
            [
                width / 2 - (lo + hi) / 2,
                (top + base) / 2,
                depth / 2,
                hi - lo,
                rise,
                depth,
                "#aba59b",
            ]
        )
        m["porch"] = {
            "left": lo,
            "right": hi,
            "entry": center,
            "depth": depth,
            "height": top,
            "toe": toe,
            "opening": spec["opening"],
            "grade": base,
            "steps": 1,
            "riser": rise,
        }
    else:
        add_platform(m, width, plan)
        if spec["finish"] == "concrete":
            m["boxes"].append(
                [
                    width / 2 - (lo + hi) / 2,
                    (top + base) / 2 - 0.073,
                    depth / 2,
                    hi - lo - 0.04,
                    rise - 0.144,
                    depth - 0.02,
                    "#a19a8b",
                ]
            )
    grade.terrain(m, width, surface)
    m["entryStudy"] = {
        "count": n,
        "survey": bool(survey),
        "flights": len(doors),
        "note": spec.get("note", ""),
    }
    return m


def specification(job):
    _, c, face, *_ = job
    name = face["address"]
    config = grade.read(Path(__file__).with_suffix(".json")).get(name.split("–")[0])
    if not config or not name.endswith("avenue De Chateaubriand"):
        return None
    w = c["house"]["width"]
    if "rail" in config:
        reg = grade.read(planes.cal.CACHE / "street.json")[name]
        train, check = planes.views_for(job, reg)
        cameras = {v["id"]: v for v, _ in train + ([check] if check else [])}
        entry, top, foot, depth, toe = rail(cameras, config["rail"], w)
        run = toe - depth
        intervals = round(run / 0.3)
        if (
            intervals < 1
            or not 0.23 <= run / intervals <= 0.36
            or not 0.1 <= (top - foot) / intervals <= 0.21
        ):
            raise ValueError("Sloping rail cannot determine tread intervals")
        config.update(
            entry=float(entry),
            depth=float(depth),
            count=intervals + 1,
            tread=float(run / intervals),
            riser=0.15,
        )
    elif "count" not in config:
        record = grade.read(Path(__file__).with_name("block_occlusion.json"))[name]
        centers, left, right, opening, finish, iron = record["model"]
        config.update(
            entry=w * centers[0],
            count=record["count"],
            bounds=[left, right],
            opening=opening,
            finish=finish,
            iron=iron,
            note=record["note"],
        )
    return config


def photos(job, angles):
    import cv2 as cv

    from neighbourhood.block_grade import projection
    from neighbourhood.block_occlusion import encode

    _, c, f, vs, _, files = job
    w = c["house"]["width"]
    items = []
    for index in angles:
        k = vs[index]["id"]
        src = files[k]
        meta = grade.read(src)
        pose, heading = projection.camera(meta)
        pano = cv.imread(str(src.with_suffix(".jpg")))
        x = np.arange(-1.4, w + 1.4, 0.01)
        xy = np.array(f["b"]) + np.subtract(f["a"], f["b"]) * x[:, None] / w
        z = np.arange(4.55, -1.2, -0.01)
        u, v = projection.project(xy, z[:, None], pose, heading)
        crop = projection.sample(
            pano,
            *projection.source_uv(
                np.broadcast_to(u, v.shape).astype("f"),
                v.astype("f"),
                projection.camera_rotation(meta),
            ),
        )
        del pano
        items.append(
            {
                "image": encode(crop),
                "camera": k,
                "outline": [],
                "label": "Entrance",
                "width": len(x),
                "height": len(z),
            }
        )
    return items


def apply(houses, jobs, dest):
    import csv

    from neighbourhood.block_terrain import gallery

    cloud = grade.ground_cloud([j[2] for j in jobs.values()])
    entries = []
    register = []
    for house in houses:
        name = house["name"]
        job = jobs[name]
        spec = specification(job)
        original = house["models"][2] or house["models"][1]
        if not spec:
            if not original.get("porch") and any(
                b[4] == 0.122 for b in original["boxes"]
            ):
                house["entryLabel"] = "Generic steps"
                register.append([name, "Unverified kit", None, None, None, None])
            continue
        face = job[2]
        points = grade.face_points(cloud, face)
        fixed = [
            rebuild(m, spec, house["width"], face["setback"], points) if m else {}
            for m in house["models"]
        ]
        if not fixed[0]:
            continue
        house["models"] = fixed
        house["entryLabel"] = "Estimated entry"
        after = fixed[2] or fixed[1]
        deck = after["porch"]
        counts = []
        for p in original["panels"]:
            if p["kind"] == "door" and p["y"] - p["h"] / 2 < 2.12:
                start, end = approach({**original, "flight": None}, p)
                counts.append(
                    str(1 + sum(b[4] == 0.074 for b in original["boxes"][start:end]))
                )
        prior = " + ".join(counts)
        n = deck["steps"]
        label = (
            f"{n} rise"
            + ("s" if n != 1 else "")
            + f" · {100 * (deck['height'] - deck['grade']):.0f} cm total"
        )
        register.append(
            [
                name,
                prior,
                n,
                round(deck["height"] - deck["grade"], 3),
                after["entryStudy"]["survey"],
                spec["note"],
            ]
        )
        entries.append(
            {
                **house,
                "planes": None,
                "models": [original, {}, after],
                "entryLabel": None,
                "entryNotes": [
                    f"Kit estimate · {prior} rises",
                    label
                    + " · "
                    + (
                        "LiDAR slope"
                        if after["entryStudy"]["survey"]
                        else "Slope unknown"
                    ),
                ],
                "photos": photos(job, spec["angles"]),
                "access": "Estimated entrance",
            }
        )
    if entries:
        gallery(entries, dest.with_suffix(".html"))
        with dest.with_suffix(".csv").open(
            "w", encoding="utf-8-sig", newline=""
        ) as stream:
            writer = csv.writer(stream)
            writer.writerow(
                [
                    "Address",
                    "Kit rises",
                    "Estimated rises",
                    "Estimated rise m",
                    "LiDAR slope",
                    "Evidence",
                ]
            )
            writer.writerows(register)
