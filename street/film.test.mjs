import assert from "node:assert/strict";
import test from "node:test";
import { pacing } from "./app/villeray/film.ts";

const run = (pace, frames, each, from) => {
  let step;
  for (let i = 0; i < frames; i++) step = pace((from.now += each), true);
  return step;
};

test("a picture that lags gives up sharpness, and gets it back on a 60 Hz phone", () => {
  const pace = pacing(3),
    clock = { now: 1000 };
  assert.equal(run(pace, 30, 16.7, clock), 0);
  assert.equal(run(pace, 5, 34, clock), 1);
  assert.equal(run(pace, 70, 16.7, clock), 0);
});

test("a sharpness that proved too much is tried less and less often", () => {
  const pace = pacing(2),
    clock = { now: 1000 };
  let sharp = 0;
  for (let i = 0; i < 3000; i++) {
    const step = pace(clock.now, true);
    clock.now += step ? 16.7 : 34;
    if (!step) sharp++;
  }
  assert.ok(sharp > 5 && sharp < 45, String(sharp));
});

test("lone hitches cost no sharpness", () => {
  const pace = pacing(3),
    clock = { now: 1000 };
  for (let i = 0; i < 20; i++) {
    run(pace, 1, 60, clock);
    assert.equal(run(pace, 20, 16.7, clock), 0);
  }
});

test("a page too busy to draw in time keeps its sharpness, for fewer pixels would not help", () => {
  const pace = pacing(3),
    clock = { now: 1000 };
  let step;
  for (let i = 0; i < 200; i++) step = pace((clock.now += 34), true, 27);
  assert.equal(step, 0);
  for (let i = 0; i < 6; i++) step = pace((clock.now += 34), true, 6);
  assert.equal(step, 1);
});

test("late frames here and there cost no sharpness for long, a chip that is always late does", () => {
  const drive = (late, seed) => {
    const pace = pacing(4),
      clock = { now: 1000 },
      dice = ((seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(seed);
    let sharp = 0;
    for (let i = 0; i < 3000; i++) sharp += Number(pace((clock.now += dice() < late ? 34 : 14), true, 9) === 0);
    return sharp / 3000;
  };
  const drives = (late) => Array.from({ length: 20 }, (_, i) => drive(late, 977 * (i + 1))).reduce((a, b) => a + b) / 20;
  assert.ok(drives(0.08) > 0.9, String(drives(0.08)));
  assert.ok(drives(0.9) < 0.05, String(drives(0.9)));
});

test("a picture that stumbles at every third frame gives up sharpness, one at every tenth does not", () => {
  const drive = (every) => {
    const pace = pacing(9),
      clock = { now: 1000 };
    let step;
    for (let i = 0; i < 400; i++) step = pace((clock.now += i % every ? 16.7 : 25), true, 6);
    return step;
  };
  assert.ok(drive(3) >= 4, String(drive(3)));
  assert.equal(drive(10), 0);
});
