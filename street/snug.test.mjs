import assert from "node:assert/strict";
import test from "node:test";
import { directions, halves, paired, tints } from "./app/villeray/snug.ts";

const close = (a, b, by) => assert.ok(Math.abs(a - b) < by, `${a} ${b}`);

test("numbers in less room keep their value", () => {
  const way = directions([0, 0.6, -0.8]);
  [way.getX(0), way.getY(0), way.getZ(0)].forEach((v, k) => close(v, [0, 0.6, -0.8][k], 0.005));
  const colour = tints([0.016, 0.5, 1.2]);
  [colour.getX(0), colour.getY(0), colour.getZ(0), colour.getW(0)].forEach((v, k) =>
    close(v, [0.016, 0.5, 1, 1][k], 2e-5),
  );
  close(halves([3.14159, 2], 2).getX(0), 3.14159, 0.002);
});

test("two triangles share their edge, and no corner that differs in anything", () => {
  const position = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0];
  const plain = paired({ position }, 6);
  assert.deepEqual([...plain.index], [0, 1, 2, 0, 2, 3]);
  assert.equal(plain.columns.position.length, 12);
  // The second triangle has another shade.
  const split = paired({ position, shade: [1, 1, 1, 2, 2, 2] }, 6);
  assert.deepEqual([...split.index], [0, 1, 2, 3, 4, 5]);
  // Corners are never shared beyond their pair.
  assert.equal(paired({ position: [...position, ...position] }, 12).columns.position.length, 24);
});
