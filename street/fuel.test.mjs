import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { obstacles } from "./app/villeray/driving/obstacles.ts";
import { covers } from "./app/villeray/driving/town.ts";
import { inside } from "./app/villeray/geo.ts";
import {
  carsAtPumps,
  clearStations,
  columnsOf,
  fuelSolids,
  fuelStations,
  halfIsland,
  lightsOf,
  onForecourt,
  placeAt,
  standsAsStation,
  thingsOf,
} from "./app/villeray/fuelPlan.ts";
import { shopPlaces } from "./app/villeray/shops.ts";
import { settle } from "./app/villeray/town.ts";

const read = (name) => JSON.parse(gunzipSync(readFileSync(new URL(`./public/${name}.bin`, import.meta.url))));
const plan = read("district/district");
const at = (address) => fuelStations.find((s) => s.address === address);
const middle = (ring) => [0, 1].map((k) => ring.reduce((sum, p) => sum + p[k], 0) / ring.length);

test("the stations of the pilot stand where the province lists them", () => {
  for (const address of ["7700 Papineau", "7205 Saint-Laurent", "1055 rue Jarry est", "790 boul. Crémazie est", "8067 boul. Saint-Laurent", "180 boul. Crémazie ouest"])
    assert.ok(at(address), address);
  // The register no longer lists the one at 535 rue Jarry Ouest.
  assert.ok(!fuelStations.some((s) => Math.hypot(s.x + 1095, s.z - 1445) < 40));
});

test("everything that stands on a forecourt keeps its distance", () => {
  for (const s of fuelStations) {
    const things = thingsOf(s);
    assert.equal(things.filter((t) => t.kind === "pump").length, s.islands.length, s.address);
    for (const t of things) {
      assert.ok(!inside([t.x, t.z], [s.shop]), `${s.address} ${t.kind}`);
      if (t.kind === "pump") assert.ok(inside([t.x, t.z], [s.canopy]), s.address);
      for (const o of things)
        if (o !== t) assert.ok(Math.hypot(o.x - t.x, o.z - t.z) > 0.55, `${s.address} ${t.kind} ${o.kind}`);
    }
    const columns = columnsOf(s);
    assert.ok(columns.length >= 2, s.address);
    for (const [x, z] of columns) {
      assert.ok(inside([x, z], [s.canopy]), `${s.address} column`);
      for (const t of things) assert.ok(Math.hypot(t.x - x, t.z - z) > 0.55, `${s.address} ${t.kind} column`);
    }
  }
});

test("nothing stands in an entrance", () => {
  for (const s of fuelStations)
    for (const [x, z, heading, wide] of s.mouths)
      for (const t of thingsOf(s)) {
        const [u, v] = [t.x - x, t.z - z];
        const ahead = u * Math.cos(heading) - v * Math.sin(heading),
          aside = u * Math.sin(heading) + v * Math.cos(heading);
        assert.ok(Math.abs(ahead) > 1.5 || Math.abs(aside) > wide / 2 - 0.4, `${s.address} ${t.kind}`);
      }
});

test("a car drives past the pumps under the canopy, and stops at one it meets", () => {
  const solid = obstacles();
  const { posts, walls } = fuelSolids(() => undefined);
  for (const p of posts) solid.post(p);
  for (const w of walls) solid.wall(w);
  for (const s of fuelStations.filter((s) => s.islands.length < 6))
    for (const [n, island] of s.islands.entries()) {
      const pump = thingsOf(s).filter((t) => t.kind === "pump")[n];
      assert.ok(solid.house([pump.x - 0.01, pump.z], [pump.x + 0.01, pump.z]) >= 0);
      const lanes = [-2.05, 2.05].map((v) => placeAt(island, 0, v)).filter(([x, z]) => !walls.some(([a, b, c, d]) => {
        const long = Math.hypot(c - a, d - b) || 1,
          t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / long ** 2));
        return Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z) < 1;
      }));
      assert.ok(lanes.length > 0, s.address);
      for (const [x, z] of lanes)
        for (const [u, v, r] of posts) assert.ok(Math.hypot(u - x, v - z) > r + 0.95, `${s.address} ${n}`);
    }
});

test("cars wait at some pumps, beside the island and not in the shop", () => {
  const cars = carsAtPumps();
  const sides = fuelStations.reduce((n, s) => n + s.islands.length * 2, 0);
  assert.ok(cars.length > sides * 0.2 && cars.length < sides * 0.6, `${cars.length} of ${sides}`);
  for (const [x, z] of cars) {
    assert.ok(onForecourt(x, z, 1));
    assert.ok(!fuelStations.some((s) => inside([x, z], [s.shop])));
  }
  assert.deepEqual(cars, carsAtPumps());
});

test("the canopy of the survey is no longer a house, and its neighbours stay", () => {
  const stores = read("district/shops"),
    data = structuredClone(plan);
  const kept = clearStations(data, stores);
  const ids = new Set(data.buildings.map((b) => b.id));
  for (const { rings, id } of fuelStations.flatMap((s) => s.roofs)) assert.equal(ids.has(id), rings.length > 0);
  const cut = new Set(fuelStations.flatMap((s) => s.roofs.map((r) => r.id)));
  for (const b of data.buildings) {
    if (cut.has(b.id)) assert.equal(b.front.length, b.rings.flat().length);
    for (const s of fuelStations) assert.ok(!inside(middle(s.canopy), b.rings), s.address);
    if (cut.has(b.id)) assert.ok(b.faces.length > 0, String(b.id));
  }
  const lost = plan.buildings.length - data.buildings.length;
  assert.ok(lost > 4 && lost < 20, String(lost));
  assert.ok(kept.some((s) => s.name === "Chocolat chocolat Inc"));
  assert.ok(!kept.some((s) => s.name === "Petro-Canada" && s.address.startsWith("7700")));
  shopPlaces(kept, data.buildings);
});

test("the map with its stations settles, and a car has asphalt under it at every pump", () => {
  const { data } = settle(structuredClone(plan), read("district/shops"));
  const road = covers(data.road);
  for (const s of fuelStations) for (const [x, z] of s.islands) assert.ok(road(x, z), s.address);
});

test("a plain block beyond the map makes room for a station, and a mall that holds its shop stays", () => {
  const far = at("5110 rue Saint-Denis");
  assert.ok(standsAsStation(far.canopy));
  assert.ok(standsAsStation(far.shop));
  const [x, z] = far.shop[0];
  assert.ok(!standsAsStation([[x - 60, z - 60], [x + 60, z - 60], [x + 60, z + 60], [x - 60, z + 60]]));
  assert.ok(!standsAsStation([[0, 0], [10, 0], [10, 10], [0, 10]]));
});

test("a canopy throws light to both sides of every island", () => {
  for (const s of fuelStations) assert.ok(lightsOf(s).length >= 2 * s.islands.length);
  assert.ok(halfIsland > 1.5);
});
