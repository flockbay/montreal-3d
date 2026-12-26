"""Bakes the two dogs of Microsoft Rocketbox for the viewer, on as many bones as people have.

Blender -b --factory-startup -P dogs_bake.py -- <rocketbox folder> <output folder>
"""
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from people_rig import clear, frame_of, load, pack, planes, shapes, shared

source, out = map(Path, sys.argv[sys.argv.index("--") + 1 :][:2])
dogs = {"Dog_Beagle_01": "beagle ", "Dog_GermanShepard_01": "dog "}
# The front legs stand where people have arms, and the tail takes the place of the collarbones.
bones = ["Pelvis", "Spine", "Spine1", "Spine2", "Neck1", "Head"]
bones += ["Tail", "L UpperArm", "L Forearm", "L Hand", "L Thigh", "L Calf", "L Foot", "L Toe0"]
bones += ["Tail2", "R UpperArm", "R Forearm", "R Hand", "R Thigh", "R Calf", "R Foot", "R Toe0"]
triangles = [1400, 420, 120]
bpy.ops.wm.read_factory_settings(use_empty=True)
heads, parts = [], []
for name, prefix in dogs.items():
    new, rig = load(source / "raw" / name / f"{name}.fbx")
    body = max((o for o in new if o.type == "MESH"), key=lambda o: len(o.data.vertices))
    for m in body.data.materials:
        m.name = "body"
    place = [frame_of(rig.matrix_world @ rig.data.bones[prefix + b].matrix_local)[1] for b in bones]
    levels = [shared(rows) for rows in shapes(body, rig, name, triangles, bones, len(prefix))]
    heads.append({"name": name, "joints": np.round(place, 4).tolist(), "bind": [[0, 0, 0, 1]] * len(bones), "levels": [[len(r), len(k)] for r, k in levels]})
    parts += [planes(part) for level in levels for part in level]
    clear(new)
file = out / "dogs.bin"
file.write_bytes(pack({"people": heads}, *parts))
print("FILE", file.name, file.stat().st_size)
