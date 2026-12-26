import assert from "node:assert/strict";
import test from "node:test";
import { body } from "./app/villeray/driving/car.ts";
import { flyOn, launch, piece, placed } from "./app/villeray/driving/tumbling.ts";

const dice = (n) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const corners = (p) => [-1, 1].flatMap((u) => [-1, 1].flatMap((v) => [-1, 1].map((s) => placed(p, [u * p.half[0], v * p.half[1], s * p.half[2]]))));
const shapes = { panel: [1.2, 0.6, 0.03], post: [0.03, 1.4, 0.03], bench: [0.9, 0.4, 0.3], board: [0.22, 0.8, 0.02], tub: [0.6, 0.3, 0.6] };

test("every shape flies, comes to lie on the ground and never sinks into it", () => {
  const luck = dice(7);
  for (const [name, half] of Object.entries(shapes))
    for (const pace of [3, 9, 20])
      for (const fps of [30, 60]) {
        const p = piece([0, half[1], 0], half, luck() * 6);
        launch(p, Object.assign(body(-2.4, luck() - 0.5, 0, 2.3, 0.9), { vx: pace }), pace, luck);
        let highest = 0,
          time = 0;
        while (flyOn(p, 1 / fps, 0) && time < 12) {
          time += 1 / fps;
          highest = Math.max(highest, p.at[1]);
          const lowest = Math.min(...corners(p).map((c) => c[1]));
          assert.ok(lowest > -0.25, `${name} at ${pace} sinks ${lowest}`);
        }
        const what = `${name} at ${pace}: ${time.toFixed(1)} s, ${p.at.map((v) => v.toFixed(2))}`;
        assert.ok(time < 9, what);
        assert.ok(p.at[0] > pace * 0.1 && p.at[0] < pace * 3.2, what);
        assert.ok(highest < 6, `${what}, ${highest} high`);
        const low = Math.min(...corners(p).map((c) => c[1]));
        assert.ok(Math.abs(low) < 0.05, `${what}: rests at ${low}`);
        // Thin things end on their side.
        if (name !== "tub" && name !== "bench") assert.ok(p.at[1] < Math.max(...half) * 0.6, `${what} still stands`);
      }
});
test("a piece keeps its shape while it turns", () => {
  const p = piece([1, 2, 3], [1, 0.5, 0.1], 0.7);
  p.spin = [3, 5, -2];
  for (let i = 0; i < 90; i++) flyOn(p, 1 / 60, -100);
  const [a, b] = [placed(p, [1, 0, 0]), placed(p, [-1, 0, 0])];
  assert.ok(Math.abs(Math.hypot(...a.map((v, i) => v - b[i])) - 2) < 1e-6);
});
test("sixty pieces in the air take little time", () => {
  const luck = dice(3);
  const all = Array.from({ length: 60 }, () => {
    const p = piece([0, 1, 0], [0.6, 0.5, 0.03]);
    launch(p, Object.assign(body(-2, 0, 0, 2.3, 0.9), { vx: 14 }), 14, luck);
    return p;
  });
  const start = performance.now();
  for (let i = 0; i < 120; i++) for (const p of all) flyOn(p, 1 / 60, 0);
  const each = (performance.now() - start) / 120;
  assert.ok(each < 0.6, `${each} ms`);
  console.log(`# ${each.toFixed(3)} ms a frame`);
});

test("a heavy tub is shoved along the ground where a chair flies off", () => {
  const thrown = (weight) => {
    let far = 0,
      high = 0;
    for (let seed = 1; seed < 20; seed++) {
      const luck = dice(seed * 99),
        p = piece([0, 0.3, 0], [0.35, 0.3, 0.35]);
      launch(p, Object.assign(body(-2, 0, 0, 2.3, 0.9), { vx: 11 }), 11, luck, weight);
      for (let t = 0; t < 6 && flyOn(p, 1 / 60, 0); t += 1 / 60) high = Math.max(high, p.at[1]);
      far += Math.hypot(p.at[0], p.at[2]) / 19;
    }
    return { far, high };
  };
  const [chair, tub] = [thrown(0.006), thrown(0.25)];
  assert.ok(tub.far > 0.5 && tub.far < chair.far * 0.5, `${tub.far} and ${chair.far} m`);
  assert.ok(tub.high * 2 < chair.high, `${tub.high} and ${chair.high} m`);
});
