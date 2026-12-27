import assert from "node:assert/strict";
import test from "node:test";
import { billboardPlan } from "./app/villeray/billboards.ts";
import { inside } from "./app/villeray/geo.ts";

/** A street of shops along x, each 8 m wide and 12 m deep, with their fronts towards z = 0. */
const street = Array.from({ length: 120 }, (_, i) => {
  const x = i * 8;
  const ring = [[x, -12], [x + 8, -12], [x + 8, 0], [x, 0]];
  return { a: [x, 0], b: [x + 8, 0], roof: { id: i, h: 8, rings: [ring] } };
});
const road = [[[0, 8], [960, 8]]];
const plan = (known = [], fronts = street) => billboardPlan(known, fronts, road, () => true, (x, z) => z > 0 && z < 4);

test("billboards stand on the roofs of shops, whole and far apart, and face the street", () => {
  const boards = plan();
  assert.ok(boards.length > 4, `${boards.length} billboards`);
  boards.forEach(({ x, z, wide, heading, roof }, i) => {
    assert.equal(roof, 8);
    // Its way ahead leads to the road.
    assert.ok(-Math.sin(heading) > 0.99);
    for (const k of [-0.5, 0.5]) assert.ok(street.some((f) => inside([x + k * wide, z], f.roof.rings)));
    for (const o of boards.slice(i + 1)) assert.ok(Math.hypot(o.x - x, o.z - z) > 75);
  });
  assert.deepEqual(plan(), boards);
});

test("those of the open map stand where they are, along the traffic, and never on a sloping roof", () => {
  const [first] = plan([[400, 2]], []);
  assert.deepEqual([first.x, first.z, first.roof], [400, 2, undefined]);
  assert.ok(Math.abs(Math.sin(first.heading)) < 0.01, "it faces across the road");
  assert.equal(plan([[400, 30]], []).length, 0);
  const steep = street.map((f) => ({ ...f, roof: { ...f.roof, pitch: {} } }));
  assert.equal(plan([], steep).length, 0);
});
