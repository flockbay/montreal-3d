import test from "node:test";
import assert from "node:assert/strict";
import { drawStadium, stadiumPlan } from "./app/villeray/landmarks/stadium.ts";
import { plainSeat, seatShape } from "./app/villeray/landmarks/seats.ts";
import { inside } from "./app/villeray/geo.ts";

const drawn = drawStadium(() => 3);
const seats = drawn.bays.flatMap((bay) => bay.seats);
const [ru, rv] = stadiumPlan.rogers;
const atRogers = ([u, , v]) => Math.abs(u - ru) < 50 && Math.abs(v - rv) < 38;

test("every part has finite corners and one finish per corner", () => {
  for (const part of [drawn.main, drawn.fine, drawn.summer]) {
    assert.ok(part.triangles > 1000);
    assert.equal(
      part.position.findIndex((n) => !Number.isFinite(n)),
      -1,
    );
    assert.equal(part.position.length, part.finish.length * 3);
  }
  for (const part of [drawn.glass, drawn.prints])
    assert.ok(part.position.every(Number.isFinite));
  assert.ok(seats.flat().every(Number.isFinite));
});
test("the stadium stays light enough for a phone", () => {
  assert.ok(drawn.main.triangles < 130000, String(drawn.main.triangles));
  assert.ok(drawn.fine.triangles < 170000, String(drawn.fine.triangles));
  assert.ok(plainSeat().attributes.position.count / 3 <= 36);
  assert.ok(seatShape().attributes.position.count / 3 <= 200);
});
test("both courts have about as many seats as the real ones", () => {
  const rogers = seats.filter(atRogers).length,
    main = seats.length - rogers;
  assert.ok(main > 9500 && main < 12500, String(main));
  assert.ok(rogers > 4000 && rogers < 6000, String(rogers));
});
test("no seat stands on a court, and every seat looks toward its own", () => {
  for (const seat of seats) {
    const [u, , v, angle] = seat;
    const [cu, cv] = atRogers(seat) ? [ru, rv] : [0, 0];
    assert.ok(Math.abs(u - cu) > 20 || Math.abs(v - cv) > 10.7);
    const toward = Math.sin(angle) * (cu - u) + Math.cos(angle) * (cv - v);
    assert.ok(toward > 0, `${seat}`);
  }
});
test("a walker cannot enter the stands but can cross the forecourt", () => {
  const closed = (p) => stadiumPlan.closed.some((ring) => inside(p, [ring]));
  assert.ok(closed([0, 40]) && closed([50, 0]) && closed([ru, rv]));
  assert.ok(!closed([-60, 0]) && !closed([0, 53]) && !closed([0, -55]));
});
