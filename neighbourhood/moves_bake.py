"""Bakes how people move, from Microsoft Rocketbox: every movement on one skeleton for the viewer.

Blender -b --factory-startup -P moves_bake.py -- <rocketbox folder> <output folder>
"""
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from people_rig import bones, clear, frame_of, load, pack, parents, quaternions, resting, riding

source, out = map(Path, sys.argv[sys.argv.index("--") + 1 :])
# Which recording each movement is, how many pictures a second it keeps, and whether it goes round.
moves = {
    "idle": ("m_idle_neutral_01", 6, True),
    "walk": ("m_walk_neutral", 30, True),
    "jog": ("m_run_neutral", 30, True),
    "sprint": ("m_run_fast_02", 30, True),
    "seated": ("m_sit_chair_breathe_01", 4, True),
    "leave": ("m_sit_stand_up_chair_left", 20, False),
    "enter": ("m_sit_down_chair_right", 20, False),
}
reference = "Male_Adult_20"
still = 0.45


def read(path, rate, loops):
    """Turns of every bone and places of the pelvis, and when each foot stands."""
    new, rig = load(path)
    first, last = map(int, rig.animation_data.action.frame_range)
    seconds = (last - first) / 30
    count = max(2, round(seconds * rate))
    turns, places, feet = [], [], []
    for k in range(count + 1):
        t = first + (last - first) * k / count
        bpy.context.scene.frame_set(int(t), subframe=t % 1)
        now = {b: frame_of(rig.matrix_world @ rig.pose.bones["Bip01 " + b].matrix) for b in bones}
        turns.append(np.array([now[b][0] for b in bones]))
        places.append(now["Pelvis"][1])
        feet.append([[now[f"{s} {b}"][1] for b in ("Foot", "Toe0")] for s in "LR"])
    clear(new)
    turns, places, feet = np.array(turns), np.array(places), np.array(feet)
    travel = places[-1] - places[0]
    pace = np.linalg.norm(np.gradient(feet[..., [0, 2]], seconds / count, axis=0), axis=-1)
    low = feet[..., 1] - feet[..., 1].min(0) < 0.035
    stands = (low & (pace < still)).any(-1)
    if loops:
        # The person stays in place, and the viewer moves them.
        turns, stands = turns[:-1], stands[:-1]
        reach = feet[:-1, 0, 0, 0] - places[:-1, 0]
        places = places[:-1] - np.arange(count)[:, None] / count * travel
        places[:, 0] -= places[:, 0].mean()
        places[:, 2] -= places[:, 2].mean()
        if abs(travel[0]) > 0.1:
            # Every round begins with the left foot in front.
            by = -int(reach.argmax())
            turns, places, stands = (np.roll(a, by, 0) for a in (turns, places, stands))
    return turns, places, travel, seconds, stands


bpy.ops.wm.read_factory_settings(use_empty=True)
new, rig = load(source / "raw" / reference / f"{reference}.fbx")
rest_turn, rest_place = resting(rig)
clear(new)
clips, turned_all, placed_all = {}, [], []


def keep(name, turns, places, seconds, travel=(0, 0, 0), stands=None, loops=True):
    q = quaternions(turns @ rest_turn.transpose(0, 2, 1))
    turned_all.append(np.round(q * 32767).astype("<i2"))
    placed_all.append(np.round(places * 8000).astype("<i2"))
    clips[name] = {
        "frames": len(q),
        "seconds": round(seconds, 3),
        "travel": [round(float(travel[0]), 3), round(float(travel[2]), 3)],
        "loops": loops,
    }
    if stands is not None and abs(travel[0]) + abs(travel[2]) > 0.05:
        clips[name]["stands"] = ["".join("01"[int(v)] for v in stands[:, f]) for f in (0, 1)]
    print("MOVE", name, clips[name])


for name, (clip, rate, loops) in moves.items():
    turns, places, travel, seconds, stands = read(source / "anim" / f"{clip}.max.fbx", rate, loops)
    keep(name, turns, places, seconds, travel, stands, loops)
rows = riding(rest_turn, rest_place, 16)
keep("ride", np.array([r for r, _ in rows]), np.array([p[0] for _, p in rows]), 1)
head = {
    "bones": bones,
    "parents": [bones.index(parents[b]) if parents[b] else -1 for b in bones],
    "joints": np.round(rest_place, 4).tolist(),
    "clips": clips,
}
file = out / "moves.bin"
file.write_bytes(pack(head, *(a.tobytes() for a in turned_all), *(a.tobytes() for a in placed_all)))
print("MOVES", file.stat().st_size, sum(c["frames"] for c in clips.values()))
