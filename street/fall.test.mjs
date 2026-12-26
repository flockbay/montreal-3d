import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import test from "node:test";
import { castFrom } from "./app/villeray/bustle/folk.ts";
import { movesFrom, worn } from "./app/villeray/bustle/moves.ts";
import { laid, lying, tumble } from "./app/villeray/bustle/tumble.ts";

const unzipped = (name) => {
  const packed = gunzipSync(readFileSync("public/people/" + name));
  return packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.length);
};
const shapes = castFrom(unzipped("cast.bin"));
const moves = movesFrom(unzipped("moves.bin"));
const flat = { ground: () => 0, hold: (x, z) => [x, z], cars: () => [] };
const { joints } = shapes[7];
const stood = { x: 0, y: 0, z: 0, heading: 0, tall: 1 };
const run = (body, world, seconds, each) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    body.advance(1 / 60, world);
    each?.(t);
  }
};
const spans = (body) => body.sticks.map(([a, b, long]) => Math.abs(body.far(a, b) - long) / long);

test("someone who is knocked over goes the way of the blow, lies on the ground and comes to rest", () => {
  const body = tumble(joints, stood, "stands", [0, 0], { vx: 9, vz: 0, high: 0.7 });
  let highest = 0;
  run(body, flat, 5, () => {
    highest = Math.max(highest, body.middle()[1]);
    assert.ok(Math.max(...spans(body)) < 0.12, "bones keep their length");
    for (let k = 0; k < body.spots.length; k += 3) assert.ok(body.spots[k + 1] > -0.02);
  });
  const [x, y, z] = body.middle();
  assert.ok(x > 1.5 && x < 11, `thrown ${x} m`);
  assert.ok(Math.abs(z) < 1.5 && y < 0.35 && highest < 2.2, `${z} ${y} ${highest}`);
  assert.ok(body.still > 0.5);
});

test("a harder blow throws further, and a push topples whoever stands", () => {
  const thrown = [3, 6, 11].map((vx) => {
    const body = tumble(joints, stood, "stands", [0, 0], { vx, vz: 0, high: 0.7 });
    run(body, flat, 5);
    return body.middle()[0];
  });
  assert.ok(thrown[0] < thrown[1] && thrown[1] < thrown[2], String(thrown));
});

test("a wall stops a falling body", () => {
  const wall = { ...flat, hold: (x, z, room) => [Math.min(x, 1.5 - room), z] };
  const body = tumble(joints, stood, "stands", [0, 0], { vx: 9, vz: 0, high: 0.7 });
  run(body, wall, 4, () => {
    for (let k = 0; k < body.spots.length; k += 3) assert.ok(body.spots[k] < 1.52, `${body.spots[k]}`);
  });
});

test("a body rolls over the front of a car instead of through it", () => {
  const car = { x: -2.6, z: 0, heading: 0, long: 2.3, wide: 0.9, vx: 7, vz: 0 };
  const body = tumble(joints, stood, "stands", [0, 0], { vx: 7, vz: 0, high: 0.7 });
  const world = { ...flat, cars: () => [car] };
  run(body, world, 4, () => {
    car.x += car.vx / 60;
    car.vx = Math.max(0, car.vx - 8 / 60);
    const [x, y, z] = body.middle();
    const inside = Math.abs(x - car.x) < car.long - 0.15 && Math.abs(z - car.z) < car.wide - 0.15 && y < 0.6;
    assert.ok(!inside, `in the car at ${x} ${y} ${z}`);
  });
});

test("nobody who is run over flies high, rides along or ends up inside the car", () => {
  for (const from of ["stands", "rides"])
    for (const speed of [6, 9, 13])
      for (const aside of [-0.6, 0, 0.45])
        for (const [tall, brakes] of [[1.45, 8], [1.68, 2.5], [2.6, 4]])
          for (const heading of [0, 1.7]) {
            const name = `${from} ${speed} m/s ${aside} ${tall} ${heading}`;
            const car = { x: -2.5, z: aside, heading: 0, long: 2.3, wide: 0.95, tall, vx: speed, vz: 0 };
            const body = tumble(joints, { ...stood, heading }, from, [0, 0], { vx: speed, vz: 0, high: 0.55 });
            let highest = 0;
            run(body, { ...flat, cars: () => [car] }, 7, () => {
              car.x += car.vx / 60;
              car.vx = Math.max(0, car.vx - brakes / 60);
              highest = Math.max(highest, body.middle()[1]);
            });
            assert.ok(highest < Math.max(2.1, tall + 0.75), `${name}: ${highest} m high`);
            assert.ok(body.middle()[1] < 0.45 && body.still > 0.3, `${name}: ends ${body.middle()[1]} m high`);
            for (let k = 0; k < body.spots.length; k += 3) {
              const deep = Math.min(car.long - Math.abs(body.spots[k] - car.x), car.wide - Math.abs(body.spots[k + 2] - car.z));
              assert.ok(deep < 0.12 || body.spots[k + 1] < 0.3, `${name}: ${deep} m inside`);
            }
          }
});

test("a car that drives on does not push someone ahead of it for long", () => {
  for (const speed of [5, 9])
    for (const aside of [-0.3, 0, 0.3]) {
      const car = { x: -2.5, z: aside, heading: 0, long: 2.3, wide: 0.95, vx: speed, vz: 0 };
      const body = tumble(joints, stood, "rides", [0, 0], { vx: speed, vz: 0, high: 0.55 });
      run(body, { ...flat, cars: () => [car] }, 5, () => (car.x += car.vx / 60));
      assert.ok(body.middle()[0] < car.x, `${speed} m/s, ${aside}: still ${body.middle()[0] - car.x} m ahead`);
    }
});

test("the pose of a fallen body has its bones where the body lies", () => {
  const own = worn(moves, shapes[7]);
  const body = tumble(joints, { ...stood, heading: 0.8 }, "rides", [3, 1], { vx: 5, vz: 2, high: 0.8 });
  run(body, flat, 1.2);
  const person = { x: body.middle()[0], y: 0, z: body.middle()[2], heading: 0.8, tall: 1 };
  const pose = laid(moves, own, body, person, moves.pose());
  const at = own.places(pose);
  const c = Math.cos(0.8),
    s = Math.sin(0.8);
  for (const [name, k] of [["L Calf", 10], ["R Hand", 9], ["Head", 4], ["L Foot", 12]]) {
    const b = moves.bone(name) * 3;
    const x = person.x + at[b] * c + at[b + 2] * s,
      z = person.z + at[b + 2] * c - at[b] * s;
    const off = Math.hypot(x - body.spots[k * 3], at[b + 1] - body.spots[k * 3 + 1], z - body.spots[k * 3 + 2]);
    assert.ok(off < 0.14, `${name} is ${off} m off`);
  }
});

test("getting up starts from how the recording lies", () => {
  const { front, back } = lying(moves);
  for (const { high, up } of [front, back]) assert.ok(high < 0.3 && Math.abs(up) > 0.5, `${high} ${up}`);
  assert.ok(front.up < 0 && back.up > 0);
  for (const name of ["rise front", "rise back"]) {
    const own = worn(moves, shapes[7]);
    const end = own.fit(moves.read(moves.clips[name], 1, moves.pose()));
    const at = own.places(end);
    assert.ok(at[1] > 0.8 && Math.abs(at[0]) < 0.05, `${name} ends at ${at[1]}`);
    for (let share = 0; share <= 1; share += 0.05) {
      const low = own.places(own.fit(moves.read(moves.clips[name], share, moves.pose())));
      let least = 9;
      for (let k = 1; k < low.length; k += 3) least = Math.min(least, low[k]);
      assert.ok(least > -0.06 && least < 0.2, `${name} floats at ${share}: ${least}`);
    }
  }
});
