import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { busLines } from "./app/villeray/bustle/lines.ts";
import { busService } from "./app/villeray/bustle/busTimes.ts";
import { nearestOn } from "./app/villeray/bustle/path.ts";
import { gameClock } from "./app/villeray/hours.ts";

const read = (name) => JSON.parse(gunzipSync(readFileSync("public/map/" + name + ".bin")));
const file = read("buses");
const lines = busLines(file);
const service = busService(file.calendar, async (number) => read("times/" + number));
const laurent = lines.filter((line) => ["55", "363"].includes(line.number));
const north = laurent.filter((line) => file.lines[line.index][2] === "Nord");
const at = (date) => Date.parse(date + "Z") / 1000;
const passing = (when) => north.flatMap((line) => {
  // Stop 51249 at Jean-Talon, measured in the frame of the viewer.
  const { s } = nearestOn(line.way, 284.59, 1134.57);
  return service.at(line, at(when)).filter((run) => Math.abs(run.s - s) < 2).map(() => line.number);
});

test("the last 55 and the first 363 pass Jean-Talon at the times of their service day", async () => {
  await Promise.all(laurent.map((l) => service.load(l.number)));
  assert.deepEqual(passing("2026-12-27T00:45:12"), ["55"]);
  assert.deepEqual(passing("2026-12-27T01:02:21"), ["363"]);
  assert.deepEqual(passing("2026-12-28T00:09:28"), ["55"]);
  assert.deepEqual(passing("2026-12-28T00:34:28"), ["363"]);
  assert.deepEqual(passing("2026-12-27T05:24:12"), ["55"]);
});

test("Saint-Laurent runs the scheduled line in both directions, including beyond the calendar", async () => {
  await Promise.all(laurent.map((l) => service.load(l.number)));
  for (const date of ["2026-12-27", "2027-05-04"]) {
    for (const [hour, number] of [["12", "55"], ["03", "363"]]) {
      const running = laurent.filter((line) => service.at(line, at(date + "T" + hour + ":00:00")).length);
      assert.deepEqual([...new Set(running.map((line) => line.number))], [number]);
    }
  }
});

test("the calendar changes at game midnight, even in a different local timezone", () => {
  const clock = gameClock(23.5, new Date("2026-12-28T03:00:00Z"));
  assert.equal(clock.day, at("2026-12-27T00:00:00") / 86400);
  clock.advance(60);
  assert.equal(clock.day, at("2026-12-28T00:00:00") / 86400);
  clock.hour = -1;
  assert.equal(clock.day, at("2026-12-27T00:00:00") / 86400);
  clock.hour = 24;
  clock.still = true;
  clock.advance(1440);
  assert.equal(clock.day, at("2026-12-28T00:00:00") / 86400);
});

test("a Saint-Laurent bus starts on its scheduled block and loses its sign when the clock jumps", async () => {
  const { lively, life, dice, unseen } = await import("./bustling.mjs");
  const { bustle } = await import("./app/villeray/bustle/bustle.ts");
  const { pilot } = await import("./here.mjs");
  if (!pilot) return;
  const { fleet, restless, ground } = lively(5);
  fleet.halves.push([6.1, 1.3]);
  for (const n of restless.slice(0, 6)) fleet.row(n)[4] = fleet.halves.length - 1;
  await Promise.all(laurent.map((l) => service.load(l.number)));
  const crowd = { cars: 12, bicycles: 0, people: 0, service, now: at("2026-12-27T00:45:27") };
  const all = bustle({ ...life, lines: laurent }, fleet, restless, ground, crowd, () => false, dice(3));
  const point = [300, 1040];
  all.start(...point);
  const shown = () => all.buses().flatMap(({ line }) => line?.number ?? []);
  assert.deepEqual(shown(), ["55"]);
  crowd.now = at("2026-12-27T01:03:01");
  all.advance(0.05, ...point, undefined, unseen);
  assert.deepEqual(shown(), ["363"]);
});

test("a bus skips posts between the scheduled stops of its own trip", async () => {
  const { callsAt } = await import("./app/villeray/bustle/busTimes.ts");
  await service.load("55");
  const line = north.find((line) => line.number === "55");
  const [{ trip }] = service.at(line, at("2026-12-27T00:45:12"));
  const { s } = nearestOn(line.way, 284.59, 1134.57);
  assert.equal(callsAt(trip, s), true);
  assert.equal(callsAt(trip, s + 100), false);
});
