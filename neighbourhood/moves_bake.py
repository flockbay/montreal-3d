"""Bakes how people move, from Microsoft Rocketbox and, for getting up from the ground, from the motion
capture library of Carnegie Mellon University: every movement on one skeleton for the viewer.

Blender -b --factory-startup -P moves_bake.py -- <rocketbox folder> <folder of BVH files> <output folder>
"""
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import bvh
from people_rig import bones, clear, frame_of, load, pack, parents, quaternions, resting, riding

source, captured, out = map(Path, sys.argv[sys.argv.index("--") + 1 :])
# Which recording each movement is, how many pictures a second it keeps, and whether it goes round.
# Of a long one, the seconds from which and for how long it is kept. Its end flows into its start.
moves = {
    "idle": ("m_idle_neutral_01", 6, True),
    "walk": ("m_walk_neutral", 30, True),
    "jog": ("m_run_neutral", 30, True),
    "sprint": ("m_run_fast_02", 30, True),
    "seated": ("m_sit_chair_breathe_01", 4, True),
    "leave": ("m_sit_stand_up_chair_left", 20, False),
    "enter": ("m_sit_down_chair_right", 20, False),
    # Those who pass by.
    "walk m2": ("m_walk_neutral_02", 20, True),
    "walk f": ("f_walk_neutral", 20, True),
    "walk f2": ("f_walk_neutral_02", 20, True),
    "stroll m": ("m_walk_stroll_01", 20, True),
    "stroll f": ("f_walk_stroll_01", 20, True),
    "slow": ("m_walk_slow_01", 20, True),
    "run f": ("f_run_neutral", 20, True),
    "idle f": ("f_idle_neutral_01", 6, True, 1, 9),
    "wait": ("m_idle_waiting_01", 6, True, 0, 9),
    "talk m": ("m_gestic_talk_neutral_02", 10, True, 2, 9),
    "talk f": ("f_gestic_talk_neutral_02", 10, True, 2, 9),
    "listen": ("f_gestic_listen_neutral_01", 6, True, 1, 9),
    "phone": ("m_cell_phone_textmessage", 6, True, 4, 7),
    "seated f": ("f_sit_chair_breathe_01", 4, True, 0, 6),
    "walk m3": ("m_walk_neutral_03", 20, True),
    "brisk m": ("m_walk_fast_01", 20, True),
    "brisk m2": ("m_walk_fast_02", 20, True),
    "swagger m": ("m_walk_cool_01", 20, True),
    "swagger m2": ("m_walk_cool_02", 20, True),
    "stroll m2": ("m_walk_stroll_02", 20, True),
    "slow m2": ("m_walk_slow_02", 20, True),
    "silly m": ("m_walk_funny_01", 20, True),
    "drunk m": ("m_walk_drunk", 15, True),
    "run slow m": ("m_run_slow_01", 20, True),
    "walk f3": ("f_walk_neutral_03", 20, True),
    "walk f4": ("f_walk_neutral_04", 20, True),
    "brisk f": ("f_walk_fast_01", 20, True),
    "brisk f2": ("f_walk_fast_02", 20, True),
    "swagger f": ("f_walk_cool_01", 20, True),
    "proud f": ("f_walk_self-assured", 20, True),
    "stroll f2": ("f_walk_stroll_02", 20, True),
    "slow f": ("f_walk_slow_01", 20, True),
    "silly f": ("f_walk_funny_01", 20, True),
    "drunk f": ("f_walk_drunk", 15, True),
    "run slow f": ("f_run_slow_01", 20, True),
    "wait f": ("f_idle_waiting_01", 6, True, 0, 9),
    "talk m2": ("m_gestic_talk_excited_01", 12, True, 0, 9),
    "talk m3": ("m_gestic_talk_relaxed_01", 10, True, 0, 9),
    "talk f2": ("f_gestic_talk_excited_01", 12, True, 0, 9),
    "listen m": ("m_gestic_listen_neutral_01", 6, True, 0, 9),
    "laugh m": ("m_gestic_laugh_loud", 12, True, 0, 6),
    "laugh f": ("f_gestic_laugh_loud", 12, True, 0, 6),
    "music": ("m_headphones_idle", 10, True, 0, 8),
    "phone f": ("f_cell_phone_textmessage", 6, True, 3, 7),
    "call f": ("f_cell_phone_talk_01", 8, True, 3, 6),
    "dance m": ("m_dancing_silly", 15, True, 1, 8),
    "dance m2": ("m_dancing_cool", 15, True, 1, 8),
    "dance f": ("f_dancing_neutral", 15, True, 1, 8),
    "dance f2": ("f_dancing_silly", 15, True, 1, 8),
    "sway": ("m_idle_drunk_01", 8, True, 0, 9),
    # What someone does for a moment while they stand.
    "look m": ("m_idle_look_around_01", 10, False),
    "look m2": ("m_idle_look_around_02", 10, False),
    "look f": ("f_idle_look_around_01", 10, False),
    "stretch": ("m_idle_stretch_arms_01", 12, False),
    "yawn": ("m_idle_yawn_01", 12, False),
    "leg": ("m_idle_shake_leg_01", 12, False),
    "scratch": ("m_idle_scratch_head_01", 12, False),
    "face": ("m_idle_touch_face_01", 12, False),
    "hair": ("f_idle_touch_hair_01", 12, False),
    # Around a fall.
    "bruised": ("m_walk_bruised", 20, True),
    "dust": ("m_idle_dust_01", 12, True, 0, 5),
    "angry": ("m_gestic_listen_angry_01", 12, True, 0, 6),
    "call": ("m_cell_phone_talk_01", 8, True, 3, 6),
    "film": ("m_take_picture", 12, False),
    "crouch": ("m_crouch_idle", 6, True, 0, 6),
}
# Getting up: the recording, and the seconds between which it is kept.
rises = {"rise front": ("140_01", 1.3, 5.1), "rise back": ("140_08", 1.0, 5.8)}
reference = "Male_Adult_20"
still = 0.45
# How much higher the feet of the woman who was recorded stand than the ground, in metres.
heels = 0.027
fade = 1


def slerped(a, b, t):
    """Turns between two lists of them."""
    m = a * (1 - t) + b * t
    u, _, v = np.linalg.svd(m)
    return u @ v


def read(path, rate, loops, begin=0, most=None):
    """Turns of every bone and places of the pelvis, and when each foot stands."""
    new, rig = load(path)
    first, last = map(int, rig.animation_data.action.frame_range)
    part = most and most + fade < (last - first) / 30 - begin
    if part:
        first += round(begin * 30)
        last = first + round((most + fade) * 30)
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
    if path.name.startswith("f_") and "_sit_" not in path.name:
        places[:, 1] -= heels
    if part:
        # What comes after the end leads back to the start.
        over = round(fade * rate)
        count -= over
        seconds = count / rate
        for k in range(over + 1):
            t = k / over
            t = t * t * (3 - 2 * t)
            ends = slerped(turns[count + k], turns[k], t)
            turns[k], places[k] = ends, places[count + k] * (1 - t) + places[k] * t
        turns, places, feet = turns[: count + 1], places[: count + 1], feet[: count + 1]
        turns[count], places[count] = turns[0], places[0]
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


twins = {
    **{"Pelvis": "Hips", "Spine": "LowerBack", "Spine1": "Spine", "Spine2": "Spine1", "Neck": "Neck", "Head": "Head"},
    **{
        f"{side[0]} {b}": f"{side}{twin}"
        for side in ("Left", "Right")
        for b, twin in [("Clavicle", "Shoulder"), ("UpperArm", "Arm"), ("Forearm", "ForeArm"), ("Hand", "Hand")]
        + [("Thigh", "UpLeg"), ("Calf", "Leg"), ("Foot", "Foot"), ("Toe0", "ToeBase")]
    },
}


def least(a, b):
    """The least turn from one direction to another."""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v, c = np.cross(a, b), a @ b
    m = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + m + m @ m / (1 + c)


def rise(path, begin, end, rate):
    """Someone who gets up from the ground. At the end they stand at the middle and look ahead."""
    names, against, at, speed = bvh.read(path)
    own = [names.index(twins[b]) for b in bones]
    frames = 1 + np.round(np.arange(begin, end, 1 / rate) * speed).astype(int)
    turns = against[frames][:, own]
    for k, b in enumerate(bones):
        tip = {"UpperArm": "Forearm", "Forearm": "Hand", "Thigh": "Calf", "Calf": "Foot"}.get(b[2:])
        if tip:
            # Both libraries rest with their arms and legs in other places.
            t = bones.index(f"{b[0]} {tip}")
            turns[:, k] = turns[:, k] @ least(rest_place[t] - rest_place[k], at[0, own[t]] - at[0, own[k]])
        elif b[2:] == "Hand":
            turns[:, k] = turns[:, k - 1]
    ahead = turns[-1, 0] @ [1, 0, 0]
    a = np.arctan2(ahead[2], ahead[0])
    level = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
    size = rest_place[0][1] / at[frames[-1], own[0], 1] * 0.97
    places = (at[frames, own[0]] - at[frames[-1], own[0]] * [1, 0, 1]) * size @ level.T
    turns = level @ turns
    # The lowest joint of every picture touches the ground.
    low = []
    for t, place in zip(turns, places):
        spots = [place]
        for k, b in enumerate(bones[1:], 1):
            c = bones.index(parents[b])
            spots.append(spots[c] + t[c] @ (rest_place[k] - rest_place[c]))
        low.append(min(p[1] for p in spots))
    low = np.convolve(np.pad(low, 3, "edge"), np.ones(7) / 7, "valid")
    places[:, 1] -= low - np.minimum(low.max(), 0.05)
    return turns @ rest_turn, places, len(frames) / rate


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


for name, (clip, rate, loops, *window) in moves.items():
    turns, places, travel, seconds, stands = read(source / "anim" / f"{clip}.max.fbx", rate, loops, *window)
    keep(name, turns, places, seconds, travel, stands, loops)
for name, (file, begin, end) in rises.items():
    turns, places, seconds = rise(captured / f"{file}.bvh", begin, end, 20)
    keep(name, turns, places, seconds, loops=False)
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
