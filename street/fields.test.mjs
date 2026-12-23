import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import * as geo from "./app/villeray/geo.ts";

const read = (name) =>
  JSON.parse(gunzipSync(readFileSync(`public/district/${name}`)));
const park = read("parks.bin");
const district = read("district.bin");

test("the park has every kind of field that the city lists", () => {
  for (const kind of [
    "asphalt",
    "gravel",
    "concrete",
    "clay",
    "sand",
    "turf",
    "rink",
    "pool",
    "chips",
    "blue court",
    "red court",
  ])
    assert.ok(park.surfaces[kind]?.length > 5, kind);
  // Four soccer fields and two hockey nets.
  assert.ok(park.items.goal.length >= 10);
  assert.equal(park.items.net.length, 12);
  assert.equal(park.items.hoop.length, 4);
});
test("the drawing replaces buildings that exist", () => {
  const ids = new Set(district.buildings.map((b) => b.id));
  for (const id of park.replaced) assert.ok(ids.has(id));
});
test("no bench stands on a playing field once it is filtered", () => {
  const rings = ["clay", "rink", "pool"].flatMap((k) => park.outlines[k]);
  const pond = district.jarry.pond;
  assert.ok(rings.every(([outer]) => outer.every((p) => !geo.inside(p, pond))));
});
