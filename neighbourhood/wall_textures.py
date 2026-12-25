"""Draw the seamless wall surfaces that the viewer tints with each home's own colour.

Every surface is one square tile of `METRES`. Its average is mid-grey, so a tinted wall keeps the
colour read from the photographs. Bricks and stones follow Montréal's usual sizes. A second sheet
holds the height of every point, from which the viewer works out how light falls on the relief.
"""

import argparse
from pathlib import Path

import cv2 as cv
import numpy as np

PUBLIC = Path(__file__).resolve().parents[1] / "street/public"
SIZE = 512
METRES = 2.44
SURFACES = (
    "smooth_brick", "rough_brick", "mixed_brick", "long_brick", "painted_brick",
    "cut_stone", "rough_stone", "stucco", "siding", "panel",
    "concrete", "boards", "fieldstone",
)
# After the surfaces comes a tile with the figures of house numbers, four in a row.
FIGURES = "0123456789"
LETTERING = PUBLIC / "lettering/oswald.woff2"


def grain(rng, sigma, amount):
    """Seamless noise with one spot size, around zero."""
    field = rng.standard_normal((SIZE, SIZE)).astype("f")
    pad = int(4 * sigma) + 2
    field = cv.GaussianBlur(np.pad(field, pad, mode="wrap"), (0, 0), sigma)[pad:-pad, pad:-pad]
    return amount * field / field.std()


def units(rng, courses, across, joint, shift=0.5, jitter=0.0, uneven=0.0):
    """Label map of bricks in running bond, with their distance to the nearest joint in pixels."""
    heights = np.ones(courses) + (rng.uniform(-uneven, uneven, courses) if uneven else 0)
    rows = np.r_[0, np.cumsum(heights / heights.sum() * SIZE)]
    label, inner = np.zeros((SIZE, SIZE), int), np.zeros((SIZE, SIZE), "f")
    y = np.arange(SIZE) + 0.5
    x = np.arange(SIZE) + 0.5
    count = 0
    for i in range(courses):
        lines = (np.arange(across) + (shift * (i % 2))) / across * SIZE
        if jitter:
            lines = np.sort(lines + rng.uniform(-jitter, jitter, across) * SIZE / across + rng.uniform(0, SIZE / across))
        lines = np.sort(lines % SIZE)
        band = np.where((y > rows[i]) & (y < rows[i + 1]))[0]
        which = np.searchsorted(lines, x) % across
        gaps = np.abs((x[:, None] - lines[None] + SIZE / 2) % SIZE - SIZE / 2).min(1)
        up = np.minimum(y[band] - rows[i], rows[i + 1] - y[band])
        label[band] = count + which
        inner[band] = np.minimum(up[:, None], gaps[None])
        count += across
    return label, inner - joint / 2, count


def tinted(rng, label, count, tone, hue, outliers=0.0):
    """One brightness and slight colour for each brick."""
    light = rng.normal(0, tone, count)
    if outliers:
        dark = rng.random(count) < outliers
        light[dark] -= rng.uniform(0.2, 0.42, dark.sum())
    warm = rng.normal(0, hue, count)
    rgb = np.exp(light[:, None] + np.stack([warm, warm * 0.1, -warm], 1))
    return rgb[label].astype("f")


def masonry(rng, courses, across, joint, tone, hue, mortar, rough, outliers=0.0, wobble=0.35, pillow=2.6, **bond):
    label, inner, count = units(rng, courses, across, joint, **bond)
    # Edges are worn a little, and here and there a corner is gone.
    chips = np.clip(grain(rng, 2.0, 1.0) - 2.1, 0, 2) * 1.6
    inner = inner + grain(rng, 2.6, wobble) - chips
    face = np.clip(inner / 1.4 + 0.5, 0, 1)[..., None]
    fine = grain(rng, 0.7, rough)
    colour = tinted(rng, label, count, tone, hue, outliers) * np.exp(fine + grain(rng, 5, rough * 0.6))[..., None]
    # Dirt settles in the joints and along the edges of each unit.
    colour = colour * (0.9 + 0.1 * np.clip(inner / 3, 0, 1))[..., None]
    joints = mortar * np.exp(grain(rng, 0.8, 0.07))[..., None] * np.ones(3, "f")
    # Seen from across the street, a course shows by its lit upper edge and its shaded lower one.
    edge = np.roll(face[..., 0], 1, 0) - np.roll(face[..., 0], -1, 0)
    shaded = 1 - 0.2 * edge[..., None]
    # Each unit sits a little deeper or further out than the next, and its edges are rounded.
    dome = np.sqrt(np.clip(inner / pillow, 0, 1))
    sits = rng.normal(0, 0.07, count)[label]
    height = dome * (0.8 + sits + grain(rng, 0.9, 0.6 * rough) + grain(rng, 6, 0.5 * rough)) + 0.05 * grain(rng, 0.9, 1.0)
    return (colour * face + joints * (1 - face)) * shaded, height


def flagstones(rng, count, joint, wave):
    """Seamless map of irregular stones, with their distance to the nearest joint in pixels."""
    y, x = np.mgrid[:SIZE, :SIZE] + 0.5
    points = rng.uniform(0, SIZE, (count, 2))
    for _ in range(3):
        apart = np.stack([np.hypot(*((axis - v + SIZE / 2) % SIZE - SIZE / 2 for axis, v in zip((x, y), p))) for p in points])
        owner = apart.argmin(0)
        # Drift halfway to the middle of its area, so stones differ in size without slivers.
        for i, p in enumerate(points):
            own = owner == i
            shift = [((axis[own] - v + SIZE / 2) % SIZE - SIZE / 2).mean() for axis, v in zip((x, y), p)]
            points[i] = (p + 0.5 * np.array(shift)) % SIZE
    x, y = x + grain(rng, 14, wave), y + grain(rng, 14, wave)
    apart = np.stack([np.hypot(*((axis - v + SIZE / 2) % SIZE - SIZE / 2 for axis, v in zip((x, y), p))) for p in points])
    near = np.sort(apart, axis=0)[:2]
    return apart.argmin(0), (near[1] - near[0]) / 2 - joint / 2


def fibres():
    """A seamless filter that stretches noise into long horizontal grain."""
    down, along = np.fft.fftfreq(SIZE)[:, None], np.fft.rfftfreq(SIZE)[None]
    return np.exp(-((down * 7) ** 2) - (along * 160) ** 2)


def figures():
    """The figures of house numbers as white shapes on black, raised above their plate."""
    from PIL import Image, ImageDraw, ImageFont

    wide, tall = SIZE // 4, SIZE // 3
    page = Image.new("L", (SIZE, SIZE))
    pen, font = ImageDraw.Draw(page), ImageFont.truetype(str(LETTERING), 150)
    for i, figure in enumerate(FIGURES):
        pen.text(((i % 4 + 0.5) * wide, (i // 4 + 0.5) * tall), figure, font=font, fill=255, anchor="mm")
    shape = np.asarray(page, "f") / 255
    return shape[..., None] * np.ones(3, "f"), shape


def draw(name):
    """The colour of a surface and its height, each a tile."""
    rng = np.random.default_rng(SURFACES.index(name) + 11)
    if name == "smooth_brick":
        return masonry(rng, 36, 12, 2.1, 0.07, 0.02, 1.3, 0.035, wobble=0.25)
    if name == "rough_brick":
        return masonry(rng, 36, 12, 2.5, 0.15, 0.04, 1.36, 0.085, outliers=0.06)
    if name == "mixed_brick":
        return masonry(rng, 36, 12, 2.5, 0.23, 0.07, 1.26, 0.08, outliers=0.16)
    if name == "long_brick":
        return masonry(rng, 40, 6, 1.7, 0.09, 0.03, 0.8, 0.035, shift=0.33, wobble=0.2)
    if name == "painted_brick":
        return masonry(rng, 36, 12, 1.9, 0.018, 0.004, 0.86, 0.02, wobble=0.25)
    if name == "cut_stone":
        return masonry(rng, 8, 4, 2.2, 0.055, 0.014, 0.72, 0.045, wobble=0.3, pillow=4)
    if name == "rough_stone":
        return masonry(rng, 14, 6, 3.4, 0.13, 0.03, 0.74, 0.13, wobble=1.0, pillow=13, jitter=0.3, uneven=0.3)
    flat = np.ones(3, "f")
    if name == "stucco":
        fine = grain(rng, 1.1, 1.0)
        return np.exp(0.05 * fine + grain(rng, 28, 0.03))[..., None] * flat, 0.5 + 0.16 * fine
    if name == "siding":
        # Boards of 12 cm, each shaded by the one above and lapped over the one below.
        y = (np.arange(SIZE) / SIZE * 20) % 1
        wood = np.fft.irfft2(np.fft.rfft2(rng.standard_normal((SIZE, SIZE))) * fibres(), s=(SIZE, SIZE))
        wood = wood / wood.std()
        board = np.where(y < 0.1, 0.62 + 2.6 * y, 1.02 - 0.05 * y)[:, None] * np.exp(grain(rng, 0.9, 0.018) + 0.018 * wood)
        return board[..., None] * flat, (0.2 + 0.7 * y)[:, None] + 0.015 * wood
    if name == "concrete":
        # Cast stone and concrete: fine sand, soft stains and a few small pits.
        sand = grain(rng, 0.7, 1.0)
        field = 0.05 * sand + grain(rng, 9, 0.045) + grain(rng, 40, 0.05)
        pits = np.clip(grain(rng, 1.3, 1.0) - 2.4, 0, 0.6) / 0.6
        return np.exp(field - 0.3 * pits)[..., None] * flat, 0.62 + 0.09 * sand + grain(rng, 6, 0.05) - 0.5 * pits
    if name == "boards":
        # Planks of 14 cm that run along the part, each with its own tone and grain.
        count = round(METRES / 0.14)
        y = np.arange(SIZE) / SIZE * count
        plank, across = y.astype(int), y % 1
        tones = rng.normal(0, 0.075, count)[plank]
        joint = np.clip((np.minimum(across, 1 - across) - 0.03) / 0.04, 0, 1)
        streak = np.fft.irfft2(np.fft.rfft2(rng.standard_normal((SIZE, SIZE))) * fibres(), s=(SIZE, SIZE))
        streak = streak / streak.std()
        colour = np.exp(tones[:, None] + 0.075 * streak) * (0.4 + 0.6 * joint[:, None])
        return colour[..., None] * flat, 0.8 * joint[:, None] + 0.06 * streak
    if name == "fieldstone":
        # Grey, pink and brown stones of 25 to 60 cm in a pale mortar.
        label, inner = flagstones(rng, 34, 5.5, 3.5)
        inner = inner + grain(rng, 2.5, 0.8)
        face = np.clip(inner / 1.8 + 0.5, 0, 1)[..., None]
        fine, broad = grain(rng, 0.8, 1.0), grain(rng, 7, 1.0)
        stones = tinted(rng, label, 34, 0.2, 0.06, outliers=0.1) * np.exp(0.07 * fine + 0.09 * broad)[..., None]
        joints = 1.34 * np.exp(grain(rng, 0.8, 0.05))[..., None] * flat
        height = np.sqrt(np.clip(inner / 11, 0, 1)) * (0.75 + 0.03 * fine + 0.08 * broad)
        stones = stones * (0.8 + 0.2 * np.clip(inner / 6, 0, 1))[..., None]
        return stones * face + joints * (1 - face), height
    # Large panels with a dark open joint.
    label, inner, count = units(rng, 2, 2, 3, shift=0)
    face = np.clip(inner / 1.2 + 0.5, 0, 1)[..., None]
    colour = tinted(rng, label, count, 0.02, 0.004) * np.exp(grain(rng, 1.5, 0.012))[..., None]
    return colour * (0.45 + 0.55 * face), 0.9 * np.clip(inner / 2 + 0.5, 0, 1)


def encode(surface):
    """Linear ratios stored as sRGB, with the average at half of full scale."""
    linear = np.clip(surface / surface.mean() * 0.5, 0, 1)
    srgb = np.where(linear <= 0.0031308, linear * 12.92, 1.055 * linear ** (1 / 2.4) - 0.055)
    return np.round(srgb * 255).astype("uint8")


def sheets():
    """Every tile under the other: the colours, and the heights in grey."""
    drawn = [draw(name) for name in SURFACES]
    shapes, raised = figures()
    colours = np.vstack([*(encode(colour) for colour, _ in drawn), np.round(shapes * 255).astype("uint8")])
    heights = np.vstack([*(height for _, height in drawn), raised])
    return colours, np.round(np.clip(heights, 0, 1) * 255).astype("uint8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=PUBLIC / "textures")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    colours, heights = sheets()
    for name, sheet, quality in (("walls", colours[..., ::-1], 72), ("relief", heights, 14)):
        path = args.out / f"{name}.webp"
        cv.imwrite(str(path), sheet, [cv.IMWRITE_WEBP_QUALITY, quality])
        print(path.name, path.stat().st_size, "bytes")
