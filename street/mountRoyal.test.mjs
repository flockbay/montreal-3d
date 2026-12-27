import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { stuffs } from "./app/villeray/island/dressing.ts";
import { gazetteer } from "./app/villeray/island/places.ts";
import { royal } from "./app/villeray/island/royal.ts";
import { bodies, levelAt, plans, shownParts } from "./app/villeray/island/shapes.ts";
import { tileOf } from "./app/villeray/island/tiles.ts";
import version from "./app/villeray/island/version.json" with { type: "json" };

const root = new URL(`public/island/${version.folder}/`, import.meta.url);
function read(file) {
  const data = gunzipSync(readFileSync(file));
  return tileOf(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
}
const island = { skip: existsSync(new URL("near/5_8.bin", root)) ? false : "Run map.sh for the island data" };
const tile = (kind, i, j) => read(new URL(`${kind}/${i}_${j}.bin`, root));

test("the mountain is searchable in Ville-Marie without duplicate entries", () => {
  const find = gazetteer([], ["Ville-Marie"], [["Croix du Mont-Royal", 1, 2632, 4006, 25]]);
  for (const name of ["croix", "chalet", "pavillon", "lac aux castors", "radio-canada"]) {
    const results = find(name, [2664, 4552]);
    assert.ok(results.length > 0, name);
    assert.equal(results.length, new Set(results.map((s) => s.name)).size);
  }
});

test("unrelated tiles have no additional mesh", () => {
  const elsewhere = read(new URL("island-example.bin", import.meta.url));
  assert.equal(royal(elsewhere, "near", 0, 0), undefined);
  assert.equal(royal(elsewhere, "far", 0, 0), undefined);
});

test("the terrace, summit and lakeside stream within a bounded geometry budget", island, () => {
  for (const [i, j, top, count] of [[5, 7, 202, 0], [4, 8, 288, 0], [5, 8, 165, 1], [3, 10, 126, 2]]) {
    const t = tile("near", i, j);
    const { shape, replaced, rink } = royal(t, "near", i, j);
    assert.equal(replaced.size, count);
    assert.ok(Math.abs(shape.high - top) < 3, String(shape.high));
    assert.ok(shape.index.length > 0 && shape.index.length < 30000);
    assert.ok(shape.index.every((n) => n < shape.position.length / 4));
    if (count) assert.ok(bodies(t, plans.near, replaced).index.length < bodies(t, plans.near).index.length);
    if (j === 7) assert.ok(shape.look.some((v, k) => k % 4 === 3 && v === stuffs.beacon));
    if (j === 10) {
      assert.ok(replaced.has(rink));
      assert.ok(t.pavedRings.includes(t.corners[t.rings.slice(0, rink).reduce((a, b) => a + b, 0)]));
    } else assert.equal(rink, undefined);
  }
});

test("the approach silhouettes leave exactly when their own near tile arrives", island, () => {
  for (const [i, j, squares, count] of [[1, 1, [13], 0], [1, 2, [0, 1], 1], [0, 2, [11], 2]]) {
    const { shape, replaced } = royal(tile("middle", i, j), "middle", i, j);
    assert.equal(replaced.size, count);
    assert.deepEqual(shape.parts.map((p) => p.square), squares);
    assert.deepEqual(shownParts(shape.parts, new Set(), new Set(squares)), []);
    assert.ok(shape.index.length < 3000);
    assert.ok(shape.position.every((v, k) => k % 4 !== 0 || v >= 0));
  }
});

test("the plaza meets the steps and the two halves of the lookout share their grade", island, () => {
  const north = tile("near", 5, 8), south = tile("near", 5, 9);
  const { shape } = royal(north, "near", 5, 8);
  royal(south, "near", 5, 9);
  for (let k = 0; k <= 512; k += 8) {
    assert.equal(levelAt(north, plans.near, k, 512).toFixed(3), levelAt(south, plans.near, k, 0).toFixed(3));
  }
  assert.equal(levelAt(north, plans.near, 136, 500).toFixed(1), "144.6");
  const landing = [];
  for (let k = 0; k < shape.position.length; k += 4) {
    const x = shape.position[k] * shape.scale[0] + 2560 - 2663.8;
    const z = shape.position[k + 2] * shape.scale[2] + 4096 - 4552.3;
    if (Math.abs(0.594 * x + 0.805 * z - 30) < 1) landing.push(0.805 * x - 0.594 * z);
  }
  assert.ok(Math.max(...landing) - Math.min(...landing) >= 32);
});

test("the two steel structures have solid bases in the walking map only", island, () => {
  for (const [i, j, x, z] of [[5, 7, 2631.7, 4006.4], [4, 8, 2349.5, 4391.2]]) {
    const { footing } = royal(tile("near", i, j), "near", i, j);
    assert.ok(footing);
    const [ring] = footing.rings;
    assert.equal(ring.length, 4);
    assert.ok(ring.every(([a, b], k) => {
      const [c, d] = ring[(k + 1) % ring.length];
      return (c - a) * (z - b) - (d - b) * (x - a) > 0;
    }));
    const u = Math.floor(i / 4), v = Math.floor(j / 4);
    assert.equal(royal(tile("middle", u, v), "middle", u, v).footing, undefined);
  }
});
