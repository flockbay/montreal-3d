import assert from "node:assert/strict";
import test from "node:test";
import { clearStairs } from "./app/villeray/stairways.ts";

// A balcony three metres up, with a stair that leaves it to the front between 0.5 and 1.3.
const flight = Array.from({ length: 16 }, (_, i) => [
  [0.5, 3 - i * 0.2, 1 + i * 0.25],
  [1.3, 3 - i * 0.2, 1 + i * 0.25],
]);
const home = (...parts) => ({
  name: "1",
  flight,
  boxes: [[0, 2.9, 0.5, 4, 0.2, 1, "#888888"]],
  rods: [[[0.9, 2.8, 1.1], [0.9, 0, 1.1], 0.05, "#222222"]],
  parts: [["deck", 0, 1, 0, 0, 0, 3, 0, 4, 0.2, 0, 1.2], ...parts],
});
const rail = (x, z, u, w, y = 3) => ["rail", 0, 0, 0, 0, x, y, z, u, y, w, 0.9, "#222222", "plain"];
const railsOf = (d) => d.parts.filter((p) => p[0] === "rail").map((p) => [p[5], p[8]].map((v) => +v.toFixed(1)));

test("a railing opens where the stair goes through it", () => {
  assert.deepEqual(railsOf(clearStairs(home(rail(-2, 1.1, 2, 1.1)))), [
    [-2, 0.5],
    [1.3, 2],
  ]);
});
test("the railing of the steps to a door ends where a stair from above crosses them", () => {
  // It falls to the front beside the crossing stair and enters it on the way.
  const across = { ...home(["rail", 0, 0, 0, 0, 1.6, 1, 1.05, 0.9, 0.2, 2.17, 0.64, "#222222", "plain"]), flight: flight.map((step) => step.map(([x, y, z]) => [x, y - 2.2, z])) };
  const [[from, to]] = railsOf(clearStairs(across));
  assert.equal(from, 1.6);
  assert.ok(to >= 1.2 && to < 1.6, to);
});
test("a railing beside, over or far under the steps stays whole", () => {
  for (const one of [rail(-2, 1.1, 0.4, 1.1), rail(-2, 1.1, 2, 1.1, 6), rail(-2, 1.1, 2, 1.1, 0.5), rail(0.5, 1, 0.5, 3)])
    assert.equal(clearStairs(home(one)).parts[1], one);
});
test("a post steps out of the stair and still holds its balcony", () => {
  const post = ["post", 0, 0, 0, 1, 0.9, 2.8, 1.1, 0.9, 0, 1.1, "#222222", "pole"];
  const d = clearStairs(home(post)),
    [, , , , , x, , , u] = d.parts[1];
  assert.equal(x, u);
  assert.ok(x < 0.45 || x > 1.35, x);
  assert.ok(Math.abs(x) < 2);
  assert.equal(d.rods[0][0][0], x);
});
test("a home without stairs is left alone", () => {
  const d = { ...home(rail(-2, 1.1, 2, 1.1)), flight: [] };
  assert.equal(clearStairs(d), d);
});
