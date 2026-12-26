"""Bakes the shapes of people from Microsoft Rocketbox for the viewer, a file for each.

Blender -b --factory-startup -P person_bake.py -- <rocketbox folder> <output folder> <name>…
A name with a + keeps every corner of the shape, for someone who is seen from close by.
"""
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from people_rig import bones, clear, frame_of, load, pack, quaternions, resting, turned

source, out = map(Path, sys.argv[sys.argv.index("--") + 1 :][:2])
names = sys.argv[sys.argv.index("--") + 3 :]
triangles = [2600, 800, 220]
reference = "Male_Adult_20"


def kept(name):
    return name[6:] in bones


def fingers(rig):
    return [b.name for b in rig.data.bones if "Finger" in b.name and "Nub" not in b.name]


def folded(n):
    n = n / np.abs(n).sum(1, keepdims=True)
    p = n[:, [0, 2]].copy()
    low = n[:, 1] < 0
    q = p[low]
    p[low] = (1 - np.abs(q[:, ::-1])) * np.where(q < 0, -1, 1)
    return np.clip(np.round(p * 127), -127, 127).astype(int)


def curl(body, rig, held):
    """Closes the hands of the resting body a little, the way people hold them."""
    world = np.array(body.matrix_world)
    back = np.linalg.inv(world)
    rest = {b.name: frame_of(rig.matrix_world @ b.matrix_local) for b in rig.data.bones}
    way = {}
    for name in sorted(fingers(rig), key=len):
        up = rig.data.bones[name].parent.name
        hand = up if not up in way else None
        turn = held[name]
        start = rest[name][1]
        if hand is None:
            r, p = way[up]
            start = p + r @ (start - rest[up][1])
        way[name] = turn, start
    index = {g.name: g.index for g in body.vertex_groups}
    of = {index[n]: n for n in way if n in index}
    for v in body.data.vertices:
        mine = [(of[g.group], g.weight) for g in v.groups if g.group in of]
        share = sum(w for _, w in mine)
        if share < 0.01:
            continue
        p = turned @ (world[:3, :3] @ np.array(v.co) + world[:3, 3])
        total = sum(g.weight for g in v.groups)
        moved = p * (total - share)
        for name, w in mine:
            r, start = way[name]
            moved = moved + w * (start + r @ (p - rest[name][1]))
        q = turned.T @ (moved / total)
        v.co = back[:3, :3] @ q + back[:3, 3]


def shapes(body, rig, name, levels):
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
    for most in levels:
        copy = body.copy()
        copy.data = body.data.copy()
        bpy.context.collection.objects.link(copy)
        for m in list(copy.modifiers):
            copy.modifiers.remove(m)
        whole = sum(len(p.vertices) - 2 for p in copy.data.polygons)
        if most and most < whole:
            thin = copy.modifiers.new("thin", "DECIMATE")
            thin.ratio = most / whole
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
        # Each person has a sheet of two by three: the clothes above, the head and the hair below.
        for word, (x, y, w, h) in {"body": (0, 0, 1, 2 / 3), "head": (0, 2 / 3, 0.5, 1 / 3), "opacity": (0.5, 2 / 3, 0.5, 1 / 3)}.items():
            mine = np.char.find(part, word) >= 0
            u, v = uv[mine, 0] % 1.000001, 1 - uv[mine, 1] % 1.000001
            cell[mine] = np.stack([x + np.clip(u, 0.004, 0.996) * w, y + np.clip(v, 0.004, 0.996) * h], 1)
            kind[mine] = word == "opacity"
        pair = lambda a, b: (a.astype(int) & 255) << 8 | (b.astype(int) & 255)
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
        print("SHAPE", name, most, len(ids) // 3, "of", whole, "tall", round(float(where[:, 1].max()), 2))
        copy.to_mesh_clear()
        clear([copy])
    return rows


def shared(rows):
    """Corners that are alike are written once, in the order they are first used."""
    _, first, which = np.unique(rows, axis=0, return_index=True, return_inverse=True)
    rank = np.argsort(np.argsort(first))
    return rows[np.sort(first)], rank[which.ravel()][:, None]


def planes(rows):
    """Like numbers side by side, each less the one before, which packs well."""
    steps = np.diff(rows.astype(int), axis=0, prepend=0)
    return steps.astype(np.uint16).T.tobytes()


bpy.ops.wm.read_factory_settings(use_empty=True)
new, rig = load(source / "raw" / reference / f"{reference}.fbx")
usual = resting(rig)[0]
clear(new)
# How far each finger turns against its hand when people stand at ease.
new, rig = load(source / "anim" / "m_idle_neutral_01.max.fbx")
bpy.context.scene.frame_set(int(rig.animation_data.action.frame_range[0]))
eased = {n: frame_of(rig.matrix_world @ rig.pose.bones[n].matrix)[0] for n in [*fingers(rig), "Bip01 L Hand", "Bip01 R Hand"]}
clear(new)
out.mkdir(parents=True, exist_ok=True)
for name in names:
    fine = name.endswith("+")
    name = name.rstrip("+")
    new, rig = load(source / "raw" / name / f"{name}.fbx")
    body = max((o for o in new if o.type == "MESH"), key=lambda o: len(o.data.vertices))
    rest_turn, rest_place = resting(rig)
    lie = lambda n: frame_of(rig.matrix_world @ rig.data.bones[n].matrix_local)[0]
    held = {}
    for n in fingers(rig):
        hand = n[:8] + "Hand"
        held[n] = (eased[hand] @ lie(hand).T).T @ eased[n] @ lie(n).T
    curl(body, rig, held)
    levels = [shared(rows) for rows in shapes(body, rig, name, [0] if fine else triangles)]
    head = {
        "name": name,
        "joints": np.round(rest_place, 4).tolist(),
        # How its bones lie at rest against those that the movements were kept on.
        "bind": np.round(quaternions(usual @ rest_turn.transpose(0, 2, 1)), 5).tolist(),
        "levels": [[len(r), len(k)] for r, k in levels],
    }
    file = out / f"{name}{'-fine' if fine else ''}.bin"
    file.write_bytes(pack(head, *(planes(part) for level in levels for part in level)))
    print("FILE", file.name, file.stat().st_size, "bind", round(float(np.degrees(2 * np.arccos(np.clip(np.abs(np.array(head["bind"])[:, 3]).min(), 0, 1)))), 1))
    clear(new)
