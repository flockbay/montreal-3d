import assert from "node:assert/strict";
import test from "node:test";
import { cornersOf } from "./app/villeray/corners.ts";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { area, files } from "./here.mjs";

const streets = [
  { name: "Rue Saint-Denis", rank: 1, lines: [[[0, -500], [0, 500]]] },
  { name: "Rue Beaubien Ouest", rank: 1, lines: [[[-900, 0], [-300, 10]]] },
  { name: "Rue Beaubien Est", rank: 1, lines: [[[-300, 10], [-40, 10]], [[-40, 10], [600, 10]]] },
  { name: "Rue Dante", rank: 0, lines: [[[8, 200], [300, 200]]] },
];

test("two streets that meet are found by either name, in French and in English", () => {
  for (const words of ["Saint-Denis et Beaubien", "beaubien and saint denis", "Coin Beaubien / St-Denis", "Saint-Denis & Beaubien Est"]) {
    const [corner] = cornersOf(streets, words);
    assert.ok(corner, words);
    assert.deepEqual([corner.x, corner.z], [0, 10]);
  }
  const [{ name, x, z }] = cornersOf(streets, "Saint-Denis et Dante");
  assert.equal(name, "Rue Saint-Denis et Rue Dante");
  assert.ok(Math.hypot(x - 4, z - 200) < 1e-6, "a street may end at the kerb of the other");
});

test("streets that never meet have no corner, nor has a single street", () => {
  assert.deepEqual(cornersOf(streets, "Beaubien et Dante"), []);
  assert.deepEqual(cornersOf(streets, "Saint-Denis"), []);
  assert.deepEqual(cornersOf(streets, "Saint-Denis et "), []);
  assert.deepEqual(cornersOf(streets, "6500 Saint-Hubert"), []);
});

test("the corners of the area are where the map has them", () => {
  const { names } = JSON.parse(gunzipSync(readFileSync(new URL("district/streets.bin", files))));
  const [a, b] = area.slug === "villeray" ? ["Jarry", "Saint-Denis"] : ["Beaubien", "Saint-Denis"];
  const [corner] = cornersOf(names, `${a} et ${b}`);
  assert.ok(corner && Math.abs(corner.x) < 2048 && Math.abs(corner.z) < 1792);
});
