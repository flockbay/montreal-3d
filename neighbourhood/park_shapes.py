"""Playing lines of each sport, in metres around the middle of the field."""

import math

import numpy as np


def offset(site, u, v):
    """A point `u` along and `v` across a site placed at (x, z, angle)."""
    x, z, angle = site
    c, s = math.cos(angle), math.sin(angle)
    return x + c * u + s * v, z - s * u + c * v


def arc(cx, cy, r, start, stop, step=0.7):
    n = max(3, math.ceil(abs(stop - start) * r / step))
    return [
        (cx + r * math.cos(t), cy + r * math.sin(t))
        for t in np.linspace(start, stop, n + 1)
    ]


def box(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0)]


def mirrored(lines):
    return [*lines, *([(-u, v) for u, v in line] for line in lines)]


def soccer(length, width):
    """The penalty areas shrink with a field too narrow for the full ones."""
    a, b = length / 2, width / 2
    k = min(1, width / 50, length / 85)
    ring = 9.15 * k
    reach = math.acos(5.5 / 9.15)
    half = [
        [(a, -20.16 * k), (a - 16.5 * k, -20.16 * k), (a - 16.5 * k, 20.16 * k), (a, 20.16 * k)],
        [(a, -9.16 * k), (a - 5.5 * k, -9.16 * k), (a - 5.5 * k, 9.16 * k), (a, 9.16 * k)],
        arc(a - 11 * k, 0, ring, math.pi - reach, math.pi + reach),
        arc(a, b, 1, math.pi, 1.5 * math.pi, 0.3),
        arc(a, -b, 1, 0.5 * math.pi, math.pi, 0.3),
    ]
    return [box(-a, -b, a, b), [(0, -b), (0, b)], arc(0, 0, ring, 0, 2 * math.pi), *mirrored(half)]


def tennis(length=23.77, width=10.97):
    a, b = length / 2, width / 2
    return [
        box(-a, -b, a, b),
        [(-a, 4.115), (a, 4.115)],
        [(-a, -4.115), (a, -4.115)],
        [(-6.4, 0), (6.4, 0)],
        *mirrored([[(6.4, -4.115), (6.4, 4.115)], [(a, 0), (a - 0.3, 0)]]),
    ]


def basketball(length, width):
    a, b = length / 2, width / 2
    r = min(6.75, b - 0.6)
    turn = math.asin(min(1, (b - 0.6) / r))
    hoop = a - 1.2
    half = [
        [(a, -2.45), (a - 5.8, -2.45), (a - 5.8, 2.45), (a, 2.45)],
        arc(a - 5.8, 0, 1.8, math.pi / 2, 1.5 * math.pi, 0.4),
        [(a, r * math.sin(turn)), *arc(hoop, 0, r, math.pi - turn, math.pi + turn), (a, -r * math.sin(turn))],
    ]
    return [box(-a, -b, a, b), [(0, -b), (0, b)], arc(0, 0, 1.8, 0, 2 * math.pi, 0.4), *mirrored(half)]


def rounded(length, width, r):
    a, b = length / 2 - r, width / 2 - r
    ring = [
        point
        for i, (u, v) in enumerate([(a, b), (-a, b), (-a, -b), (a, -b)])
        for point in arc(u, v, r, i * math.pi / 2, (i + 1) * math.pi / 2)
    ]
    return [*ring, ring[0]]


def rink(length, width):
    a, b = length / 2, width / 2
    half = [
        [(a - 3.4, -b + 1.2), (a - 3.4, b - 1.2)],
        *(arc(a * 0.62, side * b * 0.5, 2.6, 0, 2 * math.pi, 0.5) for side in (-1, 1)),
    ]
    return [[(0, -b), (0, b)], arc(0, 0, 2.6, 0, 2 * math.pi, 0.5), *mirrored(half)]


def diamond(reach, base):
    """Foul lines, then bases and boxes, from home plate at the origin facing +u."""
    k = math.sqrt(0.5)

    def tile(u, v, r=0.27):
        return [(u - r, v), (u, v + r), (u + r, v), (u, v - r), (u - r, v)]

    foul = [[(1.6, side * 1.6), (reach * k, side * reach * k)] for side in (-1, 1)]
    bases = [tile(base * k, base * k), tile(2 * base * k, 0), tile(base * k, -base * k)]
    rubber = [(0.67 * base, -0.3), (0.67 * base, 0.3)]
    boxes = [box(-0.9, side * 0.36, 0.9, side * 1.58) for side in (-1, 1)]
    return foul, [*bases, tile(0, 0, 0.22), rubber], boxes


def half_court(length, width):
    """One basket: the key, the free-throw circle and as much of the arc as fits."""
    a, b = length / 2, width / 2
    r = min(6.75, b - 0.4)
    return [
        box(-a, -b, a, b),
        [(a, -2.45), (a - 5.8, -2.45), (a - 5.8, 2.45), (a, 2.45)],
        arc(a - 5.8, 0, 1.8, math.pi / 2, 1.5 * math.pi, 0.4),
        [(a, r), *arc(a - 1.2, 0, r, 0.5 * math.pi, 1.5 * math.pi), (a, -r)],
    ]


def football(length, width):
    """Canadian football: a line every five yards, hash marks between, and the end zones."""
    yard = 0.9144
    a, b = length / 2, width / 2
    goal = min(55 * yard, a - 6 * yard)
    lines = [box(-a, -b, a, b)]
    marks = int(goal / (5 * yard) + 0.01)
    for i in range(-marks, marks + 1):
        u = i * 5 * yard
        lines.append([(u, -b), (u, b)])
        if i < marks:
            for k in range(1, 5):
                for v in (-b, -b * 0.26, b * 0.26, b):
                    w = v - math.copysign(0.6, v)
                    lines.append([(u + k * yard, v), (u + k * yard, w)])
    return lines


def hopscotch():
    """Ten squares of the schoolyard game, half a metre each."""
    s, out = 0.45, []
    for row, pair in enumerate((0, 0, 0, 1, 0, 1, 0)):
        u = row * s
        for v in ([-s, 0] if pair else [-s / 2]):
            out.append(box(u, v, u + s, v + s))
    return [*out, arc(7 * s, 0, s * 0.8, -math.pi / 2, math.pi / 2, 0.15)]


def four_square(size=4.8):
    a = size / 2
    return [box(-a, -a, a, a), [(-a, 0), (a, 0)], [(0, -a), (0, a)]]


def snail(turns=3, reach=2.2):
    """A spiral of numbered steps."""
    n = 26 * turns
    ring = [
        (reach * (1 - 0.78 * i / n) * math.cos(i * 2 * math.pi / 26), reach * (1 - 0.78 * i / n) * math.sin(i * 2 * math.pi / 26))
        for i in range(n + 1)
    ]
    pitch = 0.78 * reach / turns
    steps = []
    for i in range(0, n - 26, 4):
        u, v = ring[i]
        r = math.hypot(u, v)
        steps.append([(u, v), (u * (r - pitch) / r, v * (r - pitch) / r)])
    return [ring, *steps]
