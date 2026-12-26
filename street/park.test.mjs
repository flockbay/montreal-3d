import { pilot, read as noted } from "./here.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import * as geo from "./app/villeray/geo.ts";

const data = JSON.parse(
  gunzipSync(readFileSync("public/district/district.bin")),
);
test("local bench seat faces +z before the rotation around the vertical axis", () => {
  assert.deepEqual(geo.parkOffset([5, 6, 0], 2, 1), [7, 7]);
  const [x, z] = geo.parkOffset([5, 6, Math.PI / 2], 2, 1);
  assert.ok(Math.abs(x - 6) < 1e-6 && Math.abs(z - 4) < 1e-6);
});
test("survey furniture is on land and all five kinds are present", () => {
  const { pond, items } = data.jarry;
  assert.deepEqual(
    Object.fromEntries(Object.entries(items).map(([k, v]) => [k, v.length])),
    { BNC: 155, FAB: 10, TPN: 70, POU: 94, SUV: 18 },
  );
  for (const [x, z, a] of Object.values(items).flat()) {
    assert.ok(Number.isFinite(a));
    assert.ok(!geo.inside([x, z], pond));
  }
});
test("Jarry destinations lead to pond and a mapped picnic site", { skip: !pilot }, async () => {
  const rows = geo.places(data, undefined, (await noted("/place/spots.json")).also);
  const [lake] = geo.search(rows, "etang jarry");
  const [picnic] = geo.search(rows, "pique nique jarry");
  assert.ok(lake && geo.inside([lake.x, lake.z], data.jarry.pond));
  assert.ok(
    picnic &&
      data.jarry.items.TPN.some(
        ([x, z]) => Math.hypot(x - picnic.x, z - picnic.z) < 3,
      ),
  );
});
test("close-up path boundaries retain the field and the pond as holes", () => {
  const { paths } = data.jarry;
  assert.ok(paths?.length > 25);
  assert.ok(!geo.inside([-252, 1041], paths));
  assert.ok(!geo.inside([-530, 1030], paths));
  assert.ok(
    paths.flat().some(([x, z]) => geo.inside([x + 0.5, z + 0.5], paths)),
  );
});
test("pond shader receives a tight projected extent for water shading", () => {
  const bounds = geo.ringBounds(data.jarry.pond);
  assert.deepEqual(bounds, [-324.72, 980.93, -172.8, 1099.96]);
});
