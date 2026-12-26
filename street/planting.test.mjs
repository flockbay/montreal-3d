import test from "node:test";
import assert from "node:assert/strict";
import { arrange, inLeaf, muted } from "./app/villeray/planting.ts";

const home = (plants, extra = {}) => ({
  name: "1 rue", a: [6, 0], b: [-6, 0], wall: [], boxes: [], rods: [], flight: [], plants, ...extra,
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

test("a way stays open from a door at ground level to the sidewalk", () => {
  const plants = [["tall_shrub", 0, 6, 2, "#446633", "yard"]];
  const parts = (foot) => [["door", 0, 0, 0, 0, 1, foot + 1.05, 0, 0.9, 2.1]];
  const near = (d) => yard(d).filter((c) => Math.abs(c.at[0] - 1) < 0.6).length;
  assert.equal(near(home(plants, { parts: parts(0.4) })), 0);
  assert.ok(near(home(plants, { parts: parts(3) })) > 0);
});

test("plants make way for a bay and for a railing, and grow before them where the yard goes on", () => {
  const plants = [["shrub", 0, 6, 1, "#446633", "wall"]];
  const bay = yard(home(plants, { wall: [[-1, 1, 0, 6, "#aa5533", 0.6]] }));
  assert.ok(bay.some((c) => Math.abs(c.at[0]) < 1), "some grow before the bay");
  assert.ok(bay.every((c) => Math.abs(c.at[0]) > 1 || c.at[2] > 0.6));
  const rail = [["rail", 0, 0, 0, 0, 1.5, 0.5, 0, 1.5, 0.5, 1.4, 0.9]];
  assert.ok(yard(home(plants, { parts: rail })).every((c) => Math.abs(c.at[0] - 1.5) > 0.05 || c.at[2] > 1.4));
  const high = [["deck", 0, 0, 0, 0, 0, 4, 0, 6, 0.2, 0, 1.2]];
  assert.deepEqual(yard(home(plants, { parts: high })), yard(home(plants)), "a balcony overhead takes nothing");
});

test("nothing grows over the line to the next yard", () => {
  const plants = [["shrub", 1, 6, 1, "#446633", "yard"]];
  const clumps = yard(home(plants, { a: [2, 0], b: [-2, 0] }));
  assert.ok(clumps.length > 0);
  assert.ok(clumps.every((c) => c.at[0] < 1.95));
});

test("the same garden grows the same way every time, and lawns add no plants", () => {
  const d = home([["flowers", 0, 2, 0.5, "#cc5577", "sidewalk"]]);
  assert.deepEqual(yard(d), yard(d));
  assert.deepEqual(yard(home([["lawn", 0, 4, 0.1, "#557733", "yard"]])), []);
});

test("shrubs photographed without their leaves are green in summer", () => {
  const leaf = (color) => {
    const plants = [["shrub", 0, 2, 1, color, "yard"]];
    return yard(home(plants)).find((c) => c.shape === "leaf").color;
  };
  for (const dry of ["#7a5c3e", "#8a7a55", "#5d4a38"]) {
    const [r, g, b] = leaf(dry).match(/[0-9a-f]{2}/g).map((v) => parseInt(v, 16));
    assert.ok(g > r && g > b, dry);
  }
  assert.equal(leaf("#446633"), "#446633");
  assert.equal(inLeaf("#7a2f3a", 1), "#7a2f3a");
  const pot = yard(home([["planter", 0, 1, 1, "#8a5c3e", "yard"]])).find((c) => c.shape === "box");
  assert.equal(pot.color, "#8a5c3e");
});

test("golden and red shrubs keep their hue without glowing", () => {
  const split = (c) => c.match(/[0-9a-f]{2}/g).map((v) => parseInt(v, 16));
  const [r, g, b] = split(muted("#c8d428"));
  assert.ok(g >= r && r > b && g < 150 && g - b < 85, muted("#c8d428"));
  const [wr, wg, wb] = split(muted("#c03a8a"));
  assert.ok(wr > wg && wr > wb && wr < 100 && wb - wg < 12, muted("#c03a8a"));
  assert.equal(muted("#446633"), "#446633");
});
