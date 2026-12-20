"""Villeray district coordinates and planar roof geometry."""

from math import floor, hypot


def world(point, z):
    return point[0], -point[1], z


def uv(x, y):
    return x / 4096 + 0.5, y / 3584 + 0.5


def height(samples, x, south):
    u = min(max(0, (x + 2048) / 8), 512.0)
    v = min(max(0, (south + 1792) / 8), 448.0)
    i, j = min(floor(u), 511), min(floor(v), 447)
    s, t = u - i, v - j
    k = j * 513 + i
    a = samples[k] * (1 - s) + samples[k + 1] * s
    b = samples[k + 513] * (1 - s) + samples[k + 514] * s
    return (a * (1 - t) + b * t) / 100


def area(ring):
    return (
        sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1])) * 0.5
    )


def offset(point, profile):
    x, y = point
    u, v = profile["axis"]
    a, b = profile["center"]
    return (x - a) * u + (y - b) * v


def roof_height(building, point):
    p = building.get("pitch")
    if not p:
        return building["h"]
    return max(p["eave"], p["ridge"] - p["slope"] * abs(offset(point, p)))


def breaks(profile):
    run = (profile["ridge"] - profile["eave"]) / profile["slope"]
    return [-run, 0, run]


def lerp(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def edge(a, b, profile):
    if not profile:
        return [a]
    low, high = offset(a, profile), offset(b, profile)
    if abs(low - high) < 1e-7:
        return [a]
    ratios = sorted((x - low) / (high - low) for x in breaks(profile))
    return [a] + [lerp(a, b, t) for t in ratios if 1e-7 < t < 1 - 1e-7]


def split_roof(face, profile):
    faces = [face]
    if not profile:
        return faces
    for cut in breaks(profile):
        parts = []
        for ring in faces:
            signed = [offset(p, profile) - cut for p in ring]
            if min(signed) >= -1e-7 or max(signed) <= 1e-7:
                parts.append(ring)
                continue
            left, right = [], []
            for i, a in enumerate(ring):
                j = (i + 1) % len(ring)
                d, e = signed[i], signed[j]
                if d <= 1e-7:
                    left.append(a)
                if d >= -1e-7:
                    right.append(a)
                if (d < -1e-7 and e > 1e-7) or (d > 1e-7 and e < -1e-7):
                    q = lerp(a, ring[j], d / (d - e))
                    left.append(q)
                    right.append(q)
            parts.extend([left, right])
        faces = parts
    return faces


def openings(building):
    """Stylised bays on the outward side of municipal street segments."""
    h = building["pitch"]["eave"] if "pitch" in building else building["h"]
    if h < 2:
        return
    for face in building["faces"]:
        x, z = face["a"]
        u, v = face["b"]
        dx, dz = u - x, v - z
        width = hypot(dx, dz)
        if width < 1.2:
            continue
        floors = face["floors"] or building["stories"]
        if floors < 1 or not 2 < h / floors < 5.4:
            floors = max(1, round(h / 3.3))
        count = max(1, round(width / 2.55))
        for i in range(count):
            for j in range(floors):
                yield [
                    world(
                        (
                            x + dx * (i + s) / count + dz * 0.075 / width,
                            z + dz * (i + s) / count - dx * 0.075 / width,
                        ),
                        h * (j + t) / floors,
                    )
                    for s, t in ((0.23, 0.23), (0.23, 0.82), (0.77, 0.82), (0.77, 0.23))
                ]
