"""Prepare the two sky photographs (Poly Haven, CC0): the upper half as a compact picture, and the light it gives."""

import json
import sys
from pathlib import Path

import cv2 as cv
import numpy as np

ROOT = Path(__file__).parents[1]
OUT = ROOT / "street/public/sky"
NAMES = {"summer": "kloofendal_48d_partly_cloudy_puresky", "winter": "syferfontein_18d_clear_puresky"}
# Brightest value kept, in units of the mean sky.
PEAK = 6.0
# Where the light of the scene comes from, as x and z.
AZIMUTH = (-75, 65)


def directions(h, w):
    """Unit vectors of an equirectangular picture; the middle column looks along -z and right is +x."""
    lat = np.pi / 2 - (np.arange(h) + 0.5) / h * np.pi
    lon = (np.arange(w) + 0.5) / w * 2 * np.pi - np.pi
    lat, lon = np.meshgrid(lat, lon, indexing="ij")
    return np.stack([np.cos(lat) * np.sin(lon), np.sin(lat), -np.cos(lat) * np.cos(lon)], -1), np.cos(lat)


def harmonics(image):
    """Nine spherical-harmonic coefficients of the radiance, in three.js order."""
    d, weight = directions(*image.shape[:2])
    x, y, z = d[..., 0], d[..., 1], d[..., 2]
    basis = [
        0.282095 + 0 * x, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z,
        0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y),
    ]
    area = weight * (np.pi / image.shape[0]) * (2 * np.pi / image.shape[1])
    return [[float((image[..., c] * b * area).sum()) for c in range(3)] for b in basis]


def prepare(source):
    OUT.mkdir(exist_ok=True)
    facts = {}
    for season, name in NAMES.items():
        hdr = cv.cvtColor(cv.imread(str(source / f"{name}.hdr"), cv.IMREAD_UNCHANGED), cv.COLOR_BGR2RGB)
        h, w = hdr.shape[:2]
        # Turned so the sun stands where the scene's own light comes from.
        bright = np.argmax(cv.GaussianBlur(hdr.mean(-1), (0, 0), 6)) % w
        hdr = np.roll(hdr, round((np.arctan2(AZIMUTH[0], -AZIMUTH[1]) / (2 * np.pi) + 0.5) * w) - bright, 1)
        grey = hdr.mean(-1)
        j, i = np.unravel_index(np.argmax(cv.GaussianBlur(grey, (0, 0), 6)), grey.shape)
        sun = directions(h, w)[0][j, i]
        upper = hdr[: h // 2]
        area = directions(h, w)[1][: h // 2]
        # The disc itself is the scene's own light.
        near = directions(h, w)[0][: h // 2] @ sun > np.cos(np.radians(4))
        mean = float((upper.mean(-1) * area * ~near).sum() / (area * ~near).sum())
        soft = np.minimum(upper / mean, PEAK)
        # Light from below: a street reflects a warm fraction of what falls on it.
        ground = np.array([0.36, 0.33, 0.29]) * 0.9
        whole = np.concatenate([np.where(near[..., None], np.minimum(soft, 2.5), soft), np.broadcast_to(ground, upper.shape)])
        band = soft[int(h / 2 - h * 0.012) : h // 2 - 2]
        facts[season] = {
            "sun": [round(float(v), 4) for v in sun], "peak": PEAK,
            "light": [[round(v, 4) for v in c] for c in harmonics(cv.resize(whole.astype("f"), (512, 256), interpolation=cv.INTER_AREA))],
            "horizon": [round(float(v), 4) for v in band.mean((0, 1))],
        }
        coded = np.round(255 * (soft / PEAK) ** (1 / 2.2)).astype(np.uint8)
        for size, suffix, quality in ((4096, "", 92), (2048, "-phone", 90)):
            small = cv.resize(coded, (size, size // 4), interpolation=cv.INTER_AREA)
            cv.imwrite(str(OUT / f"{season}{suffix}.webp"), cv.cvtColor(small, cv.COLOR_RGB2BGR), [cv.IMWRITE_WEBP_QUALITY, quality])
    (ROOT / "street/app/villeray/skies.ts").write_text(f"// Measured by neighbourhood/skies.py.\nexport default {json.dumps(facts, indent=1)};\n")
    print(json.dumps(facts, indent=1))


if __name__ == "__main__":
    prepare(Path(sys.argv[1]))
