import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { register } from "./frontage.mjs";
import { nearby, point, local } from "./app/villeray/frontage.ts";
const district = JSON.parse(
  gunzipSync(readFileSync("public/district/district.bin")),
);
const plan = JSON.parse(readFileSync("../ios/App/Drolet.json"));
const rows = () => register(plan, district.buildings);
test("Frontage finds the shared municipal shells on both sides of Drolet", () => {
  const [a, b] = rows();
  assert.deepEqual(
    a.roofs.sort((a, b) => a - b),
    [50, 670],
  );
  assert.deepEqual(b.roofs, [44]);
  assert.equal(a.segment, plan.segment);
  const [x, z] = point(a, 20.73, -12.67);
  assert.ok(Math.hypot(x - 101.25, z - 614.73) < 0.2);
  assert.ok(Math.abs(local(a, x, z)[0] - 20.73) < 1e-6);
});
test("another survey can register without a street name or roof index", () => {
  const [row] = register(
    {
      segment: 11,
      origin: [295300, 5045000],
      axis: [0, 1],
      spans: [{ start: 0, end: 10, side: 1, front: 4 }],
    },
    [
      {
        id: 81,
        rings: [
          [
            [-4, 0],
            [-4, -10],
            [-12, -10],
            [-12, 0],
          ],
        ],
      },
    ],
  );
  assert.deepEqual(row.roofs, [81]);
  assert.deepEqual(point(row, 5, -6), [-6, -5]);
});
test("an unmatched or partial capture cannot hide a shared roof", () => {
  assert.throws(() =>
    register({ ...plan, spans: plan.spans.slice(0, 3) }, district.buildings),
  );
  assert.throws(() =>
    register({ ...plan, origin: [0, 0] }, district.buildings),
  );
});
test("distance uses the full street span, with hysteresis and a bounded working set", () => {
  const [a, b] = rows();
  const [x, z] = point(a, 227, 0);
  assert.equal(nearby([a, b], x, z, 25, new Set()).length, 2);
  assert.equal(nearby([a, b], x, z, 200, new Set()).length, 0);
  assert.equal(nearby([a, b], x, z, 115, new Set([a])).length, 1);
  assert.equal(nearby([a, b], x + 400, z, 2, new Set()).length, 0);
});
test("published rows are independently loadable and contain no cameras or linked media", () => {
  const catalog = JSON.parse(readFileSync("app/villeray/captures.json"));
  const captured = catalog.filter((c) => c.segment === plan.segment);
  assert.equal(captured.length, 2);
  const urls = new Set();
  for (const c of catalog) {
    for (const file of [c.frontage, c.city].filter(Boolean)) {
      assert.match(file, /^survey-[a-f0-9]{12}\.bin$/);
      assert.ok(!urls.has(file));
      urls.add(file);
      const glb = gunzipSync(readFileSync("public/blocks/" + file));
      const doc = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
      assert.ok(
        doc.meshes.length &&
          doc.extensionsRequired.includes("EXT_meshopt_compression"),
      );
      assert.ok(!doc.cameras && !doc.images?.some((img) => img.uri));
      if (file === c.city) assert.ok(!doc.images?.length);
    }
  }
  assert.equal(captured.filter((c) => c.city).length, 1);
});
