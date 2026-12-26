import assert from "node:assert/strict";
import test from "node:test";
import { clashes, Solids, Space, sunk } from "./clashes/solids.mjs";

test("two boxes are as deep in each other as one must move to come clear", () => {
  const s = new Solids();
  s.upright("car", "a", [0, 0, 0], [4, 1.5, 2]);
  s.upright("car", "b", [0, 0, 1.7], [4, 1.5, 2]);
  s.upright("car", "c", [0, 0, 2.1], [4, 1.5, 2]);
  // Turned by an eighth, its corner reaches further than its side.
  s.upright("car", "d", [0, 0, -2.3], [2, 1.5, 2], Math.PI / 4);
  assert.ok(Math.abs(sunk(s, 0, 1) - 0.3) < 1e-9);
  assert.equal(sunk(s, 0, 2), 0);
  assert.ok(Math.abs(sunk(s, 0, 3) - (Math.SQRT2 - 1.3)) < 1e-9);
});

test("a bar passes over what is lower than itself", () => {
  const s = new Solids();
  s.upright("bin", "a", [0, 0, 0], [1, 1, 1]);
  s.bar("rail", "b", [-3, 1.1, 0], [3, 1.1, 0], 0.1);
  s.bar("rail", "c", [-3, 0, 0], [3, 1, 0], 0.1);
  assert.equal(sunk(s, 0, 1), 0);
  assert.ok(sunk(s, 0, 2) > 0.1);
});

test("each pair is found once, however many squares it covers", () => {
  const s = new Solids();
  s.bar("fence", "a", [-20, 0.5, 0], [20, 0.5, 0], 0.1, 1);
  s.bar("fence", "b", [-20, 0.5, 1], [20, 0.5, -1], 0.1, 1);
  s.upright("tree", "c", [100, 0, 0], [1, 1, 1]);
  assert.equal([...clashes(s, () => 0.02)].length, 1);
  assert.equal([...clashes(s, (a, b, own) => (own ? 0.02 : undefined))].length, 0);
});

test("a space tells what something would stand in, and keeps only what is put there", () => {
  const space = new Space();
  const box = (x) => (s) => s.upright("car", "a", [x, 0, 0], [4, 1, 2]);
  const first = space.put(box(0));
  assert.equal(space.met(box(3), () => 0).length, 1);
  assert.equal(space.met(box(3), () => 0).length, 1);
  assert.equal(space.met(box(5), () => 0).length, 0);
  assert.equal(space.met(box(3), () => undefined).length, 0);
  space.take(first);
  assert.equal(space.met(box(3), () => 0).length, 0);
});
