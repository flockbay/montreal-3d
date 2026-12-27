import assert from "node:assert/strict";
import test from "node:test";
import { carve, modelsOf, placed } from "./app/villeray/landmarks/index.ts";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const file = "public/areas/petite-patrie/district/district.bin";
test("Saint-Ambroise school follows both ends of its surveyed frontage at every distance", { skip: !existsSync(file) }, async () => {
  const { buildings, heights } = JSON.parse(gunzipSync(readFileSync(file)));
  const { sites } = await modelsOf("petite-patrie");
  const school = sites.find((s) => s.name === "École Saint-Ambroise");
  assert.deepEqual(school?.roofs, [482]);
  const roof = buildings.find((b) => b.id === school.roofs[0]);
  const at = placed(school);
  for (const level of [0, 1, 2]) {
    const kit = carve(school, level, heights);
    const p = kit.geometry().attributes.position.array;
    const corners = [4, 9, 18, 23].map((index) => roof.rings[0][index]);
    let top = 0;
    const gaps = corners.map(() => Infinity);
    for (let i = 0; i < p.length; i += 3) {
      const [x, z] = at(p[i], p[i + 2]);
      top = Math.max(top, p[i + 1]);
      corners.forEach(([u, v], n) => gaps[n] = Math.min(gaps[n], Math.hypot(x - u, z - v)));
    }
    assert.ok(gaps.every((d) => d < 0.6), gaps.join(", "));
    assert.ok(Math.abs(top - roof.h) < 0.6);
    assert.ok(kit.triangles < [26000, 10500, 2400][level]);
  }
});
