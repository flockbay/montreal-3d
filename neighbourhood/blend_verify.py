"""Verify the saved Blender district against the source, after reopening it."""

import json
import sys
from collections import Counter
from pathlib import Path

import bpy

args = sys.argv[sys.argv.index("--") + 1 :]
path = Path(args[0])
source = Path(__file__).resolve().parents[1] / "runs/district/public/district.json"
if len(args) > 1:
    source = Path(args[1])
data = json.loads(source.read_text())
bpy.ops.wm.open_mainfile(filepath=str(path))
roofs = list(bpy.data.collections["Buildings"].objects)
canopy = list(bpy.data.collections["Public trees"].objects)
terrain = bpy.data.objects["Villeray terrain"].data
image = bpy.data.images["ground.webp"]
assert image.packed_file and tuple(image.size) == (4096, 3584)
assert len(terrain.polygons) == 512 * 448 and len(terrain.uv_layers) == 1
assert Counter(
    (b["fid"], round(b["height_m"], 3), b["addresses"]) for b in roofs
) == Counter(
    (b["id"], round(b["h"], 3), " | ".join(b["addresses"])) for b in data["buildings"]
)
assert {b["fid"] for b in roofs if b.get("ridge")} == {
    b["id"] for b in data["buildings"] if "pitch" in b
}
assert sum(b["trees"] for b in canopy) == len(data["trees"])
assert all(len(b.data.polygons) > 0 and abs(b["coverage"] - 1) < 0.0001 for b in roofs)
assert all(len(b.data.vertices) > 0 for b in canopy)
assert bpy.context.scene.camera
assert {"Neighbourhood", "Drolet", "De Lanaudière"} <= set(bpy.data.cameras.keys())
assert (
    bpy.context.scene.world.node_tree.nodes["Background"]
    .inputs["Color"]
    .default_value[0]
    > 0.4
)
metrics = {
    "buildings": len(roofs),
    "trees": len(data["trees"]),
    "pitches": sum("ridge" in b for b in roofs),
    "meshes": len(bpy.data.meshes),
    "faces": sum(len(m.polygons) for m in bpy.data.meshes),
    "vertices": sum(len(m.vertices) for m in bpy.data.meshes),
    "windows": sum(b["bays"] for b in roofs),
    "size": path.stat().st_size,
}
print(json.dumps(metrics))
target = source.parent if len(args) > 1 else source.parent.parent / "blend"
(target / "verified.json").write_text(json.dumps(metrics))
