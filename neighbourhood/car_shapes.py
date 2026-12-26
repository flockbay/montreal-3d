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
    "coat", "beacon",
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
    "tucson": [
        (r"wheel_rubber", "tyre"), (r"driving_wheel", "inside"), (r"wheel_(brakes|black)", None), (r"wheel_metal_dark", "disc"), (r"_wheel_", "rim"),
        (r"frontlights_glass", "lens"), (r"front_lamps|(back|front)lights_chrome|rearlights_white", "lamp"),
        (r"blinker", "amber"), (r"backlights_glass|brakelights", "red"), (r"mirror_(left|right)$", "mirror"),
        (r"\|glass", "glass"), (r"interior", "inside"), (r"varnish", "paint"), (r"chrome|\|metal", "chrome"), (r".", "trim"),
    ],
    "micra": [
        (r"ground|brakes_and|glassclear|pot_pot", None), (r"tire_group", "tyre"), (r"jante", "rim"),
        (r"lightglassred", "red"), (r"lightglass", "lens"), (r"light_rear", "bulb"), (r"light_orange", "amber"),
        (r"light_(chev|fog)|\|lights", "lamp"), (r"light_black", "trim"), (r"mirror_chromes", "mirror"), (r"interior|retroviseur", "inside"),
        (r"\|glass", "glass"), (r"chromes", "chrome"), (r"glossy|secondary", "gloss"), (r"\|material", "paint"), (r".", "trim"),
    ],
    "civic": [
        (r"rem_0|plane\.031", None), (r"cylinder(\.0(19|21|28|06|13|20|27))?_black", "tyre"), (r"cylinder\.0(32|25|18|01)_chrom", "disc"),
        (r"cylinder\.(00[789]|01[012])_(black|chrom)", "trim"), (r"emiter back", "bulb"), (r"emiter", "glow"), (r"cylinder", "rim"),
        (r"spion", "mirror"), (r"kaca lampu", "lens"), (r"kuning", "amber"), (r"lampu bel", "red"), (r"kaca", "glass"),
        (r"plane\.0(02|36|39|25|27|19)_chrom", "lamp"), (r"black.chrom", "gloss"), (r"main.material", "paint"), (r"chrom", "chrome"), (r".", "trim"),
    ],
    "executive": [
        (r"logo|material\.004|\|plate$|backlights\|headlightglass", None), (r"\|tire", "tyre"), (r"\|disk", "disc"), (r"^wheel", "rim"),
        (r"exhust", "chrome"), (r"miror\|chrome", "mirror"), (r"(miror|door)\|carbon", "paint"), (r"windows\|", "glass"),
        (r"headlightglass", "lens"), (r"neon-zard", "amber"), (r"neon", "bulb"), (r"red-glass", "red"), (r"headlight\|(halo|m_light)", "glow"),
        (r"headlight\|(body|material|chrome)|backlights\|material|cheraq\|(halo|chrome|em)", "lamp"),
        (r"seat|dash|steel|barfpakon", "inside"), (r"body-new", "paint"), (r"carbon", "chrome"), (r".", "trim"),
    ],
    "coupe-suv": [
        (r"\|plate|circle\.0(07|10)|metal-red|^cube(\.001)?\|", None), (r"^tires\.001\|tyre", "tyre"), (r"plane\.0(62|38)\|", "rim"),
        (r"^tires|backights\.grey", "glow"), (r"backights|glass_back", "red"), (r"glass_head", "lens"), (r"\|headlights|plane\.067", "lamp"),
        (r"mirror", "mirror"), (r"glass", "glass"), (r"cylinder\.004|cube\.023\|plastic\.black", "inside"), (r"carpaint", "paint"),
        (r"metal-gray", "chrome"), (r"plane\.077\|plastic\.reflective$", "gloss"), (r".", "trim"),
    ],
    "offroad": [
        (r"logo", None), (r"tire", "tyre"), (r"17\.005\|", "trim"), (r"17.*\|rough chrome", "chrome"), (r"17", "rim"), (r"glass windows", "glass"), (r"interior|rubber inter", "inside"),
        (r"red light", "bulb"), (r"back-light", "red"), (r"headlight_glass|lens$", "lens"), (r"orange|lens t2", "amber"), (r"daylight", "glow"),
        (r"purewhite|06\|chrome", "lamp"), (r"carpaint", "paint"), (r"co07\|", "chrome"), (r".", "trim"),
    ],
    "oldpickup": [
        (r"beam light|undercarriage\.003", None), (r"^we?h?h?e?e?l", "round"), (r"\|windows", "glass"), (r"\|lights", "@lights"),
        (r"\|body|armor", "paint"), (r"windshield", "trim"), (r"part\.0(16|26|17)|bolts", "chrome"), (r"metal", "gloss"), (r".", "trim"),
    ],
    "fastback": [
        (r"wheel\|", "@alloy"), (r"\|maincolor", "paint"), (r"\|glass", "glass"), (r".", "@fastback"),
    ],
    "coupe": [
        (r"material\.043|plane\.022|paint_new|emiter lights|material\.041", "gloss"), (r"rubber", "tyre"), (r"^wheel", "rim"), (r"cylinder\.00[45]", "disc"),
        (r"interior|mat_black", "inside"), (r"red light", "bulb"), (r"back_lamp", "red"), (r"glass\.010", "glass"), (r"glass", "lens"),
        (r"material\.037|material\.040", "lamp"), (r"material\.047", "chrome"), (r"black|material\.045", "gloss"), (r"car paint", "paint"), (r".", "trim"),
    ],
    "beetle": [
        (r"engine|exhaust", None), (r"^tires", "tyre"), (r"^wheels", "rim"), (r"glass windows", "glass"), (r"glass lights", "@lights"),
        (r"^interior", "inside"), (r"extensions", "@extensions"), (r"under", "@under"), (r".", "paint"),
    ],
    "supercar": [
        (r"plane\.07[78]\|", None), (r"tire", "tyre"), (r"circle\.0(04|14)", "rim"), (r"\|disk", "disc"), (r"plane\.029", "bulb"), (r"headlight_glass|\|lens", "lens"),
        (r"daylight", "glow"), (r"circle\.010", "lamp"), (r"plane\.065\|chrome", "mirror"), (r"glass windows", "glass"),
        (r"interior|leather|red color|circle|rekab.*leather|plane(\.0(76|75|71|69|68|56|52|51|50|47|43|41|4|39|38|34|33|32|27|24|13|10|07|01|54|53))?\||cube\.00[45]", "inside"),
        (r"carpaint", "paint"), (r"chrome", "chrome"), (r"glossy", "gloss"), (r".", "trim"),
    ],
    "police": [
        (r"logo|plate|^cube(\.001)?\||swish|suspension", None), (r"tyer", "tyre"), (r"^rim|nut_", "rim"), (r"red_glass|blue_glass", "beacon"),
        (r"white_glass|lightsholher", "lens"), (r"glassred", "red"), (r"redlight", "bulb"), (r"orange", "amber"), (r"\|glass", "lens"), (r"windows", "glass"),
        (r"\|mirror", "mirror"), (r"head-light|tial|back_park", "lamp"), (r"car_paint", "paint"), (r"seet|stear|consol|consoal|body_inside|dash|bsck|giar|main_car_body\|plastic", "inside"),
        (r"exhaust\|metal", "chrome"), (r".", "trim"),
    ],
    "ambulance": [
        (r"carid|wheel_rear_mat.*z", None), (r"wheel_", "@alloy"), (r"\|glass", "glass"), (r"interior", "inside"), (r"sirene|toplight", "beacon"),
        (r"pcube(17|18|16|32|33|40|38|39)_", "beacon"), (r"pcube45_", "red"), (r"blinker", "amber"), (r"window", "gloss"), (r"backmirror|group2|pcube(2[6-9]|3|4)|backstep|bottom", "trim"), (r".", "@service"),
    ],
}
# The low ones of a set that share a sheet of colours.
for name, thing in {"bus": "citybus", "schoolbus": "school_bus", "garbage": "garbage_truck", "firetruck": "fire_truck", "cargo": "postvan", "boxtruck": "towtruck"}.items():
    RULES[name] = [(rf"^(?!{thing})", None), (r"decal", None), (r"glass", "glass"), (r"optics", "@lights"), (r".", "@service")]

# What a colour of a texture stands for, for objects that hold several parts.
SWATCHES = {
    "service": [
        ("#c8c8c8", "paint"), ("#f4f4f4", "paint"), ("#003a80", "paint"), ("#fa0000", "paint"), ("#b08c00", "paint"), ("#ffa800", "paint"),
        ("#17402f", "paint"), ("#ffe800", "paint"), ("#0a2f6e", "paint"), ("#202020", "trim"), ("#000000", "trim"), ("#6c6c6c", "trim"),
    ],
    "lights": [
        ("#b01010", "red+lamp"), ("#d02020", "red+lamp"), ("#600000", "red+lamp"), ("#e07010", "amber"), ("#ffb030", "amber"), ("#904000", "amber"),
        ("#b0b8bc", "lens+lamp"), ("#e8e8e8", "lens+lamp"), ("#707478", "lens+lamp"), ("#101010", "trim"), ("#0000c0", "beacon"),
    ],
    "alloy": [("#101010", "tyre"), ("#2a2a2a", "tyre"), ("#c8d2d6", "rim"), ("#9fb4b8", "rim"), ("#8c8c8c", "rim")],
    "fastback": [
        ("#003c28", "paint"), ("#0c0c0c", "trim"), ("#202020", "trim"), ("#7a4a14", "inside"), ("#a06a10", "inside"), ("#b8c4c4", "chrome"), ("#8c9898", "chrome"),
        ("#c01010", "red"), ("#d8d8a0", "lens"),
    ],
    "extensions": [("#e0e0e0", "chrome"), ("#909090", "chrome"), ("#101010", "trim"), ("#202030", "trim"), ("#241c14", "trim")],
    "under": [("#f0f0f0", "chrome"), ("#6a0000", "paint"), ("#202020", "trim"), ("#50505a", "trim"), ("#706c10", None)],
}
# Wheels that hang on a larger object are found by their shape.
SET = {"bus", "schoolbus", "garbage", "firetruck", "cargo", "boxtruck"}
ROUND = SET | {"oldpickup"}
# The same for a place on the car, where one object holds several parts: the part, the least and the
# most of its length from the back, of its height and of its half width, and what that is.
AREAS = {
    "van": [
        ("glass", (0, 0.2), (0, 1), (0, 1), "red+lamp"), ("glass", (0.8, 1), (0, 0.5), (0, 1), "lens+lamp"),
        ("chrome", (0, 0.1), (0, 1), (0, 1), None), ("chrome", (0.85, 1), (0, 1), (0, 0.2), None),
    ],
    "minivan": [("paint", (0, 0.055), (0.38, 0.62), (0.7, 1), "red+lamp")],
    # The ribs at the front of its box are finer than its triangles can show.
    "pickup": [("trim", (0.285, 0.345), (0.42, 0.8), (0, 0.8), "flat")],
    "coupe-suv": [("lens", (0, 0.4), (0, 1), (0, 1), "red")],
    "bus": [("paint", (0, 1), (0, 0.45), (0, 1), "coat")],
    "police": [("paint", (0.02, 0.97), (0.42, 0.5), (0.6, 1), "coat")],
    "ambulance": [
        ("trim", (0.75, 1), (0.34, 0.46), (0, 0.6), "coat"), ("paint", (0.93, 1), (0.29, 0.352), (0.55, 0.97), "lens+lamp"),
        ("paint", (0, 1), (0.36, 0.44), (0, 1), "coat"),
    ],
    "micra": [("trim", (0.15, 0.25), (0.845, 1), (0, 0.03), None)],
    # The emblem in the grille turns as dark as what is behind it.
    "fastback": [("chrome", (0.955, 0.98), (0.42, 0.51), (0, 0.1), "trim"), ("chrome", (0, 0.03), (0.535, 0.66), (0.4, 1), "red+lamp")],
    "firetruck": [("paint", (0.6, 1), (0.52, 1), (0, 1), "coat"), ("paint", (0, 0.6), (0.44, 0.5), (0, 1), "coat")],
    "garbage": [("paint", (0.78, 1), (0, 0.78), (0, 1), "coat")],
    "boxtruck": [("glass", (0.6, 1), (0.93, 1), (0, 1), None), ("beacon", (0, 1), (0, 1), (0, 1), None)],
    "citycar": [("chrome", (0, 0.15), (0.645, 1), (0, 0.12), None), ("lens", (0, 0.4), (0, 1), (0, 1), "red")],
}
# Quarter turns for those that do not look along -y in their file.
TURNS = {
    "hatch": 1, "sedan": 1, "tesla": 2, "micra": 1, "civic": 1, "executive": 1, "ambulance": 1,
    "bus": 2, "garbage": 2, "cargo": 2,
}
# Boxes that a chassis carries: the part, and shares of its length, height and half width.
LOADS = {
    "boxtruck": [
        ("paint", (0.005, 0.735), (0.46, 1.32), (0, 0.93)), ("trim", (0, 0.74), (0.42, 0.46), (0, 0.94)),
        ("red", (-0.006, 0.004), (1.28, 1.305), (0.1, 0.2)),
        ("trim", (-0.006, 0.004), (0.84, 0.87), (0, 0.84)), ("paint", (0.735, 0.75), (0.5, 1.3), (0, 0.9)),
    ],
}


def sheet_of(material):
    """The picture that gives a material its colour, as rows of dots from the bottom up."""
    for node in material.node_tree.nodes:
        if node.type != "BSDF_PRINCIPLED":
            continue
        waiting, met = [link.from_node for link in node.inputs["Base Color"].links], set()
        while waiting:
            one = waiting.pop()
            if one in met:
                continue
            met.add(one)
            if one.type == "TEX_IMAGE" and one.image:
                one.image.scale(1024, 1024)
                dots = np.empty(1024 * 1024 * 4, np.float32)
                one.image.pixels.foreach_get(dots)
                return dots.reshape(1024, 1024, 4)[..., :3]
            waiting += [link.from_node for each in one.inputs for link in each.links]
    raise SystemExit(f"{material.name} has no picture")


def by_colour(spots, dots, swatches):
    """For each triangle the part whose colour most of it wears."""
    colours = np.array([[int(tone[k : k + 2], 16) / 255 for k in (1, 3, 5)] for tone, _ in swatches])
    kinds = np.array([number(part) if part else -1 for _, part in swatches])
    shares = [(1 / 3, 1 / 3), (0.6, 0.2), (0.2, 0.6), (0.2, 0.2), (0.45, 0.45), (0.45, 0.1), (0.1, 0.45)]
    votes = np.zeros((len(spots), len(kinds)))
    for a, b in shares:
        u, v = (spots[:, 0] * a + spots[:, 1] * b + spots[:, 2] * (1 - a - b)).T
        seen = dots[(v % 1 * 1023).astype(int), (u % 1 * 1023).astype(int)]
        votes[np.arange(len(spots)), ((seen[:, None] - colours) ** 2).sum(2).argmin(1)] += 1
    # Several colours can stand for one part.
    totals = np.stack([votes[:, kinds == kind].sum(1) for kind in np.unique(kinds)], 1)
    return np.unique(kinds)[totals.argmax(1)]


def wheels(points, kinds):
    """Finds the loose round pieces that stand on the ground, and tells tyre from rim."""
    spots = np.round(points.reshape(-1, 3) * 2000).astype(np.int64)
    _, at = np.unique(spots, axis=0, return_inverse=True)
    at = at.reshape(-1, 3)
    label = np.arange(at.max() + 1)
    while True:
        least = label[at].min(1)
        before = label.copy()
        for k in range(3):
            np.minimum.at(label, at[:, k], least)
        label = label[label]
        if (label == before).all():
            break
    own = label[at[:, 0]]
    ground, tall = points[..., 1].min(), np.ptp(points[..., 1])
    round_ones = []
    for one in np.unique(own):
        piece = points[own == one].reshape(-1, 3)
        low, size = piece.min(0), np.ptp(piece, 0)
        if low[1] < ground + tall * 0.03 and tall * 0.18 < size[1] < tall * 0.5 and abs(size[0] - size[1]) < size[1] * 0.06:
            round_ones.append((low + size / 2, size))
    if len(round_ones) < 4:
        raise SystemExit(f"Only {len(round_ones)} wheels")
    centre = points.mean(1)
    for middle, size in round_ones:
        reach = size[1] / 2
        far = np.hypot(points[..., 0] - middle[0], points[..., 1] - middle[1])
        near = (far.max(1) < reach * 1.01) & (np.abs(centre[:, 2] - middle[2]) < size[2] * 0.7)
        kinds[near] = np.where(far[near].mean(1) > reach * 0.66, PARTS.index("tyre"), PARTS.index("rim"))


def straightened(points, normals):
    """Turns a vehicle that stands at an angle along the shortest box around it."""
    flat = points.reshape(-1, 3)[:, [0, 2]]
    best = None
    for degrees in np.arange(0, 180, 0.25):
        c, s = np.cos(np.radians(degrees)), np.sin(np.radians(degrees))
        long, wide = np.ptp(flat @ np.array([[c, -s], [s, c]]), 0)
        if long > wide and (best is None or long * wide < best[0]):
            best = long * wide, np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]], np.float32)
    return points @ best[1], normals @ best[1]


def loaded(points, normals, kinds, owners, loads):
    """Adds the boxes that a chassis carries."""
    low, size = points.min((0, 1)), np.ptp(points, (0, 1))
    middle = low[2] + size[2] / 2
    made, turned, parts = [], [], []
    for part, long, tall, wide in loads:
        ends = [
            [low[0] + share * size[0] for share in long],
            [low[1] + share * size[1] for share in tall],
            None,
        ]
        sides = [(-wide[1], wide[1])] if wide[0] == 0 else [(-wide[1], -wide[0]), wide]
        for side in sides:
            ends[2] = [middle + share * size[2] / 2 for share in side]
            for axis in range(3):
                for sign in (0, 1):
                    a, b = (axis + 1) % 3, (axis + 2) % 3
                    corners = []
                    for u, v in ((0, 0), (1, 0), (1, 1), (0, 1)) if sign else ((0, 0), (0, 1), (1, 1), (1, 0)):
                        corner = np.zeros(3)
                        corner[axis], corner[a], corner[b] = ends[axis][sign], ends[a][u], ends[b][v]
                        corners.append(corner)
                    facing = np.zeros(3)
                    facing[axis] = sign * 2 - 1
                    for three in ((0, 1, 2), (0, 2, 3)):
                        made.append([corners[k] for k in three])
                        turned.append([facing] * 3)
                        parts.append(number(part))
    return (
        np.concatenate([points, np.array(made, points.dtype)]),
        np.concatenate([normals, np.array(turned, normals.dtype)]),
        np.concatenate([kinds, np.array(parts, kinds.dtype)]),
        np.concatenate([owners, np.full(len(parts), owners.max() + 1, owners.dtype)]),
    )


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
        spots, pictured = np.zeros((len(mesh.loops), 2), np.float32), []
        if mesh.uv_layers:
            mesh.uv_layers.active.uv.foreach_get("vector", spots.ravel())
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
            elif kind == "round":
                part[k] = PARTS.index("tyre")
            elif kind and kind[0] == "@":
                own = np.flatnonzero(np.clip(stuff, 0, len(part) - 1) == k)
                if len(own):
                    pictured.append((own, by_colour(spots[corners.reshape(-1, 3)[own]], sheet_of(m), SWATCHES[kind[1:]])))
            elif kind:
                part[k] = number(kind)
        kind = part[np.clip(stuff, 0, len(part) - 1)]
        for own, found in pictured:
            kind[own] = found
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
    if model in SET:
        points, normals = straightened(points, normals)
    if model in ROUND:
        wheels(points, kinds)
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
        if into == "flat":
            points[inside, :, 0] = points[inside][..., 0].min()
            normals[inside] = (-1, 0, 0)
        elif into:
            kinds[inside] = number(into)
        else:
            keep &= ~inside
    points, normals, kinds, owners = points[keep], normals[keep], kinds[keep], owners[keep]
    if model in LOADS:
        points, normals, kinds, owners = loaded(points, normals, kinds, owners, LOADS[model])
        names.append("load")
    # What lies behind a lens without a bowl of its own is the lens again, farther in.
    double = kinds >= 100
    points = np.concatenate([points, points[double] - normals[double] * size[0] * 0.007])
    normals = np.concatenate([normals, normals[double]])
    owners = np.concatenate([owners, owners[double]])
    kinds = np.concatenate([kinds % 100, kinds[double] // 100 - 1])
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
