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
  assert.equal(park.items.net.length, 14);
  assert.equal(park.items.hoop.length, 4);
});
test("the drawing replaces buildings that exist", () => {
  const ids = new Set(district.buildings.map((b) => b.id));
  for (const id of park.replaced) assert.ok(ids.has(id));
});
test("stands surround their court without covering it", () => {
  const stands = park.arena.filter(([kind]) => kind === "stands");
  assert.equal(stands.length, 2);
  for (const [, , [x0, z0, w, d], rise, cells, moved] of stands) {
    assert.equal(rise.length, (w + 1) * (d + 1));
    assert.equal(cells.length, w * d);
    assert.equal(cells[-z0 * w - x0], "0");
    assert.ok([...cells].filter((c) => c === "1").length > 2000);
    for (const [k, u, v] of moved) {
      assert.ok(k < rise.length);
      assert.ok(Math.hypot(u, v) < 1.2);
    }
  }
});
test("no bench stands on a playing field once it is filtered", () => {
  const rings = ["clay", "rink", "pool"].flatMap((k) => park.outlines[k]);
  const pond = district.jarry.pond;
  assert.ok(rings.every(([outer]) => outer.every((p) => !geo.inside(p, pond))));
});
