import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { colourOf, cycle, turnsAt } from "./app/villeray/bustle/lights.ts";
import { bend, headingAt, pointAt, path } from "./app/villeray/bustle/path.ts";
import { streets } from "./app/villeray/bustle/streets.ts";
import { roundsOf, traffic } from "./app/villeray/bustle/traffic.ts";

const life = JSON.parse(
  gunzipSync(readFileSync("public/district/streetlife.bin")),
);
const town = streets(life);
/** The same luck in every run. */
const dice = (seed = 7) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const car = [2.3, 0.9],
  bicycle = [0.9, 0.3];

test("a bend starts and ends the way it is told", () => {
  const b = bend([0, 0], 0, [10, -10], Math.PI / 2);
  assert.ok(Math.abs(headingAt(b, 0.1, 0.1)) < 0.15);
  assert.ok(Math.abs(headingAt(b, b.long - 0.1, 0.1) - Math.PI / 2) < 0.15);
  assert.deepEqual(pointAt(path([[0, 0], [4, 0], [4, 6]]), 7), [4, 3]);
});

test("crossing streets never have green together", () => {
  const [turn] = turnsAt([[0, 0]], [[5, 5, 0, 1, 1]]).values();
  let both = 0,
    seen = new Set();
  for (let t = 0; t < cycle; t += 0.25) {
    const a = colourOf(turn, 0, t),
      b = colourOf(turn, 1, t);
    seen.add(a + b);
    if (a !== "red" && b !== "red") both++;
  }
  assert.equal(both, 0);
  assert.ok(seen.has("greenred") && seen.has("redgreen") && seen.has("redred"));
});

test("lanes hang together and follow the one-way streets", () => {
  assert.ok(town.lanes.length > 900);
  for (const t of town.turnings) {
    const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    assert.ok(
      gap(pointAt(t.drive, 0), pointAt(t.from.drive, t.from.drive.long)) < 0.01,
    );
    assert.ok(gap(pointAt(t.drive, t.drive.long), pointAt(t.into.drive, 0)) < 0.01);
  }
  const dead = town.lanes.filter((l) => !l.turns.length);
  assert.ok(dead.length < 45, `${dead.length} lanes end`);
});

/** A few hundred metres of traffic, watched for some minutes. */
function watch(seconds, seed, each = () => {}) {
  const luck = dice(seed);
  const all = traffic(town, luck);
  const near = town.lanes.filter((l) => {
    const [x, z] = pointAt(l.drive, l.drive.long / 2);
    return Math.hypot(x - 264, z + 267) < 260 && l.drive.long > 20;
  });
  const enter = (kind, slot) => {
    for (let k = 0; k < 60; k++) {
      const lane = near[Math.floor(luck() * near.length)],
        line = kind === "car" ? lane.drive : lane.ride,
        s = 3 + luck() * (line.long - 9),
        [x, z] = pointAt(line, s);
      if ([...all.movers].some((m) => Math.hypot(m.x - x, m.z - z) < 11)) continue;
      return all.add(kind, slot, kind === "car" ? car : bicycle, lane, s);
    }
  };
  for (let i = 0; i < 44; i++) enter("car", i);
  for (let i = 0; i < 10; i++) enter("bicycle", i);
  const dt = 1 / 30;
  for (let t = 0; t < seconds; t += dt) {
    for (const m of all.advance(dt, [])) enter(m.kind, m.slot);
    for (const m of [...all.movers])
      if (Math.hypot(m.x - 264, m.z + 267) > 330) {
        all.leave(m);
        enter(m.kind, m.slot);
      }
    each(all, t);
  }
  return all;
}

test("cars and bicycles keep moving and never touch", () => {
  let touched = new Map(),
    moving = 0,
    looks = 0,
    longest = 0;
  watch(420, 11, (all, t) => {
    const parts = [...all.movers].map((m) => [m, roundsOf(m)]);
    parts.forEach(([m, a], i) => {
      looks++;
      if (m.pace > 0.5) moving++;
      longest = Math.max(longest, m.stuck);
      for (const [n, b] of parts.slice(i + 1)) {
        if (Math.hypot(m.x - n.x, m.z - n.z) > 6) continue;
        const deep = Math.max(
          ...a.flatMap((p) =>
            b.map((q) => p.radius + q.radius - Math.hypot(p.x - q.x, p.z - q.z)),
          ),
        );
        if (deep > 0.1) {
          const key = [m.kind + m.slot, n.kind + n.slot].join();
          touched.set(key, [Math.max(deep, touched.get(key)?.[0] ?? 0), t | 0]);
        }
      }
    });
  });
  if (process.env.SHOW)
    console.log({ touched, share: moving / looks, longest });
  assert.ok(touched.size <= 1, `${touched.size} pairs touched`);
  assert.ok(moving / looks > 0.55, `only ${moving / looks} on the move`);
  assert.ok(longest < 75, `someone waited ${longest} s`);
});

test("nobody drives through a red light or past a stop sign", () => {
  const was = new Map();
  let red = 0,
    ran = 0,
    crossed = 0;
  watch(240, 5, (all) => {
    for (const m of all.movers) {
      const before = was.get(m);
      if (before?.lane && m.leg.turning) {
        const { rule } = before.lane;
        crossed++;
        if (rule.kind === "light" && colourOf(rule.turn, rule.group, all.clock - 2.6) === "red" && colourOf(rule.turn, rule.group, all.clock) === "red") red++;
        if (rule.kind === "stop" && before.halted < 0.6) ran++;
      }
      was.set(m, { lane: m.leg.lane, halted: m.halted });
    }
  });
  assert.ok(crossed > 100, `${crossed} crossings`);
  assert.equal(red, 0);
  assert.equal(ran, 0);
});

test("traffic stops behind something in its lane and goes on when it is gone", () => {
  const all = traffic(town, dice(3));
  const lane = town.lanes.find((l) => l.drive.long > 120 && !l.main);
  const m = all.add("car", 0, car, lane, 10, 9);
  const [x, z] = pointAt(lane.drive, 60);
  const block = { x, z, radius: 0.9, vx: 0, vz: 0, of: "player" };
  for (let t = 0; t < 20; t += 1 / 30) all.advance(1 / 30, [block]);
  assert.equal(m.pace, 0);
  assert.equal(m.blocker, "player");
  assert.ok(m.s + m.long < 59.2 && m.s + m.long > 54, `nose at ${m.s + m.long}`);
  for (let t = 0; t < 4; t += 1 / 30) all.advance(1 / 30, []);
  assert.ok(m.s > 65);
});

test("a car that was pushed aside finds back to its lane", () => {
  const all = traffic(town, dice(3));
  const lane = town.lanes.find((l) => l.drive.long > 120);
  const m = all.add("car", 0, car, lane, 30, 9);
  all.leave(m);
  const [x, z] = pointAt(lane.drive, 34);
  assert.ok(all.rejoin(m, x + 1.2, z + 1, headingAt(lane.drive, 34) + 0.6));
  let sharpest = 0,
    last = m.heading;
  for (let t = 0; t < 8; t += 1 / 30) {
    all.advance(1 / 30, []);
    sharpest = Math.max(sharpest, Math.abs(m.heading - last) % 6.2);
    last = m.heading;
  }
  assert.equal(m.leg.lane, lane);
  assert.ok(sharpest < 0.12, `turned ${sharpest} at once`);
  assert.equal(all.rejoin(m, x, z, headingAt(lane.drive, 34) + 3), false);
});

const plan = JSON.parse(gunzipSync(readFileSync("public/district/district.bin")));
const { covers } = await import("./app/villeray/driving/town.ts");
const { footways, onWay } = await import("./app/villeray/bustle/footways.ts");
const { seenAs, walkers } = await import("./app/villeray/bustle/walkers.ts");
const { solidPosts } = await import("./app/villeray/driving/posts.ts");
const onWalk = covers(plan.walk);
const posts = [...solidPosts(life, plan.trees)];
const cells = new Map();
for (const p of posts) {
  const k = `${Math.floor(p[0] / 8)},${Math.floor(p[1] / 8)}`;
  if (!cells.has(k)) cells.set(k, []);
  cells.get(k).push(p);
}
const post = (x, z, room) =>
  [-1, 0, 1].some((i) =>
    [-1, 0, 1].some((j) =>
      cells
        .get(`${Math.floor(x / 8) + i},${Math.floor(z / 8) + j}`)
        ?.some(([u, v, r]) => Math.hypot(u - x, v - z) < r + room),
    ),
  );
const open = (x, z) => onWalk(x, z) && !post(x, z, 0.35);
const feet = footways(life, town, open);

test("sidewalks are walked beside the road and around what stands there", () => {
  let off = 0,
    hit = 0,
    all = 0;
  for (const { axis, side } of feet.near(264, -267, 500)) {
    const way = feet.beside(axis, side);
    for (let s = 0; s < way.path.long; s += 1) {
      const [x, z] = onWay(way, s, false);
      all++;
      if (!onWalk(x, z)) off++;
      if (post(x, z, 0.2)) hit++;
    }
  }
  if (process.env.SHOW) console.log({ all, off, hit });
  assert.ok(off / all < 0.06, `${off} of ${all} metres off the sidewalk`);
  assert.ok(hit / all < 0.004, `${hit} of ${all} through a post`);
});

function stroll(seconds, seed, each) {
  const luck = dice(seed);
  const cars = traffic(town, luck);
  const people = walkers(feet, luck);
  const near = town.lanes.filter((l) => {
    const [x, z] = pointAt(l.drive, l.drive.long / 2);
    return Math.hypot(x - 264, z + 267) < 220 && l.drive.long > 20;
  });
  for (let i = 0; i < 40; i++) {
    const lane = near[Math.floor(luck() * near.length)],
      s = 3 + luck() * (lane.drive.long - 9),
      [x, z] = pointAt(lane.drive, s);
    if ([...cars.movers].every((m) => Math.hypot(m.x - x, m.z - z) > 11))
      cars.add("car", i, car, lane, s);
  }
  const walks = feet.near(264, -267, 110);
  for (let i = 0; i < 40; i++) {
    const { axis, side } = walks[Math.floor(luck() * walks.length)],
      way = feet.beside(axis, side);
    people.add(i, i % 16, way, luck() * way.path.long, luck() < 0.5);
  }
  const dt = 1 / 30;
  for (let t = 0; t < seconds; t += dt) {
    const rounds = [...cars.movers].flatMap(roundsOf);
    people.advance(dt, cars.clock, rounds, []);
    cars.advance(dt, [...people.all].flatMap(seenAs));
    each(people, cars, t);
  }
}

test("people cross with the light, and cars let them", () => {
  let hit = 0,
    crossed = new Set(),
    still = 0,
    looks = 0,
    jump = 0;
  const last = new Map();
  stroll(300, 21, (people, cars) => {
    for (const w of people.all) {
      looks++;
      if (w.move === "idle") still++;
      if (w.way.across) crossed.add(w.way);
      const p = last.get(w);
      if (p) jump = Math.max(jump, Math.hypot(w.x - p[0], w.z - p[1]));
      last.set(w, [w.x, w.z]);
      for (const m of cars.movers)
        for (const r of roundsOf(m))
          if (m.pace > 0.3 && Math.hypot(r.x - w.x, r.z - w.z) < r.radius + 0.1) hit++;
    }
  });
  if (process.env.SHOW) console.log({ hit, crossed: crossed.size, still: still / looks, jump });
  assert.ok(crossed.size > 15, `${crossed.size} crossings used`);
  assert.equal(hit, 0);
  assert.ok(still / looks < 0.4, `${still / looks} stand around`);
  assert.ok(jump < 0.45, `someone jumped ${jump} m`);
});

test("a walker jumps out of the way of a car on the sidewalk", () => {
  for (const pace of [6, 14, 22]) {
    const people = walkers(feet, dice(4));
    const { axis, side } = feet.near(264, -267, 100)[0];
    const way = feet.beside(axis, side);
    const w = people.add(0, 0, way, way.path.long * 0.5, false);
    const from = [w.x, w.z],
      c = Math.cos(w.heading),
      s = -Math.sin(w.heading);
    let closest = 9;
    const dt = 1 / 60;
    for (let t = 0; t < 5; t += dt) {
      const at = t * pace - pace * 2.2;
      const round = {
        x: from[0] + c * at,
        z: from[1] + s * at,
        radius: 0.9,
        vx: c * pace,
        vz: s * pace,
        of: "player",
      };
      people.advance(dt, 0, [round], [round]);
      closest = Math.min(closest, Math.hypot(w.x - round.x, w.z - round.z));
    }
    assert.ok(closest > 1.1, `${closest} m from a car at ${pace} m/s`);
    assert.ok(Math.hypot(w.dx, w.dz) < 1, "comes back");
  }
});
