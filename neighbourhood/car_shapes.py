"""Takes a car out of its Blender or glTF file: triangles by part, forward along x, up along y.

    blender -b --factory-startup -P neighbourhood/car_shapes.py -- <model> <source> <out.bin>

A model's rules say which part each object and material belongs to; the first that fits decides.
What fits none is told, so that nothing goes missing unnoticed.
"""

import json
import re
import sys

import bpy
import numpy as np

# The same names as in street/app/villeray/carModels.ts.
PARTS = [
    "paint", "glass", "lens", "red", "tyre", "rim", "plate", "inside", "trim",
    "gloss", "chrome", "lamp", "glow", "amber", "taxi", "disc", "mirror", "bulb",
]

# A source without telling names: its materials are shown one by one.
MATERIALS = None

# Rules read "object|material", without regard to case. None leaves something out: badges,
# makers' names, engines, brake calipers and whatever else nobody sees.
RULES = {
    "camry": [
        (r"toyota|0cce7|roof_lights|lightsholher|breakes|rear_brakes|chassis|exhaust\|black|front_grill\|chrome", None),
        (r"roof_window", "gloss"),
        (r"^roof\|bamper|doors_inside\|interior", "gloss"),
        (r"wheel_disc", "rim"), (r"^tire", "tyre"), (r"brake_disc", "disc"),
        (r"^windows", "glass"), (r"light_glass|lower_lights\|widows", "lens"),
        (r"back_lights_glass\|red", "red"), (r"back_lights_glass", "lens"),
        (r"\|red__light", "bulb"), (r"\|orangeglass", "amber"), (r"\|light\.00", "glow"),
        (r"(front_lights|back_light|lower_lights)\|chrome", "lamp"),
        (r"mirrors\.001", "mirror"),
        (r"interior|seats|doors_inside|cover\|", "inside"),
        (r"carpaint", "paint"), (r"roof_plastic|door_chrome", "gloss"),
        (r"metal\.002", "gloss"), (r"chrome", "chrome"), (r".", "trim"),
    ],
    "escape": [
        (r"0cce7|chassis|cube\.002|cube\.003|plane\.026|plane\.050|plane\.008|plane\.053|plane\.052", None),
        (r"circle\.00[1359]", "rim"), (r"vert\.00[4578]", "disc"), (r"plane\.046", "gloss"), (r"\|wheel", "tyre"), (r"vert\.", "tyre"),
        (r"plane\.0(20|30|31|17)\|", "glass"), (r"plane\.0(10|24|22)\|", "red"),
        (r"plane\.004|plane\.065|circle\|glass", "lens"),
        (r"plane\.068", "mirror"), (r"plane\.029", "mirror"),
        (r"plane\.0(21|23|09)\||circle\|", "lamp"),
        (r"\|int|circle\.00[24]", "inside"), (r"plane\.0(33|43|47)", "inside"),
        (r"carpaint", "paint"), (r"metal", "chrome"), (r".", "trim"),
    ],
    "pickup": [
        (r"subdiv#130|subdiv#20\|", None), (r"^tire", "tyre"), (r"^rim", "rim"),
        (r"^disc\|disk", "disc"), (r"^disc", None), (r"^(keys|digs|gears)", None),
        (r"^(wheel|seating|interior|floor|dashboard|back seat)", "inside"),
        (r"glass windows", "glass"), (r"headlight_glass|\|lens", "lens"),
        (r"red-lamp", "red"), (r"led_red|redlight", "bulb"), (r"orange", "amber"),
        (r"daylight", "glow"), (r"subdiv#62\.001", "mirror"), (r"rough-chrome", "lamp"),
        (r"\|chrome", "chrome"), (r"carpaint", "paint"), (r"glossy", "gloss"), (r".", "trim"),
    ],
    "hatch": [
        (r"material\.05[345]", None), (r"material\.02[89]", "tyre"), (r"material\.03[0-7]", "rim"),
        (r"material\.046", "glow"), (r"material\.04[123]", "bulb"), (r"material(\.00[12]|\.045|\.024)?$", "lamp"),
        (r"material\.(050|039)", "red"), (r"material\.047", "lens"), (r"material\.040", "glass"),
        (r"material\.023", "paint"), (r"material\.048", "gloss"), (r".", "trim"),
    ],
    "sedan": [
        (r"7[12]_sentra|mmgroup156_|mmgroup73_|89_sentra", None), (r"8[234]_sentra|taillight_0*(8|10)_", "bulb"),
        (r"106_sentra", "inside"), (r"sentra_wheel", "rim"),
        (r"mmgroup1(14|15|19|23|24|27|28|32|33|37|41|42|46)_", "tyre"),
        (r"mmgroup(80|98|99|100|101|102|103|104|105|107|108|109)_", "inside"),
        (r"mmgroup16[24]_", "lamp"), (r"mmgroup1(73|10)_", "lens"), (r"_14\b", "red"), (r"mmgroup1_", "chrome"),
        (r"mmgroup15[0-3]_", "gloss"), (r"006134006", "glass"), (r"008008136_3", "paint"), (r".", "trim"),
    ],
    "crossover": [
        (r"circle\.00[12]_|plane\.020_|circle_plastic", None), (r"cylinder\.001_wheels", "rim"),
        (r"protectors", "tyre"), (r"wheels", "chrome"), (r"plane\.024_", "red"), (r"backlights", "red+lamp"), (r"plane\.005_lights", "lens+lamp"),
        (r"lights", "lamp"), (r"glass", "glass"), (r"main", "paint"), (r".", "trim"),
    ],
    "minivan": [
        (r"antena|circle|^text|plane\.03[24]|3d-model|rims.*003.*stainless", None),
        (r"rim_tyre|rims.*material\.004", "tyre"), (r"stainless", "rim"), (r"cube\.004_material\.009", "mirror"),
        (r"material\.009", "lens"), (r"material\.010", "chrome"), (r"soporte faro", "lamp"),
        (r"cristlaatixq|critastras|crist_der|material\.006", "glass"), (r"iron", "chrome"),
        (r"soporte crist|material\.007|detalle puerta", "gloss"),
        (r"material\.014|cajuela\||cajuela$|cofre\||cofre$|puertas", "paint"), (r".", "trim"),
    ],
    "suv": [
        (r"^text|circle\.(00[1-7]|008)\||^circle\||brake\.|plane\.0(71|73|68|35)\||calip", None),
        (r"^mp\.", "tyre"), (r"in whell", "rim"),
        (r"plane\.0(13)\|", "lens"), (r"plane\.0(48|14|52|51)\|glass", "red"), (r"plane\.0(48|14|52|51)\|", None),
        (r"plane\.0(20|22)\|", "lamp"), (r"plane\.0(12)\|", "lamp"),
        (r"glass dark|plane\.026|plane\.030|plane\.027", "glass"), (r"material\.00[45]", "lens"),
        (r"mirrors", "mirror"), (r"seat|leather|steering|low poly|circle\.01|plastic wood", "inside"),
        (r"paint", "paint"), (r"chrome", "chrome"), (r"plane\.0(28|57|49)\|", "gloss"),
        (r"plane\.0(54|75|74|69|82|83|84|85|86|87|88|89|9\d)\||plane\.100|plane\.105", "inside"), (r".", "trim"),
    ],
    "tesla": [
        (r"tesla\.red|bottom|lightabsorber.*bottom", None),
        (r"^tire", "tyre"), (r"^rim|carbon", "rim"), (r"brake_discs", "disc"),
        (r"lights\.rear\|.*(led|reflection)", "bulb"), (r"lights\.rear\|glass", "red"),
        (r"lights\.front\|glass", "lens"), (r"lights\.front\|led\.front\.(support|main)", "glow"),
        (r"blinker", "amber"), (r"lights.*\|(mirror|normal)", "lamp"), (r"\|mirror$", "mirror"),
        (r"^(chair|interior|dashboard|steering|onboard|mirror\.interior)", "inside"),
        (r"glass", "glass"), (r"paint", "paint"), (r"steel", "gloss"),
        (r"shiny|windowrim", "gloss"), (r".", "trim"),
    ],
    "lumina": [
        (r"badge|plane\.00[123]|calipers|bolt|^nut|screw|hinge|deckfl|^bow", None),
        (r"^rim", "rim"), (r"tire|tyre|sidewall", "tyre"), (r"brake disk", "disc"),
        (r"seat|headrest|torus|fabric|touched", "inside"),
        (r"glass (wind|rear)|windows", "glass"),
        (r"red", "red"), (r"glass hl", "lens"), (r"orange|amber", "amber"), (r"glow", "lamp"),
        (r"carlight|chrome\.00[135678]|chrome\.011", "lamp"), (r"paint", "paint"),
        (r"basemesh\.028", "mirror"), (r"chrome", "chrome"), (r"window frame", "gloss"), (r".", "trim"),
    ],
    "citycar": [
        (r"logo|locknut", None), (r"tyre", "tyre"), (r"rims|cerchi", "rim"), (r"brakedisc", "disc"),
        (r"glass_windscreen", "glass"), (r"glass_red", "red"), (r"fari_vetri.*\|glass", "lens"), (r"\|glass", "lens"), (r"specchietti.*chrome", "mirror"), (r"red_chrome", "bulb"),
        (r"fari.*(chrome|satin)", "lamp"), (r"seat", "inside"), (r"car_paint", "paint"),
        (r"chrome|satin", "chrome"), (r".", "trim"),
    ],
    "van": [
        (r"wheel_rubber", "tyre"), (r"brakes", "disc"), (r"wheel_(metal|chrome|black)", "rim"),
        (r"brakelights", "red"), (r"blinker", "amber"), (r"rearlights|front_lamps", "lamp"),
        (r"mirror_", "mirror"), (r"\|glass", "glass"), (r"sits|interior|panel", "inside"),
        (r"varnish", "paint"), (r"chrome", "chrome"), (r".", "trim"),
    ],
}
# The same for a place on the car, where one object holds several parts: the part, the least and the
# most of its length from the back, of its height and of its half width, and what that is.
AREAS = {
    "van": [
        ("glass", (0, 0.2), (0, 1), (0, 1), "red+lamp"), ("glass", (0.8, 1), (0, 0.5), (0, 1), "lens+lamp"),
        ("chrome", (0, 0.1), (0, 1), (0, 1), None), ("chrome", (0.85, 1), (0, 1), (0, 0.2), None),
    ],
    "minivan": [("paint", (0, 0.055), (0.38, 0.62), (0.7, 1), "red+lamp")],
    "lumina": [("lens", (0, 0.2), (0, 1), (0, 1), "red")],
    "citycar": [("chrome", (0, 0.15), (0.645, 1), (0, 0.12), None), ("lens", (0, 0.4), (0, 1), (0, 1), "red")],
}
# Quarter turns for those that do not look along -y in their file.
TURNS = {"hatch": 1, "sedan": 1, "tesla": 2}


def number(name):
    """A part, and in the hundreds what lies behind it, counted from 1. For "red+lamp", say."""
    first, _, behind = name.partition("+")
    return PARTS.index(first) + 100 * (PARTS.index(behind) + 1 if behind else 0)


def part_of(name, rules):
    for rule, part in rules:
        if re.search(rule, name, re.I):
            return True, part
    return False, None


def cut(points, normals, kinds, owners, chosen, axis, at):
    """Cuts the chosen triangles that cross a plane, so that a part can end there."""
    side = points[..., axis] - at
    crossing = np.flatnonzero(chosen & (side.min(1) < -1e-6) & (side.max(1) > 1e-6))
    if not len(crossing):
        return points, normals, kinds, owners
    made, turned, source = [], [], []
    for t in crossing:
        corners = np.concatenate([points[t], normals[t]], 1)
        for sign in (1, -1):
            shape = []
            for k in range(3):
                a, b = side[t][k] * sign, side[t][(k + 1) % 3] * sign
                if a >= 0:
                    shape.append(corners[k])
                if (a >= 0) != (b >= 0):
                    shape.append(corners[k] + (corners[(k + 1) % 3] - corners[k]) * (a / (a - b)))
            for k in range(1, len(shape) - 1):
                piece = np.stack([shape[0], shape[k], shape[k + 1]])
                made.append(piece[:, :3])
                turned.append(piece[:, 3:])
                source.append(t)
    keep = np.full(len(kinds), True)
    keep[crossing] = False
    return (
        np.concatenate([points[keep], np.array(made, points.dtype)]),
        np.concatenate([normals[keep], np.array(turned, normals.dtype)]),
        np.concatenate([kinds[keep], kinds[source]]),
        np.concatenate([owners[keep], owners[source]]),
    )


def main(model, source, out):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    if source.endswith(".blend"):
        with bpy.data.libraries.load(source) as (there, here):
            here.objects = there.objects
        for thing in here.objects:
            if thing and thing.name not in scene.collection.objects:
                scene.collection.objects.link(thing)
    else:
        bpy.ops.import_scene.gltf(filepath=source)
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    rules = RULES[model]
    points, normals, kinds, owners, names, lost, shown_as = [], [], [], [], [], {}, []
    for thing in scene.objects:
        if thing.type not in ("MESH", "CURVE") or thing.hide_render or thing.name.startswith("WGT"):
            continue
        shown = thing.evaluated_get(graph)
        mesh = shown.to_mesh()
        smooth = [m for m in thing.modifiers if m.type == "SUBSURF" and m.levels > 0]
        while mesh and len(mesh.polygons) > 120000 and smooth and smooth[0].levels:
            # Far finer than any level of detail can show.
            smooth[0].levels -= 1
            graph.update()
            shown = thing.evaluated_get(graph)
            mesh = shown.to_mesh()
        if not mesh or not mesh.polygons:
            continue
        mesh.calc_loop_triangles()
        count = len(mesh.loop_triangles)
        corners = np.empty(count * 3, np.int32)
        mesh.loop_triangles.foreach_get("loops", corners)
        stuff = np.empty(count, np.int32)
        mesh.loop_triangles.foreach_get("material_index", stuff)
        vertex = np.empty(len(mesh.loops), np.int32)
        mesh.loops.foreach_get("vertex_index", vertex)
        place = np.empty(len(mesh.vertices) * 3, np.float32)
        mesh.vertices.foreach_get("co", place)
        facing = np.empty(len(mesh.loops) * 3, np.float32)
        mesh.corner_normals.foreach_get("vector", facing)
        world = np.array(thing.matrix_world)
        place = place.reshape(-1, 3) @ world[:3, :3].T + world[:3, 3]
        turned = facing.reshape(-1, 3) @ np.linalg.inv(world[:3, :3])
        turned /= np.maximum(1e-9, np.linalg.norm(turned, axis=1, keepdims=True))
        part = np.full(len(mesh.materials) + 1, -1, np.int32)
        for k in range(max(1, len(mesh.materials))):
            m = mesh.materials[k] if k < len(mesh.materials) else None
            name = f"{thing.name}|{m.name if m else ''}"
            if rules is MATERIALS:
                label = m.name if m else "none"
                if label not in shown_as:
                    shown_as.append(label)
                part[k] = shown_as.index(label)
                continue
            found, kind = part_of(name, rules)
            if not found:
                lost[name] = count
            elif kind:
                part[k] = number(kind)
        kind = part[np.clip(stuff, 0, len(part) - 1)]
        keep = kind >= 0
        flipped = np.linalg.det(world[:3, :3]) < 0
        corners = corners.reshape(-1, 3)[keep]
        if flipped:
            corners = corners[:, ::-1]
        points.append(place[vertex[corners]])
        normals.append(turned[corners])
        kinds.append(kind[keep])
        owners.append(np.full(keep.sum(), len(names)))
        names.append(thing.name)
        shown.to_mesh_clear()
    if lost:
        raise SystemExit(f"No rule for {lost}")
    # Nearly every source looks along -y with z up.
    turn = np.array([[0, -1, 0], [0, 0, 1], [-1, 0, 0]], np.float32)
    points = np.concatenate(points) @ turn.T
    normals = np.concatenate(normals) @ turn.T
    kinds, owners = np.concatenate(kinds), np.concatenate(owners)
    for _ in range(TURNS.get(model, 0)):
        points, normals = (np.stack([a[..., 2], a[..., 1], -a[..., 0]], -1) for a in (points, normals))
    low, size = points.min((0, 1)), np.ptp(points, (0, 1))
    for name, *box, _ in AREAS.get(model, []):
        for axis in (0, 1):
            for share in box[axis]:
                points, normals, kinds, owners = cut(
                    points, normals, kinds, owners, kinds == number(name), axis, low[axis] + share * size[axis]
                )
    where = (points.mean(1) - low) / size
    where[:, 2] = np.abs(where[:, 2] * 2 - 1)
    keep = np.full(len(kinds), True)
    for name, *box, into in AREAS.get(model, []):
        inside = kinds == number(name)
        for k, (least, most) in enumerate(box):
            inside &= (where[:, k] >= least) & (where[:, k] <= most)
        if into:
            kinds[inside] = number(into)
        else:
            keep &= ~inside
    # What lies behind a lens without a bowl of its own is the lens again, farther in.
    double = keep & (kinds >= 100)
    points = np.concatenate([points[keep], points[double] - normals[double] * size[0] * 0.007])
    normals = np.concatenate([normals[keep], normals[double]])
    owners = np.concatenate([owners[keep], owners[double]])
    kinds = np.concatenate([kinds[keep] % 100, kinds[double] // 100 - 1])
    # One wheel stands for all four; of the others only the tyres say where they are.
    centre = points.mean(1)
    middle = (points.min((0, 1)) + points.max((0, 1))) / 2
    fine = np.isin(kinds, [PARTS.index("rim"), PARTS.index("disc")])
    keep = np.full(len(kinds), True) if shown_as else ~fine | ((centre[:, 0] > middle[0]) & (centre[:, 2] > middle[2]))
    points, normals, kinds, owners = points[keep], normals[keep], kinds[keep], owners[keep]
    head = json.dumps({"triangles": len(points), "objects": names, "parts": shown_as or PARTS}).encode()
    head += b" " * (-len(head) % 4)
    with open(out, "wb") as f:
        f.write(np.uint32(len(head)).tobytes() + head)
        f.write(points.astype("<f4").tobytes())
        f.write(normals.astype("<f4").tobytes())
        f.write(kinds.astype("<u2").tobytes())
        f.write(owners.astype("<u2").tobytes())
    print("SHAPE", model, len(points), points.min((0, 1)), points.max((0, 1)))


main(*sys.argv[sys.argv.index("--") + 1 :][:3])
