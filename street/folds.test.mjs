import assert from "node:assert/strict";
import test from "node:test";
import { standsOut } from "./app/villeray/folds.ts";

const step = (ground, length = 2.5) => [[0, 0], [0, 1], [length, 0], [length, 1]].map(([x, z]) => [x, ground(x, z), z]);

test("a step over a crest learns how far the crest stands out of it", () => {
  const crest = (x) => -0.03 * Math.abs(x - 1.25);
  assert.ok(Math.abs(standsOut(step(crest), crest) - 0.0375) < 1e-9);
  const slanted = (x, z) => -0.03 * Math.abs(x - 0.7 * z - 0.8);
  const out = standsOut(step(slanted), slanted);
  assert.ok(out > 0.02);
  // Raised by that much, nothing shows through it but what a lean of some millimetres covers.
  assert.ok(standsOut(step(slanted).map(([x, y, z]) => [x, y + out, z]), slanted) < 1e-9);
});
test("over even ground or a dip a step stays where it is", () => {
  for (const ground of [(x, z) => 0.05 * x - 0.02 * z, (x) => 0.03 * Math.abs(x - 1.25)])
    assert.ok(standsOut(step(ground), ground) < 1e-9);
});
