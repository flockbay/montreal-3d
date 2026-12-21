"""Carry brickwork across photographed piers omitted by roof projections."""

import math

from neighbourhood.avenue_audit import study
from neighbourhood.avenue_seams import end_returns

# The oblique views of these paired garage and stair bays show buff masonry
# between the openings. A narrow roof notch alone could also indicate a passage.
PIERS = [
    (k, item["contiguousWith"]) for k, item in study.items() if "contiguousWith" in item
]


def join(rows, roof):
    """Add a narrow wall panel from a roof return to the next front."""
    if roof.get("pitch"):
        return
    candidates = {
        d["name"][:4]: d
        for d in rows
        if "wall" in d
        and "survey" not in d
        and d["roof"] == roof["id"]
        and d["name"].endswith("avenue De Chateaubriand")
    }
    for first, second in PIERS:
        if first not in candidates or second not in candidates:
            continue
        row, neighbour = candidates[first], candidates[second]
        colors = [bytes.fromhex(d["brick"][1:]) for d in (row, neighbour)]
        if max(abs(a - b) for a, b in zip(*colors)) > 32:
            continue
        if abs(row["height"] - neighbour["height"]) > 0.25:
            continue
        tip = end_returns(row, roof, rows)["b"]
        other = end_returns(neighbour, roof, rows)["a"]
        length = math.dist(row["a"], row["b"])
        dx, dz = ((v - u) / length for u, v in zip(row["a"], row["b"]))
        nx, nz = (v - u for u, v in zip(neighbour["a"], neighbour["b"]))
        if dx * nx + dz * nz <= 0.995 * math.hypot(nx, nz):
            continue
        x, z = (v - u for u, v in zip(tip, other))
        gap = x * dx + z * dz
        if not 1.0 < gap < 1.5 or abs(x * dz - z * dx) > 0.18:
            continue
        # The return up to the roof corner belongs to the partitioner.
        end = -length / 2 - math.dist(tip, row["b"])
        strip = [end - gap - 0.01, end, 0, row["height"]]
        if strip not in row["wall"]:
            row["wall"].append(strip)
