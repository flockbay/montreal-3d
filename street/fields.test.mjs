import { files, pilot } from "./here.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import * as geo from "./app/villeray/geo.ts";

const read = (name) =>
  JSON.parse(gunzipSync(readFileSync(new URL(`district/${name}`, files))));
const park = read("parks.bin");
const district = read("district.bin");

test("the park has every kind of field that the city lists", { skip: !pilot }, () => {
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
    "rubber",
    "splash",
  ])
    assert.ok(park.surfaces[kind]?.length > 5, kind);
  assert.ok(park.items.goal.length >= 24);
  assert.equal(park.items.net.length, 12);
  assert.equal(park.items.hoop.length, 16);
});
test("the stadium's forecourt is paved between kerbed lawns", { skip: !pilot }, () => {
  const paved = (x, z) =>
    park.outlines.asphalt.some((rings) => geo.inside([x, z], rings));
  assert.ok(paved(-440, 1246) && paved(-520, 1262));
  // Where tents stood in the photograph there is only grass.
  for (const [x, z] of [
    [-490, 1240],
    [-476, 1212],
    [-412, 1204],
    [-520, 1250],
  ])
    assert.ok(!paved(x, z), `${x} ${z}`);
  assert.ok(park.fences.filter(([kind]) => kind === "kerb").length > 8);
  assert.ok(park.items.planter.length > 10 && park.items.sign.length > 3);
});
test("every park outside Parc Jarry has its own fields and furniture", { skip: !pilot }, () => {
  const near = (kind, x, z, reach) =>
    (park.items[kind] ?? []).filter(
      (p) => Math.hypot(p[0] - x, p[1] - z) < reach,
    );
  // Villeray, De Normanville, Le Prévost and Nicolas-Tillemont.
  assert.equal(near("uprights", 159, -223, 90).length, 2);
  assert.ok(near("geyser", 412, -126, 20).length > 2);
  assert.ok(near("tower", 645, 105, 40).length > 0);
  assert.ok(near("pingpong", 454, -114, 12).length > 0);
  assert.ok(near("BNC", 460, -90, 90).length > 20);
  assert.ok(near("plot", -100, -238, 90).length > 300);
  // The city floods the soccer field at Nicolas-Tillemont.
  assert.equal(park.winter.length, 1);
  // Football is painted in yellow, soccer over it in white.
  const paints = new Set(park.lines.map(([, , paint]) => paint));
  assert.deepEqual([...paints].sort(), [0, 1, 2]);
});
test("nothing that people play with stands in the pond or on a road", () => {
  const roads = [...district.road, ...district.junction];
  for (const kind of ["tower", "swings", "slide", "dome", "pingpong", "plot"])
    for (const [x, z] of park.items[kind] ?? []) {
      assert.ok(!district.jarry || !geo.inside([x, z], district.jarry.pond), kind);
      assert.ok(!roads.some((r) => geo.inside([x, z], r)), `${kind} ${x} ${z}`);
    }
});
test("the drawing replaces buildings that exist", () => {
  const ids = new Set(district.buildings.map((b) => b.id));
  for (const id of park.replaced) assert.ok(ids.has(id));
});
test("no bench stands on a playing field once it is filtered", { skip: !pilot }, () => {
  const rings = ["clay", "rink", "pool"].flatMap((k) => park.outlines[k]);
  const pond = district.jarry.pond;
  assert.ok(rings.every(([outer]) => outer.every((p) => !geo.inside(p, pond))));
});
