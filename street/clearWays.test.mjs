import { files, pilot } from "./here.mjs";
import { atOnce } from "./app/villeray/chores.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { streets } from "./app/villeray/bustle/streets.ts";
import { pointAt } from "./app/villeray/bustle/path.ts";
import { covers } from "./app/villeray/driving/town.ts";
import { pitsAround } from "./app/villeray/treePits.ts";

const read = (name) =>
  JSON.parse(gunzipSync(readFileSync(new URL(name + ".bin", files))));
const district = read("district/district"),
  life = read("district/streetlife"),
  signs = read("district/streets"),
  forest = read("greenery/forest"),
  yard = read("greenery/yard-trees");

const trunks = [
  ...district.trees.map(([x, z]) => [x, z]),
  ...yard.map(([x, z]) => [x / 10, z / 10]),
];
const standing = {
  trunks,
  lamps: life.lamps,
  stops: life.stops,
  signals: life.signals,
  plates: life.plates,
  hydrants: life.hydrants,
  buses: life.buses,
  post: life.post,
  bikeSigns: life.bikeSigns,
  benches: district.benches,
  signs: signs.poles.map((p) => [p.x, p.z]),
};

const cell = 8;
const square = (x, z) => Math.floor(x / cell) * 4096 + Math.floor(z / cell);
const middles = new Map();
for (const { drive } of streets(life).lanes)
  for (let s = 0; s <= drive.long; s += 0.5) {
    const p = pointAt(drive, s),
      k = square(...p);
    if (middles.has(k)) middles.get(k).push(p);
    else middles.set(k, [p]);
  }
/** Metres to the middle of the nearest traffic lane. */
function toLane(x, z) {
  let least = Infinity;
  for (const dx of [-cell, 0, cell])
    for (const dz of [-cell, 0, cell])
      for (const [u, v] of middles.get(square(x + dx, z + dz)) ?? [])
        least = Math.min(least, Math.hypot(u - x, v - z));
  return least;
}

test("nothing solid stands in the lanes that the traffic uses", () => {
  const sidewalk = covers(district.walk);
  for (const [name, rows] of Object.entries(standing))
    assert.deepEqual(
      rows
        .filter(([x, z]) => toLane(x, z) < 1.3 && !sidewalk(x, z))
        .map(([x, z]) => [x, z]),
      [],
      name,
    );
});

test("nothing solid stands inside a building", () => {
  const house = covers(district.buildings.map((b) => b.rings));
  for (const [name, rows] of Object.entries(standing))
    assert.deepEqual(
      rows.filter(([x, z]) => house(x, z)).map(([x, z]) => [x, z]),
      [],
      name,
    );
});

test("street trees grow beside the asphalt or on an island", () => {
  const road = covers([...district.road, ...district.junction, ...life.gaps]),
    island = covers(life.islands.map(([kerb]) => [kerb])),
    lane = covers(life.alleys.map((a) => [a[3]]));
  const near = (x, z, reach) =>
    life.axes.some(([points, right, left]) =>
      points.some(([u, v], i) => {
        if (!i) return false;
        const [a, b] = points[i - 1],
          l = (u - a) ** 2 + (v - b) ** 2;
        const t = Math.max(0, Math.min(1, ((x - a) * (u - a) + (z - b) * (v - b)) / l));
        return Math.hypot(a + (u - a) * t - x, b + (v - b) * t - z) < Math.max(right, left) + reach;
      }),
    );
  assert.deepEqual(
    trunks.filter(
      ([x, z]) => road(x, z) && !island(x, z) && !lane(x, z) && near(x, z, 0),
    ),
    [],
  );
});

test("every tree keeps its own record", () => {
  assert.equal(forest.records.length, district.trees.length);
  assert.equal(district.stats.trees, district.trees.length);
});

test("trees on paved islands stand in a pit", () => {
  const paved = life.islands.filter((rings) => rings.length === 1);
  const island = covers(paved);
  const planted = district.trees.filter(([x, z]) => island(x, z));
  assert.ok(planted.length > (pilot ? 8 : 0), String(planted.length));
  const bare = planted.filter(
    ([x, z]) =>
      !atOnce(pitsAround(paved, district.trees, x, z)).some((p) => Math.hypot(p.x - x, p.z - z) < 1.7),
  );
  assert.deepEqual(bare, []);
});
