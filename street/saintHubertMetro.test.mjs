import assert from "node:assert/strict";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { existsSync, readFileSync } from "node:fs";
import { carve, clearSites, placed } from "./app/villeray/landmarks/index.ts";
import { saintHubertMetro as site } from "./app/villeray/landmarks/petite-patrie/saintHubertMetro.ts";

const file = "public/areas/petite-patrie/district/district.bin";
test("the Jean-Talon entrance keeps the Plaza shops and the building across the lane", { skip: !existsSync(file) }, () => {
  const map = JSON.parse(gunzipSync(readFileSync(file)));
  const other = map.buildings.find((b) => b.id === 586);
  const original = structuredClone(other);
  clearSites(map, { sites: [site] });
  const shops = map.buildings.find((b) => b.id === 14);
  for (const ring of shops.rings) {
    for (const [i, [x, z]] of ring.entries()) {
      const [a, b] = ring.at(i - 1);
      assert.ok(Math.hypot(a - x, b - z) > 1e-8, "a vertex on the party wall occurs only once");
    }
  }
  assert.ok(shops.faces.some((f) => f.address === "784–794 rue Jean-Talon Est"));
  assert.ok(shops.replaced(placed(site)(5, -4)));
  assert.ok(!shops.replaced(placed(site)(-5, -4)));
  assert.ok(!shops.replaced(placed(site)(2, -15)));
  assert.deepEqual(other, original);
  for (const level of [0, 1, 2]) {
    const kit = carve(site, level, map.heights);
    assert.ok(kit.triangles < [6500, 3400, 1000][level]);
  }
});
