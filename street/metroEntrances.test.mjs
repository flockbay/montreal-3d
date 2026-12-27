import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { carve, modelsOf } from "./app/villeray/landmarks/index.ts";

const { sites } = await modelsOf("petite-patrie");
const district = JSON.parse(gunzipSync(readFileSync("public/areas/petite-patrie/district/district.bin")));
for (const [roof, name, low, high] of [[835, "Rosemont", 7, 8.8], [1133, "Jean-Talon", 5, 5.5]]) {
  test(`Métro ${name} owns its entrance and keeps its roofline at all distances`, () => {
    const matches = sites.filter((s) => s.roofs.includes(roof));
    assert.equal(matches.length, 1);
    const [site] = matches;
    assert.ok(site.name.includes(name));
    const { center } = district.buildings.find((b) => b.id === roof);
    assert.ok(Math.hypot(center[0] - site.origin[0], center[1] - site.origin[1]) < 1);
    for (const level of [0, 1, 2]) {
      const kit = carve(site, level, district.heights);
      const geometry = kit.geometry();
      geometry.computeBoundingBox();
      const top = geometry.boundingBox.max.y;
      assert.ok(top >= low && top <= high, String(top));
      assert.ok(kit.triangles < [12000, 5000, 1200][level], String(kit.triangles));
    }
  });
}
