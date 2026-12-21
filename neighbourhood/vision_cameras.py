"""Prioritize readable rectified facade crops while retaining every working camera."""

from pathlib import Path

import cv2 as cv
import numpy as np

ROOT = Path(__file__).resolve().parents[1]


def assess(view):
    path = (ROOT / view["tall"]).resolve()
    if "reserved" in path.parts:
        raise ValueError("Reserved camera in working views")
    if not path.is_file():
        raise FileNotFoundError(path)
    image = cv.imread(str(path))
    if image is None:
        raise ValueError(f"Unreadable photograph {path}")
    # Rectified crops include neighbouring walls, sky and pavement.
    h, w = image.shape[:2]
    patch = image[h * 3 // 10 : h * 9 // 10, w * 3 // 10 : w * 7 // 10]
    gray = cv.cvtColor(patch, cv.COLOR_BGR2GRAY)
    light = float(np.percentile(gray, 70))
    flags = []
    if light < 54:
        flags.append("dark")
    if light > 235:
        flags.append("washed-out")
    exposure = np.clip(min(light / 80, (260 - light) / 45), 0, 1)
    # A green surface can also be paint, so this only lowers priority.
    hsv = cv.cvtColor(patch, cv.COLOR_BGR2HSV)
    green = float(np.mean(cv.inRange(hsv, (31, 45, 22), (88, 255, 255)) > 0))
    if green > 0.18:
        flags.append("foliage")
    # Long lintel and jamb edges on an aligned facade cluster at 0 and 90 degrees.
    lines = cv.createLineSegmentDetector(cv.LSD_REFINE_NONE).detect(gray)[0]
    total, aligned = 0.0, 0.0
    if lines is not None:
        x, y, u, v = lines.reshape(-1, 4).T
        lengths = np.hypot(x - u, y - v)
        lengths[lengths < 20] = 0
        tilt = np.abs((np.degrees(np.arctan2(y - v, x - u)) + 45) % 90 - 45)
        total = float(lengths.sum())
        aligned = float(lengths[tilt <= 11].sum())
    consistency = aligned / max(1, total)
    if total >= 150 and consistency < 0.42:
        flags.append("tilt")
    if aligned < 170:
        flags.append("low-detail")
    if np.mean(gray < 25) > 0.4:
        flags.append("shadow")
    angle = abs(view.get("x", 0)) / view.get("z", 1)
    if angle > 1:
        flags.append("oblique")
    support = min(1, aligned / 800)
    quality = (
        exposure
        * (1 - 0.9 * green)
        * (0.15 + 0.85 * support)
        * (0.35 + 0.65 * consistency)
        / (1 + 0.33 * angle**2)
    )
    return {**view, "flags": flags, "quality": round(float(quality), 5)}


def rank(views):
    """Return a stable ordering. Quality is a viewing heuristic, not a probability."""
    return sorted((assess(v) for v in views), key=lambda v: (-v["quality"], v["id"]))
