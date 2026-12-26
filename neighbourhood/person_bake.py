"""Bakes the shapes of people from Microsoft Rocketbox for the viewer, all in one file.

Blender -b --factory-startup -P person_bake.py -- <rocketbox folder> <output folder> <name>…
A name with a + gets a file of its own that keeps every corner of the shape, for someone who is seen
from close by. For the others it also draws which part of the clothes can be dyed: `dyes/<name>.png`.
"""
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from people_rig import bones, clear, frame_of, load, pack, planes, quaternions, resting, shapes, shared, turned

source, out = map(Path, sys.argv[sys.argv.index("--") + 1 :][:2])
names = sys.argv[sys.argv.index("--") + 3 :]
triangles = [2600, 800, 220]
reference = "Male_Adult_20"


def fingers(rig):
    return [b.name for b in rig.data.bones if "Finger" in b.name and "Nub" not in b.name]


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


def crown(body, rig):
    """The bare skull above the brow, without hair: its middle, its top, and half its length and width."""
    world = np.array(body.matrix_world)
    skull = {v for p in body.data.polygons if "head" in body.data.materials[p.material_index].name for v in p.vertices}
    p = (np.array([body.data.vertices[v].co for v in skull]) @ world[:3, :3].T + world[:3, 3]) @ turned.T
    top = p[:, 1].max()
    p = p[(p[:, 1] > top - 0.1) & (p[:, 1] < top - 0.05)]
    low, high = p.min(0), p.max(0)
    return [round(float(v), 4) for v in ((low[0] + high[0]) / 2, top, (low[2] + high[2]) / 2, (high[0] - low[0]) / 2, (high[2] - low[2]) / 2)]


def lab(rgb):
    c = np.where(rgb > 0.04045, ((rgb + 0.055) / 1.055) ** 2.4, rgb / 12.92)
    x = c @ np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]]).T / [0.9505, 1, 1.089]
    f = np.where(x > 0.008856, np.cbrt(x), 7.787 * x + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def dyed(body, name):
    """Draws how much of the cloth around the chest each point of the picture has. Gives its usual light."""
    path = next(p for p in sorted((source / "raw" / name).glob("*body*.png")))
    picture = bpy.data.images.load(str(path))
    picture.scale(512, 512)
    rgb = np.array(picture.pixels[:], np.float32).reshape(512, 512, 4)[..., :3]
    seen = lab(rgb)
    groups = {g.index: g.name[6:] for g in body.vertex_groups}
    uv = np.array([l.uv for l in body.data.uv_layers.active.data])
    found = {"cloth": [], "skin": []}
    for p in body.data.polygons:
        if "body" not in body.data.materials[p.material_index].name:
            continue
        for l in p.loop_indices:
            v = body.data.vertices[body.data.loops[l].vertex_index]
            held = max(v.groups, key=lambda g: g.weight)
            bone = groups[held.group]
            kind = "cloth" if bone in ("Spine1", "Spine2") else "skin" if "Hand" in bone or "Finger" in bone else None
            if kind:
                x, y = (np.clip(uv[l] % 1.000001, 0, 0.999) * 512).astype(int)
                found[kind].append(seen[y, x])
    cloth, skin = (np.median(np.array(found[k]), 0) for k in ("cloth", "skin"))
    # Folds are lighter and darker, but keep their colour.
    off = lambda c: np.sqrt((((seen - c) * [0.45, 1, 1]) ** 2).sum(-1))
    much = np.clip((26 - off(cloth)) / 12, 0, 1) * np.clip((off(skin) - 7) / 6, 0, 1)
    light = (((rgb + 0.055) / 1.055) ** 2.4) @ [0.3, 0.59, 0.11]
    usual = float((light * much).sum() / max(1, much.sum()))
    sheet = bpy.data.images.new("dye", 512, 512)
    sheet.colorspace_settings.name = "Non-Color"
    sheet.pixels = np.repeat(much[..., None], 4, 2).ravel().tolist()
    sheet.alpha_mode = "NONE"
    sheet.filepath_raw, sheet.file_format = str(out / "dyes" / f"{name}.png"), "PNG"
    sheet.save()
    print("DYE", name, "share", round(float(much.mean()), 2), "light", round(usual, 3), "cloth", cloth.round(), "skin", skin.round())
    return round(usual, 4)


bpy.ops.wm.read_factory_settings(use_empty=True)
new, rig = load(source / "raw" / reference / f"{reference}.fbx")
usual = resting(rig)[0]
clear(new)
# How far each finger turns against its hand when people stand at ease.
new, rig = load(source / "anim" / "m_idle_neutral_01.max.fbx")
bpy.context.scene.frame_set(int(rig.animation_data.action.frame_range[0]))
eased = {n: frame_of(rig.matrix_world @ rig.pose.bones[n].matrix)[0] for n in [*fingers(rig), "Bip01 L Hand", "Bip01 R Hand"]}
clear(new)
(out / "dyes").mkdir(parents=True, exist_ok=True)
heads, parts = [], []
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
    if not fine:
        top, light = crown(body, rig), dyed(body, name)
    levels = [shared(rows) for rows in shapes(body, rig, name, [0] if fine else triangles, bones, len("Bip01 "))]
    head = {
        "name": name,
        "joints": np.round(rest_place, 4).tolist(),
        # How its bones lie at rest against those that the movements were kept on.
        "bind": np.round(quaternions(usual @ rest_turn.transpose(0, 2, 1)), 5).tolist(),
        "levels": [[len(r), len(k)] for r, k in levels],
    }
    mine = [planes(part) for level in levels for part in level]
    if fine:
        file = out / f"{name}-fine.bin"
        file.write_bytes(pack(head, *mine))
        print("FILE", file.name, file.stat().st_size)
    else:
        heads.append({**head, "crown": top, "light": light})
        parts += mine
    clear(new)
if heads:
    file = out / "cast.bin"
    file.write_bytes(pack({"people": heads}, *parts))
    print("FILE", file.name, file.stat().st_size, len(heads))
