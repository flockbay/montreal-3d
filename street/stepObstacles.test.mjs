import assert from "node:assert/strict";
import test from "node:test";
import { stepObstacles } from "./app/villeray/bustle/walkers.ts";

test("a step meets only overlapping obstacles in street order, even when pushed across a boundary", () => {
  const street = stepObstacles();
  const rounds = Array.from({ length: 1500 }, (_, i) => ({
    x: Math.cos(i) * 128,
    z: Math.sin(i * 2) * 80,
    radius: 0.26 + (i % 8) * 0.3,
  }));
  street.place(rounds);
  for (const { x, z } of rounds) {
    let last = -1;
    for (let i = 0; i < rounds.length; i++) {
      const r = rounds[i];
      if ((x - r.x) ** 2 + (z - r.z) ** 2 >= (r.radius + 0.3) ** 2) continue;
      last = street.next(x, z, last);
      assert.equal(last, i);
    }
    assert.equal(street.next(x, z, last), -1);
  }
  street.place([{ x: -0.2, z: 0, radius: 0.5 }, { x: 0.8, z: 0, radius: 0.5 }]);
  assert.equal(street.next(-0.1, 0, -1), 0);
  assert.equal(street.next(0.6, 0, 0), 1);
  street.place([]);
  assert.equal(street.next(0.6, 0, -1), -1);
});
