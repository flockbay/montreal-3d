import test from "node:test";
import assert from "node:assert/strict";
import { doorSteps, freeSpans, passage, setOut } from "./app/villeray/terraces.ts";

const front = (seed, kind = "cafe") => ({
  kind, name: "Café", known: false, civic: "1", seed, opening: [-4, 4, 0.1, 2.7],
  panes: [[-4, 0, 0.5, 2.6]], door: [0, 1, 0.1, 2.2], frame: "#222222", signed: true, busy: [[3, 4.5]],
});
function laid(f, street) {
  const things = [];
  const boards = setOut(f, { width: 5, taken: () => false, winter: false, ...street }, (shape, u, y, z, w, h, d) =>
    things.push({ shape, u, y, z, w, h, d }),
  );
  return { things, boards };
}
const seeds = Array.from({ length: 60 }, (_, i) => i * 17 + 1);

test("the free wall leaves out the door and the steps of others", () => {
  assert.deepEqual(freeSpans(front(1), 0.8), [[-4, -0.45], [1.45, 3]]);
  assert.deepEqual(freeSpans({ opening: [0, 1], busy: [[-1, 2]] }, 0.1), []);
});

test("nothing on the sidewalk blocks the door or the people who walk by", () => {
  for (const kind of ["cafe", "fruit", "flowers", "grocery", "hair"])
    for (const seed of seeds) {
      const { things, boards } = laid(front(seed, kind));
      for (const t of things) {
        // Racks stand at the curb and parasols above the heads.
        if (t.z > 3.5 || t.y > 2) continue;
        assert.ok(t.z + t.d / 2 < 5 - passage + 0.35, kind + " " + seed);
        assert.ok(t.u + t.w / 2 < 0 || t.u - t.w / 2 > 1, `${kind} ${seed} ${t.shape} ${t.u}`);
      }
      for (const b of boards) assert.ok(b.u + 0.3 < 0.05 || b.u - 0.3 > 0.95);
    }
});

test("some cafés have a terrace in summer and none in winter", () => {
  const chairs = (winter) => seeds.filter((s) => laid(front(s), { winter }).things.some((t) => t.shape === "chair")).length;
  assert.ok(chairs(false) > 15 && chairs(false) < 55);
  assert.equal(chairs(true), 0);
});

test("a narrow sidewalk stays empty", () => {
  for (const seed of seeds) assert.equal(laid(front(seed), { width: 1.8 }).things.length, 0);
});

test("a high door gets low steps, unless a stair is drawn there", () => {
  const f = { opening: [-2, 2, 0.6, 2.8], door: [0, 1, 0.6, 2.6], busy: [] };
  const steps = doorSteps(f);
  const tops = [0, ...steps.map(([, top]) => top), 0.6];
  for (let i = 1; i < tops.length; i++) assert.ok(tops[i] > tops[i - 1] && tops[i] - tops[i - 1] <= 0.2);
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i][0] < steps[i - 1][0]);
  assert.equal(doorSteps({ ...f, door: [0, 1, 0.15, 2] }).length, 0);
  assert.equal(doorSteps({ ...f, busy: [[0.5, 3]] }).length, 0);
  assert.equal(doorSteps({ ...f, door: undefined }).length, 0);
});
