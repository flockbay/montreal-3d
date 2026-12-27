import test from "node:test";
import assert from "node:assert/strict";
import {
  bite,
  body,
  drive,
  driven,
  pedals,
  redline,
  speeds,
} from "./app/villeray/driving/car.ts";
import { follower } from "./app/villeray/driving/follower.ts";
import { gazedAt } from "./app/villeray/driving/gaze.ts";
import { gazed, stick } from "./app/villeray/driving/pad.ts";
import { ride } from "./app/villeray/driving/ride.ts";
import { suspension } from "./app/villeray/driving/suspension.ts";
import { drivenTown } from "./app/villeray/driving/town.ts";
import { trails } from "./app/villeray/driving/trails.ts";

const road = { grip: 1, drag: 0, slope: 0 };
const still = { pedal: 0, wheel: 0, handbrake: false };
const rolling = (speed) => {
  const car = driven(body(0, 0, 0, 2.3, 0.9));
  car.vx = speed;
  return car;
};
const steps = (seconds, act) => {
  for (let i = 0; i < seconds * 120; i++) act(1 / 120);
};
const degrees = 180 / Math.PI;
const slip = (car) => {
  const [ahead, left] = speeds(car);
  return Math.atan2(left, Math.abs(ahead)) * degrees;
};

test("a tyre holds best at a small angle and keeps most of its grip when it slides", () => {
  const angles = Array.from({ length: 90 }, (_, i) => bite(i / degrees));
  const best = angles.indexOf(Math.max(...angles));
  assert.ok(best > 4 && best < 13, String(best));
  assert.ok(angles[60] > 0.7 && angles[60] < 0.95);
  assert.equal(bite(-0.1), -bite(0.1));
});

test("the gears go up one by one, and the engine drops back each time", () => {
  const car = rolling(0),
    seen = [];
  let highest = 0;
  steps(12, (dt) => {
    drive(car, { ...still, pedal: 1 }, road, dt);
    highest = Math.max(highest, car.turns);
    if (seen.at(-1)?.gear !== car.gear)
      seen.push({ gear: car.gear, turns: car.turns });
  });
  assert.deepEqual(
    seen.map((s) => s.gear),
    [1, 2, 3, 4, 5],
  );
  assert.ok(highest > redline * 0.88 && highest <= redline * 1.03);
  steps(6, (dt) => drive(car, { ...still, pedal: -1 }, road, dt));
  assert.equal(car.gear, -1);
});

test("overlapping the pedals brakes a moving car without shifting into reverse", () => {
  assert.equal(pedals(1, 1, 12), -1);
  assert.equal(pedals(1, 1, 0.5), 0);
  assert.equal(pedals(1, 1, -5), 1);
  assert.equal(pedals(0, 1, 0), -1);
  assert.equal(pedals(0.2, 0.7, 10), -0.7);
  assert.equal(pedals(0.5, 0, 5), 0.5);
});

test("braking never changes up", () => {
  const car = rolling(18);
  car.gear = 2;
  let highest = 2;
  steps(3, (dt) => {
    if (car.vx > 1) drive(car, { ...still, pedal: -0.5 }, road, dt);
    highest = Math.max(highest, car.gear);
  });
  assert.equal(highest, 2);
});

test("a light foot changes up early", () => {
  const car = rolling(0);
  let most = 0;
  steps(8, (dt) => {
    drive(car, { ...still, pedal: 0.35 }, road, dt);
    most = Math.max(most, car.turns);
  });
  assert.ok(car.gear > 1 && most < 4600, String(most));
});

test("a bend at 50 km/h is held without sliding away", () => {
  const car = rolling(14);
  steps(1.6, (dt) => {
    drive(car, { ...still, pedal: 0.4, wheel: 1 }, road, dt);
    assert.ok(Math.abs(slip(car)) < 8);
  });
  assert.ok(car.heading * degrees > 45);
});

test("a tap on a key steers less than holding it, and a stick is followed sooner", () => {
  const turned = (seconds, direct) => {
    const car = rolling(12);
    steps(seconds, (dt) => drive(car, { ...still, wheel: 1, direct }, road, dt));
    return car.steer;
  };
  assert.ok(turned(0.08) < turned(0.4) * 0.45);
  assert.ok(turned(0.12, true) > turned(0.12) * 1.5);
});

test("a handbrake turn goes on under power, and ends when the wheel is let go", () => {
  const car = rolling(15);
  steps(0.6, (dt) => drive(car, { ...still, wheel: 1, handbrake: true }, road, dt));
  let least = 90;
  steps(0.8, (dt) => {
    drive(car, { ...still, pedal: 1, wheel: 1 }, road, dt);
    least = Math.min(least, -slip(car));
  });
  assert.ok(least > 9, `slides at ${least} degrees`);
  steps(1.2, (dt) => drive(car, { ...still, pedal: 0.4 }, road, dt));
  assert.ok(Math.abs(slip(car)) < 3, "caught");
});

test("braking hard in a bend does not spin the car", () => {
  for (const grip of [1, 0.5]) {
    const car = rolling(18);
    steps(0.7, (dt) => drive(car, { ...still, wheel: 1 }, { ...road, grip }, dt));
    steps(1, (dt) => {
      drive(car, { ...still, wheel: 1, pedal: -1 }, { ...road, grip }, dt);
      if (speeds(car)[0] > 4) assert.ok(Math.abs(slip(car)) < 22, String(slip(car)));
    });
  }
});

test("a car thrown sideways settles, whatever the pedals do", () => {
  for (const pedal of [-1, 0, 1])
    for (const spin of [-6, 3, 9]) {
      const car = rolling(9);
      car.vz = 12;
      car.spin = spin;
      steps(5, (dt) => {
        drive(car, { ...still, pedal }, road, dt);
        assert.ok([car.x, car.z, car.spin].every(Number.isFinite));
        assert.ok(Math.abs(car.spin) < 12);
      });
      assert.ok(Math.abs(slip(car)) < 5 || Math.hypot(car.vx, car.vz) < 1);
    }
});

const flatFour = [0, 0, 0, 0];
test("the nose rises under power and dives under the brakes, and a bend leans the body outwards", () => {
  const lean = (pull) => {
    const it = suspension(0, 0, 0);
    for (let i = 0; i < 120; i++) it.advance(1 / 60, flatFour, pull, 1.4, 0.7);
    return it;
  };
  assert.ok(lean([6, 0]).lie[1] > 0.01);
  assert.ok(lean([-10, 0]).lie[1] < -0.02);
  // A bend to the left: the right side goes down, and its wheels go up into their arches.
  const bend = lean([0, 9]);
  assert.ok(bend.lie[2] < -0.03);
  assert.ok(bend.hop[0] > 0.01 && bend.hop[1] < -0.01);
});

test("a kerb throws the body up a little, and it comes to rest on it", () => {
  const it = suspension(0, 0, 0),
    kerb = [0.14, 0.14, 0.14, 0.14];
  let highest = 0;
  for (let i = 0; i < 180; i++) {
    it.advance(1 / 60, kerb, [0, 0], 1.4, 0.7);
    highest = Math.max(highest, it.lie[0]);
    assert.ok(it.hop.every((h) => Math.abs(h) < 0.09));
  }
  assert.ok(highest > 0.15 && highest < 0.24);
  assert.ok(Math.abs(it.lie[0] - 0.14) < 0.002);
});

const nothing = Array(513 * 449).fill(0);
const land = (buildings = [], posts = []) =>
  drivenTown(
    { walk: [], road: [], junction: [], heights: nothing },
    () => buildings,
    posts,
  );
const watch = (car, town = land(), portrait = false) => {
  const camera = follower(car, 1.45, town);
  return {
    camera,
    after(seconds, act = () => {}, around = () => []) {
      let shot;
      for (let i = 0; i < seconds * 60; i++) {
        act(1 / 60);
        shot = camera.follow(1 / 60, [0, 0, 0], portrait, around);
      }
      return shot;
    },
  };
};
const looks = ({ eye, at }) =>
  Math.atan2(-(at[2] - eye[2]), at[0] - eye[0]) * degrees;
const elevation = ({ eye, at }) =>
  Math.atan2(at[1] - eye[1], Math.hypot(at[0] - eye[0], at[2] - eye[2])) * degrees;

test("dragging up or down turns the view by the same angle at every street height", () => {
  for (const y of [8, 0, 40, -6]) {
    const heights = Array(nothing.length).fill(y * 100);
    const town = drivenTown({ walk: [], road: [], junction: [], heights }, () => [], []);
    for (const view of ["far", "near", "bonnet"]) {
      for (const portrait of [false, true]) {
        const car = rolling(10);
        const camera = follower(car, 1.45, town);
        camera.view = view;
        const frame = () => {
          car.x += car.vx / 60;
          return camera.follow(1 / 60, [y, 0, 0], portrait, () => []);
        };
        const rest = elevation(frame());
        for (const direction of [-1, 1]) {
          const drag = direction * 0.8;
          camera.look(...gazedAt(0, drag));
          const shot = frame();
          const angle = elevation(shot);
          assert.ok(Math.abs(angle - rest + drag * degrees) < 0.01, `${view} at ${y} m: ${rest} to ${angle}`);
          assert.ok(shot.eye[1] >= y + 0.5);
          camera.look(0, -drag);
          assert.ok(Math.abs(elevation(frame()) - rest) < 0.01);
        }
      }
    }
  }
});

test("the right stick looks up while driving and stops or reverses with the thumb", () => {
  const { camera, after } = watch(rolling(10));
  const push = (x, y) => {
    const [across, down] = gazed(stick(x, y));
    camera.lean(...gazedAt(-across, down));
  };
  push(0, -1);
  const high = elevation(after(0.75));
  assert.ok(high > 35, `${high} degrees above the horizon`);
  push(0, 1);
  assert.ok(elevation(after(1 / 60)) < high);
  push(1, 0);
  const right = after(0.4);
  assert.ok(looks(right) < -30);
  push(0, 0);
  const still = after(0.5);
  assert.ok(Math.abs(looks(still) - looks(right)) < 0.01);
  assert.ok(Math.abs(elevation(still) - elevation(right)) < 0.01);
  push(-1, 0);
  assert.ok(looks(after(0.8)) > 30);
});

test("looking back turns the view round only while held", () => {
  const { camera, after } = watch(rolling(0));
  camera.look(0.5, -0.4);
  const angled = after(0.1);
  camera.behind(true);
  const behind = after(0.1);
  assert.ok(Math.abs(Math.abs(looks(behind) - looks(angled)) - 180) < 0.01);
  camera.behind(false);
  const back = after(0.1);
  assert.ok(Math.abs(looks(back) - looks(angled)) < 0.01);
  assert.ok(Math.abs(elevation(back) - elevation(angled)) < 0.01);
});

test("the whole back of a bus or a truck is in the picture, down to its bumper", () => {
  for (const [long, tall] of [[5.6, 2.83], [3.65, 3.3], [4.45, 3.1]]) {
    const car = rolling(0);
    car.long = long;
    const camera = follower(car, tall, land());
    let shot;
    for (let i = 0; i < 120; i++) shot = camera.follow(1 / 60, [0, 0, 0], false, () => []);
    const { eye, at, lens } = shot;
    const below = (y, x) => Math.atan2(eye[1] - y, x - eye[0]) * degrees;
    const bumper = below(0.5, -long) - below(at[1], at[0]);
    assert.ok(bumper < lens * 0.5, `${bumper.toFixed(1)} of ${lens / 2} for ${tall} m`);
  }
});

test("the lens opens and the camera falls back with speed", () => {
  const car = rolling(0),
    { after } = watch(car);
  const rest = after(1);
  car.vx = 28;
  const fast = after(3);
  assert.ok(fast.lens > rest.lens + 8);
  assert.ok(fast.eye[0] < rest.eye[0] - 0.4);
  const down = (rest.eye[1] - rest.at[1]) / Math.hypot(rest.at[0] - rest.eye[0]);
  assert.ok(down > 0.03 && down < 0.12, "nearly level");
});

test("frames that come unevenly do not shake the car against the camera", () => {
  // Through a bend at a steady pace, with frames of 8 to 33 ms.
  const steps = [8, 25, 17, 33, 8, 17].map((ms) => ms / 1000);
  const car = rolling(14),
    { camera } = watch(car);
  const seen = [];
  for (let i = 0, at = 0; i < 900; i++) {
    const dt = steps[i % steps.length];
    at += dt;
    car.heading = 0.25 * at;
    [car.vx, car.vz] = [14 * Math.cos(car.heading), -14 * Math.sin(car.heading)];
    car.x += car.vx * dt;
    car.z += car.vz * dt;
    const { eye } = camera.follow(dt, [0, 0, 0], false, () => []);
    const facing = Math.atan2(-(car.z - eye[2]), car.x - eye[0]) - car.heading;
    seen.push([Math.hypot(car.x - eye[0], car.z - eye[2]), Math.atan2(Math.sin(facing), Math.cos(facing))]);
  }
  const settled = seen.slice(500);
  for (const [k, most] of [[0, 0.005], [1, 0.002]]) {
    const jumps = settled.slice(1).map((s, i) => Math.abs(s[k] - settled[i][k]));
    assert.ok(Math.max(...jumps) < most, String(Math.max(...jumps)));
  }
});

test("the camera follows the way of a slide, not the nose", () => {
  const car = rolling(12),
    { after } = watch(car);
  after(0.5);
  car.heading = 0.9;
  const shot = after(2);
  assert.ok(looks(shot) < 0.45 * 0.9 * degrees, String(looks(shot)));
});

/** Turns a car by so many degrees at a steady rate. Returns how far behind its nose the camera looks, sixty times a second. */
const bend = (pace, rate, whole, then = 3) => {
  const car = rolling(pace),
    { after } = watch(car);
  after(1);
  const behind = [];
  let turned = 0;
  const go = (dt) => {
    if (turned < whole) {
      turned += rate * dt;
      car.heading = Math.min(turned, whole) / degrees;
      car.vx = Math.cos(car.heading) * pace;
      car.vz = -Math.sin(car.heading) * pace;
    }
  };
  for (let i = 0; i < (whole / rate + then) * 60; i++)
    behind.push(car.heading * degrees - looks(after(1 / 60, go)));
  return behind;
};

test("in a right angle the car turns first, and the camera comes after without passing it", () => {
  const behind = bend(7, 45, 90),
    most = Math.max(...behind);
  assert.ok(most > 18 && most < 28, `${most} degrees behind`);
  // The bend lasts two seconds.
  assert.ok(behind[120 + 90] < 4, `${behind[210]} after a second and a half`);
  assert.ok(Math.min(...behind) > -0.6, `passes by ${-Math.min(...behind)}`);
});

test("a long bend keeps the road in the picture", () => {
  const behind = bend(14, 20, 160, 0);
  assert.ok(Math.max(...behind) < 14, String(Math.max(...behind)));
});

test("quick steering left and right hardly moves the camera", () => {
  const car = rolling(13),
    { after } = watch(car);
  let time = 0,
    most = 0;
  for (let i = 0; i < 300; i++) {
    const shot = after(1 / 60, (dt) => {
      time += dt;
      car.heading = (10 / degrees) * Math.sin(time * 2 * Math.PI);
    });
    most = Math.max(most, Math.abs(looks(shot)));
  }
  assert.ok(most < 4, `${most} of 10 degrees`);
});

test("nothing turns the camera while the car stands", () => {
  const car = rolling(0),
    { camera, after } = watch(car);
  after(1);
  car.heading = 0.5;
  assert.ok(Math.abs(looks(after(5))) < 0.1);
  camera.look(1.5, 0);
  const put = looks(after(0.1));
  assert.ok(Math.abs(looks(after(20)) - put) < 0.1);
});

test("backing up turns the camera round, but not to leave a parking space", () => {
  const car = rolling(-2),
    { after } = watch(car);
  assert.ok(after(4).eye[0] < -4, "slowly");
  car.vx = -5;
  assert.ok(after(0.6).eye[0] < 0, "not at once");
  assert.ok(after(3).eye[0] > 4);
  car.vx = 0;
  assert.ok(after(5).eye[0] > 4, "a stop changes nothing");
  car.vx = 6;
  assert.ok(after(4).eye[0] < -4);
});

/** Degrees a second that a stick turns the camera, once it has gathered speed. */
const swing = (x, y = 0) => {
  const { camera, after } = watch(rolling(0));
  camera.lean(...gazed(stick(x, y)));
  const from = looks(after(1));
  return (((looks(after(0.5)) - from + 540) % 360) - 180) * 2;
};

test("a stick turns the camera slowly when pushed a little, and comfortably when pushed all the way", () => {
  assert.equal(swing(0.1), 0);
  const little = swing(0.3),
    half = swing(0.5),
    full = swing(1);
  assert.ok(little > 3 && little < 12, `${little} at three tenths`);
  assert.ok(half > 24 && half < 38, `${half} half way`);
  assert.ok(full > 110 && full < 130, `${full} all the way`);
});

test("a stick turns the camera all the way round, and it stays there", () => {
  const { camera, after } = watch(rolling(0));
  let round = 0,
    last = looks(after(0.1));
  camera.lean(1, 0);
  for (let i = 0; i < 240; i++) {
    const now = looks(after(1 / 60));
    round += ((now - last + 540) % 360) - 180;
    last = now;
  }
  assert.ok(round > 400, String(round));
  camera.lean(0, 0);
  const put = looks(after(0.3));
  assert.ok(Math.abs(((put - last + 540) % 360) - 180) < 8, "stops soon");
  assert.ok(Math.abs(looks(after(10)) - put) < 0.1);
});

test("where the driver looks stays for a while, then the camera comes back as the car drives on", () => {
  for (const turn of [
    (camera) => camera.look(1.2, 0.3),
    (camera, after) => {
      camera.lean(1, 0);
      after(0.7);
      camera.lean(0, 0);
      after(0.2);
    },
  ]) {
    const { camera, after } = watch(rolling(10));
    after(1);
    turn(camera, after);
    const put = looks(after(1 / 60));
    assert.ok(put > 50, String(put));
    assert.ok(Math.abs(looks(after(1)) - put) < 1, "stays");
    let last = put,
      quickest = 0;
    for (let i = 0; i < 240; i++) {
      const now = looks(after(1 / 60));
      quickest = Math.max(quickest, (last - now) * 60);
      assert.ok(now > -1, "never passes the car");
      last = now;
    }
    assert.ok(quickest < 101, `${quickest} degrees a second`);
    assert.ok(Math.abs(last) < 3, String(last));
  }
});

test("above the bonnet a stick looks aside as gently", () => {
  const { camera, after } = watch(rolling(0));
  camera.view = "bonnet";
  camera.lean(1, 0);
  const from = looks(after(0.5));
  const turned = looks(after(0.5)) - from;
  assert.ok(turned > 50 && turned < 65, String(turned));
});

test("the camera never stands in a wall, a trunk or a van", () => {
  const wall = {
    rings: [
      [
        [-9, -6],
        [-4, -6],
        [-4, 6],
        [-9, 6],
      ],
    ],
  };
  const car = rolling(0);
  const shut = land([wall]);
  shut.approach(0, 0);
  for (let turn = 0; turn < 6.3; turn += 0.3) {
    const { camera, after } = watch(car, shut);
    camera.look(turn, 0);
    const [x, , z] = after(0.3).eye;
    assert.ok(!(x > -9 && x < -4 && Math.abs(z) < 6), `${x}, ${z}`);
  }
  const usual = watch(car).after(1).eye;
  const [x, , z] = watch(car, land([], [[usual[0], 0.1, 0.3]])).after(1).eye;
  assert.ok(Math.hypot(x - usual[0], z - 0.1) > 0.6);
  const van = () => [[usual[0], 0, 0, 2.8, 1, 2.4]];
  assert.ok(watch(car).after(2, () => {}, van).eye[1] > 2.6);
});

test("a crash shakes the picture less than a degree or two, and never for those it makes sick", () => {
  const shaken = (calm) => {
    const { camera, after } = watch(rolling(0));
    const rest = after(1);
    camera.calm = calm;
    camera.shake(20);
    let most = 0;
    for (let i = 0; i < 30; i++) {
      const shot = after(1 / 60);
      const tilt = (s) => Math.atan((s.at[1] - s.eye[1]) / 10);
      most = Math.max(most, Math.abs(shot.lean), Math.abs(tilt(shot) - tilt(rest)));
    }
    assert.ok(Math.abs(after(1.5).lean) < 1e-3, "over soon");
    return most * degrees;
  };
  assert.ok(shaken(false) > 0.2 && shaken(false) < 2);
  assert.ok(shaken(true) < 0.05);
});

test("the gauges tell what the car does", () => {
  const row = Float32Array.from([0, 0, 0, 0, 0, 0, 0, 0]);
  const fleet = {
    halves: [[2.3, 0.9]],
    heights: [1.45],
    row: () => row,
    nearby: () => [0],
  };
  const it = ride(fleet, 0, land(), () => 1);
  for (let i = 0; i < 140; i++) it.advance(1 / 60, { ...still, pedal: 1 });
  assert.ok(it.gauges.turns > 2000 && it.gauges.load > 0.8);
  assert.equal(it.gauges.surface, "grass");
  assert.ok(it.gauges.pace > 4);
  for (let i = 0; i < 20; i++) it.advance(1 / 60, { ...still, handbrake: true });
  assert.ok(it.gauges.handbrake && it.gauges.slip.rear > 2);
  assert.equal(it.feet.length, 4);
  const { rolledRear, rolled } = it.helm;
  it.advance(1 / 60, { ...still, handbrake: true });
  assert.equal(it.helm.rolledRear, rolledRear, "locked");
  assert.ok(it.helm.rolled > rolled);
});

test("sliding tyres smoke and mark the road, rolling ones leave nothing", () => {
  const dials = {
    slip: { front: 0, rear: 0 },
    surface: "road",
    load: 0,
    shaken: 0,
  };
  const count = (gauges, winter = false) => {
    const it = trails(0.24, 0.17, () => 0.5);
    let puffs = [],
      marks = [];
    for (let i = 0; i < 60; i++) {
      const x = i * 0.2;
      const feet = [
        [x + 1.4, 0, 0.7],
        [x + 1.4, 0, -0.7],
        [x - 1.4, 0, 0.7],
        [x - 1.4, 0, -0.7],
      ];
      const made = it.advance(1 / 60, feet, [x - 2.3, 0.3, 0.5], [12, 0], gauges, winter);
      puffs = puffs.concat(made.puffs);
      marks = marks.concat(made.marks);
    }
    return { puffs, marks };
  };
  const calm = count(dials);
  assert.equal(calm.puffs.length + calm.marks.length, 0);
  const slide = count({ ...dials, slip: { front: 0, rear: 9 } });
  assert.ok(slide.puffs.length > 30 && slide.puffs[0].kind === "smoke");
  assert.ok(slide.marks.length > 50);
  const struck = count({ ...dials, slip: { front: 9, rear: 9 }, shaken: 1 });
  assert.equal(struck.puffs.length, 0, "a car that was just hit is not hidden in its own smoke");
  assert.ok(struck.marks.length > 50);
  for (const m of slide.marks.slice(4))
    assert.ok(Math.abs(m.edges[0][2] - m.edges[1][2]) > 0.15, "as wide as a tyre");
  assert.ok(count(dials, true).puffs.every((p) => p.kind === "snow"));
});

test("under full power on a rolling street the wheels stay on the road, and the shadow lies on it", () => {
  // A street that rises and falls by 5 %, as steep as those of the district.
  const heights = Array.from({ length: 513 * 449 }, (_, n) => 160 * Math.sin(((n % 513) * 8) / 32));
  const town = drivenTown({ walk: [], road: [], junction: [], heights }, () => [], []);
  for (const fps of [60, 30, 14]) {
    const row = Float32Array.from([0, town.level(0, 0), 0, 0, 0, 0, 0, 0]);
    const at = ride({ nearby: () => [0], row: () => row, halves: [[2.3, 0.9]] }, 0, town, () => 1);
    for (let t = 0; t < 7; t += 1 / fps) {
      at.advance(1 / fps, { ...still, pedal: 1 });
      if (t < 1) continue;
      const [x, , z] = row,
        { hop } = at.helm;
      [1.38, 1.38, -1.38, -1.38].forEach((u, i) => {
        const v = i % 2 ? -0.72 : 0.72;
        const under = town.level(x + u, z + v) - (row[1] + row[6] * u + row[7] * v + hop[i]);
        assert.ok(under < 0.035, `wheel ${i} ${under} under the road at ${t} s, ${fps} a second`);
      });
      const [, y, , , , , ahead] = at.footing;
      for (const u of [-1.38, 0, 1.38])
        assert.ok(Math.abs(town.level(x + u, z) - y - ahead * u) < 0.03, "the shadow lies on the road");
    }
  }
});

test("the tail never drops so far that the car seems to sink into the road", () => {
  const it = suspension(0, 0, 0);
  let lowest = 0;
  for (let i = 0; i < 240; i++) {
    it.advance(1 / 60, flatFour, [16, 0], 1.4, 0.7);
    lowest = Math.min(lowest, it.lie[0] - 2.2 * it.lie[1]);
  }
  assert.ok(lowest > -0.09 && lowest < -0.05, String(lowest));
});
