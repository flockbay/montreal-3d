import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { along, closer, closest, furthest, moved, placed } from "./app/villeray/chart/chart.ts";

const file = JSON.parse(gunzipSync(readFileSync("public/map/city.bin")));
const box = [-1000, -1000, 1000, 1000];

test("the map holds the streets, the parks, the water and the metro of the whole island", () => {
  const [west, north, east, south] = file.box;
  assert.ok(east - west > 40000 && south - north > 30000);
  assert.equal(file.stations.length, 68);
  assert.ok(file.stations.some(([name]) => name === "Jarry"));
  assert.ok(file.streets.some(([name, wide]) => /Jarry/.test(name) && wide > 0));
  const ends = file.streets.map(([, wide]) => wide);
  assert.deepEqual([...new Set(ends)], [0, 1, 2, 3], "the wide ones are drawn over the narrow ones");
  for (const [name, , corners] of file.streets) {
    const at = placed(corners);
    assert.ok(at.length >= 4 && at.length % 2 === 0);
    for (let i = 0; i < at.length; i += 2) assert.ok(at[i] >= west && at[i] <= east && at[i + 1] >= north && at[i + 1] <= south, name);
  }
});

test("the first map lies where the streets of the game are", () => {
  // Jarry station is in the east of Villeray.
  const [, x, z] = file.stations.find(([name]) => name === "Jarry");
  assert.ok(Math.hypot(x, z) < 1500, `${x}, ${z}`);
});

test("the place under the pointer stays there while the map comes closer", () => {
  const before = { x: 10, z: 20, scale: 0.2 },
    at = [120, -80];
  const after = closer(before, 2, box, at);
  assert.equal(after.scale, 0.4);
  for (const [k, axis] of ["x", "z"].entries())
    assert.ok(Math.abs(before[axis] + at[k] / before.scale - after[axis] - at[k] / after.scale) < 1e-9);
});

test("the map keeps within its sizes and within the city", () => {
  const view = { x: 0, z: 0, scale: 0.2 };
  assert.equal(closer(view, 1000, box).scale, closest);
  assert.equal(closer(view, 1e-6, box).scale, furthest);
  assert.deepEqual(moved(view, 1e6, -1e6, box), { x: 1000, z: -1000, scale: 0.2 });
});

test("a name is written along its street, in the frame and never upside down", () => {
  const frame = { wide: 400, tall: 300 },
    view = { x: 0, z: 0, scale: 1 };
  const spot = along(Float32Array.of(900, 0, -100, 0), view, frame);
  assert.equal(spot.turn, 0);
  const crossing = along(Float32Array.of(-150, 0, 50, 0, 50, 100), view, frame);
  assert.ok(crossing.u > 50 && crossing.u < 250 && crossing.v >= 150);
  assert.equal(along(Float32Array.of(900, 900, 1000, 900), view, frame), undefined);
});
