"""Bake the district's bare ground from the 2018 aerial photograph and the city's outlines.

The photograph shows shadows, cars and tree crowns, which the viewer draws itself. Every
pixel they hide takes the colour of the same material around it, so that three pictures
come out: the colour of the ground, how far each spot is from the edge of a lawn, a street
and a roadway, and the colour of the lawns alone.
"""

import gzip
import json
import os
from pathlib import Path

import cv2 as cv
import numpy as np
import rasterio
import shapely as sh
from rasterio.enums import Resampling
from rasterio.windows import from_bounds

from neighbourhood.district import OUT, ROOT, E, H, N, W, layer

PUBLIC = ROOT / "street/public"
PHOTO = Path(os.environ.get("VILLERAY_AERIAL", ROOT / "runs/lidar/district.tif"))
# Metres on either side of an edge that the cover picture measures.
REACH = 3
# How far an opening for water stands out from the meeting of a lawn and a street.
MARGIN = 0.75
# Light that the air itself adds to the photograph, and what makes its asphalt true.
HAZE = np.array([0.015, 0.032, 0.040], "f")
GAIN = np.array([0.74, 0.70, 0.78], "f")
LAWN = np.array([0.100, 0.137, 0.040], "f")
ASPHALT = np.array([0.088, 0.089, 0.092], "f")
CONCRETE = np.array([0.33, 0.315, 0.285], "f")


def mask(geoms, dx=0, dz=0, scale=1):
    out = np.zeros((H * scale, W * scale), np.uint8)
    for g in geoms:
        for poly in sh.get_parts(g):
            points = []
            for ring in [poly.exterior, *poly.interiors]:
                xy = sh.get_coordinates(ring)
                xy[:, 0] += W / 2 - E + dx
                xy[:, 1] = N + H / 2 - xy[:, 1] + dz
                points.append(np.round(xy * scale * 16).astype(np.int32))
            cv.fillPoly(out, points, 255, cv.LINE_AA, shift=4)
    return out


def linear(rgb):
    c = rgb.astype("f") / 255
    return np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)


def display(light):
    c = np.clip(light, 0, 1)
    c = np.where(c > 0.0031308, 1.055 * c ** (1 / 2.4) - 0.055, c * 12.92)
    return np.round(c * 255).astype(np.uint8)


def edges(inside, scale=1):
    """Metres to the nearest edge, positive inside, for a mask drawn at `scale` pixels a metre."""
    on = (inside > 127).astype(np.uint8)
    d = cv.distanceTransform(on, cv.DIST_L2, 5) - cv.distanceTransform(1 - on, cv.DIST_L2, 5)
    d = np.clip(d / scale, -REACH, REACH)
    # A partly covered pixel says where the edge crosses it.
    rim = (inside > 2) & (inside < 253)
    d[rim] = (inside[rim].astype("f") / 255 - 0.5) / scale
    return d.astype("f")


def coded(distance):
    return np.clip(np.round(128 + distance * 127 / REACH), 0, 255).astype(np.uint8)


def spread(colour, weight, sigma, levels=6):
    """Average `colour` where it has weight, and carry it on over places that have none."""
    out = np.zeros_like(colour)
    left = np.ones(weight.shape, "f")
    small, w = colour * weight[..., None], weight
    for i in range(levels):
        a, b = cv.GaussianBlur(small, (0, 0), sigma), cv.GaussianBlur(w, (0, 0), sigma)
        size = weight.shape[::-1]
        if i:
            full, b = cv.resize(a, size, interpolation=cv.INTER_LINEAR), cv.resize(b, size)
        else:
            full = a
        found = full / np.maximum(b, 1e-6)[..., None]
        share = left * np.clip(b * 8, 0, 1)
        out += found * share[..., None]
        left = left - share
        small, w = (cv.resize(m, None, fx=0.5, fy=0.5, interpolation=cv.INTER_AREA) for m in (small, w))
    return out + left[..., None] * (colour * weight[..., None]).sum((0, 1)) / max(1, weight.sum())


def greenness(light):
    """Above zero where plants grow, in light and in shade alike."""
    r, g, b = np.moveaxis(light, -1, 0)
    return (2 * g - r - b) / (r + g + b + 0.012)


def photograph(src, x0, z0, x1, z1, scale):
    window = from_bounds(E + x0, N - z1, E + x1, N - z0, src.transform)
    shape = (3, round((z1 - z0) * scale), round((x1 - x0) * scale))
    rgb = src.read([1, 2, 3], window=window, out_shape=shape, resampling=Resampling.average)
    return (linear(rgb.transpose(1, 2, 0)) - HAZE).clip(0) * GAIN


def crowns():
    """Where the laser survey found something tall, on the ground picture's own metres."""
    with (
        rasterio.open(ROOT / "data/surface.tif") as top,
        rasterio.open(ROOT / "data/ground.tif") as low,
    ):
        tall = (top.read(1) - low.read(1)) > 2.2
        out = np.zeros((H, W), np.uint8)
        x = round(top.bounds.left - E + W / 2)
        z = round(N - top.bounds.top + H / 2)
        part = tall[max(0, -z) : H - z, max(0, -x) : W - x]
        out[max(0, z) : max(0, z) + part.shape[0], max(0, x) : max(0, x) + part.shape[1]] = part
    return out


def survey(streets, roofs, parks, tall, tile=512, margin=48):
    """The colours of lawns and of hard ground, and how surely each metre is a lawn."""
    lawn, hard = np.zeros((H, W, 3), np.float16), np.zeros((H, W, 3), np.float16)
    green, seen = np.zeros((H, W), np.uint8), np.zeros((H, W, 3), np.float16)
    with rasterio.Env(GDAL_CACHEMAX=128), rasterio.open(PHOTO) as src:
        for j in range(0, H, tile):
            for i in range(0, W, tile):
                j0, j1 = max(0, j - margin), min(H, j + tile + margin)
                i0, i1 = max(0, i - margin), min(W, i + tile + margin)
                cut = np.s_[j0:j1, i0:i1]
                fine = photograph(src, i0 - W / 2, j0 - H / 2, i1 - W / 2, j1 - H / 2, 2)
                light = cv.resize(fine, None, fx=0.5, fy=0.5, interpolation=cv.INTER_AREA)
                level = light @ np.array([0.3, 0.6, 0.1], "f")
                shaded = cv.dilate((level < 0.034).astype("f"), np.ones((3, 3)))
                plant = greenness(cv.GaussianBlur(light, (0, 0), 0.8))
                covered = np.maximum(tall[cut], cv.dilate(roofs[cut], np.ones((3, 3), np.uint8)) // 255)
                paved = streets[cut] > 100
                open_ = (1 - shaded) * (1 - covered) * ~paved
                likely = np.clip((plant - 0.10) / 0.12, 0, 1)
                # Under crowns and in shade the ground is what lies open around it, or a park's lawn.
                trust = open_ + 0.12 * (1 - covered) * shaded * ~paved
                around = spread(likely[..., None], trust, 1.0)[..., 0]
                hidden = 1 - np.clip(trust * 2, 0, 1)
                wooded = tall[cut] * (roofs[cut] < 128)
                guess = np.maximum(around, np.where(parks[cut] > 128, 0.9, 0.42 * wooded + around * 0.6))
                sure = likely * (1 - hidden) + guess * hidden
                sure = cv.GaussianBlur(sure, (0, 0), 0.9)
                sure[paved] = 0
                keep = np.s_[j - j0 : j - j0 + tile, i - i0 : i - i0 + tile]
                put = np.s_[j : j + tile, i : i + tile]
                green[put] = np.round(sure * 255)[keep]
                lawn[put] = spread(light, open_ * (plant > 0.12), 4)[keep]
                bare = open_ * (plant < 0.06)
                # The middle value over a few metres leaves out cars and painted lines.
                calm = np.dstack([cv.medianBlur(c, 5) for c in np.moveaxis(light.astype("f"), -1, 0)])
                hard[put] = spread(calm, bare, 1.3)[keep]
                seen[put] = light[keep]
        print("surveyed")
    return lawn, hard, green, seen


def openings():
    """The pond and the pools, whose water lies lower than the ground around it."""
    data = json.loads(gzip.decompress((PUBLIC / "district/district.bin").read_bytes()))
    fields = json.loads(gzip.decompress((PUBLIC / "district/parks.bin").read_bytes()))
    rings = [data["jarry"]["pond"], *fields["outlines"].get("pool", [])]
    return [
        sh.Polygon(np.array(r[0]) * [1, -1] + [E, N], [np.array(h) * [1, -1] + [E, N] for h in r[1:]])
        for r in rings
    ]


def bake(destination=OUT, paths=None, pond=None):
    lanes = [g for g, _, t in layer("roads", "CATEGORIEC") if t == "Ruelle"]
    drives = [g for g, _, t in layer("roads", "CATEGORIEC") if t != "Ruelle"]
    drives += [g for g, _ in layer("intersections")]
    walks = [g for g, _ in layer("sidewalks")]
    roofs = mask(g for g, _ in layer("roofs"))
    streets = mask([*drives, *walks, *lanes])
    parks = mask(g for g, _ in layer("parks"))
    lawn, hard, green, seen = survey(streets, roofs, parks, crowns())

    # Small scraps of lawn or of pavement are flowerpots, cars and noise.
    on = (green > 127).astype(np.uint8)
    for value in (1, 0):
        _, label, stats, _ = cv.connectedComponentsWithStats((on == value).astype(np.uint8), connectivity=4)
        on[(stats[:, cv.CC_STAT_AREA] < 9)[label] & (on == value)] = 1 - value
    green = np.where(on > 0, np.maximum(green, 130), np.minimum(green, 125)).astype(np.uint8)
    away = coded(edges(green))
    if paths is not None:
        away = np.minimum(away, 255 - coded(edges(mask([paths]))))
    road = coded(edges(mask([*drives, *lanes], scale=2), 2)[::2, ::2])
    street = edges(mask([*drives, *walks, *lanes], scale=2), 2)[::2, ::2]
    holes = coded(edges(mask(openings(), scale=2), 2)[::2, ::2] + MARGIN)
    # Nothing is a lawn and a street at once, so where both are set the ground is open for water.
    cover = np.dstack([np.maximum(away, holes), np.maximum(coded(street), holes), road])

    lawn, hard = lawn.astype("f"), hard.astype("f")
    typical = np.median(lawn[green > 200].reshape(-1, 3)[::50], 0)
    turf = LAWN * np.clip(lawn / typical, 0.45, 2.2) ** 0.7
    small = cv.resize(turf, (W // 8, H // 8), interpolation=cv.INTER_AREA)
    ground = hard
    alley = mask(lanes)
    tone = np.clip((hard @ [0.3, 0.6, 0.1]) / 0.1, 0.72, 1.35)[..., None]
    for region, colour in ((mask(drives), ASPHALT), (mask(walks), CONCRETE)):
        share = region[..., None].astype("f") / 255
        ground = ground * (1 - share) + colour * share
    share = alley[..., None].astype("f") / 255
    ground = ground * (1 - share) + ASPHALT * 1.12 * tone * share
    share = np.clip((away.astype("f") - 120) / 16, 0, 1)[..., None] * (streets[..., None] < 100)
    ground = ground * (1 - share) + turf * share
    share = cv.dilate(roofs, np.ones((3, 3), np.uint8))[..., None].astype("f") / 255
    ground = ground * (1 - share) + seen * share
    for name, picture, quality in (
        ("ground", display(ground), 82),
        ("cover", cover, 88),
        ("turf", display(small), 90),
    ):
        for suffix, size in (("", None), ("-phone", (W // 2, H // 2))):
            if name == "turf" and suffix:
                continue
            image = picture if size is None else cv.resize(picture, size, interpolation=cv.INTER_AREA)
            file = destination / f"{name}{suffix}.webp"
            assert cv.imwrite(str(file), image[:, :, ::-1], [cv.IMWRITE_WEBP_QUALITY, quality])
            print(file.name, image.shape, file.stat().st_size // 1000, "KB")


if __name__ == "__main__":
    known = json.loads(gzip.decompress((PUBLIC / "district/district.bin").read_bytes()))["jarry"]["paths"]
    flip = lambda ring: np.array(ring) * [1, -1] + [E, N]
    bake(PUBLIC / "district", sh.make_valid(sh.Polygon(flip(known[0]), [flip(r) for r in known[1:]])))
