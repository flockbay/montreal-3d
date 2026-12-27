import assert from "node:assert/strict";
import test from "node:test";
import { cadence, frameCounter } from "./app/villeray/cadence.ts";
import { pacing, sharpness } from "./app/villeray/film.ts";

/**
 * Drives before a screen that refreshes `hertz` times a second. A frame costs the chip `fixed`
 * milliseconds and `each` more at full sharpness, give or take a tenth. Says when each frame of
 * the last ten seconds was due.
 */
function drive({ hertz, fixed, each, page = 5, secs = 30 }) {
  const beat = cadence(),
    pace = pacing(sharpness.length),
    tick = 1000 / hertz,
    dice = ((seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(77);
  const shown = [];
  let at = 1000,
    step = 0,
    busy = 0;
  while (at < 1000 + secs * 1000) {
    let cost = 0.3;
    if (beat.due(at, true, step === sharpness.length - 1 || busy > 10)) {
      step = pace(at, true, busy, beat.span);
      const chip = (fixed + each * sharpness[step] ** 2) * (0.9 + 0.2 * dice());
      busy = page;
      cost = Math.max(page, chip);
      shown.push({ at, step });
    }
    at += tick * Math.max(1, Math.ceil(cost / tick - 1e-6));
  }
  const late = shown.filter((s) => s.at > at - 10000);
  const gaps = late.slice(1).map((s, i) => s.at - late[i].at);
  const usual = gaps.slice().sort((a, b) => a - b)[gaps.length >> 1];
  return { usual, uneven: gaps.filter((g) => Math.abs(g - usual) > 1).length / gaps.length, step: late.at(-1).step };
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.5, `${a} is not ${b}`);

test("a fast screen gets an even sixty, not every refresh the chip happens to reach", () => {
  const { usual, uneven } = drive({ hertz: 120, fixed: 6, each: 9 });
  near(usual, 16.67);
  assert.ok(uneven < 0.03, String(uneven));
});

test("a machine that holds the whole beat of a fast screen keeps it, and full sharpness comes first", () => {
  const quick = drive({ hertz: 120, fixed: 2, each: 4 });
  near(quick.usual, 8.33);
  assert.ok(quick.uneven < 0.01, String(quick.uneven));
  assert.equal(quick.step, 0);
  assert.equal(drive({ hertz: 120, fixed: 4, each: 8 }).step, 0);
});

test("a usual screen gets a frame at each refresh", () => {
  const { usual, uneven, step } = drive({ hertz: 60, fixed: 5, each: 8 });
  near(usual, 16.67);
  assert.ok(uneven < 0.01, String(uneven));
  assert.equal(step, 0);
});

test("a chip that has too much to do gives up sharpness and then keeps the beat", () => {
  for (const hertz of [60, 120]) {
    const { usual, uneven } = drive({ hertz, fixed: 6, each: 16 });
    near(usual, 16.67);
    assert.ok(uneven < 0.05, String(uneven));
  }
});

test("a drive falls below sixty only once there is no sharpness left to give", () => {
  const after = (spent) => {
    const beat = cadence();
    let at = 1000;
    for (let i = 0; i < 100; i++) beat.due((at += 16.67), true, spent);
    for (let i = 0; i < 200; i++) beat.due((at += i % 2 ? 16.67 : 33.33), true, spent);
    for (let i = 0; i < 100; i++) beat.due((at += 33.33), true, spent);
    return beat.span;
  };
  near(after(false), 16.67);
  near(after(true), 33.33);
});

test("a machine that cannot keep sixty holds an even thirty", () => {
  for (const hertz of [60, 120]) {
    const { usual, uneven } = drive({ hertz, fixed: 17.5, each: 10, secs: 38 });
    near(usual, 33.33);
    assert.ok(uneven < 0.08, String(uneven));
  }
});

test("a screen that already refreshes thirty times a second is not halved again", () => {
  near(drive({ hertz: 30, fixed: 32, each: 4 }).usual, 33.33);
});

test("anything but a drive is drawn whenever it can be", () => {
  const beat = cadence();
  for (let i = 0; i < 100; i++) assert.ok(beat.due(1000 + i * 8.33, false));
});

test("the frame counter measures completed frames, including hitches, and forgets a pause", () => {
  const sample = frameCounter();
  for (let t = 0; t < 1000; t += 20) assert.equal(sample(t), undefined);
  assert.deepEqual(sample(1000), { fps: 50, p95: 20 });
  for (let t = 1100; t < 2000; t += 100) sample(t);
  assert.deepEqual(sample(2000), { fps: 30, p95: 100 });
  sample(null);
  assert.equal(sample(50000), undefined);
  for (let t = 50025; t < 51000; t += 25) sample(t);
  assert.deepEqual(sample(51000), { fps: 40, p95: 25 });
  for (let t = 51100; t < 56000; t += 100) sample(t);
  assert.deepEqual(sample(56000), { fps: 10, p95: 100 });
  assert.deepEqual(sample(58000), { fps: 31 / 5, p95: 100 });
});
