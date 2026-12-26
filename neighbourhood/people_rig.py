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
