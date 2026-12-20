"""Bake a textured terrain sheet and shaded locator map in the district's metre grid."""

import json

import cv2 as cv
import numpy as np
import rasterio
import shapely as sh

from neighbourhood.district import OUT, WORK, E, H, N, W, layer, pixel


def mask(geoms, dx=0, dz=0):
    out = np.zeros((H, W), np.uint8)
    for g in geoms:
        for poly in sh.get_parts(g):
            points = []
            for ring in [poly.exterior, *poly.interiors]:
                xy = sh.get_coordinates(ring)
                xy[:, 0] += W / 2 - E + dx
                xy[:, 1] = N + H / 2 - xy[:, 1] + dz
                points.append(np.round(xy * 16).astype(np.int32))
            cv.fillPoly(out, points, 255, cv.LINE_AA, shift=4)
    return out


def bake(destination=OUT, paths=None, pond=None):
    with rasterio.open(WORK / "elevation/aerial.tif") as src:
        photo = src.read(
            out_shape=(3, round(src.height * 0.4), round(src.width * 0.4)),
            resampling=rasterio.enums.Resampling.average,
        )
        x = round(src.bounds.left - E + W / 2)
        z = round(N - src.bounds.top + H / 2)
        ground = np.full((H, W, 3), [223, 226, 209], np.uint8)
        ground[z : z + photo.shape[1], x : x + photo.shape[2]] = photo.transpose(
            1, 2, 0
        )

    def blend(m, color, opacity):
        shade = cv.addWeighted(
            ground,
            1 - opacity,
            np.broadcast_to(np.array(color, np.uint8), ground.shape).copy(),
            opacity,
            0,
        )
        cv.blendLinear(ground, shade, (255 - m).astype("f"), m.astype("f"), dst=ground)

    boundary = mask(g for g, _ in layer("boundary"))
    blend(boundary, [165, 169, 122], 0.20)
    blend(mask(g for g, _ in layer("parks")), [134, 164, 95], 0.23)
    if paths is not None:
        blend(mask([paths]), [195, 184, 158], 0.76)
    if pond is not None:
        shore = mask([pond])
        blend(shore, [86, 151, 150], 0.90)
        blend(cv.erode(shore, np.ones((6, 6), np.uint8)), [33, 110, 127], 0.61)
    buildings = [g for g, _ in layer("roofs")]
    roof = mask(buildings)
    blend(cv.dilate(roof, np.ones((3, 3), np.uint8)), [158, 157, 130], 0.60)
    blend(mask(g for g, _ in layer("sidewalks")), [211, 203, 181], 0.94)
    roads = layer("roads", "CATEGORIEC")
    blend(
        mask(
            [g for g, _, t in roads if t != "Ruelle"]
            + [g for g, _ in layer("intersections")]
        ),
        [103, 105, 106],
        0.94,
    )
    blend(mask(g for g, _, t in roads if t == "Ruelle"), [146, 142, 125], 0.68)
    plan = ground.copy()
    shadow = mask(buildings, 4, -3)
    for x, z, h, c in json.loads((OUT / "district.json").read_text())["trees"]:
        u, v = pixel(x, z)
        cv.circle(
            shadow,
            (round(u + h * 0.36), round(v - h * 0.27)),
            max(1, round(h * 0.31)),
            230,
            -1,
            cv.LINE_AA,
        )
        cv.circle(
            plan,
            (round(u), round(v)),
            max(2, round(h * 0.3)),
            (72, 112, 69),
            -1,
            cv.LINE_AA,
        )
    blend(cv.GaussianBlur(shadow, (7, 7), 1), [23, 37, 49], 0.43)
    blend(255 - boundary, [220, 229, 219], 0.81)
    blend(
        cv.morphologyEx(boundary, cv.MORPH_GRADIENT, np.ones((5, 5), np.uint8)),
        [249, 239, 194],
        0.82,
    )
    plan[boundary < 128] = [219, 225, 207]
    plan[roof > 127] = [239, 223, 190]
    for file, img in [
        ("ground", ground),
        ("plan", cv.resize(plan, (800, 700), interpolation=cv.INTER_AREA)),
    ]:
        assert cv.imwrite(
            str(destination / (file + ".webp")),
            img[:, :, ::-1],
            [cv.IMWRITE_WEBP_QUALITY, 85],
        )


if __name__ == "__main__":
    bake()
