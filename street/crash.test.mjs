import test from "node:test";
import assert from "node:assert/strict";
import { body, coast, turning } from "./app/villeray/driving/car.ts";
import { outline, springiness, touches, trace } from "./app/villeray/driving/contact.ts";
import { bump, obstacles } from "./app/villeray/driving/obstacles.ts";

const dice = (seed = 7) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const sedan = (x = 0, z = 0, heading = 0, more = {}) =>
  Object.assign(body(x, z, heading, 2.3, 0.9), more);
const van = (x, z, heading, more = {}) =>
  Object.assign(body(x, z, heading, 2.8, 1.05, 2.4), more);
const energy = (...all) =>
  all.reduce((n, b) => n + (b.mass * (b.vx ** 2 + b.vz ** 2) + turning(b) * b.spin ** 2) / 2, 0);
/** Speed times mass both ways, and the turn of everything around the middle of the map. */
const momentum = (...all) =>
  all.reduce(
    ([x, z, turn], b) => [
      x + b.mass * b.vx,
      z + b.mass * b.vz,
      turn + turning(b) * b.spin + b.mass * (b.z * b.vx - b.x * b.vz),
    ],
    [0, 0, 0],
  );
/** How deep two cars lie in each other. */
function overlap(a, b) {
  const [A, B, list] = [outline(), outline(), touches()];
  trace(A, a);
  trace(B, b);
  list.cars(a, A, b, B);
  let most = 0;
  for (let i = 0; i < list.count; i++) most = Math.max(most, list.all[i].depth);
  return most;
}

test("two cars keep their momentum and never gain energy, however they meet", () => {
  const luck = dice(11);
  let met = 0;
  for (let i = 0; i < 4000; i++) {
    const make = (n) => (luck() < 0.3 ? van : sedan)(n * 3 * luck(), (luck() - 0.5) * 4, luck() * 6.3, {
      vx: (luck() - 0.5) * 50, vz: (luck() - 0.5) * 50, spin: (luck() - 0.5) * 6,
    });
    const a = make(0), b = make(1);
    const before = energy(a, b), was = momentum(a, b);
    // Places move apart too, so that only the speeds are compared here.
    const places = [a.x, a.z, b.x, b.z];
    if (!bump(a, b)) continue;
    met++;
    assert.ok(energy(a, b) <= before * (1 + 1e-9) + 1e-9, `${before} became ${energy(a, b)}`);
    [a.x, a.z, b.x, b.z] = places;
    const now = momentum(a, b);
    now.forEach((v, k) => assert.ok(Math.abs(v - was[k]) < 1e-6 * (1 + Math.abs(was[k])), `${k}: ${was[k]} became ${v}`));
  }
  assert.ok(met > 1500, String(met));
});

test("a hit leaves no overlap", () => {
  const luck = dice(5);
  let met = 0;
  for (let i = 0; i < 500; i++) {
    const h = luck() * 6.3, pace = 5 + luck() * 28;
    const a = sedan(0, 0, h, { vx: Math.cos(h) * pace, vz: -Math.sin(h) * pace });
    const b = (luck() < 0.3 ? van : sedan)(Math.cos(h) * 7 + luck() * 2, -Math.sin(h) * 7 + luck() * 2, luck() * 6.3);
    for (let t = 0; t < 1.5; t += 1 / 120) {
      a.x += a.vx / 120; a.z += a.vz / 120; a.heading += a.spin / 120;
      b.x += b.vx / 120; b.z += b.vz / 120; b.heading += b.spin / 120;
      if (!bump(a, b)) continue;
      met++;
      assert.ok(overlap(a, b) < 0.15, `${overlap(a, b)} m deep`);
    }
    assert.ok(overlap(a, b) < 0.02);
  }
  assert.ok(met > 200);
});

test("a hard hit bounces less than a slow one", () => {
  assert.equal(springiness(0.3), 0);
  assert.ok(springiness(1.5) > 0.2 && springiness(1.5) < 0.4);
  assert.ok(springiness(20) < 0.09);
  const after = (pace) => {
    const a = sedan(0, 0, 0, { vx: pace }), b = sedan(4.55, 0, 0);
    bump(a, b);
    return (b.vx - a.vx) / pace;
  };
  assert.ok(Math.abs(after(2) - springiness(2)) < 0.01);
  assert.ok(Math.abs(after(20) - springiness(20)) < 0.01);
});

test("a blow on the corner turns the car that is hit, one on its middle does not", () => {
  const hit = (z) => {
    const a = sedan(0, z, 0, { vx: 14 }), b = sedan(4.55, 0, 0);
    bump(a, b);
    return b.spin;
  };
  assert.ok(Math.abs(hit(0)) < 0.05);
  // The tail is pushed ahead on its right side, so the car turns to its left.
  assert.ok(hit(1.2) > 0.6, String(hit(1.2)));
  assert.ok(Math.abs(hit(-1.2) + hit(1.2)) < 0.05);
});

test("a van shoves a small car further than the other way round", () => {
  const pushed = (a, b) => (bump(a, b), b.vx);
  const heavy = pushed(van(0, 0, 0, { vx: 10 }), sedan(5.05, 0, 0)),
    light = pushed(sedan(0, 0, 0, { vx: 10 }), van(5.05, 0, 0));
  assert.ok(heavy > light * 1.7, `${heavy} and ${light}`);
});

test("a pushed car slides further ahead than aside, and stops by itself", () => {
  const slide = (heading, spin = 0) => {
    const b = sedan(0, 0, heading, { vx: 10, spin });
    let time = 0, last = energy(b);
    while (coast(b, 1 / 120) && time < 20) {
      time += 1 / 120;
      assert.ok(energy(b) <= last + 1e-9);
      last = energy(b);
    }
    assert.ok(time < 6, "comes to rest");
    return b;
  };
  assert.ok(slide(0).x > slide(Math.PI / 2).x * 1.5);
  assert.ok(Math.abs(slide(0, 4).heading) > 0.8, "goes on turning for a while");
});

test("at 120 km/h no wall, post or car lets another through", () => {
  const town = obstacles();
  town.wall([20, -90, 20, 90]);
  town.post([-20, 0.4, 0.12]);
  const shape = outline(), list = touches();
  for (const heading of [0, 0.4, -0.9, Math.PI]) {
    const car = sedan(0, 0, heading);
    for (let i = 0; i < 240; i++) {
      if (i < 90) Object.assign(car, { vx: 33.4 * Math.cos(heading), vz: -33.4 * Math.sin(heading) });
      car.x += car.vx / 120;
      car.z += car.vz / 120;
      town.meet(car);
      assert.ok(car.x < 20 - 0.8, `at ${car.x}`);
      trace(shape, car);
      list.clear();
      if (list.post(car, shape, -20, 0.4, 0.12)) assert.ok(list.all[0].depth < 0.1, `${list.all[0].depth} m deep`);
    }
  }
  const a = sedan(-12, 0.6, 0, { vx: 33.4 }), b = sedan(12, 0, Math.PI, { vx: -33.4 });
  for (let i = 0; i < 120; i++) {
    for (const o of [a, b]) { o.x += o.vx / 120; o.z += o.vz / 120; o.heading += o.spin / 120; }
    bump(a, b);
  }
  assert.ok(b.x > a.x, "still on their own sides");
});

test("a car scrapes along a wall made of many pieces without catching on their ends", () => {
  const town = obstacles();
  for (let x = -40; x < 80; x += 1.7) town.wall([x, 5, x + 1.7, 5]);
  const car = sedan(-20, 3.9, -0.12, { vx: 14, vz: 1.7 });
  let least = 99;
  for (let i = 0; i < 200; i++) {
    car.vz += 6 / 120;
    car.x += car.vx / 120;
    car.z += car.vz / 120;
    car.heading += car.spin / 120;
    town.meet(car);
    least = Math.min(least, car.vx);
    assert.ok(Math.abs(car.heading) < 0.2);
  }
  assert.ok(least > 10, `slowed to ${least} m/s`);
});

const { dents, grid, most } = await import("./app/villeray/driving/dents.ts");
const size = [2.3, 0.9, 1.5];
/** What a record says about a place in a car: how far it moved, and how worn it is. */
function moved(marks, car, x, y, z) {
  const from = (marks.row(car) - 1) * 1;
  const i = Math.round(((x / size[0] + 1) / 2) * (grid.long - 1)),
    j = Math.round((y / size[2]) * (grid.tall - 1)),
    k = Math.round(((z / size[1] + 1) / 2) * (grid.wide - 1));
  const at = marks.at(from, i, j, k);
  return [...marks.data.subarray(at, at + 4)].map((v, n) => (v / 127) * (n < 3 ? most : 1));
}
const headOn = (speed) => ({ x: 2.3, z: 0, dx: -1, dz: 0, speed, share: 1, flat: true, round: 0 });

test("a car keeps a dent where it was hit, towards the inside, and deeper after a harder hit", () => {
  const marks = dents(4);
  assert.equal(marks.row(8), 0, "an undamaged car has no record");
  marks.hit(8, size, headOn(6));
  const soft = moved(marks, 8, 2.3, 0.5, 0);
  assert.ok(soft[0] < -0.05, String(soft));
  assert.deepEqual(moved(marks, 8, -2.3, 0.5, 0).map(Math.abs), [0, 0, 0, 0], "the tail is as it was");
  marks.hit(9, size, headOn(14));
  assert.ok(moved(marks, 9, 2.3, 0.5, 0)[0] < soft[0] * 1.8);
  // The bonnet folds up behind the bumper.
  assert.ok(moved(marks, 9, 1.5, 1, 0)[1] > 0.02);
  marks.hit(8, size, { ...headOn(9), x: 0, z: 0.9, dx: 0, dz: -1 });
  assert.ok(moved(marks, 8, 0.2, 0.5, 0.9)[2] < -0.05, "a door is pushed in");
});
test("damage adds up, but never beyond what a car can take", () => {
  const marks = dents(4);
  let last = 0;
  for (let i = 0; i < 60; i++) {
    marks.hit(1, size, headOn(12));
    const { total, crush } = marks.harm(1);
    assert.ok(total >= last && total <= 1);
    assert.ok(crush[0] < 0.55 && crush[1] < 0.05, String(crush));
    last = total;
  }
  assert.equal(last, 1);
  assert.ok(moved(marks, 1, 2.3, 0.5, 0)[0] > -0.6);
});
test("a touch leaves nothing, a scrape takes off paint along its way without a dent", () => {
  const marks = dents(4);
  marks.hit(1, size, headOn(0.8));
  assert.equal(marks.row(1), 0);
  for (let i = 0; i < 40; i++) marks.scrape(1, size, -1, 0.9, 1.5, 0.9, 0.05);
  const [x, y, z, worn] = moved(marks, 1, 0.2, 0.5, 0.9);
  assert.ok(worn > 0.3 && Math.hypot(x, y, z) < 0.05, `${worn}`);
  assert.equal(moved(marks, 1, 0.2, 0.5, -0.9)[3], 0);
});
test("a car takes its damage along to another fleet", () => {
  const [here, there] = [dents(4), dents(3)];
  assert.equal(here.worn(1), undefined, "a whole car has nothing to take along");
  here.hit(1, size, headOn(10));
  here.scrape(1, size, -1, 0.9, 1.5, 0.9, 0.5);
  there.hit(2, size, { ...headOn(10), x: -2.3, dx: 1 });
  there.wear(6, here.worn(1));
  assert.deepEqual(there.harm(6), here.harm(1));
  for (const spot of [[2.3, 0.5, 0], [0.2, 0.5, 0.9], [-2.3, 0.5, 0]])
    assert.deepEqual(moved(there, 6, ...spot), moved(here, 1, ...spot));
  there.hit(6, size, headOn(10));
  assert.ok(there.harm(6).total > here.harm(1).total, "each goes on by itself");
});
test("a mended car is whole, and records are used again, the oldest first", () => {
  const marks = dents(3);
  for (const car of [1, 2, 3]) marks.hit(car, size, headOn(10));
  marks.mend(2);
  assert.equal(marks.row(2), 0);
  assert.equal(marks.harm(2), undefined);
  marks.hit(4, size, { ...headOn(10), x: -2.3, dx: 1 });
  assert.deepEqual(moved(marks, 4, 2.3, 0.5, 0).map(Math.abs), [0, 0, 0, 0], "nothing is left of the car before");
  marks.keep = 1;
  marks.hit(5, size, headOn(10));
  assert.ok(marks.row(1) && !marks.row(3), "the car at hand keeps its own");
  marks.mendAll();
  assert.ok([1, 2, 3, 4, 5].every((n) => !marks.row(n)));
});

const { pileup } = await import("./app/villeray/driving/pile.ts");
const { drivenTown } = await import("./app/villeray/driving/town.ts");
const { ride } = await import("./app/villeray/driving/ride.ts");
const plane = { walk: [], road: [], junction: [], heights: Array(513 * 449).fill(0) };
const open = () => drivenTown(plane, () => [], []);
/** Cars as the district keeps them, without their drawing. */
function parking(...cars) {
  const rows = cars.map(([x, z, heading = 0, model = 0]) => Float32Array.from([x, 0, z, heading, model, 0, 0, 0]));
  return {
    halves: [[2.3, 0.9], [2.8, 1.05]],
    heights: [1.5, 2.4],
    marks: dents(48),
    row: (n) => rows[n],
    nearby(x, z, limit, found = []) {
      rows.forEach((r, n) => Math.abs(r[0] - x) < limit && Math.abs(r[2] - z) < limit && found.push(n));
      return found;
    },
  };
}
const idle = { pedal: 0, wheel: 0, handbrake: false };

test("one car shoves the next, down a whole row", () => {
  const fleet = parking([0, 0], [7, 0], [12, 0], [17, 0], [22, 0]);
  const it = ride(fleet, 0, open(), () => 1);
  it.me.vx = 25;
  let hard = 0;
  for (let i = 0; i < 300; i++) hard = Math.max(hard, it.advance(1 / 60, idle).knock);
  assert.ok(hard > 20);
  const at = [0, 1, 2, 3, 4].map((n) => fleet.row(n)[0]);
  assert.ok(at[4] > 22.3, `the last one moved to ${at[4]}`);
  for (let n = 1; n < 5; n++) assert.ok(at[n] - at[n - 1] > 3.9, `${at}`);
  assert.ok(!it.moving, "everything rests");
  assert.ok([0, 1, 2].every((n) => fleet.marks.row(n)), "each has its dents");
});
test("a pile-up comes to rest, stays there, and wakes nobody by itself", () => {
  const luck = dice(3);
  const cars = Array.from({ length: 24 }, (_, n) => [(n % 6) * 5.4 + luck(), Math.floor(n / 6) * 2.6, luck() * 0.3, n % 5 ? 0 : 1]);
  const fleet = parking([-14, 4], ...cars);
  const it = ride(fleet, 0, open(), () => 1);
  Object.assign(it.me, { vx: 33 });
  let time = 0;
  do {
    it.advance(1 / 60, idle);
    time += 1 / 60;
  } while ((time < 1 || it.moving) && time < 12);
  assert.ok(time < 9, `rests after ${time} s`);
  const rows = cars.map((_, n) => [...fleet.row(n + 1)]);
  for (let i = 0; i < 120; i++) it.advance(1 / 60, idle);
  assert.equal(it.pushed.size, 0);
  assert.deepEqual(cars.map((_, n) => [...fleet.row(n + 1)]), rows);
  for (const [n, a] of rows.entries())
    for (const b of rows.slice(n + 1)) {
      const own = (r) => Object.assign(body(r[0], r[2], r[3], ...fleet.halves[Math.floor(r[4])]), {});
      assert.ok(overlap(own(a), own(b)) < 0.55, "no deeper than their dents");
    }
});
test("a car that slides away far from the driver still meets others", () => {
  const fleet = parking([0, 0], [0, 40], [30, 40]);
  const pile = pileup(fleet, open());
  pile.leave(1, sedan(0, 40, 0, { vx: 22 }));
  let hit;
  for (let i = 0; i < 300; i++) {
    pile.advance(1 / 60);
    if (pile.clashing) hit = { ...pile.clashes[0] };
  }
  assert.ok(hit && new Set([hit.a, hit.b]).has(2));
  assert.equal(pile.awake.size, 0);
  assert.ok(fleet.row(2)[0] > 30.1);
});
test("a hard blow lifts a car on its springs, and it falls back on its wheels", () => {
  const fleet = parking([0, 0, 0], [8, 0, Math.PI / 2, 1]);
  const it = ride(fleet, 0, open(), () => 1);
  it.me.vx = 24;
  let roll = 0, high = 0;
  for (let i = 0; i < 400; i++) {
    it.advance(1 / 60, idle);
    roll = Math.max(roll, Math.abs(fleet.row(1)[7]));
    high = Math.max(high, fleet.row(1)[1]);
  }
  assert.ok(roll > 0.08 && roll < 0.51, String(roll));
  assert.ok(high > 0.05);
  assert.ok(Math.abs(fleet.row(1)[7]) < 1e-3 && fleet.row(1)[1] < 0.01);
});
test("someone who leans on a parked car at a walk leaves no dent", () => {
  const fleet = parking([0, 0], [4.8, 0]);
  const it = ride(fleet, 0, open(), () => 1);
  for (let i = 0; i < 60; i++) it.advance(1 / 60, { ...idle, pedal: 0.15 });
  assert.ok(!fleet.marks.any());
});
test("someone who is hit slows a car a little and leaves a small dent where they were", () => {
  const fleet = parking([0, 0]);
  const it = ride(fleet, 0, open(), () => 1);
  it.advance(1 / 60, idle);
  it.me.vx = 13;
  it.pile.touched(it.me, 2.4, 0.4, 13, 0.075);
  assert.ok(it.me.vx > 11.8 && it.me.vx < 12.8, `${it.me.vx} m/s`);
  const { crush } = fleet.marks.harm(0);
  assert.ok(crush[0] > 0.01 && crush[0] < 0.15, `${crush[0]} m`);
  assert.equal(crush[1], 0);
  // At a walking pace nothing is dented.
  const other = parking([0, 0]),
    slow = ride(other, 0, open(), () => 1);
  slow.advance(1 / 60, idle);
  slow.me.vx = 3;
  slow.pile.touched(slow.me, 2.4, 0, 3, 0.075);
  assert.ok(!other.marks.any());
});
test("a pile-up of thirty cars takes less than a third of a millisecond a frame", () => {
  const cars = Array.from({ length: 30 }, (_, n) => [(n % 6) * 4.9, Math.floor(n / 6) * 2.1, 0]);
  const town = open();
  for (let x = -40; x < 60; x += 2) town.solid.wall([x, 14, x + 2, 14]);
  const run = () => {
    const fleet = parking([-9, 4], ...cars);
    const pile = pileup(fleet, town);
    pile.leave(0, sedan(-9, 4, 0, { vx: 33 }));
    let most = 0, sum = 0;
    for (let i = 0; i < 120; i++) {
      const from = performance.now();
      pile.advance(1 / 60);
      const took = performance.now() - from;
      sum += took;
      most = Math.max(most, took);
    }
    return [sum / 120, most];
  };
  let best = [9, 9];
  for (let i = 0; i < 12; i++) { const r = run(); if (r[0] < best[0]) best = r; }
  console.log(`# ${best.map((v) => v.toFixed(3)).join(" ms on average, at most ")} ms`);
  assert.ok(best[0] < 0.3, String(best));
});

const { aftermath } = await import("./app/villeray/driving/aftermath.ts");
test("a broken engine steams once the crash is over, from its bonnet and never over the cabin", () => {
  const fleet = parking([0, 0], [40, 40]);
  const blow = { x: 2, y: 0.5, z: 0, nx: -1, nz: 0, hard: 12, rub: 0, a: 0, b: -1, vx: 0, vz: 0, glass: false };
  const pile = { awake: new Map(), clashes: [blow], clashing: 1 };
  for (let i = 0; i < 6; i++) fleet.marks.hit(0, [2.3, 0.9, 1.5], headOn(12));
  assert.ok(fleet.marks.harm(0).front > 0.5);
  const puffs = [];
  const nothing = { shower() {}, fly() {} };
  const after = aftermath(fleet, pile, nothing, nothing, () => 0, (p) => puffs.push(p), dice());
  after.advance(1 / 60, 0, 0);
  pile.clashing = 0;
  for (let t = 0; t < 1; t += 1 / 60) after.advance(1 / 60, 0, 0);
  assert.equal(puffs.length, 0, "nothing hides the car right after the hit");
  for (let t = 0; t < 6; t += 1 / 60) after.advance(1 / 60, 0, 0);
  assert.ok(puffs.length > 8);
  assert.ok(puffs.every((p) => p.at[0] > 1 && Math.hypot(p.way[0], p.way[2]) < 0.4), "it stays over the bonnet");
  assert.ok(puffs[0].strength < puffs.at(-1).strength, "it begins thin");
});
