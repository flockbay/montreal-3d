import test from "node:test";
import assert from "node:assert/strict";
import { atOnce } from "./app/villeray/chores.ts";
import { lawnMark, lawnTop, markLawns } from "./app/villeray/yardLawns.ts";

function sheet() {
  const calls = [];
  const ctx = { globalCompositeOperation: "source-over", fillStyle: "" };
  for (const name of ["beginPath", "moveTo", "lineTo", "closePath"]) ctx[name] = (...at) => calls.push([name, ...at]);
  ctx.fill = () => calls.push(["fill", ctx.globalCompositeOperation, ctx.fillStyle]);
  ctx.createLinearGradient = (...line) => {
    const stops = [];
    return { line, stops, addColorStop: (t, color) => stops.push([t, color]) };
  };
  return { ctx, calls, fills: () => calls.filter(([name]) => name === "fill") };
}
const ring = [[0, 0], [4, 0], [4, -3], [0, -3]];
const heightOf = (color) => {
  const v = Number(color.match(/rgb\((\d+)/)[1]) / 255;
  return lawnTop * (v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
};

test("a lawn is marked with the height of its surface, from the wall to the sidewalk", () => {
  const { ctx, fills } = sheet();
  atOnce(markLawns(ctx, [[8, 0, 0, 0, 3, [ring]]], [], 0, 0, 80));
  const [[, , slope]] = fills();
  assert.deepEqual(slope.line, [0, 0, 0, -3]);
  assert.ok(Math.abs(heightOf(slope.stops[0][1]) - 0.019) < 0.001);
  assert.ok(Math.abs(heightOf(slope.stops.at(-1)[1]) - 0.096) < 0.001);
  assert.ok(slope.stops.every(([, color]) => color.endsWith(`/ ${lawnMark})`)));
});
test("paved yards and yards far away grow nothing", () => {
  const { ctx, fills } = sheet();
  atOnce(markLawns(ctx, [[1, 0, 0, 0, 3, [ring]], [8, 0, 200, 0, 3, [ring]]], [], 0, 0, 80));
  assert.equal(fills().length, 0);
});
test("the path to the door is cut out of its own lawn alone", () => {
  const { ctx, calls, fills } = sheet();
  const path = { x: 0, z: 0, u: 2, width: 1, start: 0.5 };
  atOnce(markLawns(ctx, [[8, 0, 0, 0, 3, [ring]]], [path, { ...path, x: 9 }], 0, 0, 80));
  assert.deepEqual(fills().map(([, mode]) => mode), ["source-over", "destination-out"]);
  assert.ok(calls.some(([name, x, z]) => name === "moveTo" && Math.abs(x - 1.45) < 1e-9 && z === -0.5));
  assert.equal(ctx.globalCompositeOperation, "source-over");
});
