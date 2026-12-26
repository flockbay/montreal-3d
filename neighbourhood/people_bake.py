"""Bakes walking, standing, running and cycling people from Microsoft Rocketbox for the viewer.

Blender -b --factory-startup -P people_bake.py -- <people folder> <output folder>
The folder holds raw/<avatar>/ with the model and its colour pictures, and anim/ with the motions.
"""
import gzip
import json
import math
import subprocess
import sys
from pathlib import Path

import bpy
import numpy as np

source, out = map(Path, sys.argv[sys.argv.index("--") + 1 :])
# Forward is x, up is y and the right hand is towards z.
turned = np.array([[0, -1, 0], [0, 0, 1], [-1, 0, 0]], float)
sides = ["Clavicle", "UpperArm", "Forearm", "Hand", "Thigh", "Calf", "Foot", "Toe0"]
bones = ["Pelvis", "Spine", "Spine1", "Spine2", "Neck", "Head"] + [
    f"{s} {b}" for s in "LR" for b in sides
]
parents = {b: b for b in bones}
parents.update({"Spine": "Pelvis", "Spine1": "Spine", "Spine2": "Spine1", "Neck": "Spine2", "Head": "Neck"})
for s in "LR":
    chain = ["Neck"] + [f"{s} {b}" for b in sides[:4]]
    legs = ["Pelvis"] + [f"{s} {b}" for b in sides[4:]]
    for line in (chain, legs):
        parents.update({b: a for a, b in zip(line, line[1:])})
parents["Pelvis"] = None
triangles = [2600, 800, 220]
moves = {"walk": 24, "idle": 40, "run": 16, "ride": 16}
seconds = {"walk": 1.2, "idle": 8, "run": 0.8, "ride": 1}


def load(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=str(path))
    new = [o for o in bpy.data.objects if o not in before]
    rig = next(o for o in new if o.type == "ARMATURE")
    return new, rig


def frame_of(matrix):
    m = np.array(matrix)
    r = turned @ m[:3, :3]
    return r / np.linalg.norm(r, axis=0), turned @ m[:3, 3]


def clear(objects):
    for o in objects:
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.outliner.orphans_purge(do_recursive=True)


def motion(path, count):
    """Turns of every bone and places of the pelvis, over one round without its last frame."""
    new, rig = load(path)
    first, last = map(int, rig.animation_data.action.frame_range)
    turns, places = [], []
    for k in range(count):
        t = first + (last - first) * k / count
        bpy.context.scene.frame_set(int(t), subframe=t % 1)
        read = {b: frame_of(rig.matrix_world @ rig.pose.bones["Bip01 " + b].matrix) for b in bones}
        turns.append(np.array([read[b][0] for b in bones]))
        places.append(read["Pelvis"][1])
    bpy.context.scene.frame_set(last)
    end = frame_of(rig.matrix_world @ rig.pose.bones["Bip01 Pelvis"].matrix)[1]
    places = np.array(places)
    travel = float(end[0] - places[0][0])
    # The person stays in place, and the viewer moves them.
    places[:, 0] -= places[0][0] + travel * np.arange(count) / count
    places[:, 2] -= places[:, 2].mean()
    clear(new)
    return np.array(turns), places, abs(travel), (last - first) / 30


def aligned(u0, h0, u1, h1):
    def basis(u, h):
        u = u / np.linalg.norm(u)
        h = h - u * (h @ u)
        h /= np.linalg.norm(h)
        return np.array([u, h, np.cross(u, h)]).T

    return basis(u1, h1) @ basis(u0, h0).T


def bend(a, c, first, second, pole):
    """Where the middle joint of two bones goes, bent towards the pole."""
    way = c - a
    far = min(np.linalg.norm(way), (first + second) * 0.998)
    way /= np.linalg.norm(way)
    along = (first**2 - second**2 + far**2) / (2 * far)
    out = pole - way * (pole @ way)
    out /= np.linalg.norm(out)
    return a + way * along + out * math.sqrt(max(0, first**2 - along**2)), a + way * far


def about_z(angle):
    c, s = math.cos(angle), math.sin(angle)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.0]])


def riding(rest_turn, rest_place, count):
    """Someone on the viewer's bicycle: saddle, pedals and grips are where it has them."""
    i = {b: k for k, b in enumerate(bones)}
    rows = []
    for k in range(count):
        turn, place = rest_turn.copy(), rest_place.copy()
        phase = 2 * math.pi * k / count
        seat = np.array([-0.235, 1.0, 0.006 * math.sin(phase)])
        lean = {"Pelvis": 0.2, "Spine": 0.4, "Spine1": 0.52, "Spine2": 0.6, "Neck": 0.32, "Head": 0.08}
        for b, angle in lean.items():
            turn[i[b]] = about_z(-angle) @ rest_turn[i[b]]
        place[0] = seat
        for b in list(lean)[1:]:
            p = i[parents[b]]
            place[i[b]] = place[p] + turn[p] @ rest_turn[p].T @ (rest_place[i[b]] - rest_place[p])
        for s, side in (("L", -1), ("R", 1)):
            clav, up, fore, hand = (i[f"{s} {b}"] for b in sides[:4])
            chest = i["Spine2"]
            moved = turn[chest] @ rest_turn[chest].T
            turn[clav] = moved @ rest_turn[clav]
            place[clav] = place[chest] + moved @ (rest_place[clav] - rest_place[chest])
            place[up] = place[clav] + moved @ (rest_place[up] - rest_place[clav])
            grip = np.array([0.25, 1.03, side * 0.25])
            u, f = rest_place[fore] - rest_place[up], rest_place[hand] - rest_place[fore]
            elbow, wrist = bend(place[up], grip, np.linalg.norm(u), np.linalg.norm(f), np.array([-0.3, -0.8, side * 0.7]))
            hinge = np.cross(u, f)
            bent = np.cross(elbow - place[up], wrist - elbow)
            if np.linalg.norm(bent) < 1e-4:
                bent = hinge
            turn[up] = aligned(u, hinge, elbow - place[up], bent) @ rest_turn[up]
            place[fore] = elbow
            held = aligned(f, hinge, wrist - elbow, bent)
            turn[fore] = held @ rest_turn[fore]
            place[hand] = wrist
            turn[hand] = about_z(-0.25) @ held @ rest_turn[hand]

            thigh, calf, foot, toe = (i[f"{s} {b}"] for b in sides[4:])
            place[thigh] = place[0] + about_z(-0.12) @ (rest_place[thigh] - rest_place[0])
            a = phase + (math.pi if side < 0 else 0)
            # The pedals turn clockwise seen from the right.
            pedal = np.array([-0.08 + 0.165 * math.sin(a), 0.29 + 0.165 * math.cos(a), side * 0.115])
            tip = -0.16 - 0.14 * math.sin(a)
            tilt = about_z(tip)
            ball = rest_place[toe] - rest_place[foot]
            ball = np.array([ball[0] * 0.95, -rest_place[foot][1] - 0.015, 0])
            ankle = pedal - tilt @ ball
            u, f = rest_place[calf] - rest_place[thigh], rest_place[foot] - rest_place[calf]
            knee, heel = bend(place[thigh], ankle, np.linalg.norm(u), np.linalg.norm(f), np.array([1, 0.25, side * 0.08]))
            across = np.array([0, 0, 1.0])
            turn[thigh] = aligned(u, across, knee - place[thigh], across) @ rest_turn[thigh]
            place[calf] = knee
            turn[calf] = aligned(f, across, heel - knee, across) @ rest_turn[calf]
            place[foot] = heel
            turn[foot] = tilt @ rest_turn[foot]
            place[toe] = heel + tilt @ (rest_place[toe] - rest_place[foot])
            turn[toe] = tilt @ rest_turn[toe]
        rows.append((turn, place))
    return rows


def posed(turns, places, rest_turn, rest_place, grow):
    """The motion of one skeleton on the bones of another."""
    rows = []
    for turn, seat in zip(turns, places):
        place = np.zeros_like(rest_place)
        for k, b in enumerate(bones):
            if parents[b] is None:
                place[k] = seat * [grow, grow, grow]
                continue
            p = bones.index(parents[b])
            place[k] = place[p] + turn[p] @ rest_turn[p].T @ (rest_place[k] - rest_place[p])
        rows.append((turn, place))
    return rows


def matrices(rows, rest_turn, rest_place):
    """What takes a point of the resting body to where a frame has it: three rows for each bone."""
    out = []
    for turn, place in rows:
        r = turn @ rest_turn.transpose(0, 2, 1)
        t = place - np.einsum("bij,bj->bi", r, rest_place)
        out.append(np.concatenate([r, t[:, :, None]], 2))
    return np.array(out)


def kept(name):
    return name[6:] in bones


def folded(n):
    n = n / np.abs(n).sum(1, keepdims=True)
    p = n[:, [0, 2]].copy()
    low = n[:, 1] < 0
    q = p[low]
    p[low] = (1 - np.abs(q[:, ::-1])) * np.where(q < 0, -1, 1)
    return np.clip(np.round(p * 127), -127, 127).astype(int)


# Each person has a sheet of two by three: the clothes above, the head and the hair below.
cells = {"body": (0, 0, 1, 2 / 3), "head": (0, 2 / 3, 0.5, 1 / 3), "opacity": (0.5, 2 / 3, 0.5, 1 / 3)}


def pair(a, b):
    return (a.astype(int) & 255) << 8 | (b.astype(int) & 255)


def shapes(body, rig, name, cells=cells):
    """The body in each level, as numbers for the viewer."""
    groups = {g.index: g.name for g in body.vertex_groups}
    home = {}
    for k, n in groups.items():
        bone = rig.data.bones.get(n)
        while bone and not kept(bone.name):
            # Fingers go with the hand and the face with the head.
            bone = bone.parent
        home[k] = bones.index(bone.name[6:]) if bone else 0
    rows = []
    for most in triangles:
        copy = body.copy()
        copy.data = body.data.copy()
        bpy.context.collection.objects.link(copy)
        for m in list(copy.modifiers):
            copy.modifiers.remove(m)
        thin = copy.modifiers.new("thin", "DECIMATE")
        thin.ratio = min(1, most / sum(len(p.vertices) - 2 for p in copy.data.polygons))
        thin.use_collapse_triangulate = True
        mesh = copy.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        mesh.calc_loop_triangles()
        world = np.array(body.matrix_world)
        where = np.array([v.co for v in mesh.vertices]) @ world[:3, :3].T + world[:3, 3]
        where = where @ turned.T
        weights = np.zeros((len(mesh.vertices), len(bones)))
        for v in mesh.vertices:
            for g in v.groups:
                weights[v.index, home[g.group]] += g.weight
        order = np.argsort(-weights, 1)[:, :4]
        held = np.take_along_axis(weights, order, 1)
        held /= held.sum(1, keepdims=True)
        held = np.round(held * 127).astype(int)
        held[:, 0] += 127 - held.sum(1)
        way = np.linalg.inv(world[:3, :3]).T
        ids = np.array([t.loops for t in mesh.loop_triangles]).ravel()
        corner = np.array([l.vertex_index for l in mesh.loops])[ids]
        normal = np.array([n.vector for n in mesh.corner_normals])[ids] @ way.T @ turned.T
        fold = folded(normal)
        uv = np.array([l.uv for l in mesh.uv_layers.active.data])[ids]
        part = np.array([mesh.materials[t.material_index].name.split(".")[0] for t in mesh.loop_triangles]).repeat(3)
        cell = np.zeros_like(uv)
        kind = np.zeros(len(ids), int)
        for word, (x, y, w, h) in cells.items():
            mine = np.char.find(part, word) >= 0
            u, v = uv[mine, 0] % 1.000001, 1 - uv[mine, 1] % 1.000001
            cell[mine] = np.stack([x + np.clip(u, 0.004, 0.996) * w, y + np.clip(v, 0.004, 0.996) * h], 1)
            kind[mine] = word == "opacity"
        o, w = order[corner], held[corner]
        fields = np.stack(
            [
                *np.round(where[corner] * 8000).astype(int).T,
                pair(fold[:, 0], fold[:, 1]),
                *np.round(cell * 32767).astype(int).T,
                pair(o[:, 0], o[:, 1]),
                pair(o[:, 2], o[:, 3]),
                pair(w[:, 0], w[:, 1]),
                pair(w[:, 2], w[:, 3]),
                kind,
                np.zeros(len(ids), int),
            ],
            1,
        )
        rows.append(fields.astype(np.uint16).astype(np.int16))
        print(name, most, len(ids) // 3, "tall", round(float(where[:, 1].max()), 2))
        copy.to_mesh_clear()
        clear([copy])
    return rows


def pack(people, levels, frames, moves, path):
    """Writes everyone into one file. Corners that are alike are written once, in the order they are first used."""

    def shared(rows):
        _, first, which = np.unique(rows, axis=0, return_index=True, return_inverse=True)
        rank = np.argsort(np.argsort(first))
        return rows[np.sort(first)], rank[which.ravel()][:, None]

    def planes(rows):
        """Like numbers side by side, each less the one before, which packs well."""
        steps = np.diff(rows.astype(int), axis=0, prepend=0)
        return steps.astype(np.uint16).T.tobytes()

    levels = [[shared(rows) for rows in level] for level in levels]
    poses = np.concatenate(frames).astype(np.float16)
    head = {
        "people": people,
        "bones": poses.shape[1],
        "moves": moves,
        "levels": [[[len(r), len(k)] for r, k in level] for level in levels],
    }
    text = json.dumps(head, separators=(",", ":")).encode()
    text += b" " * (-(len(text) + 4) % 4)
    packed = len(text).to_bytes(4, "little") + text + poses.tobytes()
    packed += b"".join(planes(part) for level in levels for shape in level for part in shape)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(gzip.compress(packed, 9, mtime=0))
    print(path.name, path.stat().st_size, poses.shape)


def bake():
    cast = sorted(p.name for p in (source / "raw").iterdir() if p.is_dir())
    bpy.ops.wm.read_factory_settings(use_empty=True)
    clips = {}
    for path in sorted((source / "anim").glob("*.fbx")):
        for word in ("walk", "idle", "run"):
            if word in path.stem:
                clips[path.stem] = motion(path, moves[word])
    print({k: (round(v[2], 2), round(v[3], 2)) for k, v in clips.items()})
    people, levels, frames = [], [[] for _ in triangles], []
    for name in cast:
        new, rig = load(source / "raw" / name / f"{name}.fbx")
        body = max((o for o in new if o.type == "MESH"), key=lambda o: len(o.data.vertices))
        rest = [frame_of(rig.matrix_world @ rig.data.bones["Bip01 " + b].matrix_local) for b in bones]
        rest_turn, rest_place = np.array([r for r, _ in rest]), np.array([p for _, p in rest])
        sex = name[0].lower()
        of = lambda word: [k for k in sorted(clips) if k.startswith(sex) and word in k]
        walk = of("walk")[len(people) % len(of("walk"))]
        each = {}
        leg = rest_place[0][1]
        for move, clip in (("walk", walk), ("idle", of("idle")[0]), ("run", of("run")[0])):
            turns, places, travel, long = clips[clip]
            grow = leg / 0.898
            rows = posed(turns, places, rest_turn, rest_place, grow)
            frames.append(matrices(rows, rest_turn, rest_place))
            each[move] = [round(travel * grow, 3), round(long, 3)]
        frames.append(matrices(riding(rest_turn, rest_place, moves["ride"]), rest_turn, rest_place))
        for k, rows in enumerate(shapes(body, rig, name)):
            levels[k].append(rows)
        people.append({"name": name, "moves": each, "joints": np.round(rest_place, 3).tolist()})
        clear(new)
    pack(people, levels, frames, moves, out / "people.bin")


if __name__ == "__main__":
    bake()
