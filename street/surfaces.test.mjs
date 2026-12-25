import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { MeshLambertMaterial } from "three";
import { shelves } from "./app/villeray/lettering.ts";
import { surfaces, tileOf } from "./app/villeray/tiles.ts";
import { facadeMeshes } from "./app/villeray/joinery.ts";
const asset = (name) =>
  JSON.parse(gunzipSync(readFileSync("public/district/" + name + ".bin")));
const district = asset("district");
const drawings = asset("facades");

test("walls carry a surface the texture sheet holds", () => {
  const facing = new MeshLambertMaterial();
  const group = facadeMeshes(drawings, () => 0, facing, district);
  const walls = group.children.flatMap((g) => g.children).filter((m) => m.material === facing);
  assert.ok(walls.length);
  const used = new Set();
  for (const mesh of walls) {
    const tiles = mesh.geometry.getAttribute("surface");
    assert.equal(tiles.count, mesh.count);
    for (const tile of tiles.array) used.add(tileOf(tile));
  }
  for (const tile of used) assert.ok(surfaces[tile], `tile ${tile}`);
  assert.ok(used.size > 4);
});

test("signs share the lettering sheet without overlapping", () => {
  const { places, height } = shelves([
    [6, 0.5],
    [5, 0.5],
    [9, 0.5],
    [0.2, 0.6],
    [40, 0.5],
  ]);
  for (const [i, a] of places.entries()) {
    assert.ok(a.x + a.width <= 1024 && a.y + 56 <= height);
    for (const b of places.slice(i + 1))
      assert.ok(a.y !== b.y || a.x + a.width <= b.x || b.x + b.width <= a.x);
  }
});
