import assert from "node:assert/strict";
import test from "node:test";
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { modelsOf, placed, clearSites, carve } from "./app/villeray/landmarks/index.ts";
import { inside } from "./app/villeray/geo.ts";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

test("O Mile-Ex keeps the passage under the link open between the two Saint-Urbain wings", async () => {
  const { sites } = await modelsOf("petite-patrie");
  const site = sites.find((s) => s.name === "O Mile-Ex");
  assert.ok(site);
  const data = JSON.parse(gunzipSync(readFileSync("public/areas/petite-patrie/district/district.bin")));
  const roof = data.buildings.find((b) => b.id === 15);
  const at = placed(site);
  assert.ok(inside(at(2, -6), roof.rings));
  clearSites(data, { sites: [site] });
  assert.ok(roof.modelled);
  assert.ok(!inside(at(2, -6), roof.rings));
  assert.ok(inside(at(-30, 20), roof.rings));
  assert.ok(inside(at(30, -20), roof.rings));
  for (const level of [0, 1, 2]) {
    const kit = carve(site, level, data.heights);
    const mesh = new Mesh(kit.geometry(), new MeshBasicMaterial({ side: DoubleSide }));
    const across = (y) => new Raycaster(new Vector3(2, y, 38), new Vector3(0, 0, -1)).intersectObject(mesh);
    assert.equal(across(1.7).length, 0);
    assert.ok(across(9).length > 0);
    for (const x of [-30, 30]) {
      const seen = new Raycaster(new Vector3(x, 30, 20), new Vector3(0, -1, 0)).intersectObject(mesh);
      assert.ok(Math.abs(seen[0].point.y - roof.h) < 0.6);
    }
    assert.ok(kit.triangles < [16000, 4500, 1800][level], String(kit.triangles));
  }
});
