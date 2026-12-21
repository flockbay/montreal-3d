"""Freeze approaches using municipal sidewalk polygons, ground returns and two views."""

import os
from pathlib import Path

import cv2 as cv
import shapely as sh
from shapely.affinity import affine_transform

from neighbourhood import (
    block_grade,
    district,
    kit,
    kit_curb,
    kit_foot_trial,
    kit_parapet_trial,
    kit_trial,
    kit_turn_trial,
)
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK
from neighbourhood.kit_screen import snapshot

SEALED = Path(__file__).with_name("kit_curb_fits.json")


def sidewalk_index():
    return sh.STRtree(
        [
            affine_transform(g, [1, 0, 0, -1, -district.E, district.N])
            for g, _, kind in district.layer("sidewalks", "CATEGORIET")
            if kind == "Trottoir"
        ]
    )


def cohort():
    rows, routes = kit_turn_trial.replay()
    _, fits = kit_foot_trial.replay()
    _, plans = kit_turn_trial.cohort()
    return rows, {k: r["fit"] or routes[k]["fit"] for k, r in fits.items()}, plans


def geometry(row, plan, route, fit):
    return [kit.signature(m) for m in kit_foot_trial.models(row, plan, route, fit)[1:]]


def predict(row, plan, route, tree, cloud):
    face = row["face"]
    strip = kit_curb.bounds(face, tree)
    crop = [kit_curb.LEFT, kit_curb.TOP, dk.crop(row)[2] - 2 * kit_curb.LEFT, 640]
    views = (
        [v | {"image": kit_parapet_trial.image(row, v, crop)} for v in row["views"]]
        if route and strip is not None
        else []
    )
    result = kit_curb.measure(
        plan, route, views, row["width"], strip, block_grade.face_points(cloud, face)
    )
    return result | {"geometry": geometry(row, plan, route, result["fit"])}


def replay():
    rows, routes, plans = cohort()
    results = kit_trial.verify(rows, dk.read(SEALED))
    for k, r in results.items():
        if r["geometry"] != geometry(rows[k], plans[k], routes[k], r["fit"]):
            raise ValueError("Terrain changed at " + k)
    return rows, routes, results


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    rows, routes, plans = cohort()
    tree = sidewalk_index()
    cloud = block_grade.ground_cloud([r["face"] for r in rows.values()])
    results = {
        k: predict(row, plans[k], routes[k], tree, cloud) for k, row in rows.items()
    }
    snapshot(
        WORK / SEALED.name,
        {
            "source": kit.signature(rows),
            "results": results,
            "signature": kit.signature(results),
        },
    )
