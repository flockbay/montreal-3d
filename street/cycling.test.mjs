import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { movesFrom } from "./app/villeray/bustle/moves.ts";
import { cycler, speeds } from "./app/villeray/onfoot/cycling.ts";
import { player } from "./app/villeray/onfoot/player.ts";

const b = gunzipSync(readFileSync("public/people/moves.bin"));
const moves = movesFrom(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const who = { name: "", levels: [], joints: moves.joints, bind: moves.joints.map(() => [0, 0, 0, 1]) };
const open = { hold: (x, z) => [x, z], shut: () => false, floor: () => 0, blocked: () => false, cars: () => [] };
const roll = (wheels, seconds, hands, each) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    const lost = wheels.advance(1 / 60, { ahead: 0, aside: 0, sprint: false, ...hands });
    each?.(lost, wheels.me);
  }
};

test("a bicycle gathers speed, goes faster in a sprint and stops at its brakes", () => {
  const wheels = cycler(0, 0, 0, open);
  roll(wheels, 8, { ahead: 1 });
  assert.ok(Math.abs(wheels.me.pace - speeds.cruise) < 0.4, `${wheels.me.pace}`);
  roll(wheels, 8, { ahead: 1, sprint: true });
  assert.ok(Math.abs(wheels.me.pace - speeds.sprint) < 0.6, `${wheels.me.pace}`);
  const from = wheels.me.x;
  let t = 0;
  while (wheels.me.pace > 0.01 && t++ < 600) roll(wheels, 1 / 60, { ahead: -1 });
  assert.ok(wheels.me.x - from > 4 && wheels.me.x - from < 14, `stops in ${wheels.me.x - from} m`);
  assert.ok(Math.abs(wheels.me.z) < 1e-6);
});

test("it leans into a bend as far as its speed asks, and no farther than tyres hold", () => {
  const wheels = cycler(0, 0, 0, open);
  roll(wheels, 5, { ahead: 1 });
  let most = 0;
  roll(wheels, 3, { ahead: 1, aside: 1 }, (_, me) => (most = Math.max(most, wheels.lean)));
  // To the right: the heading falls, and so does the rider to the right.
  assert.ok(wheels.me.turning < -0.5, `${wheels.me.turning}`);
  assert.ok(most > 0.25 && most < 0.7, `${most}`);
  roll(wheels, 2, { ahead: 1 });
  assert.ok(Math.abs(wheels.lean) < 0.05);
});

test("it freewheels: the pedals rest while nobody pushes, and the wheels roll on", () => {
  const wheels = cycler(0, 0, 0, open);
  roll(wheels, 4, { ahead: 1 });
  const { rolled, pedalled } = wheels;
  roll(wheels, 1, {});
  assert.equal(wheels.pedalled, pedalled);
  assert.ok(wheels.rolled > rolled + 3);
});

test("it climbs a kerb with its front wheel first, and slows down up a hill", () => {
  const kerb = cycler(0, 0, 0, { ...open, floor: (x) => (x > 5 ? 0.105 : 0) });
  let steep = 0,
    jump = 0,
    last = 0;
  roll(kerb, 4, { ahead: 1 }, (_, me) => {
    steep = Math.max(steep, kerb.slope);
    jump = Math.max(jump, Math.abs(me.y - last));
    last = me.y;
  });
  assert.ok(kerb.me.x > 10 && Math.abs(kerb.me.y - 0.105) < 0.005);
  assert.ok(steep > 0.02 && jump < 0.03, `${steep} ${jump}`);
  const hill = cycler(0, 0, 0, { ...open, floor: (x) => x * 0.08 }),
    flat = cycler(0, 0, 0, open);
  roll(hill, 8, { ahead: 1 });
  roll(flat, 8, { ahead: 1 });
  assert.ok(hill.me.pace < flat.me.pace - 0.8 && hill.me.pace > 2, `${hill.me.pace}`);
});

test("it never goes through a wall, slides along one it grazes, and throws its rider off head-on", () => {
  const wall = { ...open, hold: (x, z, room) => [Math.min(x, 20 - room), z] };
  const head = cycler(0, 0, 0, wall);
  let hard = 0;
  roll(head, 6, { ahead: 1, sprint: true }, (lost, me) => {
    hard = Math.max(hard, lost);
    assert.ok(me.x < 19.5);
  });
  assert.ok(hard > 4.5, `${hard}`);
  const graze = cycler(16, 0, 1.35, wall);
  let most = 0;
  roll(graze, 5, { ahead: 1 }, (lost) => (most = Math.max(most, lost)));
  assert.ok(most < 2 && graze.me.z < -12, `${most} ${graze.me.z}`);
});

const none = () => [];
const still = { way: 0, push: 0, sprint: false, ahead: 0, aside: 0 };
/** Someone beside a bicycle that stands in the street. */
function street(ways = {}) {
  let taken = 0,
    back = 0;
  const parked = { x: 2, y: 0, z: 0.4, heading: 0.4, build: "city", colour: "#22402f", take: () => (taken++, () => back++) };
  const fleet = { row: () => [], halves: [], heights: [], nearby: none };
  const doors = { fleet, cabin: none, open() {}, speed: () => [0, 0] };
  const parkedAbout = (x, z, reach) => (!taken && Math.hypot(parked.x - x, parked.z - z) < reach ? [parked] : []);
  const one = player(moves, who, { ...open, ...ways }, { sight: () => 1, posts: () => 1 }, doors, () => 0, parkedAbout);
  const step = (wish = {}, seconds = 1 / 60, each) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      one.advance(1 / 60, { ...still, ...wish }, false, none);
      one.tend(1 / 60);
      each?.();
    }
  };
  return { one, step, taken: () => taken, back: () => back };
}
const hipsOf = ({ person }) => {
  const at = person.own.places(person.pose),
    c = Math.cos(person.heading),
    s = Math.sin(person.heading);
  return [person.x + at[0] * c + at[2] * s, person.y + at[1], person.z + at[2] * c - at[0] * s];
};

test("someone takes a parked bicycle, rides off, and leaves it standing where they get off", () => {
  const { one, step, taken, back } = street();
  const cycle = one.cycleNear(3);
  assert.ok(cycle);
  assert.ok(one.mount(cycle));
  step();
  let last = hipsOf(one),
    jump = 0;
  const watch = () => {
    const now = hipsOf(one);
    jump = Math.max(jump, Math.hypot(...now.map((v, i) => v - last[i])));
    last = now;
  };
  step({}, 5, watch);
  assert.equal(taken(), 1);
  assert.ok(one.riding && !one.doing, "in the saddle");
  assert.ok(jump < 0.12, `the hips jump ${jump} m`);
  assert.equal(one.cycles().length, 1);
  const from = one.me.x;
  step({ ahead: 1 }, 4, watch);
  assert.ok(one.me.x > from + 10);
  assert.ok(jump < 0.16, `the hips jump ${jump} m`);
  // The bicycle is under its rider.
  const [own] = one.cycles();
  assert.ok(Math.hypot(own.x - one.person.x, own.z - one.person.z) < 0.01 && Math.abs(own.heading - one.person.heading) < 0.01);
  assert.ok(one.dismount());
  step({}, 4, watch);
  assert.ok(!one.riding && !one.doing);
  assert.equal(one.cycles().length, 1);
  assert.ok(Math.hypot(one.me.x - one.cycles()[0].x, one.me.z - one.cycles()[0].z) > 0.35, "they stand beside it");
  // It can be taken again, and goes back at the end of the game.
  assert.ok(one.cycleNear(2));
  one.tidy();
  assert.equal(one.cycles().length, 0);
  assert.equal(back(), 1);
});

test("the hands of the rider are on the grips and the feet on the pedals", () => {
  const { one, step } = street();
  one.mount(one.cycleNear(3));
  step({}, 5);
  step({ ahead: 1 }, 3);
  const { pose, own } = one.person,
    at = own.places(pose);
  const hand = ["L Hand", "R Hand"].map((n) => moves.bone(n) * 3);
  for (const k of hand) assert.ok(Math.hypot(at[k] - 0.2, at[k + 1] - 1.05) < 0.16, `${at[k]} ${at[k + 1]}`);
  const feet = ["L Foot", "R Foot"].map((n) => at[moves.bone(n) * 3 + 1]);
  assert.ok(Math.min(...feet) > 0.1 && Math.max(...feet) < 0.75, `${feet}`);
});

test("whoever rides into a wall falls off, and so does whoever is hit by a car", () => {
  const wall = { hold: (x, z, room) => [Math.min(x, 30 - room), z] };
  const first = street(wall);
  first.one.mount(first.one.cycleNear(3));
  first.step({}, 5);
  let fell = false;
  first.step({ ahead: 1, sprint: true }, 7, () => (fell ||= first.one.doing === "fall"));
  assert.ok(fell);
  assert.ok(!first.one.riding);
  first.step({ push: 1 }, 6);
  assert.equal(first.one.doing, undefined, "up again");
  const [lies] = first.one.cycles();
  assert.ok(Math.abs(lies.roll) > 1.2, "the bicycle lies on its side");
  const second = street();
  second.one.mount(second.one.cycleNear(3));
  second.step({}, 5);
  second.one.fall({ vx: 0, vz: 8, high: 0.55 });
  second.step({}, 1);
  assert.ok(!second.one.riding && second.one.doing === "fall");
});

test("a bicycle that is knocked away while its rider walks to it stays the same one", () => {
  const { one, step } = street();
  one.mount(one.cycleNear(3));
  step({}, 5);
  one.dismount();
  step({}, 3);
  const [own] = one.cycles();
  assert.ok(one.mount(one.cycleNear(2)));
  own.x += 0.4;
  step({}, 5);
  assert.ok(one.riding);
  assert.deepEqual([...one.cycles()], [own]);
});
