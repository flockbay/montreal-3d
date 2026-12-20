"""Run with Blender in background mode and pass the output path after --."""

import json
import sys
from collections import defaultdict
from functools import lru_cache
from math import cos, radians, sin, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from neighbourhood.blend import (
    area,
    edge,
    height,
    openings,
    roof_height,
    split_roof,
    uv,
)

SOURCE = ROOT / "runs/district/public"


def collection(name):
    part = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(part)
    return part


@lru_cache(None)
def material(name, color):
    m = bpy.data.materials.new(name)
    channels = [v / 255 for v in bytes.fromhex(color.lstrip("#"))]
    m.diffuse_color = tuple(
        v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in channels
    ) + (1.0,)
    shader = m.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = m.diffuse_color
    shader.inputs["Roughness"].default_value = 0.22 if "openings" in name else 0.72
    return m


def object_mesh(group, label, verts, faces, materials, indices=None):
    mesh = bpy.data.meshes.new(label)
    mesh.from_pydata(verts, [], faces)
    for m in materials:
        mesh.materials.append(m)
    if indices is not None:
        mesh.polygons.foreach_set("material_index", np.array(indices, dtype=np.int32))
    mesh.update()
    obj = bpy.data.objects.new(label, mesh)
    group.objects.link(obj)
    return obj


def terrain(heights):
    group = collection("Montréal survey")
    vertices = [
        (i % 513 * 8 - 2048, 1792 - i // 513 * 8, h / 100)
        for i, h in enumerate(heights)
    ]
    faces = [
        (i, i + 513, i + 514, i + 1) for i in range(len(heights) - 513) if i % 513 < 512
    ]
    m = material("Québec aerial mosaic and municipal streets", "#b6b7a0")
    nodes = m.node_tree.nodes
    texture = nodes.new("ShaderNodeTexImage")
    texture.location = (-410, 160)
    image = bpy.data.images.load(str(SOURCE / "ground.webp"))
    image.pack()
    texture.image = image
    nodes.active = texture
    m.node_tree.links.new(
        texture.outputs["Color"], nodes.get("Principled BSDF").inputs["Base Color"]
    )
    obj = object_mesh(group, "Villeray terrain", vertices, faces, [m])
    mesh = obj.data
    layer = mesh.uv_layers.new()
    mapping = np.array([uv(x, y) for x, y, _ in vertices], np.float32)
    layer.data.foreach_set("uv", mapping[np.array(faces)].ravel())
    mesh.polygons.foreach_set("use_smooth", np.ones(len(faces), bool))
    mesh.update()
    return obj


BRICK = [
    "#b46a48",
    "#99543b",
    "#c07c53",
    "#814938",
    "#c99f72",
    "#a35e47",
    "#b06b52",
    "#d2b591",
    "#c7baaa",
    "#b48965",
]


def shell(group, b, h):
    x, s = b["center"]
    y = height(h, x, s)
    vertices = []
    index = {}
    faces = []
    materials = []
    rings = b["rings"]
    pitch = b.get("pitch")

    def corner(p, z):
        q = (round(p[0] - x, 5), round(s - p[1], 5), round(z, 5))
        if q not in index:
            index[q] = len(vertices)
            vertices.append(q)
        return index[q]

    def top(p):
        return corner(p, roof_height(b, p))

    def face(ids, slot):
        ids = tuple(dict.fromkeys(ids))
        if len(ids) >= 3:
            faces.append(ids)
            materials.append(slot)

    loops = [[Vector((u - x, v - s)) for u, v in ring] for ring in rings]
    points = [p for r in rings for p in r]
    surface = 0.0
    base = min(-0.65, min(height(h, *p) - y - 0.65 for p in points))
    lower = 0
    indices = []
    for ring in rings:
        ordered = list(range(lower, lower + len(ring)))
        indices.append(ordered if area(ring) > 0 else ordered[::-1])
        lower += len(ring)
    _, _, triangles, sources, _, membership = delaunay_2d_cdt(
        [p for loop in loops for p in loop], [], indices, 1, 1e-6
    )
    for triangle, owners in zip(triangles, membership):
        if owners != [0]:
            continue
        poly = [points[sources[i][0]] for i in triangle]
        if area(poly) > 0:
            poly.reverse()
        surface += abs(area(poly))
        for patch in split_roof(poly, pitch):
            if abs(area(patch)) > 1e-7:
                face([top(p) for p in patch], 0)
        face([corner(p, base) for p in reversed(poly)], 1)
    for ring in rings:
        outline = [
            p for a, d in zip(ring, ring[1:] + ring[:1]) for p in edge(a, d, pitch)
        ]
        for a, d in zip(outline, outline[1:] + outline[:1]):
            face([top(a), top(d), corner(d, base), corner(a, base)], 1)
    bays = 0
    for window in openings(b):
        face([corner((u, -v), z) for u, v, z in window], 2)
        bays += 1
    color = b["color"]
    swatch = "#" + "".join(c * 2 for c in color[1::2])
    brick = BRICK[b["id"] % len(BRICK)] if b["use"] == "residential" else "#bfad98"
    label = f"{b['id']:04d}   " + (b["addresses"][0] if b["addresses"] else b["use"])
    obj = object_mesh(
        group,
        label,
        vertices,
        faces,
        [
            material("Roof " + swatch, swatch),
            material("Masonry " + brick, brick),
            material("Estimated openings", "#3e5661"),
        ],
        materials,
    )
    obj.location = (x, -s, y)
    obj["fid"] = b["id"]
    obj["addresses"] = " | ".join(b["addresses"])
    obj["height_m"] = b["h"]
    obj["roof_rgb"] = color
    obj["confidence"] = b["confidence"]
    obj["source"] = b["source"]
    obj["reason"] = b["reason"]
    obj["bays"] = bays
    if pitch:
        obj["ridge"] = pitch["ridge"]
        obj["eave"] = pitch["eave"]
    obj["coverage"] = surface / abs(sum(area(r) for r in rings))
    return obj


def trees(data):
    group = collection("Public trees")
    tiles = defaultdict(list)
    for i, (x, s, h, evergreen) in enumerate(data["trees"]):
        tiles[int(x // 400), int(-s // 400)].append((i, x, -s, h, evergreen))
    materials = [material("Bark", "#685245")] + [
        material("Leaves " + color, color)
        for color in ("#688847", "#628448", "#899a56", "#4f733f", "#6f924b", "#3f6852")
    ]

    def canopy(key, points):
        vertices = []
        faces = []
        shades = []

        def ring(origin, count, z, radius, theta=0):
            x, y, base = origin
            start = len(vertices)
            for j in range(count):
                a = theta + tau * j / count
                vertices.append((x + radius * cos(a), y + radius * sin(a), base + z))
            return list(range(start, start + count))

        def join(a, b, shade):
            for j in range(len(a)):
                faces.append((a[j - 1], a[j], b[j], b[j - 1]))
                shades.append(shade)

        for i, x, y, h, evergreen in points:
            base = height(data["heights"], x, -y)
            origin = (x, y, base)
            radius = h * (0.24 + 0.009 * (i % 11))
            leaf = 6 if evergreen else 1 + i % 5
            join(
                ring(origin, 5, -0.35, 0.025 * h),
                ring(origin, 5, h * 0.46, 0.016 * h),
                0,
            )
            lower = ring(origin, 7, h * 0.25, radius * (0.72 if evergreen else 0.54), i)
            middle = ring(origin, 7, h * (0.38 if evergreen else 0.58), radius, i)
            upper = ring(origin, 7, h * 0.86, radius * (0.22 if evergreen else 0.7), i)
            join(lower, middle, leaf)
            join(middle, upper, leaf)
            faces.append(tuple(reversed(lower)))
            shades.append(leaf)
            peak = len(vertices)
            vertices.append((x, y, base + h))
            for j in range(7):
                faces.append((upper[j - 1], upper[j], peak))
                shades.append(leaf)
        obj = object_mesh(group, f"Canopy {key}", vertices, faces, materials, shades)
        obj["trees"] = len(points)

    for key, points in sorted(tiles.items()):
        canopy(key, points)


def presentation(scene):
    scene.unit_settings.system = "METRIC"
    scene["coordinates"] = (
        "EPSG:2950. Local X east +295300 m, Y north +5045000 m, Z +50 m."
    )
    scene["attribution"] = (
        "© Ville de Montréal, Communauté métropolitaine de Montréal, Gouvernement du Québec. CC BY 4.0. Data cropped and modelled."
    )
    note = bpy.data.texts.new("Villeray | Survey and materials")
    note.write(
        scene["coordinates"]
        + "\n"
        + scene["attribution"]
        + "\nhttps://creativecommons.org/licenses/by/4.0/\nhttps://donnees.montreal.ca/fr/dataset/batiment-2d\nhttps://mrnf.gouv.qc.ca/repertoire-geographique/imagerie-orthorectifiee/\n2015 terrain and surface, 2016 roof outlines and marks, 2018 aerial mosaic. Building properties include source and confidence. Windows, masonry colours and tree forms are illustrative. One roof can cover several homes.\n"
    )
    frame = collection("Lighting and camera")

    def view(name, target, direction, width):
        camera = bpy.data.cameras.new(name)
        camera.type = "ORTHO"
        camera.ortho_scale = width
        camera.clip_end = 12000
        obj = bpy.data.objects.new(name, camera)
        frame.objects.link(obj)
        obj.location = Vector(target) + Vector(direction)
        obj.rotation_euler = (-Vector(direction)).to_track_quat("-Z", "Y").to_euler()
        return obj

    obj = view("Neighbourhood", (0, 0, 0), (1500, -3300, 3750), 4580)
    scene.camera = obj
    view("Drolet", (135, -639, 3), (35, -100, 85), 182)
    view("De Lanaudière", (119, 569, 3), (-33, -72, 58), 113)
    sun = bpy.data.lights.new("Afternoon", "SUN")
    sun.energy = 2.4
    sun.angle = 0.08
    light = bpy.data.objects.new("Afternoon", sun)
    frame.objects.link(light)
    light.rotation_euler = (radians(28), radians(-33), radians(15))
    scene.world = bpy.data.worlds.new("Daylight")
    scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (
        0.51,
        0.58,
        0.68,
        1.0,
    )
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1440
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    for screen in bpy.data.screens:
        for a in screen.areas:
            if a.type != "VIEW_3D":
                continue
            space = a.spaces.active
            space.shading.type = "SOLID"
            space.shading.color_type = "TEXTURE"
            space.shading.show_cavity = True
            space.overlay.show_overlays = False
            space.clip_start = 0.2
            space.clip_end = 12000
            region = space.region_3d
            region.view_rotation = obj.rotation_euler.to_quaternion()
            region.view_distance = 3400
            region.view_perspective = "ORTHO"


def build(dest, source=SOURCE / "district.json"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    data = json.loads(source.read_text())
    terrain(data["heights"])
    print("Terrain packed", flush=True)
    group = collection("Buildings")
    for i, b in enumerate(data["buildings"]):
        obj = shell(group, b, data["heights"])
        if abs(obj["coverage"] - 1) > 0.0001:
            print("Area check", b["id"], obj["coverage"], flush=True)
        if i % 1000 == 999:
            print("Buildings", i + 1, flush=True)
    trees(data)
    presentation(bpy.context.scene)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(dest), compress=True)


if __name__ == "__main__":
    build(*map(Path, sys.argv[sys.argv.index("--") + 1 :]))
