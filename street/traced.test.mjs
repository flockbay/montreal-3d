import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { traced } from "./app/villeray/driving/traced.ts";

const box = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z);
const trace = (g) => traced(g.attributes.position.array, g.index.array, () => 0);

test("a thin post becomes a post and a wide block gets lines around it", () => {
  const { walls, posts } = trace(box(0.08, 2, 0.08, 3.1, 1, 4.1));
  assert.equal(walls.length, 0);
  assert.equal(posts.length, 1);
  assert.ok(Math.hypot(posts[0][0] - 3.1, posts[0][1] - 4.1) < 0.15);
  const block = trace(box(2, 1, 3, 10, 0.5, 10));
  assert.equal(block.posts.length, 0);
  assert.ok(block.walls.length >= 4 && block.walls.length <= 12, block.walls.length);
  assert.ok(Math.abs(Math.min(...block.walls.map((w) => w[0])) - 9) < 0.3);
});
test("a car passes over what is low and under what is high", () => {
  for (const g of [box(3, 0.3, 3, 0, 0.15, 0), box(3, 0.2, 3, 0, 2.2, 0)]) {
    const { walls, posts } = trace(g);
    assert.equal(walls.length + posts.length, 0);
  }
});
