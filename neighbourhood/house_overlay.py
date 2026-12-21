"""Draw a reading on its front photo so that a reviewer can check every mark."""

import json
import sys
from pathlib import Path

import cv2 as cv

COLORS = {
    "window": (255, 170, 0),
    "entrance": (60, 60, 255),
    "balcony": (0, 200, 0),
    "garage": (200, 0, 200),
    "unsure": (0, 220, 255),
}


def draw(image, reading):
    im = image.copy()
    h, w = im.shape[:2]
    e = reading["edges"]
    for k in ("left", "right"):
        if e[k] is not None:
            cv.line(im, (round(e[k]), 0), (round(e[k]), h), (0, 255, 255), 2)
    for k in ("roof", "ground"):
        cv.line(im, (0, round(e[k])), (w, round(e[k])), (0, 255, 255), 2)
    for b in reading["balconies"]:
        y = round(b["level"])
        cv.line(im, (round(b["left"]), y), (round(b["right"]), y), (0, 255, 0), 5)
        for x in b["front_corners"]["front"] or []:
            if x is not None:
                cv.circle(im, (round(x), y), 7, (0, 128, 255), -1)
    for s in reading["upper_stairs"]:
        a = (round(s["head_x"]), round(s["level"]))
        cv.arrowedLine(im, a, (round(s["foot_x"]), round(e["ground"])), (255, 0, 255), 5)
    for o in reading["openings"]:
        l, t, r, b = (round(v) for v in o["box"])
        color = COLORS[o["role"]]
        cv.rectangle(im, (l, t), (r, b), color, 3 if o["seen"] == "clear" else 1)
        cv.putText(im, o["id"], (l + 3, t + 22), 0, 0.65, (0, 0, 0), 4)
        cv.putText(im, o["id"], (l + 3, t + 22), 0, 0.65, (255, 255, 255), 2)
    return im


if __name__ == "__main__":
    front, source, out = map(Path, sys.argv[1:])
    data = json.loads(source.read_bytes())
    cv.imwrite(str(out), draw(cv.imread(str(front)), data.get("reading", data)))
