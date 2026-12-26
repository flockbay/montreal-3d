import { test } from "node:test";
import assert from "node:assert/strict";
import { boxOf, covers } from "./app/villeray/grid.ts";
import { height } from "./app/villeray/geo.ts";
import { pavementHeight } from "./app/villeray/slabs.ts";
import { terrainTiles } from "./app/villeray/terrain.ts";

const slope = (cells, at) => {
  const heights = [];
  for (let j = 0; j <= cells[1]; j++) for (let i = 0; i <= cells[0]; i++) heights.push(at(i, j));
  return heights;
};
test("a grid of heights without more belongs to an area around the origin", () => {
  const heights = slope([512, 448], (i, j) => i + 2 * j);
  assert.deepEqual(boxOf(heights), [0, 0, 4096, 3584]);
  for (const level of [height, pavementHeight]) {
    assert.ok(Math.abs(level(heights, 0, 0) - (256 + 448) / 100) < 1e-6);
    assert.ok(Math.abs(level(heights, 12, -4) - (257.5 + 447) / 100) < 1e-6);
  }
  assert.ok(covers(heights, 2047, 0) && !covers(heights, 2047, 0, 2) && !covers(heights, 0, 1793));
});
test("a grid of any size gives the same ground wherever it lies", () => {
  const heights = Object.assign(slope([64, 32], (i, j) => 3 * i + j), { middle: [1000, -600], cells: [64, 32] });
  const near = slope([64, 32], (i, j) => 3 * i + j);
  Object.assign(near, { cells: [64, 32] });
  for (const level of [height, pavementHeight])
    for (const [x, z] of [[0, 0], [100.5, -33], [-256, -128], [900, 900]])
      assert.ok(Math.abs(level(heights, x + 1000, z - 600) - level(near, x, z)) < 1e-9);
  const tiles = terrainTiles(heights);
  assert.equal(tiles.length, 2);
  const { min, max } = tiles[0].boundingBox.clone().union(tiles[1].boundingBox);
  assert.deepEqual([min.x, min.z, max.x, max.z].map(Math.round), [744, -728, 1256, -472]);
});
