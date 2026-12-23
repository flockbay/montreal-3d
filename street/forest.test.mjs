import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import {
  ageOf,
  leafColors,
  pickTree,
  profile,
  treeInfo,
  trunkRadius,
} from "./app/villeray/forest.ts";
import { growPlant, stature } from "./app/villeray/growth.ts";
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
    profile("Picea pungens").form,
    profile("Acer saccharinum").form,
  );
  assert.notEqual(
    profile("Gleditsia triacanthos").form,
    profile("Acer saccharinum").form,
  );
  assert.ok(forest.beds.length > 1000);
});
test("Trunk width follows the inventory", () => {
  assert.equal(trunkRadius(64), 0.32);
  assert.ok(trunkRadius(400) <= 0.75 && trunkRadius(0) > 0);
});
// Every corner of a model at its natural size.
function corners(plant, { leaves, wood }) {
  const box = new T.Box3(),
    p = new T.Vector3();
  for (const [g, unit] of [
    [leaves, 1],
    [wood, plant.trunk],
  ]) {
    const { position, reach } = g.attributes;
    for (let i = 0; i < position.count; i++)
      box.expandByPoint(
        p.set(
          position.getX(i) * plant.radius + reach.getX(i) * unit,
          position.getY(i) * plant.height + reach.getY(i) * unit,
          position.getZ(i) * plant.radius + reach.getZ(i) * unit,
        ),
      );
  }
  return box;
}
test("Both versions of a grown plant fill its measured radius and height", () => {
  for (const [form, age] of [
    ["silver", "great"],
    ["locust", "grown"],
    ["spruce", "grown"],
    ["column", "grown"],
    ["shrub", "young"],
  ]) {
    const plant = growPlant(form, age, 1);
    const [R, H] = stature(form, age);
    for (const level of ["near", "middle"]) {
      const { min, max } = corners(plant, plant[level]);
      const name = `${form} ${age} ${level}`;
      assert.ok(max.y > 0.88 * H && max.y < 1.25 * H, `${name} height ${max.y / H}`);
      assert.ok(min.y > -0.15 * H, `${name} foot ${min.y / H}`);
      const wide = Math.max(max.x, max.z, -min.x, -min.z);
      assert.ok(wide > 0.8 * R && wide < 1.45 * R, `${name} radius ${wide / R}`);
    }
    const triangles = (v) => (v.leaves.index.count + v.wood.index.count) / 3;
    assert.ok(triangles(plant.near) < 16000, `${form} ${triangles(plant.near)}`);
    assert.ok(triangles(plant.middle) < 6000, `${form} ${triangles(plant.middle)}`);
  }
});
test("The same seed grows the same plant, another seed another one", () => {
  const points = (seed) => growPlant("ash", "young", seed).near.leaves.attributes.position.array;
  assert.deepEqual(points(1), points(1));
  assert.notDeepEqual(points(1), points(2));
});
test("Leaves inside a crown see less of the sky than those at its top", () => {
  const { leaves } = growPlant("norway", "grown", 1).near;
  const { position, light } = leaves.attributes;
  const mean = { top: [], middle: [] };
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    if (y > 0.88) mean.top.push(light.getW(i));
    else if (Math.hypot(x, z) < 0.4 && y > 0.45 && y < 0.65) mean.middle.push(light.getW(i));
  }
  const of = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  assert.ok(of(mean.top) > 1.5 * of(mean.middle), `${of(mean.top)} ${of(mean.middle)}`);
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
test("Species keep their own habit and colour in every season", () => {
  const maple = profile("Acer platanoides"),
    crimson = profile("Acer platanoides 'Crimson King'"),
    spruce = profile("Picea glauca");
  assert.notEqual(crimson.color, maple.color);
  assert.equal(profile("Ginkgo biloba 'Autumn Gold'").form, "ginkgo");
  assert.equal(profile("Quercus robur 'Fastigiata'").form, "column");
  const hue = (tree, season) => leafColors(tree, 3, season)[0].getHSL({}).h * 360;
  for (let i = 0; i < 200; i++) {
    const { h, s } = leafColors(maple, i, "summer")[0].getHSL({});
    assert.ok(h * 360 > 75 && h * 360 < 130 && s < 0.5, `${h * 360} ${s}`);
  }
  assert.ok(hue(maple, "autumn") < 70);
  assert.equal(hue(spruce, "autumn"), hue(spruce, "winter"));
  assert.deepEqual([ageOf(1, 4), ageOf(3, 9), ageOf(7, 18)], ["young", "grown", "great"]);
});
test("Trees of private yards stand inside the district at believable sizes", () => {
  const yards = read("greenery/yard-trees");
  assert.ok(yards.length > 5000);
  for (const [x, z, tall, wide] of yards) {
    assert.ok(Math.abs(x) < 25000 && Math.abs(z) < 25000);
    assert.ok(tall >= 15 && tall <= 280 && wide >= 8 && wide < 120, `${tall} ${wide}`);
  }
});
