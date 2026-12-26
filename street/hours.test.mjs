import test from "node:test";
import assert from "node:assert/strict";
import { abroad, clockFace, gameClock, hourFrom, moonAt, openingHour, sunAt, sunTimes } from "./app/villeray/hours.ts";
import { evening } from "./app/villeray/evening.ts";
import skies from "./app/villeray/skies.ts";

const degrees = (v) => (v * 180) / Math.PI;
const heightOf = ([, y]) => degrees(Math.asin(y));
const compass = ([x, , z]) => (degrees(Math.atan2(x, -z)) + 360) % 360;
const seasons = ["spring", "summer", "autumn", "winter"];

test("the sun goes from east to west by the south, as high as over Montréal", () => {
  for (const season of seasons) {
    const { rise, noon, set } = sunTimes(season);
    assert.ok(Math.abs(compass(sunAt(season, noon)) - 180) < 0.5);
    assert.ok(compass(sunAt(season, rise)) < 130 && compass(sunAt(season, set)) > 230);
    for (const h of [rise, set]) assert.ok(Math.abs(heightOf(sunAt(season, h)) + 0.83) < 0.1);
  }
  const noon = (s) => heightOf(sunAt(s, sunTimes(s).noon));
  assert.ok(noon("summer") > 58 && noon("summer") < 61, String(noon("summer")));
  assert.ok(noon("winter") > 29 && noon("winter") < 33, String(noon("winter")));
  // Early August: up at a quarter to six, down at a quarter past eight. Mid February: a short day.
  const { rise, set } = sunTimes("summer");
  assert.ok(Math.abs(rise - 5.8) < 0.25 && Math.abs(set - 20.2) < 0.25, `${rise} ${set}`);
  const winter = sunTimes("winter");
  assert.ok(Math.abs(winter.rise - 6.9) < 0.25 && Math.abs(winter.set - 17.3) < 0.25, `${winter.rise} ${winter.set}`);
});

test("a visit opens with the sun where the photographed sky has it", () => {
  const usual = { spring: 44, summer: 48, autumn: 29, winter: 23 };
  for (const season of seasons) {
    const sun = sunAt(season, openingHour(season));
    assert.ok(Math.abs(heightOf(sun) - usual[season]) < 0.1, season);
    const [x, , z] = skies[season === "spring" || season === "summer" ? "summer" : "winter"].sun;
    const off = Math.abs(compass(sun) - compass([x, 0, z]));
    assert.ok(off < 12, `${season} ${off}`);
  }
});

test("the moon is up at night and stands low in summer, high in winter", () => {
  const top = (s) => Math.max(...Array.from({ length: 96 }, (_, i) => heightOf(moonAt(s, i / 4))));
  assert.ok(top("winter") > top("summer") + 15);
  for (const s of seasons) assert.ok(heightOf(moonAt(s, 23)) > 15, `${s} ${heightOf(moonAt(s, 23))}`);
});

test("a minute at play is an hour of the day, and it can stand still", () => {
  const clock = gameClock(23.5);
  clock.advance(60);
  assert.ok(Math.abs(clock.hour - 0.5) < 1e-9);
  clock.still = true;
  clock.advance(60);
  assert.ok(Math.abs(clock.hour - 0.5) < 1e-9);
  clock.still = false;
  for (let i = 0; i < 24 * 60; i++) clock.advance(1);
  assert.ok(Math.abs(clock.hour - 0.5) < 1e-6);
});

test("hours are read from an address and written as on a clock", () => {
  assert.equal(hourFrom("21:30"), 21.5);
  assert.equal(hourFrom("6"), 6);
  assert.equal(hourFrom("19.25"), 19.25);
  for (const bad of [null, "", "noon", "-1", "24:10", "12:75"]) assert.equal(hourFrom(bad), undefined);
  assert.equal(clockFace(21.51), "21:30");
  assert.equal(clockFace(23.999), "23:59");
  assert.equal(clockFace(0), "0:00");
});

const flat = (v) => (typeof v === "number" ? [v] : Array.isArray(v) ? v.flatMap(flat) : v && typeof v === "object" ? Object.values(v).flatMap(flat) : []);
test("the opening looks as it always did", () => {
  for (const season of seasons) {
    const at = evening(season, openingHour(season));
    assert.ok(Math.abs(at.fill - 1) < 1e-3, `${season} fill ${at.fill}`);
    for (const c of at.sun) assert.ok(Math.abs(c - 1) < 0.01, `${season} sun ${at.sun}`);
    assert.ok(Math.abs(at.exposure - 1) < 1e-3 && at.lamps === 0 && at.own < 0.02, season);
    assert.ok(Math.abs(at.adapt - 0.85) < 1e-6, `${season} adapt ${at.adapt}`);
  }
});

test("light changes little from one frame to the next, all day and night", () => {
  for (const season of seasons) {
    const frame = 1 / 3600;
    let before = flat(evening(season, 0)),
      way;
    for (let h = 0.01; h < 24; h += 0.01) {
      const now = flat(evening(season, h));
      const next = flat(evening(season, h + frame));
      now.forEach((v, i) => {
        if (Math.abs(next[i] - v) > 0.012) way ??= `${season} ${h.toFixed(2)} value ${i}: ${v} to ${next[i]}`;
      });
      before = now;
    }
    assert.equal(way, undefined);
    assert.ok(before.every(Number.isFinite));
  }
});

test("sun and moon never cast shadows at once, and change places in the dark", () => {
  for (const season of seasons)
    for (let h = 0; h < 24; h += 0.01) {
      const a = evening(season, h),
        b = evening(season, h + 0.01);
      if (a.moonlit !== b.moonlit)
        assert.ok(Math.max(...a.sun) < 1e-3 && Math.max(...b.sun) < 1e-3, `${season} ${h}: ${a.sun}`);
    }
});

test("lamps burn from dusk to dawn, and the night is darker than the day", () => {
  for (const season of seasons) {
    const { rise, noon, set } = sunTimes(season);
    assert.equal(evening(season, noon).lamps, 0);
    assert.equal(evening(season, 1).lamps, 1);
    assert.ok(evening(season, set + 0.5).lamps > 0.9);
    assert.ok(evening(season, rise + 0.5).lamps < 0.1);
    assert.ok(evening(season, 1).fill < 0.06);
  }
});

// The mean light of a road in the shade, as the lens takes it: from the sky and from the lamps. The
// season's share of the sky is the one in daytime.ts. What lamps give was fitted to pictures of one
// street at 1, 6 and 7 h, with and without snow.
const skyShare = { spring: 0.62, summer: 0.37, autumn: 0.4, winter: 0.55 };
const roadAt = (season, hour) => {
  const { exposure, fill, lamps } = evening(season, hour);
  return exposure * (skyShare[season] * fill + (season === "winter" ? 0.26 : 0.17) * lamps);
};
test("a road in the shade stays readable at every hour, and clearer by day than at night", () => {
  const step = 0.05;
  for (const season of seasons) {
    const { rise, set } = sunTimes(season);
    const night = roadAt(season, 1);
    for (let h = 0; h < 24; h += step) {
      const now = roadAt(season, h),
        next = roadAt(season, h + step);
      const told = `${season} ${h.toFixed(2)}: ${now.toFixed(3)}, at night ${night.toFixed(3)}`;
      assert.ok(now > night * 0.95, told);
      if (h >= rise && h <= set) assert.ok(now > night * 1.3, told);
      assert.ok(Math.abs(Math.log(next / now)) < 0.12, `${told}, then ${next.toFixed(3)}`);
    }
  }
});

test("the streets are fullest by day and almost empty at three", () => {
  const at = (hour) => abroad(hour);
  assert.deepEqual(at(12), { cars: 1, people: at(12).people, bicycles: 1 });
  assert.ok(at(3).cars < 0.15 && at(3).people < 0.06);
  assert.ok(at(21).people < at(18).people && at(23.5).cars > at(3).cars);
  // Midnight comes without a jump.
  for (const k of ["cars", "people", "bicycles"]) assert.ok(Math.abs(at(23.999)[k] - at(0)[k]) < 0.01);
});
