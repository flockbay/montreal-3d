"""What the bakes of people share: the skeleton of Microsoft Rocketbox and how it bends."""
import gzip
import json
import math

import bpy
import numpy as np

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


def load(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=str(path))
    new = [o for o in bpy.data.objects if o not in before]
    rig = next(o for o in new if o.type == "ARMATURE")
    for bone in rig.data.bones:
        # Children have the same bones under another number.
        if bone.name.startswith("Bip02 "):
            bone.name = bone.name.replace("Bip02", "Bip01")
    return new, rig


def frame_of(matrix):
    m = np.array(matrix)
    r = turned @ m[:3, :3]
    return r / np.linalg.norm(r, axis=0), turned @ m[:3, 3]


def clear(objects):
    for o in objects:
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.outliner.orphans_purge(do_recursive=True)


def resting(rig):
    """How each bone lies and where it starts in the shape at rest."""
    rest = [frame_of(rig.matrix_world @ rig.data.bones["Bip01 " + b].matrix_local) for b in bones]
    return np.array([r for r, _ in rest]), np.array([p for _, p in rest])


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


def quaternions(turns):
    """Unit quaternions x, y, z, w of a list of rotations, whose signs follow each other."""
    m = np.asarray(turns)
    q = np.empty(m.shape[:-2] + (4,))
    for at in np.ndindex(m.shape[:-2]):
        r = m[at]
        k = np.array(
            [
                [r[0, 0] - r[1, 1] - r[2, 2], 0, 0, 0],
                [r[0, 1] + r[1, 0], r[1, 1] - r[0, 0] - r[2, 2], 0, 0],
                [r[0, 2] + r[2, 0], r[1, 2] + r[2, 1], r[2, 2] - r[0, 0] - r[1, 1], 0],
                [r[2, 1] - r[1, 2], r[0, 2] - r[2, 0], r[1, 0] - r[0, 1], np.trace(r)],
            ]
        )
        q[at] = np.linalg.eigh(k)[1][:, -1]
    first = q.reshape(-1, *q.shape[-2:]) if q.ndim > 2 else q[None]
    first[0][first[0][:, 3] < 0] *= -1
    for a, b in zip(first, first[1:]):
        b[(a * b).sum(-1) < 0] *= -1
    return q


def pack(head, *parts):
    """A header in words, then numbers, squeezed."""
    text = json.dumps(head, separators=(",", ":")).encode()
    text += b" " * (-(len(text) + 4) % 4)
    return gzip.compress(len(text).to_bytes(4, "little") + text + b"".join(parts), 9, mtime=0)


def folded(n):
    n = n / np.abs(n).sum(1, keepdims=True)
    p = n[:, [0, 2]].copy()
    low = n[:, 1] < 0
    q = p[low]
    p[low] = (1 - np.abs(q[:, ::-1])) * np.where(q < 0, -1, 1)
    return np.clip(np.round(p * 127), -127, 127).astype(int)


def shapes(body, rig, name, levels, bones, skip):
    """The body in each level, as numbers for the viewer. Bones are named after so many letters."""
    groups = {g.index: g.name for g in body.vertex_groups}
    home = {}
    for k, n in groups.items():
        bone = rig.data.bones.get(n)
        while bone and bone.name[skip:] not in bones:
            # Fingers go with the hand and the face with the head.
            bone = bone.parent
        home[k] = bones.index(bone.name[skip:]) if bone else 0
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
            kind[mine] = {"body": 0, "opacity": 1, "head": 2}[word]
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
