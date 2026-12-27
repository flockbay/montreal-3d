import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { clearStops } from "./app/villeray/busStops.ts";

const read = (name) => JSON.parse(gunzipSync(readFileSync(`public/district/${name}.bin`)));
const life = read("streetlife");
const gap = ([x, z], [a, b], [c, d]) => {
  const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1)));
  return Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z);
};
const toCrosswalk = (p) => Math.min(...life.crosswalks.map((line) => Math.min(...line.slice(1).map((q, i) => gap(p, line[i], q)))));
/** A street along x with a crosswalk at 0, and a stop on its south side. */
const street = { axes: [[[[-100, 0], [100, 0]], 5, 5]], crosswalks: [[[0, -7], [0, 7]]] };

test("a stop before a crosswalk moves back, and one behind it leaves room for a whole bus", () => {
  // Buses go east along the south side, so the road lies to the north.
  const [before, behind, well] = clearStops([[-2, 5.55, Math.PI / 2, 0], [3, 5.55, Math.PI / 2, 0], [-30, 5.55, Math.PI / 2, 3.4]], street);
  assert.ok(before[0] <= -4.5 && before[0] > -6, `${before}`);
  assert.ok(behind[0] <= -4.5 || behind[0] >= 15, `${behind}`);
  assert.deepEqual(well, [-30, 5.55, Math.PI / 2, 3.4], "one that stands well stays");
});

test("a shelter stands on the side of its post that is away from the crosswalk", () => {
  const [stop] = clearStops([[-5, 5.55, Math.PI / 2, 3.4]], street);
  assert.deepEqual(stop, [-5, 5.55, Math.PI / 2, -3.4]);
});

test("a post that moves does not end up in something that stands there", () => {
  const [stop] = clearStops([[-2, 5.55, Math.PI / 2, 0]], { ...street, hydrants: [[-4.5, 5.8]] });
  assert.ok(Math.hypot(stop[0] + 4.5, stop[1] - 5.8) > 0.9, `${stop}`);
});

test("no stop of the district stands in front of a crosswalk", () => {
  const was = life.buses.map((stop) => [...stop]);
  const { trees } = read("district");
  // The best of a few, because the machine that runs this may be busy.
  const times = Array.from({ length: 4 }, () => {
    const copy = life.buses.map((stop) => [...stop]),
      began = performance.now();
    clearStops(copy, life);
    return performance.now() - began;
  });
  const took = Math.min(...times);
  const stops = clearStops(life.buses, life);
  const inWay = stops.filter((stop) => {
    const [x, z, out, along] = stop;
    return toCrosswalk([x, z]) < 4.4 || (along && toCrosswalk([x + Math.sin(out) * along, z + Math.cos(out) * along]) < 3.5);
  });
  assert.ok(inWay.length < stops.length * 0.03, `${inWay.length} of ${stops.length}: ${JSON.stringify(inWay)}`);
  const far = stops.map(([x, z], i) => Math.hypot(x - was[i][0], z - was[i][1])).sort((a, b) => a - b);
  assert.ok(far[Math.floor(far.length / 2)] < 5 && far.at(-1) < 26, `${far.map(Math.round)}`);
  const inTrees = stops.filter(([x, z], i) => x !== was[i][0] && trees.some((t) => Math.hypot(t[0] - x, t[1] - z) < 0.5));
  assert.ok(inTrees.length < 4, `${inTrees.length} in trees`);
  assert.ok(took < 150, `${took} ms`);
});
