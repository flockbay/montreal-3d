import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { siteSolids } from "./app/villeray/driving/siteSolids.ts";
import { carve, modelsOf, modelHere, placed } from "./app/villeray/landmarks/index.ts";

const { sites } = await modelsOf("petite-patrie");
const district = JSON.parse(gunzipSync(readFileSync("public/areas/petite-patrie/district/district.bin")));

test("Îlot Rosemont spans the terminus behind the station and steps up along Saint-Denis", () => {
  const tower = sites.find((s) => s.name === "Îlot Rosemont");
  assert.ok(tower);
  const station = sites.find((s) => s.roofs.includes(835));
  assert.deepEqual(tower.origin, station.origin);
  assert.equal(tower.degrees, station.degrees);
  for (const level of [0, 1, 2]) {
    const kit = carve(tower, level, district.heights);
    const vertices = kit.geometry().attributes.position;
    let east = 0, west = 0, low = 100;
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
      if (x < -33) east = Math.max(east, y);
      if (x > 31) west = Math.max(west, y);
      if (x < -10 && z < -16 && z > -24) low = Math.min(low, y);
    }
    assert.ok(east >= 29 && east < 33, String(east));
    assert.ok(west >= 35 && west < 40, String(west));
    assert.ok(low >= 5.5 && low < 11, String(low));
    assert.ok(kit.triangles < [15500, 7200, 1700][level], String(kit.triangles));
  }
});

test("the Rosemont lobby and V piers stop cars but the bus passage stays clear", () => {
  const tower = sites.find((s) => s.name === "Îlot Rosemont");
  assert.ok(tower);
  modelHere({ sites: [tower] });
  const at = placed(tower);
  const cells = [-1, 0].map((i) => siteSolids(i, 0, 2000, district.heights));
  const walls = cells.flatMap((cell) => cell.walls), posts = cells.flatMap((cell) => cell.posts);
  const near = (x, z) => {
    const [u, v] = at(x, z);
    return posts.some(([a, b]) => Math.hypot(a - u, b - v) < 2) ||
      walls.some(([a, b, c, d]) => Math.hypot(a - u, b - v) < 2 || Math.hypot(c - u, d - v) < 2);
  };
  assert.ok(near(15, 22));
  assert.ok(near(-20, -28));
  assert.ok(!near(-20, -20));
});
