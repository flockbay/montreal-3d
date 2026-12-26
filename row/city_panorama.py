"""Camera estimation from municipal polygons, heights and spherical imagery alone."""

import hashlib
import json
import math
import sqlite3
import sys
from pathlib import Path

import cv2 as cv
import numpy as np
import rasterio
import shapely as sh
from pyproj import Transformer
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
from shapely.affinity import affine_transform


def project(x, y, z, pose, heading):
    dx = x - pose[0]
    dy = y - pose[1]
    return (
        0.5 + (BEARING - heading) / 360 - np.arctan2(dy, dx) / (2 * np.pi)
    ) % 1, 0.5 - np.arctan2(z - pose[2], np.hypot(dx, dy)) / np.pi


def track(scores, offsets):
    # Penalize implausible jumps in GPS error between exposures.
    prior = (offsets / 14) ** 2
    penalty = ((offsets[:, None] - offsets[None, :]) / 2.2) ** 2
    best = scores[0] - prior
    back = []
    for s in scores[1:]:
        choices = best[:, None] - penalty
        back.append(choices.argmax(0))
        best = s - prior + choices.max(0)
    path = [best.argmax()]
    for b in back[::-1]:
        path.append(b[path[-1]])
    return offsets[path[::-1]]


def features(db, table, column):
    for blob, value in db.execute(f"SELECT geom,{column} FROM {table}"):
        size = [0, 32, 48, 48, 64][(blob[3] >> 1) & 7]
        yield sh.from_wkb(blob[8 + size :]), value


# Azimuth of Geobase segment 1120075 in MTM zone 8.
BEARING = math.degrees(math.atan2(0.9243621401761869, -0.38151623007271845))


class Block:
    def __init__(self, data, plan):
        meta = json.loads(plan.read_text())
        self.spans = meta["spans"]
        self.trees = np.array(meta["trees"])
        origin = np.asarray(meta["origin"])
        a, b = meta["axis"]
        axes = np.array([[a, b], [-b, a]])
        transform = [*axes.ravel(), *(-axes @ origin)]
        crs = Transformer.from_crs(4326, 2950, always_xy=True)
        self.locate = lambda m: (
            axes @ (np.asarray(crs.transform(m["lon"], m["lat"])) - origin)
        )
        area = sh.LineString([origin, origin + axes[0] * 248]).buffer(52)
        with sqlite3.connect(f"file:{data / 'Villeray.gpkg'}?mode=ro", uri=True) as db:

            def layer(name, field):
                for shape, value in features(db, name, field):
                    if shape.intersects(area):
                        yield affine_transform(shape, transform), value

            roads = list(layer("roads", "UTILISATIO"))
            sidewalks = sh.union_all([s for s, _ in layer("sidewalks", "fid")])
            roofs = sh.union_all([s for s, _ in layer("roofs", "fid")])
            marks = list(layer("elevations", "elevation"))
        points = np.array([[p.x, p.y] for p, z in marks])
        with rasterio.open(data / "ground.tif") as terrain:
            ground = np.array([r[0] for r in terrain.sample(points @ axes + origin)])
        heights = np.array([z for p, z in marks], float) - ground
        ok = (heights > 3) & (heights < 30)
        self.z = heights[ok]
        self.tree = cKDTree(points[ok])
        self.boundary = roofs.intersection(sh.box(-40, -42, 288, 42)).simplify(0.25)
        self.corners = []
        for part in sh.get_parts(self.boundary):
            pts = np.array(part.exterior.coords)[:-1, :2]
            d = pts - np.roll(pts, 1, axis=0)
            u = d / np.maximum(0.01, np.linalg.norm(d, axis=1, keepdims=True))
            take = (np.sum(u * np.roll(u, -1, axis=0), axis=1) < 0.55) & (
                np.abs(pts[:, 1]) < 25
            )
            self.corners.extend(pts[take])
        self.corners = np.array(self.corners)
        self.cycle = sh.union_all([s for s, v in roads if v == "Voie cyclable"])
        self.foot = sidewalks
        self.roads = sh.union_all([s for s, v in roads])
        self.box = (-40, -42)
        self.pixel = 0.12
        self.solid = np.zeros((705, 2740), "uint8")
        for part in sh.get_parts(self.boundary):
            pts = np.rint(
                (np.array(part.exterior.coords)[:, :2] - self.box) / self.pixel
            ).astype("i")
            cv.fillPoly(self.solid, [pts], 1)
        self.heights = np.zeros_like(self.solid, "f")
        ys, xs = np.where(self.solid)
        self.heights[ys, xs] = self.height(xs * self.pixel - 40, ys * self.pixel - 42)

    def sightline(self, pose, center, plane, width):
        # Test rays only as far as the near party wall, so bays of this
        # property do not obscure their own frontage.
        x, y, _ = pose
        if abs(x - center) < width / 2:
            return 1.0
        edge = center + np.sign(x - center) * width / 2
        steps = np.linspace(x, edge, 160, endpoint=False)
        targets = center + width * np.linspace(-0.48, 0.48, 80)[:, None]
        yy = y + (plane - y) * (steps - x) / (targets - x)
        i, j = (
            np.rint((steps + 40) / self.pixel).astype(int),
            np.rint((yy + 42) / self.pixel).astype(int),
        )
        return float((self.solid[j, i].max(1) == 0).mean())

    def height(self, x, y):
        return self.z[self.tree.query(np.stack([x, y], -1))[1]]

    def span(self, address):
        return next(s for s in self.spans if s["address"].split("–")[0] == address)

    def lane(self, x):
        line = self.cycle.intersection(sh.LineString([(x, -4), (x, 4)]))
        return line.centroid.y if not line.is_empty else np.nan

    def curb(self, x):
        line = self.foot.intersection(sh.LineString([(x, 1), (x, 10)]))
        return line.bounds[1]

    def horizon(self, xs, ys, phi):
        # Ray-march until the first wall. Long rays are sampled more sparsely.
        dist = np.arange(2, 38, 0.30, dtype="f")
        vx, vy = np.outer(np.cos(phi), dist), np.outer(np.sin(phi), dist)
        result = []
        for i in range(0, len(xs), 48):
            x = (
                ((xs[i : i + 48, None, None] + vx + 40) / self.pixel)
                .round()
                .astype("i")
            )
            y = (
                ((ys[i : i + 48, None, None] + vy + 42) / self.pixel)
                .round()
                .astype("i")
            )
            z = self.heights[y.clip(0, 704), x.clip(0, 2739)]
            idx = (z > 0).argmax(axis=2)
            height = np.take_along_axis(z, idx[:, :, None], axis=2)[:, :, 0]
            result.append((np.where(height > 0, dist[idx], 100.0), height))
        return tuple(np.vstack(q) for q in zip(*result))


def images(folder, block, address=None):
    for path in sorted(folder.glob("*.json")):
        meta = json.loads(path.read_text())
        if meta["camera_type"] != "spherical":
            continue
        x, y = block.locate(meta)
        if address:
            span = block.span(address)
            if abs(x - (span["start"] + span["end"]) / 2) > 32:
                continue
        yield {
            "key": path.stem,
            "xy": [float(x), float(y)],
            "head": float(meta["computed_compass_angle"]),
            "sequence": meta["sequence"],
            "time": int(meta["captured_at"]),
        }


def segment(folder, frames, cache):
    import torch
    from transformers import SegformerForSemanticSegmentation

    torch.set_num_threads(4)
    device = "mps" if torch.backends.mps.is_available() else "cpu"
    model = (
        SegformerForSemanticSegmentation.from_pretrained(
            cache / "ade", local_files_only=True, weights_only=True
        )
        .eval()
        .to(device)
    )
    cv.setNumThreads(2)
    y, x = np.mgrid[-1:1:512j, -1:1:512j].astype("f")
    u = np.arctan(x * 1.22)
    v = np.arctan2(y * 1.22, np.hypot(1, x * 1.22))
    for m in frames:
        p = folder / (m["key"] + ".json")
        if (cache / (p.stem + ".npy")).is_file():
            continue
        im = cv.imread(str(p.with_suffix(".jpg")), cv.IMREAD_REDUCED_COLOR_2)
        batch = np.array(
            [
                cv.remap(
                    im,
                    (i / 6 + u / np.float32(np.pi * 2)) * im.shape[1],
                    (0.5 + v / np.float32(np.pi)) * im.shape[0],
                    cv.INTER_LINEAR,
                    borderMode=cv.BORDER_WRAP,
                )
                for i in range(6)
            ]
        )
        x0 = (
            batch[:, :, :, ::-1].astype("f") / 255 - np.float32([0.485, 0.456, 0.406])
        ) / np.float32([0.229, 0.224, 0.225])
        with torch.inference_mode():
            probs = (
                model(pixel_values=torch.tensor(x0.transpose(0, 3, 1, 2), device=device))
                .logits.softmax(1)
                .cpu()
                .numpy()
            )
        fields = np.stack(
            [
                probs[:, k].sum(1)
                for k in [
                    [0, 1, 8, 14, 18, 25, 38, 42, 48, 53, 58, 59, 63, 86, 95],
                    [4, 17],
                    [2],
                    [6],
                    [11],
                ]
            ],
            -1,
        )
        angles = np.linspace(-np.pi / 6, np.pi / 6, 360, endpoint=False, dtype="f")
        elev = np.linspace(-np.pi / 4, np.pi / 4, 540, endpoint=False, dtype="f")
        u1 = (1 + np.tan(angles) / 1.22) * 64 - 0.5
        v1 = (1 + np.tan(elev[:, None]) / np.cos(angles) / 1.22) * 64 - 0.5
        m = np.hstack(
            [
                cv.remap(f, np.broadcast_to(u1, v1.shape), v1, cv.INTER_LINEAR)
                for f in fields
            ]
        )
        m = np.roll(m, -180, axis=1)
        np.save(cache / (p.stem + ".npy"), np.uint8(255 * m))
        print(p.stem, flush=True)


def paint(gray, m, block):
    # Sample the two painted cycle lane boundaries and the asphalt next to them.
    s, d = m["xy"]
    if not (8 < s < 237 or -22 < s < -6) or abs(d) > 4:
        return None
    forward = -1 if np.cos(np.deg2rad(m["head"] - BEARING)) < 0 else 1
    ahead = forward * np.linspace(2.2, 10, 35)
    boundaries = []
    for x in s + ahead:
        section = block.cycle.intersection(sh.LineString([(x, -4), (x, 4)]))
        if section.length > 1:
            boundaries.append((x, section.bounds[1], section.bounds[3]))
    if len(boundaries) < 12:
        return None
    x, lo, hi = np.array(boundaries).T
    z, offset, yaw = np.mgrid[1.1:2.71:0.10, -1.2:1.21:0.05, -4:4.1:1.0]
    center = block.lane(s)
    if not np.isfinite(center):
        return None
    pose = [s, center + offset.flatten()[:, None], z.flatten()[:, None]]
    responses = []
    for y in [lo, hi]:
        vals = []
        for side in [0, 0.23, -0.23]:
            u, v = project(x, y + side, 0, pose, m["head"] + yaw.flatten()[:, None])
            vals.append(
                cv.remap(
                    gray,
                    (u * gray.shape[1]).astype("f"),
                    (v * gray.shape[0]).astype("f"),
                    cv.INTER_LINEAR,
                    borderMode=cv.BORDER_WRAP,
                ).astype("f")
            )
        responses.append((vals[0] - (vals[1] + vals[2]) / 2).clip(0, 95).mean(1))
    score = np.minimum(*responses) * 0.65 + np.maximum(*responses) * 0.35
    best = np.argmax(score - 0.55 * abs(yaw.ravel()) - 1.4 * abs(z.ravel() - 1.7))
    return [
        round(float(q), 3)
        for q in [
            center + offset.ravel()[best],
            z.ravel()[best],
            yaw.ravel()[best],
            score[best],
            responses[0][best],
            responses[1][best],
        ]
    ]


def likelihood(block, m, gray, mask, base, height, heading, dx, dy):
    xs, ys = np.meshgrid(dx + base[0], dy + base[1])
    xs, ys = xs.flatten(), ys.flatten()
    phi = np.deg2rad(np.arange(0, 360, 2.0))
    distance, top = block.horizon(xs, ys, phi)
    u = ((0.5 + (BEARING - heading) / 360 - phi / (2 * np.pi)) % 1 * 2160).astype(int)
    v = 270 - 1080 / np.pi * np.arctan2(top - height, distance)

    # Roof is likely where the upper wall ends and sky begins. Vegetation carries no vote.
    def sample(field, offset):
        return field[(v + offset).astype(int).clip(0, 539), u]

    building, trees, sky, road, foot = mask.transpose(2, 0, 1).astype("f") / 255
    roof = (
        sample(sky, -21)
        - sample(sky, 21)
        + sample(building, 21)
        - sample(building, -21)
    )
    roof *= (v > 14) & (top > 2)
    skyline = roof.mean(1)
    # Visible building corners should form long upright lines in a spherical image.
    rect = cv.resize(gray, (2160, 1080))[270:810]
    grad = np.abs(cv.Sobel(rect, cv.CV_32F, 1, 0))
    strength = (grad[115:298].clip(0, 150) * (0.12 + building[115:298])).mean(0)
    vertical = gaussian_filter1d(strength, 2, mode="wrap") - gaussian_filter1d(
        strength, 19, mode="wrap"
    )
    green = trees[192:277].mean(0)
    trunk = gaussian_filter1d(green, 4, mode="wrap") - gaussian_filter1d(
        green, 25, mode="wrap"
    )

    def points(points, feature, is_tree):
        near = points[np.linalg.norm(points - base, axis=1) < 35]
        if len(near) == 0:
            return np.zeros(len(xs))
        x, y = (near[:, i][None, :] - pos[:, None] for i, pos in enumerate([xs, ys]))
        depth = np.hypot(x, y)
        angle = np.arctan2(y, x)
        k = np.rint(angle * len(phi) / (2 * np.pi)).astype(int) % len(phi)
        nearest = np.take_along_axis(distance, k, axis=1)
        col = (
            np.rint(
                (0.5 + (BEARING - heading) / 360 - angle / (2 * np.pi)) * 2160
            ).astype(int)
            % 2160
        )
        visible = (depth < nearest + (0 if is_tree else 1.5)) & (depth > 1.2)
        w = visible / (1 + depth / 15)
        return (feature[col] * w).sum(1) / np.maximum(1, w.sum(1))

    edge = points(block.corners, vertical, False)
    tree = points(block.trees, trunk, True)
    # Project curb geometry at street level. Sample every metre, including curb returns.
    view = block.foot.intersection(
        sh.box(base[0] - 31, base[1] - 25, base[0] + 31, base[1] + 25)
    )
    points = sh.get_coordinates(sh.segmentize(view.boundary, 0.6))
    x, y = points.T
    curb = np.zeros(len(xs))
    if len(points):
        x, y = x[None, :] - xs[:, None], y[None, :] - ys[:, None]
        dist = np.hypot(x, y)
        col = (
            np.rint(
                (0.5 + (BEARING - heading) / 360 - np.arctan2(y, x) / (2 * np.pi))
                * 2160
            ).astype(int)
            % 2160
        )
        row = (
            np.rint(270 + 1080 / np.pi * np.arctan2(height - 0.07, dist))
            .astype(int)
            .clip(0, 516)
        )
        votes = (road[row + 18, col] - road[row - 18, col]) + (
            foot[row - 18, col] - foot[row + 18, col]
        )
        curb = (votes * (dist < 19)).sum(1) / np.maximum(1, (dist < 19).sum(1))
    return np.stack([skyline, edge, tree, curb]).reshape(4, len(dy), len(dx))


def infer(block, frames, folder, cache):
    frames = sorted(frames, key=lambda m: m["time"])
    estimates = []
    for m in frames:
        im = cv.imread(str(folder / (m["key"] + ".jpg")), cv.IMREAD_REDUCED_GRAYSCALE_4)
        m["paint"] = paint(im, m, block)
    good = [m["paint"] for m in frames if m["paint"] and min(m["paint"][4:]) > 16]
    default = np.median(good, axis=0) if good else [0, 2.0, 0]
    dx = np.arange(-13, 13.1, 0.25)
    for m in frames:
        im = cv.imread(str(folder / (m["key"] + ".jpg")), cv.IMREAD_REDUCED_GRAYSCALE_4)
        mask = np.load(cache / (m["key"] + ".npy"))
        prior = m["paint"]
        if prior and min(prior[4:]) > 16:
            y, z, yaw = prior[:3]
            dy = np.array([-0.12, 0, 0.12])
        elif good:
            y = block.lane(m["xy"][0])
            if not np.isfinite(y):
                y = default[0]
            z = default[1]
            yaw = 0
            dy = np.arange(-1.5, 1.51, 0.30)
        else:
            y = m["xy"][1]
            z, yaw = default[1:3]
            dy = np.arange(-3, 3.01, 0.5)
        base = np.array([m["xy"][0], y])
        head = m["head"] + yaw
        features = likelihood(block, m, im, mask, base, z, head, dx, dy)
        weights = np.array([1.0, 0.65, 0.65, 0.55])
        norm = np.maximum(features.std((1, 2)), [0.025, 1.2, 0.035, 0.05])
        scores = (
            weights[:, None, None]
            * (features - features.mean((1, 2), keepdims=True))
            / norm[:, None, None]
        ).sum(0)
        scores = cv.GaussianBlur(scores, (7, 1), 1.5) - (0.45 * dy[:, None]) ** 2
        estimates.append((scores, base, dy, z, head, features))
    best = np.array([q[0].max(0) for q in estimates])
    path = track(best, dx)
    for m, off, (scores, base, dy, z, head, features) in zip(frames, path, estimates):
        i = int(np.argmin(abs(dx - off)))
        j = scores[:, i].argmax()
        m["pose"] = [float(base[0] + off), float(base[1] + dy[j]), float(z)]
        m["heading"] = float(head)
        m["score"] = float(scores[j, i])
        m["separation"] = float(scores[j, i] - scores[:, abs(dx - off) > 3].max())
        print(
            m["key"],
            np.round(m["xy"], 2),
            "->",
            np.round(m["pose"], 2),
            "peaks",
            np.round(dx[features.max(1).argmax(1)], 1),
            "delta",
            off,
            round(m["separation"], 2),
            flush=True,
        )
    return frames


def candidate(s, pose):
    return (
        abs(pose[0] - (s["start"] + s["end"]) / 2) <= 32
        and s["front"] - s["side"] * pose[1] > 3
    )


def parcels(spans):
    return {
        f"{prefix}-{n:03d}": s
        for side, prefix in [(1, "odd"), (-1, "even")]
        for n, s in enumerate((p for p in spans if p["side"] == side), 1)
    }


def crops(block, folder, work, poses):
    dest = work / "municipal"
    dest.mkdir(exist_ok=True)
    entries = {}
    for name, s in parcels(block.spans).items():
        (dest / name).mkdir(exist_ok=True)
        x = (s["start"] + s["end"]) / 2
        y = s["front"] * s["side"]
        z = float(block.height(x, y + s["side"] * 0.6))
        entries[name] = {
            "address": s["address"],
            "center": x,
            "plane": y,
            "roof": z,
            "views": [],
        }
    for m in poses:
        key = m["key"]
        image = cv.imread(str(folder / (key + ".jpg")))
        im = cv.LUT(image, np.uint8(255 * (np.arange(256) / 255) ** 0.60))
        mask = np.load(work / (key + ".npy"))[:, :, 0]
        for name, s in parcels(block.spans).items():
            if not candidate(s, m["pose"]):
                continue
            lot = entries[name]
            width = s["end"] - s["start"]
            extent = max(width + 2.0, lot["roof"] + 1.5, 12.8)
            yy, xx = np.mgrid[:512, :512].astype("f")
            x = lot["center"] + s["side"] * (xx - 256) * extent / 512
            z = (512 - yy) * extent / 512 - 0.55
            u, v = project(x, lot["plane"], z, m["pose"], m["heading"])

            def sample(frame, u, v):
                return cv.remap(
                    frame,
                    (u * frame.shape[1]).astype("f"),
                    (v * frame.shape[0]).astype("f"),
                    cv.INTER_LINEAR,
                    borderMode=cv.BORDER_WRAP,
                )

            tile = sample(im, u, v)
            building = sample(mask, u, 2 * v - 0.5)
            region = (
                (abs(x - lot["center"]) < width / 2) & (z > 0.3) & (z < lot["roof"])
            )
            keep = (building > 152) & (v > 0.25) & (v < 0.75)
            distance = math.hypot(
                lot["center"] - m["pose"][0], lot["plane"] - m["pose"][1]
            )
            cosine = abs(lot["plane"] - m["pose"][1]) / distance
            fraction = float(keep[region].mean())
            clear = block.sightline(m["pose"], lot["center"], lot["plane"], width)
            rank = (0.05 + fraction) * cosine**3 * clear
            lot["views"].append(
                {
                    "key": key,
                    "rank": round(rank, 5),
                    "clear": clear,
                    "building": round(fraction, 4),
                }
            )
            cv.imwrite(str(dest / name / (key + ".jpg")), tile)
    for lot in entries.values():
        lot["views"].sort(key=lambda v: -v["rank"])
    (dest / "lots.json").write_text(json.dumps(entries, indent=2, ensure_ascii=False))


def fit(data, plan, folder, work, label):
    cv.setNumThreads(3)
    block = Block(data, plan)
    if label == "crops":
        raw = (work / "block.json").read_bytes()
        if (
            hashlib.sha256(raw).hexdigest()
            != (work / "block.sha256").read_text().split()[0]
        ):
            raise ValueError("Camera file changed")
        crops(block, folder, work, json.loads(raw))
        return
    frames = list(images(folder, block, "7473" if label == "pilot" else None))
    segment(folder, frames, work)
    result = []
    for sequence in sorted(
        {m["sequence"] for m in frames},
        key=lambda seq: (-sum(r["sequence"] == seq for r in frames), seq),
    ):
        selected = [m for m in frames if m["sequence"] == sequence]
        result.extend(infer(block, selected, folder, work))
    dest = work / (label + ".json")
    dest.write_text(json.dumps(result, indent=2))
    (work / (label + ".sha256")).write_text(
        hashlib.sha256(dest.read_bytes()).hexdigest() + "  " + dest.name + "\n"
    )


if __name__ == "__main__":
    fit(*map(Path, sys.argv[1:5]), sys.argv[5])
