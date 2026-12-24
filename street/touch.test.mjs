import assert from "node:assert/strict";
import test from "node:test";
import { touched } from "./app/villeray/touch.ts";

const box = (x, z, w, d, h, base = 50) => ({
  center: [x + w / 2, z + d / 2],
  reach: Math.hypot(w, d) / 2,
  base,
  parts: [{ h, rings: [[[x, z], [x + w, z], [x + w, z + d], [x, z + d]]] }],
});
const ray = (origin, to) => {
  const at = ([x, y, z]) => ({ x, y, z });
  const way = to.map((n, i) => n - origin[i]),
    long = Math.hypot(...way);
  return { origin: at(origin), direction: at(way.map((n) => n / long)) };
};
const near = box(0, 0, 10, 10, 8),
  behind = box(0, -20, 10, 10, 20);

test("a tap finds the wall or the roof that is seen first", () => {
  const wall = touched(ray([5, 52, 30], [5, 52, 0]), [behind, near]);
  assert.equal(wall.which, 1);
  assert.ok(Math.abs(wall.z - 10) < 1e-9 && Math.abs(wall.distance - 20) < 1e-9);
  const roof = touched(ray([5, 100, 5.1], [5, 58, 5]), [behind, near]);
  assert.equal(roof.which, 1);
  assert.ok(Math.abs(roof.y - 58) < 1e-9);
  // Over the low one, against the tall one.
  assert.equal(touched(ray([5, 64, 30], [5, 64, 0]), [behind, near]).which, 0);
});

test("a tap on the street, in a courtyard or behind the eye finds nothing", () => {
  assert.equal(touched(ray([30, 60, 30], [30, 50, 29]), [near]), undefined);
  assert.equal(touched(ray([5, 52, 30], [5, 52, 60]), [near]), undefined);
  const yard = structuredClone(near);
  yard.parts[0].rings.push([[3, 3], [7, 3], [7, 7], [3, 7]]);
  assert.equal(touched(ray([5, 90, 5], [5, 50, 5.0001]), [yard]), undefined);
});

test("each part of a building has its own height", () => {
  const row = { ...box(0, 0, 20, 10, 6), parts: [box(0, 0, 10, 10, 6).parts[0], box(10, 0, 10, 10, 12).parts[0]] };
  const down = (x) => touched(ray([x, 99, 5.01], [x, 50, 5]), [row]).y;
  assert.ok(Math.abs(down(5) - 56) < 1e-9 && Math.abs(down(15) - 62) < 1e-9);
});
