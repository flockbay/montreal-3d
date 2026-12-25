import test from "node:test";
import assert from "node:assert/strict";
import { DataUtils } from "three";
import { atOnce } from "./app/villeray/chores.ts";
import { fieldSize, half, headOf, lampField, poolOf, wide } from "./app/villeray/lampField.ts";

const read = (field, x, z) => {
  const at = (v) => ((Math.floor(v) % fieldSize) + fieldSize) % fieldSize;
  const i = (at(z) * fieldSize + at(x)) * 4;
  return [0, 1, 2, 3].map((k) => DataUtils.fromHalfFloat(field.near[i + k]));
};
const settle = (field, x, z) => {
  let n = 0;
  for (let gap; (gap = field.missing(x, z)); n++) atOnce(field.fill(...gap.tile));
  return n;
};

test("numbers keep their value in sixteen bits", () => {
  for (const v of [0, 1, -1, 0.1, -0.0123, 3.7, 31.25, 0.00002])
    assert.ok(Math.abs(DataUtils.fromHalfFloat(half(v)) - v) <= Math.abs(v) * 0.001 + 1e-6, String(v));
});

test("a lamp lights the road before it more than the homes behind, and further along than across", () => {
  assert.equal(poolOf(0, 0, 7.55), 1);
  assert.ok(poolOf(0, 8, 7.55) > 1.3 * poolOf(0, -8, 7.55));
  assert.ok(poolOf(10, 0, 7.55) > 1.3 * poolOf(0, 10, 7.55));
  assert.equal(poolOf(31, 0, 7.55), 0);
  assert.ok(poolOf(0, 0, 9.15) < 1);
});

test("the light flows from the head of the lamp, wherever its pole faces", () => {
  for (const heading of [0, 1.1, -2.4]) {
    const lamp = [10, 20, heading, 0, 1],
      field = lampField([lamp], () => 32),
      { x, z } = headOf(lamp);
    settle(field, 0, 0);
    const [, below, , ground] = read(field, x, z);
    assert.ok(below > 0.97 && Math.abs(ground - 32) < 0.05);
    const [east, , south] = read(field, x + 6, z);
    assert.ok(east < -0.1 && Math.abs(south) < 0.12);
    assert.ok(read(field, x, z - 6)[2] > 0.1);
    assert.equal(read(field, x + 60, z)[1], 0);
  }
});

test("the near picture follows a drive with a few tiles at a time, and stays right", () => {
  const lamps = Array.from({ length: 40 }, (_, i) => [i * 34, 5, Math.PI / 2, 0, 1]);
  const field = lampField(lamps, () => 0);
  assert.equal(settle(field, 0, 0), 64);
  assert.equal(field.missing(20, 0), undefined);
  assert.equal(settle(field, 64, 0), 8);
  settle(field, 700, 0);
  const { x, z } = headOf(lamps[20]);
  assert.ok(read(field, x, z)[1] > 0.95);
});

test("light from a shop window is added, and taken back", () => {
  const field = lampField([], () => 0);
  settle(field, 0, 0);
  field.spill([[5, 5, 0, 0.6]]);
  assert.ok(settle(field, 0, 0) <= 4);
  assert.ok(read(field, 7, 5)[1] > 0.1);
  assert.equal(read(field, 3, 5)[1], 0);
  field.spill([]);
  settle(field, 0, 0);
  assert.equal(read(field, 7, 5)[1], 0);
});

test("the wide map shows every lamp where it stands", () => {
  const lamp = [-1200, 900, 0.3, 1, 0],
    field = lampField([lamp], () => 5);
  for (const _ of field.survey());
  const { x, z } = headOf(lamp);
  let best = 0;
  for (let i = 0; i < field.far.length / 2; i++) if (field.far[2 * i] > field.far[2 * best]) best = i;
  assert.ok(Math.abs((best % wide.width) - (x / wide.step + wide.width / 2)) < 1.5);
  assert.ok(Math.abs(Math.floor(best / wide.width) - (z / wide.step + wide.height / 2)) < 1.5);
  // Beside it lies the height of the ground, which keeps the light off the roofs.
  assert.ok(Math.abs((field.far[2 * best + 1] / 255 - 0.5) * wide.rise - 5) < 0.1);
});
