import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { lifted } from "./app/villeray/apart.ts";
import { Kit, facing, rect } from "./app/villeray/landmarks/kit.ts";
import { unstack } from "./app/villeray/unstack.ts";
import { fights, triangles } from "./seams.mjs";

const plate = (x, w, z = 0) => [x, 0, z, x + w, 0, z, x + w, w, z, x, 0, z, x + w, w, z, x, w, z];
const soup = (...plates) => Float32Array.from(plates.flat());

test("a small plate comes out of the wall it lies in, and the wall stays", () => {
  const p = soup(plate(1, 1), plate(0, 5));
  unstack(p, 4, (t) => (t < 2 ? 1 : 2));
  assert.ok(p.subarray(0, 18).every((v, i) => i % 3 !== 2 || Math.abs(v - lifted) < 1e-7));
  assert.ok(p.subarray(18).every((v, i) => i % 3 !== 2 || v === 0));
});
test("plates beside each other, of one look, or back to back stay", () => {
  const turned = plate(0, 1).map((_, i, all) => all[9 * Math.floor(i / 9) + 3 * (2 - (Math.floor(i / 3) % 3)) + (i % 3)]);
  for (const [other, look] of [[plate(1, 1), 2], [plate(0.3, 0.5), 1], [turned, 2]]) {
    const p = soup(plate(0, 1), other),
      before = p.slice();
    unstack(p, 4, (t) => (t < 2 ? 1 : look));
    assert.deepEqual(p, before);
  }
});
test("a trim drawn in the plane of a modelled wall does not flicker", () => {
  const kit = new Kit(0);
  kit.panel(facing(0, 0), rect(0, 0, 6, 3), ["brick", "#884433"]);
  kit.panel(facing(0, 0), rect(1, 1, 5, 1.2), ["stone", "#dddddd"]);
  const shape = kit.geometry(),
    { finish } = shape.attributes;
  assert.equal(fights(triangles(new T.Mesh(shape), (_, t) => finish.array.slice(12 * t, 12 * t + 4).join())).length, 0);
});
