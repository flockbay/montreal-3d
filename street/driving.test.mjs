import test from "node:test";
import assert from "node:assert/strict";
import {
  body,
  coast,
  drive,
  driven,
  speeds,
} from "./app/villeray/driving/car.ts";
import { bump, obstacles } from "./app/villeray/driving/obstacles.ts";
import { frontSolids } from "./app/villeray/driving/frontSolids.ts";
import { knockedOver, light, lightThings, tumble } from "./app/villeray/driving/loose.ts";
import { carToTake, ride } from "./app/villeray/driving/ride.ts";
import { drivenTown } from "./app/villeray/driving/town.ts";

const road = { grip: 1, drag: 0, slope: 0 };
const sedan = (x = 0, z = 0, heading = 0) =>
  driven(body(x, z, heading, 2.3, 0.9));
const steps = (seconds, act) => {
  for (let i = 0; i < seconds * 120; i++) act(1 / 120);
};
const go = { pedal: 1, wheel: 0, handbrake: false };

test("full throttle reaches 50 km/h in a few seconds and keeps below the top speed", () => {
  const car = sedan();
  steps(3.3, (dt) => drive(car, go, road, dt));
  const pace = speeds(car)[0] * 3.6;
  assert.ok(pace > 45 && pace < 65, String(pace));
  assert.ok(Math.abs(car.z) < 1e-6, "straight ahead");
  steps(60, (dt) => drive(car, go, road, dt));
  assert.ok(speeds(car)[0] * 3.6 < car.build.top * 1.05);
});

test("the brake stops the car, then backs up", () => {
  const car = sedan();
  steps(3, (dt) => drive(car, go, road, dt));
  const from = car.x;
  steps(1.6, (dt) => drive(car, { ...go, pedal: -1 }, road, dt));
  assert.ok(car.x - from < 18, "stops within a few car lengths");
  steps(2, (dt) => drive(car, { ...go, pedal: -1 }, road, dt));
  assert.ok(speeds(car)[0] < -2);
});

test("the wheel turned left takes the car left, forwards and backwards", () => {
  // A car with heading 0 looks along +x, and its left side is towards -z.
  const car = sedan();
  steps(2, (dt) => drive(car, { ...go, wheel: 1 }, road, dt));
  assert.ok(car.heading > 0.5 && car.z < -1);
  const back = sedan();
  steps(2, (dt) => drive(back, { ...go, pedal: -1, wheel: 1 }, road, dt));
  assert.ok(back.heading < -0.2);
});

test("the handbrake lets the tail slide, and the tyres catch it again", () => {
  const car = sedan();
  car.vx = 16;
  steps(0.5, (dt) =>
    drive(car, { pedal: 0, wheel: 1, handbrake: true }, road, dt),
  );
  assert.ok(Math.abs(speeds(car)[1]) > 1.5, "slides");
  steps(1.5, (dt) => drive(car, { ...go, pedal: 0.3 }, road, dt));
  assert.ok(Math.abs(speeds(car)[1]) < 0.3, "grips");
});

test("a parked car stays put on a slope", () => {
  const car = sedan();
  steps(3, (dt) =>
    drive(car, { ...go, pedal: 0 }, { ...road, slope: 0.05 }, dt),
  );
  assert.ok(Math.hypot(car.x, car.z) < 0.05);
});

test("no wall lets a car through, at any speed or angle", () => {
  const town = obstacles();
  town.outline([
    [20, -40],
    [30, -40],
    [30, 40],
    [20, 40],
  ]);
  for (const heading of [0, 0.5, -1, 1.3]) {
    const car = sedan(0, 0, heading);
    car.vx = Math.cos(heading) * 38;
    car.vz = -Math.sin(heading) * 38;
    let knock = 0;
    steps(3, (dt) => {
      drive(car, go, road, dt);
      knock = Math.max(knock, town.meet(car));
      if (Math.abs(car.z) < 38) assert.ok(car.x < 20, "outside the building");
    });
    if (!heading) assert.ok(knock > 20, "felt the wall");
  }
});

test("a glancing blow turns the car along the wall", () => {
  const town = obstacles();
  town.wall([-100, 5, 100, 5]);
  const car = sedan(0, 0, -0.25);
  car.vx = Math.cos(0.25) * 15;
  car.vz = Math.sin(0.25) * 15;
  steps(2, (dt) => {
    drive(car, { ...go, pedal: 0 }, road, dt);
    town.meet(car);
  });
  assert.ok(car.x > 8, "keeps going");
  assert.ok(car.heading > -0.2, "turned away from it");
});

test("a tree stops a car", () => {
  const town = obstacles();
  town.post([12, 0.2, 0.2]);
  const car = sedan();
  steps(3, (dt) => {
    drive(car, go, road, dt);
    town.meet(car);
  });
  assert.ok(car.x < 12.5);
});

test("a parked car is shoved ahead, slows the other and comes to rest", () => {
  const car = sedan(),
    parked = body(8, 0.3, 0.1, 2.3, 0.9);
  car.vx = 14;
  let knock = 0,
    awake = true;
  steps(4, (dt) => {
    drive(car, { ...go, pedal: 0 }, road, dt);
    awake = coast(parked, dt);
    knock = Math.max(knock, bump(car, parked));
  });
  assert.ok(knock > 12);
  assert.ok(parked.x > 9.5, "moved");
  assert.ok(!awake, "rests");
  assert.ok(speeds(car)[0] < 8);
});

test("a wall ends the view of the camera", () => {
  const town = obstacles();
  town.wall([5, -5, 5, 5]);
  assert.ok(Math.abs(town.sight([0, 0], [10, 0]) - 0.5) < 1e-9);
  assert.equal(town.sight([0, 0], [-10, 0]), 1);
});

const flat = Array(513 * 449).fill(0);
const square = (x, z, r) => [
  [
    [x - r, z - r],
    [x + r, z - r],
    [x + r, z + r],
    [x - r, z + r],
  ],
];
const plan = {
  walk: [square(0, 20, 6)],
  road: [square(0, 0, 14)],
  junction: [],
  heights: flat,
};
/** Cars as the district keeps them, without their drawing. */
const parkedCars = (...cars) => {
  const rows = cars.map(([x, z, heading]) =>
    Float32Array.from([x, 0, z, heading, 0, 0, 0, 0]),
  );
  return {
    halves: [[2.3, 0.9]],
    row: (n) => rows[n],
    nearby: (x, z, limit) =>
      rows.flatMap((r, n) =>
        Math.abs(r[0] - x) < limit && Math.abs(r[2] - z) < limit ? [n] : [],
      ),
  };
};

test("wheels know the road, the raised sidewalk and the grass", () => {
  const town = drivenTown(plan, () => [], []);
  assert.equal(town.under(0, 0), "road");
  assert.equal(town.under(0, 20), "walk");
  assert.equal(town.under(100, 0), "grass");
  assert.ok(town.level(0, 20) > town.level(0, 0) + 0.1);
});

test("the nearest car with free road ahead is taken", () => {
  const fleet = parkedCars([0, 0, 0], [6, 0, 0], [40, 0, 0]);
  assert.equal(carToTake(fleet, 0, 1, 30), 1, "the first one is boxed in");
  assert.equal(carToTake(fleet, 0, 100, 30), undefined);
  assert.equal(
    carToTake(fleet, 0, 1, 60, (x) => x > 20),
    2,
    "one on the road before one in a yard",
  );
});

test("a ride moves its car, shoves the one it hits and leaves it there", () => {
  const fleet = parkedCars([0, 0, 0], [12, 0.2, 0]);
  const it = ride(
    fleet,
    0,
    drivenTown(plan, () => [], []),
    () => 1,
  );
  let hardest = 0;
  const rested = [];
  for (let i = 0; i < 60 * 7; i++) {
    const pedal = i < 150 ? 1 : 0;
    const told = it.advance(1 / 60, { pedal, wheel: 0, handbrake: i > 200 });
    hardest = Math.max(hardest, told.knock);
    rested.push(...told.rested);
  }
  assert.ok(hardest > 4, String(hardest));
  assert.ok(fleet.row(1)[0] > 13);
  assert.ok(rested.includes(1));
  assert.ok(!it.moving, "everything rests");
});

test("the camera stays behind the car and in front of walls", () => {
  const fleet = parkedCars([0, 0, 0]);
  const open = ride(
    fleet,
    0,
    drivenTown(plan, () => [], []),
    () => 1,
  );
  const { eye } = open.chase(1 / 60);
  assert.ok(eye[0] < -4 && eye[1] > 1.5);
  const shut = drivenTown(plan, () => [{ rings: square(-8, 0, 5) }], []);
  const near = ride(fleet, 0, shut, () => 1);
  near.advance(1 / 60, { pedal: 0, wheel: 0, handbrake: false });
  assert.ok(near.chase(1).eye[0] > -3);
});

test("the driver gets out on the left, or where there is room", () => {
  const it = ride(
    parkedCars([0, 0, 0]),
    0,
    drivenTown(plan, () => [], []),
    () => 1,
  );
  assert.ok(it.door(() => true)[1] < -1);
  assert.ok(it.door((x, z) => z > 1)[1] > 1);
});

test("water turns a car back", () => {
  const fleet = parkedCars([0, 0, 0]);
  const pond = drivenTown(
    plan,
    () => [],
    [],
    undefined,
    (x) => x > 15,
  );
  const it = ride(fleet, 0, pond, () => 1);
  for (let i = 0; i < 300; i++)
    it.advance(1 / 60, { pedal: 1, wheel: 0, handbrake: false });
  assert.ok(fleet.row(0)[0] < 13.8);
});

test("a bin is knocked over once, and ends on its side", () => {
  const things = lightThings({
    bins: [[2.4, 0.4, 0, 0]],
    stops: [[50, 0, 0]],
    bollards: [],
    bikeSigns: [],
  });
  const car = sedan();
  assert.deepEqual(things.struck(car), [], "a car at rest leaves it alone");
  car.vx = 12;
  const [[kind, row]] = things.struck(car);
  assert.equal(kind, "bins");
  assert.deepEqual(things.struck(car), []);
  const it = tumble(car, row[0], row[1], 0.3);
  let time = 0;
  while (it.advance(1 / 60) && time < 10) time += 1 / 60;
  assert.ok(time < 5, "comes to rest");
  assert.ok(it.x > 5);
  assert.ok(Math.abs(Math.cos(it.tilt)) < 1e-6, "lies down");
  assert.ok(Math.abs(it.lift - 0.3) < 1e-6);
});

test("light things slow a car by their weight, so a row of cones brakes nobody", () => {
  for (const kind of Object.keys(light)) {
    const car = sedan();
    Object.assign(car, { vx: 12, vz: -5 });
    const heavier = { ...car, mass: car.mass * 4 };
    const felt = knockedOver(kind, car);
    assert.ok(Math.abs(car.vx / 12 - car.vz / -5) < 1e-12, "it goes on the same way");
    const lost = 13 - Math.hypot(car.vx, car.vz);
    assert.ok(lost > 0 && lost < 0.4, `${kind}: ${lost}`);
    knockedOver(kind, heavier);
    assert.ok(13 - Math.hypot(heavier.vx, heavier.vz) < lost * 0.3);
    assert.ok(felt > lost && felt < 3, `${kind}: ${felt}`);
  }
  const car = sedan();
  car.vx = 14;
  for (let i = 0; i < 13; i++) knockedOver("cones", car);
  assert.ok(car.vx > 13.3, String(car.vx));
});

test("stairs, porches and low fences before a front stop a car, balconies do not", () => {
  const front = {
    a: [0, 0],
    b: [10, 0],
    flight: [
      [
        [1, 3, 1],
        [2, 3, 1],
      ],
      [
        [1, 0, 3],
        [2, 0, 3],
      ],
    ],
    boxes: [
      [-3, 0.4, 0.8, 2, 0.8, 1.6, "#888888"],
      [3, 3.2, 0.6, 2, 0.2, 1.2, "#888888"],
      [0, 0.01, 1, 1, 0.03, 2, "#888888"],
    ],
    rods: [],
  };
  const { walls } = frontSolids(
    [front],
    () => 0,
    { walk: [] },
    () => 0,
  );
  assert.equal(walls.length, 6, "three sides of the stair and of the porch");
  const away = walls.flatMap(([, z, , v]) => [z, v]).map(Math.abs);
  assert.ok(Math.abs(Math.max(...away) - 3.21) < 1e-6);
});
