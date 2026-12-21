"""Estimate the setback of a narrow wing beside a projecting shop wall."""

import cv2 as cv
import numpy as np


def peak(s, start, end, minimum):
    start, end = int(start), int(end)
    if start >= end or end > len(s) or start < 0:
        return
    i = int(np.argmax(s[start:end])) + start
    return i if s[i] > minimum else None


def evidence(view, wall, window, head):
    dx, dy = np.rint(view["shift"]).astype(int)
    im = cv.cvtColor(view["image"], cv.COLOR_BGR2GRAY)
    im = cv.GaussianBlur(im, (7, 7), 1.5).astype("f")
    gx = np.clip(abs(cv.Sobel(im, -1, 1, 0) / 8) / 6, 0, 1)

    def strip(top, bottom):
        return gx[400 + dy + top : 400 + dy + bottom].mean(axis=0)

    _, x, t, _, b = window
    full = np.minimum(strip(wall[1] + 55, t - 26), strip(t + 12, b - 16))
    seam = peak(full, wall[0] + dx - 66, wall[0] + dx + 66, 0.21)
    if seam is None:
        return
    jamb = peak(strip(t + 12, b - 16), seam + 42, seam + 105, 0.26)
    corner = peak(strip(head + 30, wall[3] - 84), x + dx - 38, x + dx + 38, 0.30)
    if jamb is None or corner is None:
        return
    return np.array([seam, jamb, corner]) - dx


def measure(plan, views):
    if (
        len(views) != 2
        or views[0]["id"] == views[1]["id"]
        or not all(v["registered"] for v in views)
    ):
        return
    over = sorted(
        [o for o in plan["openings"] if o[0] == "sash" and o[2] < 200],
        key=lambda o: o[1],
    )
    displays = [o for o in plan["openings"] if o[0] == "wide" and o[2] > 300]
    if len(over) != 1 or not displays or over[0][1] - plan["wall"][0] > 195:
        return
    head = min(o[2] for o in displays)
    marks = [evidence(v, plan["wall"], over[0], head) for v in views]
    if any(x is None for x in marks):
        return
    anchors = np.array(marks)
    if np.ptp(anchors[:, 2]) > 14:
        return
    # Intersect the rays through each seam and the nearest exposed jamb.
    camera = np.array([v["pose"] for v in views])
    q = anchors[:, :2]
    rays = (200 + 100 * camera[:, 0, None] - q) / camera[:, 2, None]
    parallax = rays[0] - rays[1]
    if np.any(abs(parallax) < 36):
        return
    depths = (q[0] - q[1]) / parallax
    if np.ptp(depths) > 0.16 or min(depths) < 0.15 or max(depths) > 1.35:
        return
    depth = float(depths.mean())
    seam, jamb = np.rint((q - rays * depth).mean(axis=0)).astype(int)
    corner = round(anchors[:, 2].mean())
    span = over[0][3] - over[0][1]
    if not (
        125 < corner - seam < 310 and seam + 28 < jamb and jamb + span + 6 < corner
    ):
        return
    return {
        "depth": round(depth, 3),
        "seam": int(seam),
        "jamb": int(jamb),
        "corner": corner,
        "rays": anchors.tolist(),
    }


def window(plan, part):
    _, a, t, b, d = next(o for o in plan["openings"] if o[0] == "sash")
    x = part["jamb"]
    return ["sash", x, t, x + b - a, d]


def project(plan, part, view):
    """Rectified wall positions, including the clipped edge of an offset sash."""
    from neighbourhood import block_architect as arch

    if not part:
        return plan["openings"]
    k, x, t, r, d = window(plan, part)
    a, b = arch.project(
        np.array([x, r]), np.array([t, d]), -part["depth"], view["pose"], [0, 0]
    )
    aperture = [
        k,
        float(a[0]),
        float(b[0]),
        min(float(a[1]), part["corner"]),
        float(b[1]),
    ]
    rest = [o for o in plan["openings"] if o[0] != "sash"]
    return [aperture, *rest] if aperture[1] < aperture[3] else rest


def build(plan, width, part):
    from neighbourhood import kit

    if not part:
        return kit.construct(plan, width, {})
    x = part["corner"]
    l = part["seam"]
    z = -part["depth"]
    _, t, r, g = plan["wall"]
    holes = [o for o in plan["openings"] if o[0] != "sash"]
    details = []
    for mid, y, w, h, f, d, col in plan["details"]:
        end = mid + w / 2
        start = max(mid - w / 2, x)
        if start < end:
            details.append([(start + end) / 2, y, end - start, h, f, d, col])
    face = plan | {
        "wall": [x, t, r, g],
        "openings": holes,
        "details": details,
        "sashColors": plan["sashColors"][1:],
    }
    model = kit.construct(face, width, {})
    # Return the cornice to the end of the wing and leave a shadowed entrance below it.
    head = min(o[2] for o in holes if o[2] > 300)
    spec = plan | {
        "wall": [l, t + 24, x, head],
        "openings": [window(plan, part)],
        "details": [],
    }
    wing = kit.construct(spec, width, {})
    for box in wing["boxes"]:
        if box[5] < 4:
            box[2] += z
            model["boxes"].append(box)
    model["panels"].extend(wing["panels"])
    for a, b, low, top in wing["wallCells"]:
        model["boxes"].append(
            [
                (width - a - b) / 2,
                (top + low) / 2,
                z - 0.6,
                b - a,
                top - low,
                1.2,
                plan["brick"],
            ]
        )

    def solid(a, b, front, back, color):
        model["boxes"].append(
            [
                width / 2 - ((a + b) / 2 - 200) / 100,
                (860 - (g + head) / 2) / 100,
                (front + back) / 2,
                (b - a) / 100,
                (g - head) / 100,
                front - back,
                color,
            ]
        )

    # The doorway is occluded. The back and jamb thickness are placeholders.
    solid(l, l + 18, z, z - 1, plan["stone"])
    solid(x - 14, x, z, z - 1, plan["stone"])
    solid(l + 18, x - 14, z - 0.88, z - 1, "#37312e")
    return model
