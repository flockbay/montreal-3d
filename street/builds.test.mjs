import test from "node:test";
import assert from "node:assert/strict";
import { builds } from "./app/villeray/driving/builds.ts";
import { body, drive, driven, speeds } from "./app/villeray/driving/car.ts";
import { suspension } from "./app/villeray/driving/suspension.ts";

const road = { grip: 1, drag: 0, slope: 0 },
  snow = { ...road, grip: 0.5 };
const floored = { pedal: 1, wheel: 0, handbrake: false };
const sizes = { city: [1.83, 0.81], truck: [3.9, 1.15], heavy: [6, 1.27], van: [2.7, 1.02] };
/** A car of a class that goes ahead at so many kilometres per hour. */
function car(kind, pace = 0) {
  const [long, wide] = sizes[kind] ?? [2.33, 0.92];
  const b = driven(body(0, 0, 0, long, wide, 1.5, builds[kind].mass), builds[kind]);
  b.vx = pace / 3.6;
  return b;
}
const steps = (seconds, act) => {
  for (let i = 0; i < seconds * 120; i++) act(1 / 120, i / 120);
};
const pace = (b) => speeds(b)[0] * 3.6;
/** How far the rear wheels go beside the way they point, in degrees. */
function step(b) {
  const [ahead, left] = speeds(b);
  return Math.abs((Math.atan2(left - b.base * (1 - b.build.nose) * b.spin, Math.abs(ahead)) * 180) / Math.PI);
}
/** Seconds to 50 km/h with the throttle open. */
function sprint(kind) {
  const b = car(kind);
  let t = 0;
  for (; t < 20 && pace(b) < 50; t += 1 / 120) drive(b, floored, road, 1 / 120);
  return t;
}
/** The furthest that the tail steps out with full lock from a speed on, and the car after it. */
function thrown(kind, from, { seconds = 1.5, on = road, ...hands } = {}) {
  const b = car(kind, from);
  let most = 0;
  steps(seconds, (dt) => {
    drive(b, { ...floored, wheel: 1, ...hands }, on, dt);
    most = Math.max(most, step(b));
  });
  return { b, most };
}
const strong = ["crossover", "electric", "pickup", "classic", "sports", "supercar"],
  pulled = ["city", "compact", "sedan", "taxi", "family", "van"];

test("each class takes its own time to 50 km/h", () => {
  const order = ["supercar", "sports", "compact", "van", "truck", "heavy"].map(sprint);
  for (let i = 1; i < order.length; i++) assert.ok(order[i] > order[i - 1] * 1.15, order.map((t) => t.toFixed(1)).join());
  assert.ok(order[0] < 2.3 && order[2] < 3.6 && order.at(-1) < 12, order.join());
});

test("each class ends near its top speed", () => {
  for (const kind in builds) {
    const b = car(kind, builds[kind].top * 0.9);
    steps(60, (dt) => drive(b, floored, road, dt));
    assert.ok(Math.abs(pace(b) / builds[kind].top - 1) < 0.08, `${kind} ${pace(b)}`);
  }
});

test("a good car stops from 50 km/h in ten metres, a lorry needs half as much again", () => {
  const stop = (kind) => {
    const b = car(kind, 50);
    steps(5, (dt) => b.vx > 0.05 && drive(b, { ...floored, pedal: -1 }, road, dt));
    return b.x;
  };
  assert.ok(stop("supercar") < stop("sedan") && stop("sedan") < 11);
  assert.ok(stop("heavy") > stop("sedan") * 1.4 && stop("heavy") < 20);
});

test("the crossover brakes from 50 km/h in a short stretch of street", () => {
  for (const on of [road, snow]) {
    const b = car("crossover", 50);
    steps(4, (dt) => {
      if (b.vx > 0.6) drive(b, { ...floored, pedal: -1 }, on, dt);
    });
    assert.ok(b.vx <= 0.6 && b.x < 9.6 / on.grip, String(b.x));
  }
});

test("the handbrake alone slows a coasting car without stopping it like the pedal", () => {
  const b = car("crossover", 50);
  steps(6, (dt) => drive(b, { pedal: 0, wheel: 0, handbrake: true }, road, dt));
  assert.ok(b.x > 18 && b.x < 31, String(b.x));
});

test("the crossover rounds a city corner on keys and touch without wide steering at speed", () => {
  for (const direct of [false, true]) {
    for (const on of [road, snow]) {
      const b = car("crossover", 40);
      steps(5, (dt) => {
        if (b.heading < Math.PI / 2) drive(b, { ...floored, pedal: 0, wheel: 1, direct }, on, dt);
      });
      assert.ok(b.heading >= Math.PI / 2 && b.x < (on === road ? 10 : 17), String(b.x));
    }
    const fast = car("crossover", 90);
    steps(0.3, (dt) => drive(fast, { ...floored, pedal: 0, wheel: 1, direct }, road, dt));
    assert.ok(Math.abs(fast.heading) < 0.14, String(fast.heading));
  }
});

test("cars back up briskly, to about 50 km/h, whichever wheels drive", () => {
  for (const kind in builds) {
    const b = car(kind);
    steps(2, (dt) => drive(b, { ...floored, pedal: -1 }, road, dt));
    const soon = -pace(b);
    steps(6, (dt) => drive(b, { ...floored, pedal: -1 }, road, dt));
    if (builds[kind].mass > 3) continue;
    assert.ok(soon > 28, `${kind} ${soon} after two seconds`);
    assert.ok(-pace(b) > 40 && -pace(b) < 58, `${kind} ${-pace(b)}`);
  }
});

test("a car that backs up at full speed follows the wheel without spinning", () => {
  for (const kind of ["compact", "pickup", "supercar", "van"]) {
    const b = car(kind);
    steps(4, (dt) => drive(b, { ...floored, pedal: -1 }, road, dt));
    let most = 0;
    steps(1.2, (dt) => {
      drive(b, { ...floored, pedal: -1, wheel: 1 }, road, dt);
      most = Math.max(most, Math.abs(Math.atan2(speeds(b)[1], -speeds(b)[0])));
    });
    assert.ok(b.heading < -0.25, `${kind} turned ${b.heading}`);
    assert.ok(most < 0.4, `${kind} slid ${most}`);
    steps(1, (dt) => drive(b, { ...floored, pedal: -1 }, road, dt));
    assert.ok(Math.abs(b.spin) < 0.03, `${kind} still turns`);
  }
});

test("full throttle out of a corner steps the tail of a strong rear-drive car out, and letting the wheel go catches it", () => {
  for (const kind of strong)
    for (const from of [0, 40]) {
      const { b, most } = thrown(kind, from, { seconds: from ? 1.5 : 2 });
      assert.ok(most > 20 && most < 50, `${kind} from ${from}: ${most}`);
      steps(1.2, (dt) => drive(b, floored, road, dt));
      assert.ok(step(b) < 6, `${kind} is still ${step(b)} aside`);
    }
});

test("front-drive cars run wide under full throttle and keep their tail in line", () => {
  for (const kind of pulled) {
    const { b, most } = thrown(kind, 40);
    assert.ok(most < 9, `${kind} ${most}`);
    const gentle = thrown(kind, 40, { pedal: 0.3 }).b;
    assert.ok(b.heading < gentle.heading * 0.85, `${kind} turns as much floored as not`);
  }
});

test("a trigger pushed gently never slides, in any car", () => {
  for (const kind in builds)
    for (const from of [0, 30, 50]) {
      const { b, most } = thrown(kind, from, { pedal: 0.4 });
      assert.ok(most < 11, `${kind} from ${from}: ${most}`);
      assert.ok(b.wheelspin < 0.5, `${kind} spins its wheels`);
    }
});

test("wheels spin and smoke at a floored start, and the car still leaves in a straight line", () => {
  for (const kind in builds) {
    const b = car(kind);
    let most = 0;
    steps(3, (dt) => {
      drive(b, floored, road, dt);
      most = Math.max(most, b.scrub[builds[kind].front > 0.5 ? 0 : 1]);
    });
    if (["sports", "supercar", "classic", "pickup"].includes(kind)) assert.ok(most > 4, `${kind} ${most}`);
    assert.ok(Math.abs(b.z) < 1e-6 && Math.abs(b.heading) < 1e-6);
  }
});

test("a thumb that holds the gas down slides less, and never turns around", () => {
  for (const kind in builds)
    for (const on of [road, snow]) {
      const thumb = thrown(kind, 40, { press: "thumb", on });
      const trigger = thrown(kind, 40, { press: "trigger", on });
      assert.ok(thumb.most < Math.max(12, trigger.most + 2) && thumb.most < 30, `${kind} ${thumb.most} ${trigger.most}`);
      const start = thrown(kind, 0, { press: "thumb", seconds: 0.8, on });
      assert.ok(start.most < 16, `${kind} starts ${start.most} aside`);
    }
});

test("the car everyone starts in slides in plain sight under a thumb, and catches itself", () => {
  for (const from of [0, 20, 40, 60]) {
    const b = car("crossover", from);
    let long = 0,
      most = 0;
    steps(2, (dt) => {
      drive(b, { ...floored, wheel: 1, press: "thumb" }, road, dt);
      most = Math.max(most, step(b));
      if (step(b) > 12) long += dt;
    });
    assert.ok(most > 25 && most < 32, `${most} from ${from}`);
    assert.ok(long > 0.7, `${long} seconds from ${from}`);
    steps(1, (dt) => drive(b, { ...floored, press: "thumb" }, road, dt));
    assert.ok(step(b) < 6, `still ${step(b)} aside`);
  }
  // The same in a car that already runs, with the wheel most of the way over.
  const b = car("crossover");
  const hold = { ...floored, press: "thumb", direct: true };
  steps(2, (dt) => drive(b, hold, road, dt));
  let most = 0;
  steps(2, (dt) => {
    drive(b, { ...hold, wheel: 0.75 }, road, dt);
    most = Math.max(most, step(b));
  });
  assert.ok(most > 20 && most < 32, `${most} at speed`);
});

test("nobody ends up backwards, on snow either", () => {
  for (const kind in builds)
    for (const press of ["trigger", "key"]) {
      const { b, most } = thrown(kind, 50, { seconds: 2, on: snow, press });
      assert.ok(most < 60, `${kind} ${most}`);
      steps(2.5, (dt) => drive(b, { ...floored, pedal: 0.3 }, snow, dt));
      assert.ok(step(b) < 8, `${kind} ${step(b)}`);
    }
});

test("a sports car stays flat where a pickup leans and dives", () => {
  const lie = (kind, pull) => {
    const it = suspension(0, 0, 0, builds[kind]);
    for (let i = 0; i < 300; i++) it.advance(1 / 60, [0, 0, 0, 0], pull, 1.4, 0.75);
    return it.lie;
  };
  assert.ok(Math.abs(lie("pickup", [0, 7])[2]) > 3 * Math.abs(lie("supercar", [0, 7])[2]));
  assert.ok(-lie("suv", [-8, 0])[1] > 2.5 * -lie("sports", [-8, 0])[1]);
});
