import assert from "node:assert/strict";
import test from "node:test";
import { falls, leanOn, topOf } from "./app/villeray/driving/falling.ts";

const lamp = { foot: [10, 0.12, 20], tall: 9, way: [1, 0], hard: 9 };
const run = (one, seconds, dt = 1 / 60) => {
  for (let t = 0; t < seconds; t += dt) if (!one.go(dt, () => 0.12)) return t;
  return Infinity;
};

test("a lamp that broke off falls the way it was pushed, slowly at first, and lies", () => {
  const one = falls(lamp);
  run(one, 0.4);
  assert.ok(one.angle > 0.1 && one.angle < 0.9, `still falling after 0.4 s: ${one.angle}`);
  const lies = run(one, 9);
  assert.ok(lies > 0.6 && lies < 5, `lies after ${lies} s`);
  const top = topOf(one);
  assert.ok(top[0] > 17 && Math.abs(top[2] - 20) < 0.2, "its head lies ahead of the car");
  assert.ok(top[1] > 0.1 && top[1] < 0.5, `on the ground: ${top[1]}`);
});
test("it bounces once it hits the ground", () => {
  const one = falls(lamp);
  let most = 0,
    back = 0;
  while (one.go(1 / 60, () => 0.12)) {
    most = Math.max(most, one.angle);
    back = Math.max(back, most - one.angle);
  }
  assert.ok(back > 0.02, `${back}`);
});
test("a slow machine sees the same end", () => {
  const [a, b] = [falls(lamp), falls(lamp)];
  run(a, 9);
  run(b, 9, 1 / 12);
  topOf(a).forEach((v, i) => assert.ok(Math.abs(v - topOf(b)[i]) < 0.25));
});
test("what only gives way leans, swings back a little and stays so", () => {
  const one = falls({ ...lamp, lean: 0.2, hard: 6 });
  let most = 0;
  while (one.go(1 / 60, () => 0.12)) most = Math.max(most, one.angle);
  assert.ok(Math.abs(one.angle - 0.2) < 0.01 && most > 0.22 && most < 0.4);
  assert.deepEqual(one.foot, lamp.foot);
});
test("a pole comes to rest against a wall, or on what lies under it", () => {
  assert.ok(Math.abs(leanOn([0, 0, 0], [1, 0], 9, () => 0, 4.5) - Math.PI / 6) < 0.01, "against a house");
  assert.ok(Math.abs(leanOn([0, 0, 0], [1, 0], 9, () => 0) - Math.PI / 2) < 0.01, "flat on the street");
  const car = leanOn([0, 0, 0], [1, 0], 9, (x) => (x > 4 && x < 6 ? 1.5 : 0));
  assert.ok(car > 1.1 && car < 1.35, `on the roof of a car: ${car}`);
});
test("an arm ends up beside the pole and not in the ground", () => {
  // The arm points where the lamp falls.
  const one = falls({ ...lamp, arm: 0 });
  run(one, 9);
  const head = one.carry([12.4, 9.2, 20]);
  assert.ok(head[1] > -0.1 && head[1] < 0.5, `${head[1]}`);
  assert.ok(Math.abs(head[2] - 20) > 2);
});
test("a pole that stood close to a house leans on it, however near the wall", () => {
  for (const wall of [0.5, 1.2, 1.7, 3]) {
    const one = falls({ ...lamp, hard: 13 }),
      [x, , z] = lamp.foot;
    const gap = () => wall - Math.hypot(one.foot[0] - x, one.foot[2] - z);
    let was = 0,
      time = 0;
    while (one.go(1 / 60, () => lamp.foot[1], gap) && time < 9) {
      time += 1 / 60;
      assert.ok(one.angle >= 0 && Math.abs(one.angle - was) < 0.06, `${wall} m: from ${was} to ${one.angle}`);
      assert.ok(gap() > 0.2 && Math.sin(one.angle) * one.tall < gap() + 0.05, `${wall} m: its top is in the house`);
      was = one.angle;
    }
    assert.ok(time < 6 && Math.abs(Math.sin(one.angle) * one.tall - gap()) < 0.1, `${wall} m: ends at ${one.angle} after ${time} s`);
  }
});
