import { builds, type Build } from "./builds.ts";

/** How a car moves over flat ground: metres, seconds, and tonnes. Its nose points to (cos heading, -sin heading). */
export type Body = {
  x: number;
  z: number;
  heading: number;
  /** Speed over the ground. */
  vx: number;
  vz: number;
  /** Turn to the left, in radians per second. */
  spin: number;
  /** Half of its length and of its width. */
  long: number;
  wide: number;
  mass: number;
  /** How far its front, back, right and left are pushed in by earlier crashes. */
  crush?: Float32Array;
};
export type Controls = {
  /** 1 full throttle, -1 full brake and then reverse. */
  pedal: number;
  /** 1 all the way to the left. */
  wheel: number;
  handbrake: boolean;
  /** A stick or a thumb is followed at once, where a key turns the wheel little by little. */
  direct?: boolean;
  /** What gives the gas: a trigger is followed at once, a key opens it quickly, a button under a thumb gently. */
  press?: "trigger" | "key" | "thumb";
};
/** What damage leaves of a car, as shares of what it had. */
export type Limp = {
  running: boolean;
  power: number;
  brakes: number;
  hold: [front: number, rear: number];
  /** What holds it back, in metres per second squared. */
  drag: number;
  /** The gear that it cannot leave, or 0. */
  stuck: number;
  /** How much of the push goes to the front wheels. */
  front: number;
};
export type Driven = Body & {
  /** Only for a car that something is wrong with. */
  limp?: Limp;
  build: Build;
  /** From axle to axle. */
  base: number;
  /** How far the throttle is open. */
  foot: number;
  /** Where the driver holds the steering wheel, from -1 to the right to 1 to the left. */
  hand: number;
  /** Where the front wheels point. */
  steer: number;
  /** Metres that the front and the rear wheels have rolled. */
  rolled: number;
  rolledRear: number;
  /** How fast the tyres slide sideways. */
  slide: number;
  /** How fast the tyres of each axle scrub over the ground, in metres per second. */
  scrub: [front: number, rear: number];
  braking: boolean;
  /** -1 backs up, 1 to 5 go ahead. */
  gear: number;
  /** Turns of the engine per minute. */
  turns: number;
  /** Seconds left of a change of gear, and since the last one. */
  shifting: number;
  settled: number;
  /** How hard the engine pulls, from 0 to 1. */
  load: number;
  /** How much faster the driven wheels turn than the ground goes by, in metres per second. */
  whirl: [front: number, rear: number];
  /** The faster of the two. */
  wheelspin: number;
  /** What the tyres do to the car: metres per second squared ahead and to the left. */
  pull: [ahead: number, left: number];
  /** How much a blow has torn the tyres from their way, from 1 right after a hard one down to 0. */
  dazed: number;
};
/** What is under the wheels. */
export type Footing = { grip: number; drag: number; slope: number };

const clamp = (v: number, low: number, high: number) =>
  Math.max(low, Math.min(high, v));
const towards = (v: number, to: number, most: number) =>
  v + clamp(to - v, -most, most);

const gravity = 9.81;
export const idling = 850,
  redline = 6300;

/** The speed at which each gear reaches the red line, in metres per second. The higher ones lie closer together. */
export function gearing({ first, top, gears }: Build) {
  const steps = gears - 1;
  return Array.from({ length: gears }, (_, i) =>
    steps ? (first / 3.6) * (top / first) ** ((i / steps) ** 0.85) : top / 3.6,
  );
}
const geared = new Map<Build, { tops: number[]; air: number }>();
/** Its gears, and how much the air holds it back, so that it ends at its top speed. */
function drivetrain(build: Build) {
  let known = geared.get(build);
  if (!known) {
    const fastest = build.top / 3.6;
    const spare = (build.power / build.mass / fastest) * 0.96 - 0.25;
    known = { tops: gearing(build), air: Math.max(0.0004, spare / fastest ** 2) };
    geared.set(build, known);
  }
  return known;
}

/**
 * How much of its grip a tyre gives at an angle to its way: all of it at about eight degrees, and
 * a fifth less once it slides.
 */
export const bite = (angle: number) => Math.sin(1.42 * Math.atan(14 * angle));
/** How strongly the engine turns at a share of its red line. */
const torque = (share: number) =>
  share > 1.02 ? 0 : 1 - 1.2 * (share - 0.62) ** 2;
/** Below this speed an electric motor pulls evenly, in metres per second. */
const even = 15;

export function body(
  x: number,
  z: number,
  heading: number,
  long: number,
  wide: number,
  tall = 1.5,
  mass = long * wide * tall * 0.5,
): Body {
  return {
    x,
    z,
    heading,
    vx: 0,
    vz: 0,
    spin: 0,
    long,
    wide,
    mass,
  };
}
export const driven = (b: Body, build: Build = builds.sedan, base = b.long * 1.2): Driven =>
  Object.assign(b, {
    build,
    base,
    foot: 0,
    hand: 0,
    steer: 0,
    rolled: 0,
    rolledRear: 0,
    slide: 0,
    scrub: [0, 0] as [number, number],
    braking: false,
    gear: 1,
    turns: idling,
    shifting: 0,
    settled: 1,
    load: 0,
    whirl: [0, 0] as [number, number],
    wheelspin: 0,
    pull: [0, 0] as [number, number],
    dazed: 0,
  });

/** Speed along the car, and sideways to its left. */
export function speeds({ heading, vx, vz }: Body): [number, number] {
  const c = Math.cos(heading),
    s = Math.sin(heading);
  return [vx * c - vz * s, -vx * s - vz * c];
}
function setSpeeds(b: Body, ahead: number, left: number) {
  const c = Math.cos(b.heading),
    s = Math.sin(b.heading);
  b.vx = ahead * c - left * s;
  b.vz = -ahead * s - left * c;
}

const reverseBelow = 0.6, forwardAt = -0.3;

/** Overlapping both pedals slows the car without changing direction. */
export function pedals(gas: number, brake: number, ahead: number) {
  if (!gas || !brake) return gas - brake;
  if (ahead >= reverseBelow) return -brake;
  if (ahead < forwardAt) return gas;
  return 0;
}

/** Steering assistance tapers off between 50 and 80 km/h. */
const citySpeed = (pace: number) => clamp((22 - pace) / 8, 0, 1);

/** Turns the front wheels: less at speed, and with the slide when the tail steps out. */
function steerTo(b: Driven, to: Controls, ahead: number, left: number, dt: number, city: number) {
  const pace = Math.abs(ahead),
    { quick, grip } = b.build;
  const back = !to.wheel || to.wheel * b.hand < 0;
  const rate = to.direct ? 9 : back ? 6 : 3.4 + 0.7 * city;
  b.hand = towards(b.hand, to.wheel, dt * quick * rate);
  // The tyres are at their best a little beyond the angle of the bend itself.
  const lock = Math.min(0.68, Math.atan((b.base * grip * gravity * (1 + 0.12 * city)) / pace ** 2) + 0.1);
  const eased = b.hand * Math.abs(b.hand) ** (to.direct ? 0 : 0.35);
  const drift = ahead > 3 ? clamp(Math.atan2(left, ahead), -0.75, 0.75) : 0;
  // Into a slide the wheels go less far, so that it can be held.
  const into = drift * b.hand < 0 ? 1 - Math.min(0.5, Math.abs(drift)) : 1;
  // Backwards at speed the car turns round its rear wheels, and a small angle does much.
  const way = eased * lock * into * (ahead < -4 ? 0.8 : 1) + drift * 0.9;
  b.steer = towards(b.steer, clamp(way, -0.72, 0.72), dt * 5.5);
}

/** How the foot on the gas follows what presses it. */
function throttle(b: Driven, gas: number, press: Controls["press"], dt: number) {
  if (press === "thumb" || press === "key") {
    // Half the way at once, the rest slower: a thumb has no way to ask for less than everything.
    const rate = b.foot < 0.55 ? 6 : press === "key" ? 3 : 0.75;
    b.foot = gas < b.foot ? gas : towards(b.foot, gas, rate * dt);
  } else b.foot = gas;
  return b.foot;
}

/** The engine and its gears for a moment. Returns how hard they push. */
function pullOf(b: Driven, gas: number, ahead: number, backing: boolean, dt: number) {
  const { power, back, shift, gears } = b.build,
    { tops } = drivetrain(b.build);
  const { limp } = b;
  if (backing || ahead < -0.5) b.gear = -1;
  else if (limp?.stuck) b.gear = limp.stuck;
  else if (b.gear < 0) b.gear = 1;
  const span = () => (b.gear < 0 ? back / 3.6 : tops[b.gear - 1]);
  const pace = Math.abs(ahead) + b.wheelspin;
  const share = () => pace / span();
  b.shifting = Math.max(0, b.shifting - dt);
  b.settled += dt;
  if (b.gear > 0 && !limp?.stuck && !b.shifting && b.settled > 0.55) {
    // A light foot changes up early, a braking one never. Flooring it calls
    // for a lower gear. Wheels that spin are no reason to change.
    const up =
        !b.braking && b.gear < gears && share() > 0.46 + 0.49 * gas && b.wheelspin < 3,
      down = b.gear > 1 && pace / tops[b.gear - 2] < 0.36 + 0.42 * gas;
    if (up || down) {
      b.gear += up ? 1 : -1;
      b.shifting = up ? shift : shift * 0.65;
      b.settled = 0;
    }
  }
  const electric = gears === 1;
  if (limp && !limp.running) {
    b.turns = towards(b.turns, 0, dt * 2600);
    b.load = towards(b.load, 0, dt * 9);
    return 0;
  }
  // The clutch slips while the car sets off.
  const pulling = gas > 0 && !b.shifting;
  const turns = Math.max(
    idling + (pulling && !electric ? gas * 1700 : 0),
    Math.min(1.02, share()) * redline,
  );
  b.turns += (turns - b.turns) * (1 - Math.exp(-dt * 16));
  b.load = towards(b.load, pulling ? gas : 0, dt * 9);
  if (!pulling) return 0;
  // A strong engine answers the first half of the pedal gently.
  const strength = ((gas ** (power / b.mass > 120 ? 1.6 : 1) * power) / b.mass) * (limp?.power ?? 1);
  if (electric)
    return share() > 1 ? 0 : (strength / Math.max(even, pace)) * (b.gear < 0 ? -0.7 : 1);
  const force = (strength * 1.2 * torque(Math.max(0.3, share()))) / span();
  return b.gear < 0 ? -force : force;
}

/** One short step of a car with someone at the wheel. */
export function drive(b: Driven, to: Controls, on: Footing, dt: number) {
  const { build, base, limp } = b;
  let [ahead, left] = speeds(b);
  const city = citySpeed(Math.abs(ahead));
  steerTo(b, to, ahead, left, dt, city);
  const backing = to.pedal < 0 && ahead < reverseBelow;
  const against = to.pedal > 0 && ahead < forwardAt;
  b.braking = (to.pedal < 0 && !backing) || against;
  const gas = throttle(b, b.braking ? 0 : Math.abs(to.pedal), to.press, dt);
  const drivePush = pullOf(b, gas, ahead, backing, dt);
  // Extra tyre grip lets the brakes slow the car while leaving room to steer.
  const traction = b.braking ? 1.18 : 1 + 0.14 * city * Math.abs(b.hand);
  const brake = b.braking ? traction * build.brakes * (limp?.brakes ?? 1) * on.grip * Math.abs(to.pedal) * -Math.sign(ahead) : 0;

  const nose = base * build.nose,
    tail = base - nose;
  // The weight moves back when the car sets off and forward under the brakes.
  const least = Math.min(nose, tail) / base;
  const shift = clamp((build.high * b.pull[0]) / base, -0.6 * gravity * least, 0.6 * gravity * least);
  const frontLoad = (gravity * tail) / base - shift,
    rearLoad = (gravity * nose) / base + shift;
  const mu = traction * build.grip * on.grip;
  const c = Math.cos(b.steer),
    s = Math.sin(b.steer);
  const fast = Math.hypot(ahead, left, tail * b.spin);

  const rolling = backing ? -1 : 1;
  // Each axle gives what its tyres can, shared between pushing and holding the bend.
  const axle = (hold: number, push: number, angle: number, aside: number, whirl: number, most = 0.93) => {
    const given = clamp(push, -most * hold, most * hold);
    const rest = Math.sqrt(1 - (given / hold) ** 2);
    const spinning = Math.min(1, whirl / 3);
    if (!spinning) return [given, -bite(angle) * hold * rest];
    // Wheels that spin rub against the way they slide, and little of that holds the car in line.
    const over = Math.hypot(whirl, aside);
    const rub = 0.88 * hold;
    return [
      given + (rolling * rub * (whirl / over) - given) * spinning,
      -(bite(angle) * hold * rest * (1 - spinning) + rub * (aside / over) * spinning),
    ];
  };
  const across = left + nose * b.spin;
  const drag = across * c - ahead * s;
  const frontAngle = Math.atan2(drag, Math.abs(ahead * c + across * s)),
    aside = left - tail * b.spin,
    rearAngle = Math.atan2(aside, Math.abs(ahead));
  const thumb = to.press === "thumb";
  // With the wheel held into a slide and the throttle open, the rear tyres spin on and hold less.
  const loose = Math.min(1, b.whirl[1] / 3);
  const kept = gas > 0.6 && Math.abs(rearAngle) > 0.12 && rearAngle * b.hand < 0;
  const frontHold = mu * frontLoad * (limp?.hold[0] ?? 1),
    rearHold = mu * rearLoad * (kept ? 0.8 : 1) * (limp?.hold[1] ?? 1);
  // The rear wheels brake less, which keeps the tail in line.
  const rearBrake = (0.7 * rearLoad) / gravity;
  // Backwards the weight leaves the rear wheels. All four help then, so that any car backs up willingly.
  const front = limp?.front ?? build.front;
  const share = backing ? clamp(front, 0.5, 0.62) : front;
  const frontPush = drivePush * share,
    rearPush = drivePush * (1 - share);
  // Someone who turns and pushes with the same wheels keeps a little for the bend.
  const [fx, fy] = axle(
    frontHold,
    frontPush + brake * (1 - rearBrake),
    frontAngle,
    drag,
    b.whirl[0],
    0.93 - 0.15 * Math.min(1, Math.abs(b.steer) * 6),
  );
  let [rx, ry] = axle(rearHold, rearPush + brake * rearBrake, rearAngle, aside, b.whirl[1]);
  const locked = to.handbrake && fast > 0.3;
  if (locked) {
    // Locked wheels drag against the way they slide, whichever that is.
    const over = Math.hypot(ahead, aside) || 1;
    rx = (-0.85 * rearHold * ahead) / over;
    ry = (-0.85 * rearHold * aside) / over;
  }
  // A thumb on a button cannot ease off, so there the wheels never spin far.
  const wildest = thumb ? 3.2 : 9;
  const spin = (axle: 0 | 1, push: number, hold: number, still: boolean, bend = 0) => {
    const spare = Math.hypot(push, bend) - 0.93 * hold;
    const most = Math.min(wildest, 1.5 + spare * 1.1);
    b.whirl[axle] =
      spare > 0 && !still
        ? towards(b.whirl[axle], Math.max(0, most), dt * (4 + spare * 4))
        : Math.max(0, b.whirl[axle] - 14 * dt);
  };
  spin(0, frontPush, frontHold, false);
  // In a bend part of the grip is spoken for, so a wide open throttle breaks the rear wheels loose sooner.
  spin(1, rearPush, rearHold, locked, gas > 0.6 ? 0.8 * bite(rearAngle) * rearHold : 0);
  b.wheelspin = Math.max(...b.whirl);

  // Hardly rolling, the wheels simply go where they point.
  // After a blow they are dragged along until they hold again.
  b.dazed = Math.max(0, b.dazed - dt * 1.3);
  const slow = (1 - clamp((fast - 1.2) / 2.8, 0, 1)) * (1 - b.dazed) * (1 - 0.8 * loose);
  const pushed = fx * c - fy * s + rx,
    turned = fy * c + fx * s;
  b.pull = [pushed, (turned + ry) * (1 - slow) + slow * b.spin * ahead];
  ahead += pushed * dt;
  left += (turned + ry) * (1 - slow) * dt;
  b.spin +=
    ((nose * turned - tail * ry) / ((b.long ** 2 + b.wide ** 2) / 3)) *
    (1 - slow) *
    dt;
  // Without the handbrake or a heavy foot, the car catches a tail that steps out.
  if (!to.handbrake && Math.abs(ahead) > 2) {
    const free = (kept ? 0.55 : 0.1 + 0.32 * loose) * (thumb ? 0.75 : 1);
    const caught = clamp((Math.abs(rearAngle) - free) * 5, 0, 1) * (1 - b.dazed);
    const bend = b.pull[1] / (Math.max(4, Math.abs(ahead)) * Math.sign(ahead));
    b.spin +=
      (bend + Math.sign(ahead) * clamp(rearAngle * 1.6, -1, 1) - b.spin) *
      caught *
      (1 - Math.exp(-dt * 6));
  }
  const settle = slow * (1 - Math.exp(-dt * 24));
  b.spin += ((ahead * Math.tan(b.steer)) / base - b.spin) * settle;
  left += (b.spin * tail - left) * settle;

  const pace = Math.abs(ahead);
  const free = (!to.pedal || limp?.running === false) && !to.handbrake;
  const resist =
    (0.25 + (free ? 0.75 : 0) + on.drag + (limp?.drag ?? 0)) * Math.min(1, pace * 2) +
    drivetrain(build).air * pace * pace +
    (to.handbrake && !locked ? 6 : 0);
  if (pace > 0.4 || to.pedal) ahead -= gravity * on.slope * dt;
  ahead = towards(ahead, 0, resist * dt);

  const over = (angle: number) => Math.max(0, Math.abs(angle) - 0.09) * fast * (1 - slow);
  b.scrub = [
    over(frontAngle) + b.whirl[0],
    locked ? fast : over(rearAngle) + b.whirl[1],
  ];
  b.slide = Math.max(...b.scrub);
  setSpeeds(b, ahead, left);
  b.rolled += (ahead + b.whirl[0] * rolling) * dt;
  if (!locked) b.rolledRear += (ahead + b.whirl[1] * rolling) * dt;
  advance(b, dt);
}

/**
 * One short step of a car that nobody steers, with its wheels locked: it slides further ahead than
 * to its side, and stops turning by itself. `grip` is 1 on a dry road.
 */
export function coast(b: Body, dt: number, grip = 1) {
  const c = Math.cos(b.heading),
    s = Math.sin(b.heading);
  let ahead = b.vx * c - b.vz * s,
    left = -b.vx * s - b.vz * c;
  const arm = b.long * 0.6,
    round = (b.long ** 2 + b.wide ** 2) / 3,
    most = grip * dt * 0.5;
  for (let axle = -1; axle < 2; axle += 2) {
    // What would stop this pair of wheels, as far as its tyres can.
    const along = -ahead * 0.5,
      aside = -(left + axle * arm * b.spin) / (1 + (arm * arm) / round),
      asked = Math.hypot(along / 4, aside / 7.4);
    const given = asked > most ? most / asked : 1;
    ahead += along * given;
    left += aside * given;
    b.spin += (axle * arm * aside * given) / round;
  }
  b.vx = ahead * c - left * s;
  b.vz = -ahead * s - left * c;
  advance(b, dt);
  return Math.hypot(b.vx, b.vz) > 0.05 || Math.abs(b.spin) > 0.02;
}
function advance(b: Body, dt: number) {
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  b.heading += b.spin * dt;
}

/** The round parts that stand for a car when something is hit. */
export function rounds(b: Body): [x: number, z: number][] {
  const reach = b.long - b.wide;
  const c = Math.cos(b.heading) * reach,
    s = -Math.sin(b.heading) * reach;
  return [-1, -0.33, 0.33, 1].map((t) => [b.x + c * t, b.z + s * t]);
}

/** How hard a body is to turn. */
export const turning = (b: Body) => (b.mass * (b.long ** 2 + b.wide ** 2)) / 3;
/** Something gives way at a point and takes some speed from a body, which turns towards that side. */
export function snag(b: Body, [x, z]: [number, number], lost: number) {
  const pace = Math.hypot(b.vx, b.vz);
  if (!pace) return;
  const [ux, uz] = [-b.vx / pace, -b.vz / pace];
  const arm = (z - b.z) * ux - (x - b.x) * uz;
  b.vx += ux * lost;
  b.vz += uz * lost;
  b.spin += (0.5 * b.mass * lost * arm) / turning(b);
}
