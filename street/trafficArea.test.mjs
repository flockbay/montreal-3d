import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { area } from "./here.mjs";
import { corner, dice, life, lively, town, unseen } from "./bustling.mjs";
import { atOnce } from "./app/villeray/chores.ts";
import { busLines, linesAlong } from "./app/villeray/bustle/lines.ts";
import { busLanes } from "./app/villeray/bustle/routes.ts";
import { streets } from "./app/villeray/bustle/streets.ts";
import { traffic } from "./app/villeray/bustle/traffic.ts";
import { streetsAround, leavesCentre } from "./app/villeray/bustle/trafficArea.ts";

const lines = busLines(JSON.parse(gunzipSync(readFileSync("public/map/buses.bin"))), [area.origin[0] - 295300, 5045000 - area.origin[1]]);
const network = (plan, map = streets(plan)) => ({
  ...map,
  halts: atOnce(busLanes(map.lanes, plan.buses)),
  lines: atOnce(linesAlong(map.lanes, lines)),
});
const whole = network(life, town);
const mark = (lane) => JSON.stringify(lane.drive.points);

test("only nearby streets are planned and they have the same lights, turns, bus lines and stops", () => {
  let served = 0;
  for (const [x, z] of [corner, area.start, [0, 0]]) {
    const { plan } = streetsAround(life, undefined, x, z);
    assert.ok(plan.axes.length < life.axes.length * 0.6);
    const local = network(plan);
    const nearby = new Map(local.lanes.map((lane) => [mark(lane), lane]));
    for (const lane of town.lanes) {
      if (!lane.drive.points.some(([u, v]) => Math.hypot(u - x, v - z) < 300)) continue;
      const other = nearby.get(mark(lane));
      assert.ok(other);
      assert.deepEqual(other.rule, lane.rule);
      assert.deepEqual(other.turns.map((t) => mark(t.into)), lane.turns.map((t) => mark(t.into)));
      assert.deepEqual(local.halts.get(other), whole.halts.get(lane));
      assert.deepEqual(local.lines.get(other), whole.lines.get(lane));
      if (whole.lines.has(lane)) served++;
    }
  }
  assert.ok(served > 0);
});

test("long streets crossing the area stay and works keep their original street numbers", () => {
  const closed = { takes: () => false, at: (n) => n === 1, shut: (n, way) => n === 1 && way === -1, barred: (n, side) => n === 1 && side === 1 };
  const crossing = [[[-2000, 0], [2000, 0]], 4, 4];
  const { plan, works } = streetsAround({ ...life, axes: [[[[1900, 0], [2000, 0]]], crossing], beside: ["far", "here"] }, closed, 0, 0);
  assert.deepEqual(plan.axes, [crossing]);
  assert.deepEqual(plan.beside, ["here"]);
  assert.ok(works.at(0));
  assert.ok(works.shut(0, -1) && !works.shut(0, 1));
  assert.ok(works.barred(0, 1) && !works.barred(0, -1));
});

test("traffic goes on where it was as the driver moves the area", () => {
  const [x, z] = corner;
  assert.equal(leavesCentre({ x, z }, x + 100, z), false);
  assert.equal(leavesCentre({ x, z }, x + 210, z), true);
  const local = (u) => network(streetsAround(life, undefined, u, z).plan);
  const start = local(x);
  const cars = traffic(start, dice());
  for (const lane of start.lanes) {
    const [u, v] = lane.drive.points[0];
    if (Math.hypot(u - x, v - z) > 200 || lane.drive.long < 20) continue;
    cars.add("car", lane.id, [2.3, 0.9], lane, 7);
  }
  assert.ok(cars.movers.size > 0);
  const before = [...cars.movers].map(({ x, z }) => [x, z]);
  assert.deepEqual(cars.relay(local(x + 210)), []);
  cars.advance(1 / 60, []);
  assert.equal(cars.movers.size, before.length);
  for (const [i, { x, z }] of [...cars.movers].entries()) assert.ok(Math.hypot(x - before[i][0], z - before[i][1]) < 0.5);
});

test("changing streets prepares the sidewalks and their crossings in small turns before moving anyone", () => {
  const { all } = lively(5);
  all.start(...corner);
  for (let n = 0; n < 30; n++) all.advance(1 / 60, ...corner, undefined, unseen);
  const nearby = streetsAround(life, undefined, ...corner).plan;
  let searches = 0;
  nearby.crosswalks = new Proxy(nearby.crosswalks, {
    get(lines, key) {
      if (key === "0") searches++;
      return lines[key];
    },
  });
  const relay = all.relay(nearby, undefined, ...corner);
  const before = all.figures().map(({ slot, x, z }) => [slot, x, z]);
  const finish = atOnce(relay);
  const prepared = searches;
  finish();
  assert.ok(before.length);
  assert.deepEqual(all.figures().map(({ slot, x, z }) => [slot, x, z]), before);
  assert.ok(prepared > 0);
  assert.equal(searches, prepared, "no crosswalk searches in the switch itself");
});
