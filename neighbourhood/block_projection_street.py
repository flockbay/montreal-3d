"""Align bicycle panoramas to the skyline, sidewalk edges and tree positions."""

import json
import sqlite3
from collections import defaultdict

import cv2 as cv
import numpy as np
import rasterio
import shapely as sh
from scipy.spatial import cKDTree
from shapely.affinity import affine_transform

from neighbourhood import block_projection as walls
from neighbourhood.block_projection_fit import yaw
from row import city_panorama as city


def frame(bearing):
    sine, cosine = np.sin(np.radians(bearing)), np.cos(np.radians(bearing))
    return np.array([[sine, -cosine], [-cosine, -sine]])


class District:
    def __init__(self):
        data = json.loads(
            (walls.ROOT / "runs/district/public/district.json").read_bytes()
        )
        self.trees = np.array(data["trees"])[:, :2]
        self.roofs = sh.STRtree(
            [sh.Polygon(b["rings"][0], b["rings"][1:]) for b in data["buildings"]]
        )
        self.sidewalks = sh.STRtree([sh.Polygon(f[0], f[1:]) for f in data["walk"]])
        root = walls.ROOT / "data"
        with sqlite3.connect(f"file:{root / 'Villeray.gpkg'}?mode=ro", uri=True) as db:
            marks = list(city.features(db, "elevations", "elevation"))
        heights = np.array([z for _, z in marks], float)
        pts = sh.get_coordinates([p for p, _ in marks])
        with rasterio.open(root / "ground.tif") as ground:
            heights -= np.array([p[0] for p in ground.sample(pts)])
        ok = (heights > 3) & (heights < 30)
        self.heights = heights[ok]
        self.search = cKDTree((pts[ok] - [295300, 5045000]) * [1, -1])


class Street:
    horizon = city.Block.horizon

    def __init__(self, district, origin, axes):
        self.trees = (district.trees - origin) @ axes.T
        coeff = [*axes.ravel(), *(-axes @ origin)]
        region = sh.Point(origin).buffer(55)

        def near(tree):
            items = tree.geometries.take(tree.query(region))
            world = sh.union_all(items).intersection(region)
            return affine_transform(world, coeff)

        self.foot = near(district.sidewalks)
        roofs = near(district.roofs).simplify(0.22)
        self.corners = []
        self.pixel = 0.12
        mask = np.zeros((705, 2740), np.uint8)
        for poly in sh.get_parts(roofs):
            if poly.geom_type != "Polygon":
                continue
            pts = sh.get_coordinates(poly.exterior)[:-1]
            gaps = pts - np.roll(pts, 1, axis=0)
            directions = gaps / np.linalg.norm(gaps, axis=1)[:, None].clip(0.01)
            bend = (directions * np.roll(directions, -1, axis=0)).sum(1) < 0.55
            self.corners.extend(pts[bend])
            cv.fillPoly(mask, [np.rint((pts + [40, 42]) / self.pixel).astype("i")], 1)
        self.corners = np.asarray(self.corners).reshape(-1, 2)
        yy, xx = np.where(mask)
        points = (np.column_stack([xx, yy]) * self.pixel - [40, 42]) @ axes + origin
        self.heights = np.zeros(mask.shape, "f")
        self.heights[yy, xx] = district.heights[district.search.query(points)[1]]


def align(work, frames):
    rows = json.loads((work / "targets.json").read_bytes())
    tracks = defaultdict(list)
    for meta in frames:
        pose, heading = walls.camera(meta)
        if pose[2] < 2:
            tracks[meta["sequence"]].append(meta)
    if not tracks:
        return {}
    district = District()
    output = {}
    for track in tracks.values():
        keys = {m["id"] for m in track}
        lines = np.array(
            [
                np.array(r["a"]) - r["b"]
                for r in rows
                if keys.intersection(r["candidate_ids"])
            ]
        )
        bearings = np.degrees(np.arctan2(lines[:, 0], -lines[:, 1])) % 180
        bearing = np.median(bearings)
        axes = frame(bearing)
        estimates = []
        dx = np.arange(-11, 11.1, 0.35)
        dy = np.arange(-3.5, 3.51, 0.35)
        ordered = sorted(track, key=lambda m: int(m["captured_at"]))
        for meta in ordered:
            pose, heading = walls.camera(meta)
            key = meta["id"]
            gray = cv.imread(
                str(work / "images" / (key + ".jpg")), cv.IMREAD_REDUCED_GRAYSCALE_4
            )
            normals, lengths = walls.line_planes(gray)
            revised = yaw(normals @ meta["tilt"], lengths, bearing, heading)
            cache = np.load(work / "visibility" / (key + ".npy"))
            scene = Street(district, np.asarray(pose[:2]), axes)
            F = city.likelihood(
                scene,
                meta,
                gray,
                cache,
                np.zeros(2),
                pose[2],
                revised + city.BEARING - bearing,
                dx,
                dy,
            )
            weights = np.array([1.0, 0.65, 0.65, 0.55])
            norm = np.maximum(F.std((1, 2)), [0.025, 1.2, 0.035, 0.05])
            scores = (
                weights[:, None, None]
                * (F - F.mean((1, 2), keepdims=True))
                / norm[:, None, None]
            ).sum(0)
            scores = cv.GaussianBlur(scores, (7, 3), 1.0) - (0.36 * dy[:, None]) ** 2
            estimates.append((scores, np.deg2rad(revised - heading)))
        path = city.track(np.array([e[0].max(0) for e in estimates]), dx)
        for meta, offset, (scores, theta) in zip(ordered, path, estimates):
            i = np.argmin(abs(dx - offset))
            j = scores[:, i].argmax()
            delta = np.array([offset, dy[j]]) @ axes
            output[meta["id"]] = [*delta, 0.0, theta]
            print(
                meta["id"],
                round(bearing, 1),
                np.round([offset, dy[j], np.degrees(theta), scores[j, i]], 2),
                flush=True,
            )
    return output


def views(rows, cameras):
    streets = defaultdict(set)
    for r in rows:
        streets[r["street"]].update(r["candidate_ids"])
    result = []
    for r in rows:
        a, b = np.array([r["a"], r["b"]])
        axis = b - a
        axis = axis / np.linalg.norm(axis)
        selected = []
        for key in sorted(streets[r["street"]].intersection(cameras)):
            delta = cameras[key][:2] - (a + b) / 2
            depth = delta @ [axis[1], -axis[0]]
            dist = np.linalg.norm(delta)
            if depth >= 3 and dist <= 30 and depth >= 0.44 * dist:
                selected.append(key)
        result.append(selected)
    return result


if __name__ == "__main__":
    import argparse
    from pathlib import Path

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("work", type=Path)
    parser.add_argument(
        "--reassign",
        action="store_true",
        help="Search for views with the estimated camera positions",
    )
    parser.add_argument(
        "--paired",
        action="store_true",
        help="Use previously matched non-bicycle poses for comparison",
    )
    args = parser.parse_args()
    work = args.work.resolve()
    cv.setNumThreads(2)
    rows = json.loads((work / "targets.json").read_bytes())
    frames = walls.segment(work, rows, True)
    offsets = align(work, frames)
    (work / "street-shifts.json").write_text(json.dumps(offsets, indent=2))
    if args.paired:
        previous = json.loads((work / "registration.json").read_bytes())["shifts"]
        offsets = {**previous, **offsets}
    choices = None
    if args.reassign:
        cameras = {}
        for meta in frames:
            pose, head = walls.camera(meta)
            cameras[meta["id"]] = (
                np.array(pose) + offsets.get(meta["id"], [0, 0, 0])[:3]
            )
        choices = views(rows, cameras)
    walls.run(work, True, offsets, "reassigned" if choices else "street", choices)
