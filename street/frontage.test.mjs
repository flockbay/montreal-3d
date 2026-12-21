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
test("street trees on the sidewalk use the corresponding captured row", async () => {
  const { treeRow } = await import("./app/villeray/frontage.ts");
  const list = rows();
  assert.equal(treeRow(list, 99.4, 621.2), list[0]);
  assert.equal(treeRow(list, 102, 634.5), list[1]);
  assert.equal(treeRow(list, 88.2, 609), undefined);
});
test("the parallel street at Berto stays on district geometry", () => {
  const all = rows();
  assert.deepEqual(nearby(all, 269, 761, 7, new Set(all)), []);
});
test("paired survey data fits a 27 MiB decoded mesh budget per block", () => {
  const rows = JSON.parse(readFileSync("app/villeray/captures.json")).filter(
    (c) => c.segment === plan.segment,
  );
  const decoded = (file) => {
    const b = gunzipSync(readFileSync("public/blocks/" + file));
    const doc = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
    return doc.buffers
      .filter((b) => b.extensions?.EXT_meshopt_compression?.fallback)
      .reduce((s, b) => s + b.byteLength, 0);
  };
  const size = rows.reduce(
    (s, r) => s + Math.max(decoded(r.frontage), r.city ? decoded(r.city) : 0),
    0,
  );
  assert.ok(size > 0 && size < 27 * 1024 * 1024, String(size));
});
test("the survey compiler runs before static builds and labels actual address parity", () => {
  const pkg = JSON.parse(readFileSync("package.json"));
  assert.equal(pkg.scripts.prebuild, "node frontage.mjs");
  const all = JSON.parse(readFileSync("app/villeray/captures.json"));
  assert.equal(
    all.find((r) => r.segment === plan.segment && r.city).label,
    "Even side",
  );
});
test("a single surveyed block stays detailed even from overview", async () => {
  const { resident } = await import("./app/villeray/frontage.ts");
  const pair = rows();
  assert.deepEqual(resident(pair, []), pair);
  assert.deepEqual(resident([...pair, ...pair], pair), pair);
});
test("branch crowns stay at the tips and keep the lower trunk open", async () => {
  const { leafRadius } = await import("./app/villeray/frontage.ts");
  assert.equal(leafRadius(4, 1), 0);
  assert.equal(leafRadius(8, 4), 0);
  assert.ok(leafRadius(6, 5) > 0.25);
  assert.ok(leafRadius(18, 15) < 1.8);
});
test("street view chooses a clear approach without moving the target building", async () => {
  const { viewStation, point } = await import("./app/villeray/frontage.ts");
  const [row] = rows();
  assert.equal(viewStation(row, 20, []), 20);
  const straight = point(row, 20, -5);
  const shifted = viewStation(row, 20, [[...straight, 6, 0]]);
  assert.ok(Math.abs(shifted - 20) >= 1.5);
  assert.ok(Math.abs(shifted - 20) <= 3);
});
test("street approach avoids lining up a parking sign with the entrance", async () => {
  const { viewStation } = await import("./app/villeray/frontage.ts");
  const [row] = rows();
  const [x, z] = point(row, 20, -4);
  assert.ok(Math.abs(viewStation(row, 20, [], [{ x, z }]) - 20) > 1);
});
test("the street inspection link looks along the surveyed axis", async () => {
  const { alongStreet } = await import("./app/villeray/frontage.ts");
  const rows = JSON.parse(
    (await import("node:fs")).readFileSync("app/villeray/captures.json"),
  );
  for (const row of rows) {
    const y = alongStreet(row);
    assert.ok(Math.abs(-Math.sin(y) - row.axis[0]) < 0.0001);
    assert.ok(Math.abs(-Math.cos(y) - row.axis[1]) < 0.0001);
  }
});
