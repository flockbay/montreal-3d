import assert from "node:assert/strict";
import test from "node:test";
import {
  clumps,
  fenceGeometry,
  fenceKinds,
  laneWear,
} from "./app/villeray/lanes.ts";

const slope = (x) => 40 + x / 10;

test("Every kind of fence follows the ground to its own height", () => {
  fenceKinds.forEach((_, kind) => {
    const g = fenceGeometry([[0, 0, 12, 0, kind, 1.8, 0.5, 0]], slope);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const up = p.getY(i) - slope(p.getX(i));
      assert.ok(up > -0.1 && up < 1.85, `${fenceKinds[kind]} at ${up}`);
      assert.ok(Math.abs(p.getZ(i)) < 0.5);
    }
    assert.ok(Math.max(...g.index.array) < p.count);
    g.dispose();
  });
});

test("Weeds grow in clumps on the lane side of a lot line, the same every time", () => {
  const edge = [0, 0, 30, 0, 0, 1, 1];
  const found = clumps(edge);
  assert.deepEqual(found, clumps(edge));
  assert.ok(found.length > 10);
  assert.ok(found.every(([x, z]) => x >= 0 && x <= 30 && z > 0 && z < 0.6));
  const gaps = found.slice(1).map(([x], i) => x - found[i][0]);
  assert.ok(Math.max(...gaps) > 3 * Math.min(...gaps));
});

test("Cracks, patches and drains stay on the lane whichever way its outline runs", () => {
  const ring = [
    [0, 0],
    [80, 0],
    [80, 5],
    [0, 5],
  ];
  for (const outline of [ring, [...ring].reverse()]) {
    const { bands, drains } = laneWear(outline, 2, false);
    assert.ok(drains.length > 0);
    for (const [x, z] of drains) {
      assert.ok(x > 0 && x < 80);
      assert.ok(Math.abs(z - 2.5) < 0.5, "a drain lies along the middle");
    }
    assert.ok(new Set(bands.map((b) => b.kind)).size === 4);
    for (const { path } of bands)
      for (const [x, z] of path)
        assert.ok(x > -0.5 && x < 80.5 && z > -0.2 && z < 5.2, `${x}, ${z}`);
  }
});
