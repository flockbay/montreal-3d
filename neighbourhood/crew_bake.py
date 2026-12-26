"""Bakes people who work in the streets, from the building workers of Microsoft Rocketbox.

Blender -b --factory-startup -P crew_bake.py -- <crew folder> <output folder>
The folder is laid out as for people_bake.py. Digging, raking and holding a sign are made here.
"""
import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import bpy
import numpy as np

from people_bake import (
    aligned, bend, bones, clear, frame_of, load, matrices, motion, out, pack, pair, folded, parents, posed, shapes, sides, source,
)

cast = json.loads(Path(__file__).with_name("crew.json").read_text())
moves = {"dig": 30, "rake": 24, "watch": 40, "talk": 36, "paddle": 24}
seconds = {"dig": 2.9, "rake": 2.6, "paddle": 3.4}
clips = {"watch": "m_idle_look_around_01", "talk": "m_gestic_talk_neutral_01"}
i = {b: k for k, b in enumerate(bones)}
X, Y, Z = np.eye(3)
# The helmet and the tools share the quarter that others need for their hair.
cells = {"body": (0, 0, 1, 2 / 3), "head": (0, 2 / 3, 0.5, 1 / 3), "helmet": (0.5, 2 / 3, 0.5, 1 / 6)}
colours = {"wood": (0.8125, 11 / 12 - 1 / 24), "steel": (0.9375, 11 / 12 - 1 / 24), "orange": (0.8125, 11 / 12 + 1 / 24), "dark": (0.9375, 11 / 12 + 1 / 24)}
sign = (0.5, 5 / 6, 0.25, 1 / 6)


def spin(axis, angle):
    c, s = math.cos(angle), math.sin(angle)
    x, y, z = axis
    k = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + s * k + (1 - c) * k @ k


# ---- Tools: their shaft goes up from the ground, their blade points ahead -------------------


def rod(low, high, radius, colour, n=6):
    a, b = np.array(low, float), np.array(high, float)
    way = (b - a) / np.linalg.norm(b - a)
    u = np.cross(way, X if abs(way[0]) < 0.8 else Z)
    u /= np.linalg.norm(u)
    v = np.cross(way, u)
    ring = [u * math.cos(t) + v * math.sin(t) for t in np.arange(n + 1) / n * 2 * math.pi]
    for p, q in zip(ring, ring[1:]):
        corners = [a + p * radius, a + q * radius, b + q * radius, b + p * radius]
        for t in ((0, 1, 2), (0, 2, 3)):
            yield [corners[k] for k in t], [[p, q, q, p][k] for k in t], [colours[colour]] * 3


def flat(corners, colour, places=None):
    """A thin sheet that is seen from both sides."""
    c = np.array(corners, float)
    n = np.cross(c[1] - c[0], c[2] - c[0])
    n /= np.linalg.norm(n)
    for k in range(1, len(c) - 1):
        for order, way in (((0, k, k + 1), n), ((0, k + 1, k), -n)):
            yield [c[j] + way * 0.003 for j in order], [way] * 3, [places[j] if places else colours[colour] for j in order]


def octagon(x, y, r):
    angles = [(k + 0.5) * math.pi / 4 for k in range(8)]
    corners = [[x, y + r * math.sin(a), -r * math.cos(a)] for a in angles]
    u, v, w, h = sign
    side = r * math.cos(math.pi / 8)
    places = [(u + w * (0.5 + r * math.cos(a) / side * 0.49), v + h * (0.5 - r * math.sin(a) / side * 0.49)) for a in angles]
    return flat(corners, "orange", places)


tools = {
    "shovel": lambda: [
        *rod([0, 0.3, 0], [0, 1.3, 0], 0.017, "wood"),
        *rod([0, 1.3, -0.07], [0, 1.3, 0.07], 0.019, "dark"),
        *flat([[0.02, 0.33, -0.12], [0.02, 0.33, 0.12], [0.06, 0.08, 0.11], [0.09, 0, 0], [0.06, 0.08, -0.11]], "steel"),
    ],
    "rake": lambda: [
        *rod([0, 0.05, 0], [0, 1.75, 0], 0.016, "wood"),
        *rod([0, 0.04, -0.36], [0, 0.04, 0.36], 0.024, "steel"),
        *(t for k in range(9) for t in flat([[0, 0.04, -0.34 + k * 0.085], [0, 0.04, -0.32 + k * 0.085], [0.05, -0.02, -0.33 + k * 0.085]], "steel")),
    ],
    "paddle": lambda: [*rod([0, 0, 0], [0, 1.85, 0], 0.017, "wood"), *octagon(0, 2.06, 0.25)],
}


def tool_rows(name):
    spots, normals, places = map(np.array, zip(*tools[name]()))
    spots, normals, places = spots.reshape(-1, 3), normals.reshape(-1, 3), places.reshape(-1, 2)
    fold = folded(normals)
    n = len(spots)
    zero = np.zeros(n, int)
    own = pair(np.full(n, len(bones)), zero)
    rows = [*np.round(spots * 8000).astype(int).T, pair(fold[:, 0], fold[:, 1]), *np.round(places * 32767).astype(int).T]
    rows += [own, zero, pair(np.full(n, 127), zero), zero, zero, zero]
    return np.stack(rows, 1).astype(np.uint16).astype(np.int16)


# ---- Work ------------------------------------------------------------------------------------


def between(keys, t):
    """A value on its way through keys of time and value, in a round of one."""
    keys = [*keys, (keys[0][0] + 1, *keys[0][1:])]
    for (a, *p), (b, *q) in zip(keys, keys[1:]):
        if a <= t <= b:
            s = (t - a) / (b - a)
            s = s * s * (3 - 2 * s)
            return [np.array(u, float) * (1 - s) + np.array(v, float) * s for u, v in zip(p, q)]


# At each moment: the tip of the tool, the end of its shaft, how far they bend down and turn left.
work = {
    "dig": [
        (0.0, [0.78, 0.02, 0.05], [0.12, 1.12, 0.12], 0.5, 0.0),
        (0.2, [0.92, 0.0, 0.05], [0.3, 1.0, 0.12], 0.72, 0.0),
        (0.34, [0.95, 0.12, 0.0], [0.1, 0.92, 0.14], 0.66, 0.05),
        (0.5, [0.9, 0.72, -0.35], [0.02, 0.98, 0.18], 0.34, 0.45),
        (0.6, [0.62, 0.95, -0.92], [0.05, 0.98, 0.1], 0.3, 0.9),
        (0.72, [0.7, 0.7, -0.6], [0.05, 1.02, 0.12], 0.3, 0.6),
    ],
    "rake": [
        (0.0, [1.45, 0.02, 0.0], [0.15, 1.12, 0.16], 0.42, 0.0),
        (0.5, [0.8, 0.02, 0.02], [-0.32, 1.28, 0.2], 0.2, -0.12),
        (0.62, [0.85, 0.16, 0.02], [-0.3, 1.36, 0.2], 0.2, -0.1),
        (0.88, [1.45, 0.14, 0.0], [0.12, 1.18, 0.16], 0.38, 0.0),
    ],
    "paddle": [
        (0.0, [0.3, 0.02, 0.36], [0.27, 1.85, 0.34], 0.02, 0.0),
        (0.5, [0.3, 0.02, 0.36], [0.28, 1.85, 0.38], 0.04, 0.08),
    ],
}
# Metres down from the end of the shaft to the right and to the left hand.
grips = {"dig": (0.04, 0.62), "rake": (0.1, 0.7), "paddle": (0.72, None)}
stance = {"dig": ([0.24, -0.16], [-0.24, 0.17]), "rake": ([0.2, -0.14], [-0.2, 0.15]), "paddle": ([0.03, -0.12], [-0.03, 0.12])}


def working(job, rest_turn, rest_place):
    rows, held = [], []
    for k in range(moves[job]):
        t = k / moves[job]
        tip, end, stoop, twist = between(work[job], t)
        turn, place = rest_turn.copy(), rest_place.copy()
        low = {"dig": 0.9, "rake": 0.95, "paddle": 0.995}[job] - 0.05 * float(stoop) * (job == "dig")
        place[0] = np.array([-0.16 * float(stoop), rest_place[0][1] * low, 0])
        turned = {"Pelvis": 0.25, "Spine": 0.5, "Spine1": 0.75, "Spine2": 1.0, "Neck": 0.8, "Head": 0.75}
        for b, share in turned.items():
            turn[i[b]] = spin(Y, float(twist) * share) @ spin(Z, -float(stoop) * share) @ rest_turn[i[b]]
        for b in list(turned)[1:]:
            p = i[parents[b]]
            place[i[b]] = place[p] + turn[p] @ rest_turn[p].T @ (rest_place[i[b]] - rest_place[p])
        shaft = (tip - end) / np.linalg.norm(tip - end)
        long = {"dig": 1.3, "rake": 1.75, "paddle": 1.85}[job]
        foot = tip if job != "paddle" else end + shaft * long
        # The tool's own upright follows its shaft, and its blade looks ahead.
        up = -shaft
        ahead = X - up * (X @ up)
        ahead /= np.linalg.norm(ahead)
        held.append(np.concatenate([np.array([ahead, up, np.cross(ahead, up)]).T, foot[:, None]], 1))
        top = foot + up * long
        for s, side in (("L", -1), ("R", 1)):
            clav, upper, fore, hand = (i[f"{s} {b}"] for b in sides[:4])
            chest = i["Spine2"]
            moved = turn[chest] @ rest_turn[chest].T
            turn[clav] = moved @ rest_turn[clav]
            place[clav] = place[chest] + moved @ (rest_place[clav] - rest_place[chest])
            place[upper] = place[clav] + moved @ (rest_place[upper] - rest_place[clav])
            down = grips[job][0 if side > 0 else 1]
            # The free hand asks the cars to slow down.
            goal = top + shaft * down if down is not None else place[upper] + np.array([0.42, -0.26 + 0.1 * math.sin(2 * math.pi * t * 2), -0.12])
            u, f = rest_place[fore] - rest_place[upper], rest_place[hand] - rest_place[fore]
            # The palm lies on the shaft, some way beyond the wrist.
            way = goal - place[upper]
            wrist_at = goal - way / np.linalg.norm(way) * (0.07 if down is not None else 0)
            elbow, wrist = bend(place[upper], wrist_at, np.linalg.norm(u), np.linalg.norm(f), np.array([-0.45, -0.7, side * 0.6]))
            hinge = np.cross(u, f)
            bent = np.cross(elbow - place[upper], wrist - elbow)
            if np.linalg.norm(bent) < 1e-4:
                bent = hinge
            turn[upper] = aligned(u, hinge, elbow - place[upper], bent) @ rest_turn[upper]
            place[fore] = elbow
            turn[fore] = aligned(f, hinge, wrist - elbow, bent) @ rest_turn[fore]
            place[hand] = wrist
            turn[hand] = turn[fore] @ rest_turn[fore].T @ rest_turn[hand]

            thigh, calf, foot_, toe = (i[f"{s} {b}"] for b in sides[4:])
            hips = turn[0] @ rest_turn[0].T
            place[thigh] = place[0] + hips @ (rest_place[thigh] - rest_place[0])
            x, z = stance[job][0 if side < 0 else 1]
            ankle = np.array([x, rest_place[foot_][1], z])
            u, f = rest_place[calf] - rest_place[thigh], rest_place[foot_] - rest_place[calf]
            knee, heel = bend(place[thigh], ankle, np.linalg.norm(u), np.linalg.norm(f), np.array([1, 0.1, side * 0.15]))
            turn[thigh] = aligned(u, Z, knee - place[thigh], Z) @ rest_turn[thigh]
            place[calf] = knee
            turn[calf] = aligned(f, Z, heel - knee, Z) @ rest_turn[calf]
            place[foot_] = heel
            turn[foot_] = rest_turn[foot_]
            place[toe] = heel + rest_place[toe] - rest_place[foot_]
            turn[toe] = rest_turn[toe]
        rows.append((turn, place))
    return rows, np.array(held)


bpy.ops.wm.read_factory_settings(use_empty=True)
taken = {move: motion(source / "anim" / f"{clip}.fbx", moves[move]) for move, clip in clips.items()}
people, levels, frames = [], [[], [], []], []
for person in cast:
    new, rig = load(source / "raw" / person["avatar"] / f"{person['avatar']}.fbx")
    body = max((o for o in new if o.type == "MESH"), key=lambda o: len(o.data.vertices))
    rest = [frame_of(rig.matrix_world @ rig.data.bones["Bip01 " + b].matrix_local) for b in bones]
    rest_turn, rest_place = np.array([r for r, _ in rest]), np.array([p for _, p in rest])
    each = {}
    for move, count in moves.items():
        # A tool that nobody holds shrinks to nothing.
        held = np.zeros((count, 3, 4))
        if move in clips:
            turns, places, _, long = taken[move]
            rows = posed(turns, places, rest_turn, rest_place, rest_place[0][1] / 0.898)
        else:
            rows, held = working(move, rest_turn, rest_place)
            long = seconds[move]
        frames.append(np.concatenate([matrices(rows, rest_turn, rest_place), held[:, None]], 1))
        each[move] = [0, round(long, 3)]
    for k, rows in enumerate(shapes(body, rig, person["avatar"], cells)):
        levels[k].append(np.concatenate([rows, tool_rows(person["tool"])]) if person["tool"] else rows)
    people.append({"name": person["name"], "job": person["job"], "moves": each, "joints": [*np.round(rest_place, 3).tolist(), [0, 0, 0]]})
    clear(new)
pack(people, levels, frames, moves, out / "crew.bin")
