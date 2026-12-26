import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { openGround } from "./app/villeray/openCity.ts";
import { ground, plans } from "./app/villeray/island/shapes.ts";
import { tileOf } from "./app/villeray/island/tiles.ts";

const bytes = gunzipSync(readFileSync(new URL("island-example.bin", import.meta.url)));
const tile = tileOf(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
const shape = ground(tile, plans.near);
/** The cells that the first triangles draw, by their first point. */
const drawn = (into, many) => {
  const cells = new Map();
  for (let t = 0; t < many; t += 6) {
    const a = Math.min(...into.subarray(t, t + 6));
    if (a < 65 * 65 && into[t + 5] < 65 * 65 && Math.max(...into.subarray(t, t + 6)) < 65 * 65) cells.set(a, (cells.get(a) ?? 0) + 1);
  }
  return cells;
};

test("a tile draws all of its ground where nothing else does", () => {
  const into = shape.index.slice().fill(0);
  assert.equal(openGround(shape, 64, 64, into, new Set(), () => undefined), shape.index.length);
  assert.deepEqual(into, shape.index);
});
test("the ground of a tile leaves out the cells that a detailed map has, and those alone", () => {
  const into = shape.index.slice();
  const many = openGround(shape, 64, 64, into, new Set(), () => (i, j) => i < 10 && j >= 60);
  const cells = drawn(into, many);
  assert.equal(cells.size, 64 * 64 - 40);
  assert.ok([...cells.values()].every((times) => times === 1));
  assert.ok(![...cells.keys()].some((a) => a % 65 < 10 && Math.floor(a / 65) >= 60));
});
test("a square that a finer tile draws is left out", () => {
  assert.equal(openGround(shape, 64, 64, shape.index.slice(), new Set([0]), () => undefined), 0);
});
