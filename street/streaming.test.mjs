import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { zonesOf, nextArea, tileRadius } from "./app/villeray/neighbours.ts";
import { plots, startOf } from "./app/villeray/place.ts";

const zones = await zonesOf(async (file) => JSON.parse(readFileSync("public" + file)));
const here = plots[0].slug;
const street = { phone: false, range: 0, vx: 0, vz: 0 };

test("a parked car needs only its home district, even with its neighbour in aerial range", () => {
  for (const plot of plots.slice(0, 2)) {
    const [x, z] = startOf(plot.area);
    for (const phone of [false, true])
      assert.deepEqual(nextArea(zones, [plot.slug], { ...street, phone, x, z }), {});
  }
  const [x, z] = startOf(plots[0].area);
  assert.equal(nextArea(zones, [here], { ...street, x, z, range: 850 }).raise, plots[1].slug);
});

test("a fast approach preloads the next area, turning away does not, and a U-turn keeps both", () => {
  const edge = [{ plot: plots[0], zone: { away: (x) => x } }, { plot: plots[1], zone: { away: (x) => -x } }];
  const there = plots[1].slug;
  for (const phone of [true, false]) {
    const view = { ...street, x: -290, z: 0, phone };
    assert.deepEqual(nextArea(edge, [here], { ...view, vx: 30 }), { raise: there });
    assert.deepEqual(nextArea(edge, [here], { ...view, vx: -30 }), {});
    assert.deepEqual(nextArea(edge, [here, there], view), {});
    assert.deepEqual(nextArea(edge, [here, there], { ...view, x: 1200 }), { leave: here });
    assert.deepEqual(nextArea(edge, [here, there], { ...view, x: 1200 }, here), {});
    assert.deepEqual(nextArea(edge, [here], { ...view, x: -30 }), { raise: there });
  }
});

test("only aerial views ask for the horizon of the island in detail", () => {
  for (const phone of [false,true]) {
    const street = tileRadius(phone, 0), above = tileRadius(phone, 500);
    assert.ok(street.near >= 300 && street.near < above.near);
    assert.ok(street.middle >= 950 && street.middle < above.middle);
    assert.deepEqual(above, phone ? {near:600,middle:2600} : {near:1000,middle:5000});
    assert.equal(tileRadius(phone, 2000).near, 0);
  }
});

test("the shore loads when approaching water or looking down at the district", async () => {
  const { gunzipSync } = await import("node:zlib");
  const { waterInView } = await import("./app/villeray/neighbours.ts");
  const read = (name) => JSON.parse(gunzipSync(readFileSync("public/district/" + name + ".bin")));
  const pond = read("district").jarry.pond, pools = read("parks").outlines.pool;
  const needed = waterInView(pond, pools);
  const [x, z] = startOf(plots[0].area);
  assert.equal(needed(x, z, 0), false);
  assert.equal(needed(x, z, 365), true);
  assert.equal(needed(-268, 1041, 0), true);
  for (const pool of pools) assert.equal(needed(...pool[0][0], 0), true);
  assert.equal(waterInView([], [])(0, 0, 500), false);
});

test("a phone over either starting street keeps the neighbouring district in the island layer", () => {
  for (const plot of plots.slice(0, 2)) {
    const [x, z] = startOf(plot.area);
    const view = { ...street, x, z, phone: true, range: 365 };
    assert.deepEqual(nextArea(zones, [plot.slug], view), {});
    const other = plots.find((p) => p.slug !== plot.slug);
    assert.deepEqual(nextArea(zones, [plot.slug, other.slug], view), { leave: other.slug });
    assert.equal(nextArea(zones, [other.slug], view).raise, plot.slug);
  }
});

test("a phone keeps a bounded skyline as the aerial view moves", async () => {
  const { skylineTiles } = await import("./app/villeray/neighbours.ts");
  const view = Array.from({ length: 11 }, (_, i) => ({ i, j: 0, away: i * 200 }));
  assert.deepEqual(skylineTiles(view, true), view.slice(0, 4));
  assert.deepEqual(skylineTiles(view, false), view);
  assert.deepEqual(skylineTiles(view.slice(0, 2), true), view.slice(0, 2));
});
