import test from "node:test";
import assert from "node:assert/strict";
import { builds } from "./app/villeray/driving/builds.ts";
import { body, drive, driven, speeds } from "./app/villeray/driving/car.ts";
import { aimBeams } from "./app/villeray/carLights.ts";
import { cityLights } from "./app/villeray/cityLights.ts";
import { ailing, faultless, kerbed, namesOf, shining, signOf, wound } from "./app/villeray/driving/faults.ts";

const size = [2.3, 0.9, 1.5];
const dry = { grip: 1, drag: 0, slope: 0 };
const nose = (speed, z = 0) => ({ x: 2.3, z, dx: -1, dz: 0, speed, share: 1, flat: true, round: 0 });
/** A blow from the right, at the front wheel or elsewhere along the car. */
const side = (speed, x = 1.38) => ({ x, z: 0.9, dx: 0, dz: -1, speed, share: 1, flat: true, round: 0 });
const after = (build, ...blows) => {
  const f = faultless();
  for (const b of blows) wound(f, b, size, build);
  return f;
};
const many = (n, blow) => Array(n).fill(blow);
/** Drives a car with faults for some seconds, and tells what happened. */
function trip(f, build, seconds, asked = {}, from = 0) {
  const b = driven(body(0, 0, 0, ...size, build.mass), build);
  b.vx = from;
  const ails = ailing(build, () => 0.5),
    cues = [];
  const to = { pedal: 1, wheel: 0, handbrake: false, press: "trigger", ...asked };
  let top = 0;
  for (let i = 0; i < seconds * 60; i++) {
    const now = ails.advance(1 / 60, f, to, speeds(b)[0], b.rolled, 0);
    if (ails.cue) cues.push(ails.cue);
    b.limp = ails.limp;
    for (let k = 0; k < 2; k++) drive(b, now, dry, 1 / 120);
    top = Math.max(top, speeds(b)[0]);
  }
  return { b, ails, cues, top, pace: speeds(b)[0] };
}

test("ordinary bumps cost nothing, and a car without faults drives as ever", () => {
  const f = after(builds.sedan, ...many(20, nose(2.4)), ...many(5, nose(3.5)));
  assert.ok(f.engine < 0.05 && f.radiator < 0.1, JSON.stringify(f));
  assert.equal(signOf(f), 0);
  const whole = trip(faultless(), builds.sedan, 8),
    b = driven(body(0, 0, 0, ...size, builds.sedan.mass), builds.sedan);
  for (let i = 0; i < 960; i++) drive(b, { pedal: 1, wheel: 0, handbrake: false, press: "trigger" }, dry, 1 / 120);
  assert.ok(Math.abs(whole.pace - speeds(b)[0]) < 1e-9);
});
test("several heavy crashes cripple a car, and one at full speed ends it", () => {
  const once = after(builds.sedan, nose(14));
  assert.ok(once.engine > 0.15 && once.engine < 0.5, String(once.engine));
  const four = after(builds.sedan, ...many(4, nose(14)));
  assert.ok(four.engine >= 0.85, String(four.engine));
  assert.ok(after(builds.sedan, nose(33)).engine >= 1);
});
test("a truck takes more than a sedan, and a supercar less", () => {
  const hurt = (build) => after(build, side(10)).corners[0];
  assert.ok(hurt(builds.truck) < hurt(builds.sedan) * 0.6);
  assert.ok(hurt(builds.supercar) > hurt(builds.sedan) * 1.2);
});
test("each part is hurt from where it sits", () => {
  const front = after(builds.sedan, nose(14)),
    right = after(builds.sedan, side(14)),
    tail = after(builds.supercar, { ...nose(14), x: -2.3, dx: 1 });
  assert.ok(front.radiator > 0.3 && front.tyres.every((t) => t < 0.3));
  assert.ok(right.tyres[0] >= 1 && right.tyres[1] < 0.2 && right.tyres[2] < 0.2 && right.radiator < 0.1);
  assert.ok(tail.engine > 0.3, "the engine of a supercar lies behind the seats");
  assert.equal(after(builds.sedan, { ...nose(14), x: -2.3, dx: 1 }).engine, 0);
  assert.equal(after(builds.electric, nose(14)).radiator, 0);
  assert.ok(after(builds.electric, side(14, 0)).engine > 0.2, "the battery lies in the floor");
});
test("a flat tyre pulls to its side, drags and thumps", () => {
  const f = after(builds.sedan, side(14));
  const { b, ails, top } = trip(f, builds.sedan, 12);
  assert.ok(ails.flat > 0.5);
  assert.ok(b.heading < -0.1, `to the right: ${b.heading}`);
  assert.ok(top < trip(faultless(), builds.sedan, 12).top * 0.8);
});
test("hurt brakes need a longer way", () => {
  const f = faultless();
  f.brakes = 1;
  const way = (g) => trip(g, builds.sedan, 2, { pedal: -1 }, 25).b.x;
  assert.ok(way(f) > way(faultless()) * 1.25);
});
test("a gearbox stuck in second neither shifts nor runs fast, but still backs up", () => {
  const f = faultless();
  Object.assign(f, { gearbox: 1, stuck: 2 });
  const { b, top } = trip(f, builds.sedan, 15);
  assert.equal(b.gear, 2);
  assert.ok(top > 8 && top < trip(faultless(), builds.sedan, 15).top * 0.7, String(top));
  assert.ok(trip(f, builds.sedan, 5, { pedal: -1 }).pace < -3);
});
test("a car with one driven axle left goes on with the other", () => {
  const f = faultless();
  f.shaft = 1;
  f.lost = "rear";
  const { ails, pace } = trip(f, builds.suv, 6);
  assert.equal(ails.limp.front, 1);
  assert.ok(pace > 8);
});
test("a leaking radiator boils the engine, which misfires, coughs and dies for good", () => {
  const f = after(builds.sedan, ...many(3, nose(13)));
  assert.ok(f.radiator >= 1 && f.engine < 0.95);
  const { ails, cues, b } = trip(f, builds.sedan, 240);
  assert.equal(f.engine, 1);
  assert.equal(ails.running, false);
  assert.ok(cues.includes("pop") && cues.includes("cough") && cues.includes("die"), String(new Set(cues)));
  assert.ok(cues.includes("crank"), "a foot on the gas only turns the starter");
  assert.ok(Math.hypot(b.vx, b.vz) < 0.1, "it stands");
});
test("a car whose engine dies at speed coasts to a stop", () => {
  const f = after(builds.sedan, nose(33));
  const { b, cues } = trip(f, builds.sedan, 30, {}, 16);
  assert.ok(cues.includes("die"), String(cues));
  assert.ok(b.x > 30 && b.x < 200, String(b.x));
  assert.ok(Math.abs(speeds(b)[0]) < 0.1, String(speeds(b)[0]));
});
test("a kerb at speed hurts the wheel that met it, one taken slowly does not", () => {
  const f = faultless();
  kerbed(f, 1, 9, builds.sedan);
  assert.equal(f.tyres[1], 0);
  for (let i = 0; i < 4; i++) kerbed(f, 1, 36, builds.sedan);
  assert.ok(f.tyres[1] > 0.1 && f.tyres[1] < 1, "a few do not burst it");
  for (let i = 0; i < 40; i++) kerbed(f, 1, 36, builds.sedan);
  assert.ok(f.tyres[1] >= 1 && f.tyres[0] === 0);
});
test("the sign in the bar names the hurt parts", () => {
  const f = after(builds.sedan, side(14));
  assert.ok(namesOf(signOf(f)).some((n) => n.part === "front right wheel" && n.bad === 2));
  assert.ok(namesOf(signOf(after(builds.sedan, nose(33)))).some((n) => n.part === "engine" && n.bad === 2));
});
test("a frame of it takes next to nothing", () => {
  const f = after(builds.sedan, ...many(3, nose(13)), side(14));
  const ails = ailing(builds.sedan);
  const to = { pedal: 1, wheel: 0.2, handbrake: false };
  const from = performance.now();
  for (let i = 0; i < 100000; i++) ails.advance(1 / 60000, f, to, 12, i * 0.2, 0);
  assert.ok((performance.now() - from) / 100000 < 0.01);
});

const { dents } = await import("./app/villeray/driving/dents.ts");
const { drivenTown } = await import("./app/villeray/driving/town.ts");
const { ride } = await import("./app/villeray/driving/ride.ts");
const asphalt = [[[-200, -200], [200, -200], [200, 200], [-200, 200], [-200, -200]]];
const plane = { walk: [], road: [asphalt], junction: [], heights: Array(513 * 449).fill(0) };
/** A car before a long wall, and a parked one far from it. */
function yard() {
  const town = drivenTown(plane, () => [], []);
  town.solid.wall([40, -30, 40, 30]);
  const rows = [Float32Array.from([0, 0, 0, 0, 0, 0, 0, 0]), Float32Array.from([-60, 0, 20, 0, 0, 0, 0, 0])];
  const fleet = {
    halves: [[2.3, 0.9]],
    heights: [1.5],
    marks: dents(8),
    row: (n) => rows[n],
    nearby: (x, z, limit, found = []) => {
      rows.forEach((r, n) => Math.abs(r[0] - x) < limit && Math.abs(r[2] - z) < limit && found.push(n));
      return found;
    },
  };
  return { fleet, town };
}
const gas = { pedal: 1, wheel: 0, handbrake: false, press: "trigger" };
/** Drives over ground of a given height for some seconds, and tells how the tyres came out of it. */
function tyresAfter(level, seconds, from, frame = 1 / 30) {
  const { fleet, town } = yard();
  fleet.nearby = (x, z, limit, found = []) => found;
  fleet.row(0)[0] = -150;
  const it = ride(fleet, 0, { ...town, solid: drivenTown(plane, () => [], []).solid, approach() {}, under: () => "road", closed: () => false, level }, () => 1);
  it.me.vx = from;
  let kerbs = 0;
  for (let t = 0; t < seconds; t += frame) {
    it.advance(frame, gas);
    if (it.gauges.kerb) kerbs++;
  }
  return { tyres: fleet.marks.harm(0)?.faults.tyres ?? [0, 0, 0, 0], kerbs, pace: it.pace };
}
test("a steep street at full speed is no kerb and costs no tyre", () => {
  for (const frame of [1 / 60, 1 / 30, 1 / 15]) {
    const { tyres, kerbs, pace } = tyresAfter((x) => x * -0.08, 8, 38, frame);
    assert.ok(pace > 30, String(pace));
    assert.equal(kerbs, 0);
    assert.deepEqual([...tyres], [0, 0, 0, 0]);
  }
});
test("a real kerb is still felt at speed, however slowly the pictures come", () => {
  for (const frame of [1 / 60, 1 / 30, 1 / 15])
    assert.ok(tyresAfter((x) => (x > -100 ? 0.15 : 0), 4, 30, frame).kerbs > 0, String(frame));
});
test("a few kerbs at town speed leave the tyres whole", () => {
  const f = faultless();
  for (let i = 0; i < 40; i++) kerbed(f, 1, 19, builds.sedan);
  assert.equal(f.tyres[1], 0);
  assert.equal(signOf(f), 0);
});
/** Runs into the wall over and over, and counts how often until the car is dead. */
function wallsUntilDead(speed) {
  const { fleet, town } = yard();
  const it = ride(fleet, 0, town, () => 1);
  for (let n = 1; n < 40; n++) {
    Object.assign(it.me, { x: 30, z: 0, heading: 0, vx: speed, vz: 0, spin: 0 });
    for (let i = 0; i < 60; i++) it.advance(1 / 60, { ...gas, pedal: 0 });
    if (fleet.marks.harm(0)?.faults.engine >= 0.85) return n;
  }
  return Infinity;
}
test("into a wall it takes one crash at 120 km/h, several at 50 and never one at a walk", () => {
  assert.equal(wallsUntilDead(33), 1);
  const at50 = wallsUntilDead(14);
  assert.ok(at50 >= 3 && at50 <= 7, String(at50));
  assert.equal(wallsUntilDead(2), Infinity);
});
test("a wreck stays dead for whoever takes it next, and a repair makes it run", () => {
  const { fleet, town } = yard();
  const it = ride(fleet, 0, town, () => 1);
  Object.assign(it.me, { x: 30, vx: 33 });
  for (let i = 0; i < 200; i++) it.advance(1 / 60, gas);
  assert.ok(it.dead && it.sign > 0);
  assert.ok(it.gauges.turns < 100);
  it.leave();
  const again = ride(fleet, 0, town, () => 1, undefined, it.pile);
  for (let i = 0; i < 120; i++) again.advance(1 / 60, gas);
  assert.ok(again.dead && Math.abs(again.pace) < 0.2);
  it.pile.mend(0);
  for (let i = 0; i < 120; i++) again.advance(1 / 60, { ...gas, pedal: -1 });
  assert.ok(!again.dead && again.sign === 0 && again.pace < -3 && again.gauges.ails === undefined);
});
test("a car with a flat tyre leans on it, driven or left behind", () => {
  const { fleet, town } = yard();
  const it = ride(fleet, 0, town, () => 1);
  fleet.marks.hit(0, size, side(16));
  for (let i = 0; i < 120; i++) it.advance(1 / 60, { ...gas, pedal: 0 });
  assert.ok(fleet.row(0)[7] < -0.01, String(fleet.row(0)[7]));
  fleet.marks.hit(1, size, side(16));
  it.pile.leave(1, Object.assign(body(-60, 20, 0, 2.3, 0.9), { vx: 4 }));
  for (let i = 0; i < 300; i++) it.advance(1 / 60, { ...gas, pedal: 0 });
  assert.ok(fleet.row(1)[7] < -0.01 && fleet.row(1)[1] < 0, String(fleet.row(1)[7]));
});

const { aftermath } = await import("./app/villeray/driving/aftermath.ts");
test("a burning engine shows flames and dark smoke, and goes out by itself", () => {
  const { fleet } = yard();
  fleet.marks.hit(0, size, nose(36));
  const { faults } = fleet.marks.harm(0);
  assert.ok(faults.fire > 20);
  const kinds = new Set();
  const nothing = { shower() {}, fly() {} };
  const after = aftermath(fleet, { awake: new Map(), clashes: [], clashing: 0 }, nothing, nothing, () => 0, (p) => kinds.add(p.kind), () => 0.5);
  for (let i = 0; i < 60; i++) after.advance(1 / 60, 0, 0);
  assert.ok(kinds.has("flame") && kinds.has("fumes"));
  for (let i = 0; i < 40 * 60; i++) after.advance(1 / 60, 0, 0);
  assert.equal(faults.fire, 0);
  kinds.clear();
  for (let i = 0; i < 60; i++) after.advance(1 / 60, 0, 0);
  assert.ok(!kinds.has("flame"));
});
test("a bare rim strikes sparks at speed", () => {
  const { fleet, town } = yard();
  const it = ride(fleet, 0, town, () => 1);
  fleet.marks.hit(0, size, side(16));
  let sparks = 0;
  const after = aftermath(fleet, it.pile, { shower() {} }, { fly: (n) => (sparks += n) }, () => 0, () => {}, () => 0.3);
  const roll = (speed) => {
    Object.assign(it.me, { x: 0, z: 0, heading: 0, vx: speed, vz: 0, spin: 0 });
    sparks = 0;
    for (let i = 0; i < 40; i++) {
      it.advance(1 / 60, { ...gas, pedal: 0 });
      after.advance(1 / 60, 0, 0, it);
    }
    return sparks;
  };
  assert.ok(roll(18) > 5);
  assert.equal(roll(3), 0);
});
test("a hit corner puts out its own lamp, which flickers before that", () => {
  const right = after(builds.sedan, nose(16, 0.7));
  assert.equal(shining(right.lamps[0], 0), 0);
  assert.equal(shining(right.lamps[1], 0), 1);
  assert.ok(right.lamps[2] < 0.05 && right.lamps[3] < 0.05);
  const loose = Array.from({ length: 200 }, (_, i) => shining(0.7, i / 20));
  assert.ok(loose.some((v) => v === 1) && loose.some((v) => v < 0.5));
});
test("the beams of a car with one lamp come from that lamp, and none from a car with neither", () => {
  cityLights.nightNow.value[0] = 1;
  const car = { x: 0, y: 0, z: 0, heading: 0, slope: 0, lean: 0, lamps: { front: [2.1, 0.7, 0.68, 0], rear: [-2.1, 0.8, 0.68, 0] } };
  const { beamFrom, beamAim } = cityLights;
  aimBeams(car);
  const [, , middle, both] = beamFrom.value;
  aimBeams({ ...car, shine: [0, 1, 1, 1] });
  assert.ok(beamFrom.value[2] < middle - 0.5, "on the left");
  assert.ok(beamFrom.value[3] < both * 0.7 && beamAim.value[3] === 0);
  aimBeams({ ...car, shine: [0, 0, 1, 1] });
  assert.equal(beamFrom.value[3], 0);
  aimBeams();
  cityLights.nightNow.value[0] = 0;
});
