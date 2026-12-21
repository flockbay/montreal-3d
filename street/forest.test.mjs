import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import {
  profile,
  treeInfo,
  crownGeometry,
  trunkScale,
  pickTree,
} from "./app/villeray/forest.ts";
import * as T from "three";
const read = (name) =>
  JSON.parse(gunzipSync(readFileSync("public/" + name + ".bin")));
const data = read("district/district"),
  forest = read("greenery/forest");
test("Tree identities, dimensions and sources stay paired with mapped stems", () => {
  assert.equal(forest.records.length, data.trees.length);
  assert.equal(forest.species.length, 304);
  const index = data.trees.findIndex(([x, z]) => x === 134 && z === 636);
  const selected = treeInfo(forest, index);
  assert.equal(selected.latin, "Acer saccharinum");
  assert.equal(selected.diameter, 64);
  assert.ok(selected.canopy);
  const young = treeInfo(
    forest,
    data.trees.findIndex(([x, z]) => x === 126 && z === 633),
  );
  assert.equal(young.planted, 2020);
  assert.equal(young.canopy, 0);
  assert.ok(young.height < selected.height);
  assert.notEqual(
    profile("Picea pungens").shape,
    profile("Acer saccharinum").shape,
  );
  assert.notEqual(
    profile("Gleditsia triacanthos").shape,
    profile("Acer saccharinum").shape,
  );
  assert.ok(forest.beds.length > 1000);
});
test("Trunk taper matches inventory diameter 1.4 metres above ground", () => {
  for (const h of [3, 8, 22]) {
    const { length, radius } = trunkScale(h, 32);
    assert.ok(Math.abs(radius * (1 - (0.6 * 1.4) / length) * 2 - 0.32) < 0.001);
  }
});
test("Crown geometry keeps its volume from above and at street level", () => {
  for (const shape of ["broad", "airy", "spire"]) {
    const geometry = crownGeometry(shape, true);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox;
    assert.ok(max.y > 0.89 && max.y <= 1.08 && min.y > -0.04);
    assert.ok(max.x > 0.68 && min.x < -0.68 && max.z > 0.68 && min.z < -0.68);
    assert.ok(geometry.index.count / 3 < 650);
  }
});
test("Selecting a tree respects intervening walls", () => {
  const i = data.trees.findIndex(([x, z]) => x === 134 && z === 636);
  const ray = new T.Ray(new T.Vector3(134, 1, 632), new T.Vector3(0, 0, 1));
  assert.equal(
    pickTree(data.trees, forest, ray, () => 0, 5),
    i,
  );
  assert.equal(
    pickTree(data.trees, forest, ray, () => 0, 2),
    undefined,
  );
});
test("Near grass stays fixed on the terrain grid when the camera moves", async () => {
  const { meadow } = await import("./app/villeray/forest.ts");
  const turf = meadow(
    (x, z) => x + z,
    new T.Texture(),
    new T.Texture(),
    new T.Vector2(),
  );
  turf.center(0, 0);
  const sample = () => {
    const points = new Set(),
      a = new T.Matrix4();
    for (let i = 0; i < turf.mesh.count; i++) {
      turf.mesh.getMatrixAt(i, a);
      const [x, y, z] = a.elements.slice(12, 15);
      assert.ok(Math.abs(y - x - z) < 0.01);
      if (Math.abs(x) < 3 && Math.abs(z) < 3) points.add([x, y, z].join());
    }
    return points;
  };
  const before = sample();
  assert.ok(before.size > 50);
  turf.center(8, 0);
  assert.deepEqual(sample(), before);
  assert.ok(turf.mesh.count < 17000);
});
