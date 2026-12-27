import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { blend, movesFrom, reachFor, worn } from "./app/villeray/bustle/moves.ts";
import { gait } from "./app/villeray/onfoot/gait.ts";
import { paces, stroller } from "./app/villeray/onfoot/stroll.ts";
import { floors } from "./app/villeray/onfoot/floors.ts";
import { frontFloors } from "./app/villeray/onfoot/frontFloors.ts";

const read = (name) => {
  const b = gunzipSync(readFileSync(`public/people/${name}.bin`));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
};
const moves = movesFrom(read("moves"));
const who = { joints: moves.joints, bind: moves.joints.map(() => [0, 0, 0, 1]) };
const open = {
  hold: (x, z) => [x, z],
  shut: () => false,
  floor: () => 0,
  blocked: () => false,
  cars: () => [],
};
const straight = { way: 0, push: 1, sprint: false };

/** Plays a moment of the game at 60 frames a second. */
function play(walker, body, seconds, wish, each) {
  for (let t = 0; t < seconds; t += 1 / 60) {
    walker.advance(1 / 60, typeof wish === "function" ? wish(t) : wish);
    const at = body.advance(1 / 60, walker.me);
    each?.(at, body.own.places(body.pose), t);
  }
}
const ankles = ["L Foot", "R Foot"].map(moves.bone);

test("the recordings hold a body of a usual size", () => {
  const own = worn(moves, who),
    pose = own.fit(moves.read(moves.clips.idle, 0, moves.pose()));
  const at = own.places(pose),
    head = at[moves.bone("Head") * 3 + 1];
  assert.ok(head > 1.5 && head < 1.75, `a head at ${head} m`);
  for (const a of ankles) assert.ok(Math.abs(at[a * 3 + 1] - 0.11) < 0.02);
  // The left hand is on the left, which is away from z.
  assert.ok(at[moves.bone("L Hand") * 3 + 2] < -0.1);
});

test("a leg reaches a place and its knee stays in front", () => {
  const own = worn(moves, who),
    pose = own.fit(moves.read(moves.clips.idle, 0, moves.pose()));
  const leg = ["L Thigh", "L Calf", "L Foot"].map(moves.bone);
  reachFor(pose, own, leg, [0.25, 0.4, -0.1]);
  const at = own.places(pose),
    p = (b) => [...at.slice(b * 3, b * 3 + 3)];
  p(leg[2]).forEach((v, i) => assert.ok(Math.abs(v - [0.25, 0.4, -0.1][i]) < 0.005));
  assert.ok(p(leg[1])[0] > (p(leg[0])[0] + p(leg[2])[0]) / 2 + 0.05);
});

test("feet that stand do not slide, at any pace and in a bend", () => {
  for (const wish of [
    { way: 0, push: 0.3, sprint: false },
    { way: 0, push: 0.55, sprint: false },
    { way: 0, push: 0.7, sprint: false },
    straight,
    { ...straight, sprint: true },
    (t) => ({ ...straight, way: t }),
  ]) {
    const walker = stroller(0, 0, 0, open),
      body = gait(moves, who, open.floor);
    play(walker, body, 2, wish);
    let slid = 0,
      stood = 0;
    const last = [];
    play(walker, body, 3, typeof wish === "function" ? (t) => wish(t + 2) : wish, (to, at) => {
      const c = Math.cos(to.heading),
        s = Math.sin(to.heading);
      ankles.forEach((a, side) => {
        const [u, y, v] = at.slice(a * 3, a * 3 + 3);
        const now = [to.x + u * c + v * s, to.z + v * c - u * s, y];
        // The ankle is low while the whole foot stands.
        if (last[side] && y < 0.125 && last[side][2] < 0.125) {
          slid += Math.hypot(now[0] - last[side][0], now[1] - last[side][1]);
          stood += 1 / 60;
        }
        last[side] = now;
      });
    });
    const name = JSON.stringify(wish) ?? "a bend";
    assert.ok(stood > 0.1, `${name}: stands ${stood} s`);
    assert.ok(slid / stood < Math.max(0.25, walker.me.pace * 0.08), `${name} slides at ${slid / stood} m/s`);
  }
});

test("a body never jumps from one frame to the next", () => {
  const walker = stroller(0, 0, 0, open),
    body = gait(moves, who, open.floor);
  let last;
  const wish = (t) =>
    t < 1 ? { ...straight, push: 0 } : t < 3 ? straight : t < 5 ? { way: 2.5, push: 1, sprint: true } : t < 6 ? { way: 2.5, push: 0.4, sprint: false } : { ...straight, push: 0 };
  play(walker, body, 9, wish, (to, at, t) => {
    const now = [...at];
    if (last) now.forEach((v, i) => {
      const by = Math.abs(v - last[i]);
      assert.ok(by < 0.32, `${moves.bones[Math.floor(i / 3)]} moves ${by} m at ${t}`);
    });
    last = now;
  });
  assert.equal(walker.me.pace, 0);
});

test("someone walks, jogs and sprints as asked, and stops", () => {
  for (const [wish, pace] of [
    [{ way: 0, push: 0.55, sprint: false }, paces.walk],
    [straight, paces.jog],
    [{ ...straight, sprint: true }, paces.sprint],
  ]) {
    const walker = stroller(0, 0, 0, open);
    for (let i = 0; i < 180; i++) walker.advance(1 / 60, wish);
    assert.ok(Math.abs(walker.me.pace - pace) < 0.05);
    for (let i = 0; i < 60; i++) walker.advance(1 / 60, { ...wish, push: 0 });
    assert.equal(walker.me.pace, 0);
  }
});

test("nobody runs through a car, and a jump comes back to the ground", () => {
  const car = [4, 0, 0.4, 2.3, 0.9];
  const walker = stroller(0, 0, 0, { ...open, cars: () => [car] });
  for (let i = 0; i < 240; i++) {
    walker.advance(1 / 60, { ...straight, sprint: true });
    const { x, z } = walker.me,
      c = Math.cos(car[2]),
      s = -Math.sin(car[2]);
    const a = Math.abs((x - car[0]) * c + (z - car[1]) * s),
      b = Math.abs((z - car[1]) * c - (x - car[0]) * s);
    assert.ok(a > 2.5 || b > 1.1, `inside at ${x}, ${z}`);
  }
  walker.jump();
  let top = 0;
  for (let i = 0; i < 90; i++) {
    walker.advance(1 / 60, { ...straight, push: 0 });
    top = Math.max(top, walker.me.y);
  }
  assert.ok(top > 0.35 && top < 0.8, `${top} m high`);
  assert.equal(walker.me.y, 0);
  assert.ok(walker.me.landed > 2);
});

test("stairs are climbed to the balcony, and nobody walks off its edge", () => {
  const step = floors(() => 0);
  const stair = Array.from({ length: 14 }, (_, k) => {
    const top = 0.19 * (k + 1),
      x = 2 + 0.26 * k;
    return [top, top - 0.12, x, -0.5, x + 0.26, -0.5, x + 0.26, 0.5, x, 0.5];
  });
  const deck = [2.7, 2.5, 5.64, -2, 7.5, -2, 7.5, 2, 5.64, 2];
  step.lay([...stair, deck]);
  const ways = { ...open, floor: step.under, blocked: step.blocked };
  const walker = stroller(0, 0, 0, ways),
    body = gait(moves, who, step.under);
  let high = 0;
  play(walker, body, 6, straight, (to) => (high = Math.max(high, to.y)));
  assert.ok(Math.abs(walker.me.y - 2.7) < 1e-6, `at ${walker.me.y} m`);
  assert.ok(walker.me.x < 7.8, "stops at the edge");
  assert.ok(high > 2.5);
  // From the side the foot of the stair can be stepped on, and its middle stops a walker.
  const beside = stroller(4.4, 3, Math.PI / 2, ways);
  for (let i = 0; i < 180; i++) beside.advance(1 / 60, { ...straight, way: Math.PI / 2 });
  assert.ok(beside.me.z > 0.5 && beside.me.y === 0, `at ${beside.me.z}, ${beside.me.y}`);
});

const { player } = await import("./app/villeray/onfoot/player.ts");
const { aroundCar, doorsOf, placeOf } = await import("./app/villeray/onfoot/seat.ts");
const { obstacles } = await import("./app/villeray/driving/obstacles.ts");
const sedan = { roof: [-1.2, 0.3], cabin: [-1.9, 1.1], belt: 0.95, wide: 0.9, height: 1.45 };
/** A street with some cars, given as x, z and heading. */
function kerb(cars, ways = {}, marks) {
  const rows = cars.map(([x, z, h]) => Float32Array.from([x, 0, z, h, 0, 0, 0, 0]));
  const fleet = {
    marks,
    row: (n) => rows[n],
    halves: [[2.3, 0.9]],
    heights: [1.45],
    nearby: (x, z, far) => rows.flatMap((r, n) => (Math.abs(r[0] - x) < far && Math.abs(r[2] - z) < far ? [n] : [])),
  };
  const doors = { fleet, cabin: () => sedan, opened: [], open: (car, wide, place) => doors.opened.push([car, wide, place?.side]), speed: () => [0, 0] };
  const all = { ...open, ...ways, cars: () => rows.map((r) => [r[0], r[2], r[3], 2.3, 0.9]) };
  const clearing = { sight: () => 1, posts: () => 1 };
  return { doors, who: player(moves, { ...who, name: "", levels: [] }, all, clearing, doors, () => 0) };
}
const from = { eye: [-6, 2.5, 0], at: [2, 1, 0], lens: 54, lean: 0 };
const rest = { way: 0, push: 0, sprint: false };
const none = () => [];

test("someone gets out, walks round the car and gets in again without a jump", () => {
  for (const heading of [0, 2]) {
    const { who: one, doors } = kerb([[0, 0, heading]]);
    const hips = [];
    const step = (wish = rest) => {
      const told = one.advance(1 / 60, wish, false, none);
      const at = one.person.own.places(one.person.pose),
        c = Math.cos(one.person.heading),
        s = Math.sin(one.person.heading);
      hips.push([one.person.x + at[0] * c + at[2] * s, one.person.y + at[1], one.person.z + at[2] * c - at[0] * s]);
      return told;
    };
    assert.ok(one.leave(0, from, heading));
    step();
    // The seat is on the left of the middle.
    const [x, , z] = hips[0];
    const right = z * Math.cos(heading) + x * Math.sin(heading);
    assert.ok(Math.abs(right + 0.38) < 0.12, `sits ${right} m to the right`);
    while (one.doing) step();
    assert.ok(Math.max(...doors.opened.map(([, wide]) => wide)) > 0.99, "the door was open");
    assert.equal(doors.opened.at(-1)[1], 0, "and is shut");
    // Off to the other side of the car.
    const over = heading - Math.PI / 2;
    for (let t = 0; t < 1.4; t += 1 / 60) step({ way: heading, push: 0.8, sprint: false });
    for (let t = 0; t < 1.15; t += 1 / 60) step({ way: over, push: 0.8, sprint: false });
    for (let t = 0; t < 1; t += 1 / 60) step({ way: heading + Math.PI, push: 0.8, sprint: false });
    assert.equal(one.near(), 0, "the car is offered");
    assert.ok(one.enter(0));
    let seated;
    for (let t = 0; t < 12 && seated === undefined; t += 1 / 60) seated = step().seated;
    assert.equal(seated, 0, "sits at the wheel");
    let worst = 0;
    for (let i = 1; i < hips.length; i++) worst = Math.max(worst, Math.hypot(...hips[i].map((v, j) => v - hips[i - 1][j])));
    assert.ok(worst < 0.09, `moved ${worst} m in a frame`);
  }
});

test("a car knocks the player over, who falls onto the ground, gets up and walks on without a jump", () => {
  for (const [vx, vz] of [[6, 0], [0, 9], [-12, 3]]) {
    const { who: one } = kerb([]);
    one.land([0, 0], 0.4);
    const hips = [];
    let low = 9;
    const step = (wish = rest) => {
      one.advance(1 / 60, wish, false, none);
      const { person } = one,
        at = person.own.places(person.pose),
        c = Math.cos(person.heading),
        s = Math.sin(person.heading);
      hips.push([person.x + at[0] * c + at[2] * s, person.y + at[1], person.z + at[2] * c - at[0] * s]);
      for (let k = 0; k < 22; k++) assert.ok(person.y + at[k * 3 + 1] > -0.12, `bone ${k} at ${at[k * 3 + 1]} m`);
      low = Math.min(low, hips.at(-1)[1]);
    };
    for (let i = 0; i < 30; i++) step({ way: 0.4, push: 0.5, sprint: false });
    one.fall({ vx, vz, high: 0.55 });
    assert.equal(one.doing, "fall");
    assert.ok(!one.enter(0) && one.near() === undefined);
    let t = 0;
    for (; one.doing && t < 14; t += 1 / 60) step();
    assert.ok(t > 3 && t < 12, `${t} s`);
    assert.ok(low < 0.3, `hips no lower than ${low} m`);
    const [x, , z] = hips.at(-1);
    assert.ok((x * vx + z * vz) / Math.hypot(vx, vz) > 0.8, `lands at ${x}, ${z}`);
    for (let i = 0; i < 60; i++) step({ way: 0, push: 0.6, sprint: false });
    assert.ok(hips.at(-1)[1] > 0.75 && one.me.pace > 1);
    const most = 0.045 + Math.hypot(vx, vz) / 60;
    for (let i = 1; i < hips.length; i++) {
      const far = Math.hypot(...hips[i].map((v, j) => v - hips[i - 1][j]));
      assert.ok(far < most * 1.15, `${far} m in frame ${i}`);
    }
  }
});

test("someone beside a dead car is led to another one, and back to it when there is none", () => {
  const dead = new Set([0]);
  const marks = { harm: (car) => (dead.has(car) ? { faults: { engine: 1 } } : undefined) };
  const out = (cars) => {
    const { who: one } = kerb(cars, {}, marks);
    assert.ok(one.leave(0, from, 0));
    while (one.doing) one.advance(1 / 60, rest, false, none);
    return one.near(5);
  };
  assert.equal(out([[0, 0, 0], [6, 0, 0]]), 1);
  assert.equal(out([[0, 0, 0]]), 0);
});

test("a wall beside the driver sends them out of the other door", () => {
  const { who: one, doors } = kerb([[0, 0, 0]], { hold: (x, z, room) => [x, Math.max(z, -1.1 + room)] });
  assert.ok(one.leave(0, from, 0));
  while (one.doing) one.advance(1 / 60, rest, false, none);
  assert.ok(doors.opened.some(([, , side]) => side === 1));
  assert.ok(one.me.z > 1.2, "stands on the right of the car");
});

test("whoever pushes the stick on the way to a door stays outside", () => {
  const { who: one } = kerb([[0, 0, 0]]);
  one.land([-1, 1.6], 0);
  assert.ok(one.enter(0));
  for (let i = 0; i < 40; i++) one.advance(1 / 60, { way: -1.5, push: 1, sprint: false }, false, none);
  assert.equal(one.doing, undefined);
});

test("the driver of a bus gets in where the passengers do, unless something stands there", () => {
  assert.deepEqual(doorsOf(sedan), [-1, 1]);
  assert.deepEqual(doorsOf({ ...sedan, entry: "right" }), [1, -1]);
});

test("the way to a door goes round the car", () => {
  const box = [0, 0, 0, 2.3, 0.9],
    { beside } = placeOf(sedan);
  let at = [0.5, 1.4];
  for (let i = 0; i < 200; i++) {
    const [x, z] = aroundCar(at, beside, box),
      far = Math.hypot(x - at[0], z - at[1]);
    if (far < 0.05) break;
    at = [at[0] + ((x - at[0]) / far) * 0.05, at[1] + ((z - at[1]) / far) * 0.05];
    assert.ok(Math.abs(at[0]) > 2.3 || Math.abs(at[1]) > 0.9, `through the car at ${at}`);
  }
  assert.ok(Math.hypot(at[0] - beside[0], at[1] - beside[1]) < 0.06);
});

test("someone on foot climbs what a car runs into, and nothing else", () => {
  const solid = obstacles();
  solid.wall([0, 0, 4, 0, undefined, true]);
  solid.wall([0, 3, 4, 3]);
  assert.deepEqual(solid.hold(2, 0.1, 0.27), [2, 0.1]);
  assert.ok(Math.abs(solid.clear(2, 0.1, 0.27)[1] - 0.27) < 1e-9);
  assert.ok(Math.abs(solid.hold(2, 2.9, 0.27)[1] - 2.73) < 1e-9);
});

test("the narrow steps of a porch lead up to it", () => {
  const stone = "#aba292";
  const porch = {
    a: [0, 0],
    b: [10, 0],
    flight: [],
    boxes: [
      [0, 1.09, 0.53, 3.9, 0.18, 1.05, stone],
      [0, 0.95, 1.19, 1.64, 0.06, 0.28, stone],
      [0, 0.76, 1.47, 1.64, 0.06, 0.28, stone],
      [0, 0.56, 1.75, 1.64, 0.06, 0.28, stone],
      [0, 0.36, 2.03, 1.64, 0.06, 0.28, stone],
      [0, 0.17, 2.31, 1.64, 0.06, 0.28, stone],
      [3, 1.1, 0.15, 1.2, 0.08, 0.3, stone],
    ],
  };
  const laid = frontFloors([porch], () => 0);
  assert.equal(laid.length, 6, "all but the sill of the window");
  const step = floors(() => 0);
  step.lay(laid);
  const [, , , z] = laid[0],
    out = Math.sign(laid[5][3] - z);
  const walker = stroller(5, 5 * out, 0, { ...open, floor: step.under, blocked: step.blocked });
  for (let i = 0; i < 180; i++)
    walker.advance(1 / 60, { ...straight, way: (out * Math.PI) / 2 });
  assert.ok(Math.abs(walker.me.y - 1.18) < 0.01, `at ${walker.me.y} m`);
});

test("a look meets the floor of a porch above it", () => {
  const step = floors(() => 0);
  step.lay([[2.4, 2.2, 2, -2, 5, -2, 5, 2, 2, 2]]);
  assert.equal(step.open([0, 1.4, 0], [4, 1.9, 0]), 1);
  const share = step.open([0, 1.4, 0], [4, 3.4, 0]);
  assert.ok(share > 0.4 && share < 0.56, `${share}`);
});

const { carModels, lateShapes, scale, stride } = await import("./app/villeray/carModels.ts");
const { driver } = await import("./app/villeray/onfoot/driver.ts");
/** Every kind of car with its finest shape. */
function everyCar() {
  const cars = (name) => {
    const b = gunzipSync(readFileSync(`public/cars/${name}.bin`));
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  };
  const late = new Map([...lateShapes(cars("more"))].map(({ name, levels }) => [name, levels]));
  return carModels(cars("models")).map((car) => ({
    ...car,
    levels: car.levels ?? late.get(car.name),
    hips: placeOf(car.cab ? { wide: car.shape.wide, ...car.cab } : { ...car.shape, height: car.size[2] }).hips,
  }));
}
test("whoever drives is seated with the feet over the floor of the car, and the hands ahead", () => {
  const own = worn(moves, who),
    sits = driver(moves),
    pose = moves.pose();
  for (const { name, hips, size } of everyCar()) {
    const at = own.places(sits.pose(own, hips, 0, pose));
    const p = (bone) => [...at.slice(moves.bone(bone) * 3, moves.bone(bone) * 3 + 3)];
    assert.ok(Math.hypot(...p("Pelvis").map((v, k) => v - hips[k])) < 1e-3, `${name}: on the seat`);
    for (const side of ["L", "R"]) {
      const [knee, foot, toe, hand] = ["Calf", "Foot", "Toe0", "Hand"].map((b) => p(`${side} ${b}`));
      assert.ok(foot[1] - 0.1 > 0.27, `${name}: a sole at ${(foot[1] - 0.1).toFixed(2)} m`);
      assert.ok(foot[0] - hips[0] > 0.6, `${name}: the legs are stretched`);
      assert.ok(foot[0] + 0.2 < size[0] / 2, `${name}: the feet are in the car`);
      assert.ok(toe[1] > foot[1] - 0.06, `${name}: toes on the pedals`);
      assert.ok(knee[1] > foot[1] && knee[1] < hips[1] + 0.3, `${name}: knees under the wheel`);
      assert.ok(hand[0] - hips[0] > 0.3 && hand[1] > hips[1] + 0.2, `${name}: hands on the wheel`);
    }
    assert.ok(p("Head")[1] - hips[1] < 0.7, `${name}: the head is under the roof`);
  }
});
test("whoever sits in a car tips with it", () => {
  const own = worn(moves, who),
    sits = driver(moves),
    hips = [0.2, 0.55, -0.4];
  const flat = [...own.places(sits.pose(own, hips, 0, moves.pose()))];
  const pose = sits.pose(own, hips, 0, moves.pose());
  sits.tip(pose, 0.1, -0.05);
  const at = own.places(pose);
  for (const b of ["Head", "L Foot", "R Hand"].map(moves.bone)) {
    const [x, y, z] = flat.slice(b * 3, b * 3 + 3);
    const want = [x - y * 0.1, y + x * 0.1 - z * 0.05, z + y * 0.05];
    want.forEach((v, k) => assert.ok(Math.abs(at[b * 3 + k] - v) < 0.02));
  }
});
test("whoever drives sits under the roof of the car", () => {
  for (const { name, size, grow = 1, levels, hips: [x, y, z] } of everyCar()) {
    const { vertices: v, rest, clear } = levels[0],
      metre = scale / grow;
    // The highest triangle over the head.
    let top = 0;
    for (const list of [rest, clear])
      for (let t = 0; t < list.length; t += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((i) => v[list[t + k] * stride + i] / metre));
        const side = (p, q) => (q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - 0.08 - p[0]);
        const s = [side(a, b), side(b, c), side(c, a)];
        if (s.every((n) => n > 0) || s.every((n) => n < 0)) top = Math.max(top, Math.min(a[1], b[1], c[1]));
      }
    assert.ok(top - y > 0.8, `${name}: ${(top - y).toFixed(2)} m over the seat`);
  }
});

test("the lining of another car is drawn in under the roof, and its seats stay", async () => {
  const { tucked } = await import("../neighbourhood/car_inside.mjs");
  // A roof 1.4 m high and as wide as the car, two metres long.
  const body = { points: Float32Array.of(-1, 1.4, -0.7, 1, 1.4, -0.7, 1, 1.4, 0.7, -1, 1.4, 0.7), index: [0, 1, 2, 0, 2, 3] };
  const [, over, , ...seat] = tucked(Float32Array.of(0.1, 1.5, 0.2, 0.1, 1.2, 0.3), body);
  assert.ok(over < 1.4 && over > 1.33, over);
  assert.deepEqual(seat, [...Float32Array.of(0.1, 1.2, 0.3)]);
});

const { bearing } = await import("./app/villeray/bustle/bearing.ts");
/** A road, a kerb at x = 3, a sidewalk that climbs from x = 6 on, and a cross slope. */
const kerbAndHill = (x, z) => (x > 3 ? 0.105 : 0) + Math.max(0, x - 6) * 0.12 + z * 0.02;
/** How far the lowest of ankle and toes is from where a flat ground has it, while a foot stands. */
function soles(of, { pose, own }, at, tall = 1) {
  const places = own.places(pose),
    c = Math.cos(at.heading),
    s = Math.sin(at.heading);
  return ["L", "R"].map((side) =>
    ["Foot", "Toe0"].map((bone) => {
      const k = of.bone(`${side} ${bone}`) * 3;
      const [u, h, v] = [places[k] * tall, places[k + 1] * tall, places[k + 2] * tall];
      return h + at.y - kerbAndHill(at.x + u * c + v * s, at.z + v * c - u * s);
    }),
  );
}
test("passers-by put both feet on the ground, at a kerb and up a hill", () => {
  const shape = { ...who, name: "", levels: [] };
  const moved = bearing(moves, [shape]);
  const persona = { shape: 0, tall: 1, sex: "m", walk: "walk", idle: "idle", habits: [], age: "adult", dress: {} };
  let deepest = Infinity,
    jump = 0,
    last,
    stood = 0,
    off = 0;
  for (let t = 0; t < 9; t += 1 / 60) {
    const x = t * 1.3,
      [{ person }] = moved.advance([{ slot: 0, who: persona, x, y: kerbAndHill(x, 0), z: 0, heading: 0, move: "walk", gone: x }], 1 / 60, { x, z: 0 }, kerbAndHill);
    if (last !== undefined) jump = Math.max(jump, Math.abs(person.y - last));
    last = person.y;
    for (const [ankle, toe] of soles(moves, person, person)) {
      // Not on the way over the kerb itself.
      if (x > 2.4 && x < 3.6) continue;
      deepest = Math.min(deepest, toe);
      if (ankle < 0.13) {
        stood++;
        off += Math.abs(toe - 0.03);
      }
    }
  }
  assert.ok(jump < 0.035, `the body jumps ${jump} m`);
  assert.ok(deepest > -0.015, `toes go ${deepest} m under`);
  assert.ok(stood > 100 && off / stood < 0.03, `toes are ${off / stood} m off`);
});
test("the player's feet lie along a slope and on a kerb", () => {
  const ways = { ...open, floor: kerbAndHill };
  const walker = stroller(-1, 0, 0, ways),
    body = gait(moves, who, kerbAndHill);
  let deepest = Infinity;
  play(walker, body, 7, { way: 0, push: 0.5, sprint: false }, (to) => {
    if (to.x > 2.4 && to.x < 3.6) return;
    for (const [, toe] of soles(moves, body, to)) deepest = Math.min(deepest, toe);
  });
  assert.ok(walker.me.x > 7, `${walker.me.x}`);
  assert.ok(deepest > -0.02, `toes go ${deepest} m under`);
});

test("whoever stands for a while stretches and looks about, and goes on without a jerk", () => {
  const body = gait(moves, who, () => 0),
    hand = moves.bone("R Hand") * 3,
    me = { x: 0, y: 0, z: 0, heading: 0, pace: 0, turning: 0, airborne: false, rise: 0 };
  let before,
    fastest = 0,
    lowest = Infinity,
    highest = 0;
  const goOn = (seconds, pace = 0) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      // As fast as someone sets out.
      me.pace = Math.min(pace, me.pace + 5 / 60);
      me.x += me.pace / 60;
      body.advance(1 / 60, me);
      const at = [...body.own.places(body.pose).slice(hand, hand + 3)];
      if (before) fastest = Math.max(fastest, Math.hypot(...at.map((v, j) => v - before[j])) * 60);
      before = at;
      [lowest, highest] = [Math.min(lowest, at[1]), Math.max(highest, at[1])];
    }
  };
  goOn(5);
  assert.ok(highest - lowest < 0.1, "restless from the start");
  goOn(35);
  assert.ok(highest - lowest > 0.4, `the hand only moves by ${highest - lowest} m`);
  goOn(8);
  goOn(2, 1.4);
  assert.ok(fastest < 6, `the hand goes at ${fastest} m/s`);
});
