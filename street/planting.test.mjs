import test from "node:test";
import assert from "node:assert/strict";
import { arrange } from "./app/villeray/planting.ts";

const home = (plants, extra = {}) => ({
  name: "1 rue", a: [0, 0], boxes: [], rods: [], flight: [], plants, ...extra,
});
const yard = (d, depth = 4) => arrange(d, () => depth, () => 0);

test("plants stay between the wall and the sidewalk, at a believable height", () => {
  const clumps = yard(home([["shrub", 0, 4, 5, "#446633", "yard"], ["conifer", 3, 1, 9, "#335533", "wall"]]));
  assert.ok(clumps.length > 4);
  for (const c of clumps) {
    assert.ok(c.at[2] >= 0.4 && c.at[2] <= 3.65);
    assert.ok(c.h < 4);
  }
});

test("nothing grows on the stairs or where there is no yard", () => {
  const plants = [["shrub", 0, 4, 1, "#446633", "yard"]];
  const flight = [[[-1, 1, 0], [1, 1, 0]], [[-1, 0, 4], [1, 0, 4]]];
  const clumps = yard(home(plants, { flight }));
  assert.ok(clumps.length > 0);
  assert.ok(clumps.every((c) => Math.abs(c.at[0]) > 1));
  assert.deepEqual(yard(home(plants), 0.5), []);
});

test("the same garden grows the same way every time, and lawns add no plants", () => {
  const d = home([["flowers", 0, 2, 0.5, "#cc5577", "sidewalk"]]);
  assert.deepEqual(yard(d), yard(d));
  assert.deepEqual(yard(home([["lawn", 0, 4, 0.1, "#557733", "yard"]])), []);
});
