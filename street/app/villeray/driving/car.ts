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
};
export type Driven = Body & {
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

const gravity = 9.81,
  tyres = 10.5,
  brakes = 11,
  // How high the weight sits.
  middle = 0.55;
export const idling = 850,
  redline = 6300;
/** The speed at which each gear reaches the red line. */
const tops = [13, 21, 29.5, 38.5, 48],
  reverse = 9,
  power = 98;

/**
 * How much of its grip a tyre gives at an angle to its way: all of it at about eight degrees, and
 * a fifth less once it slides.
 */
export const bite = (angle: number) => Math.sin(1.42 * Math.atan(14 * angle));
/** How strongly the engine turns at a share of its red line. */
const torque = (share: number) =>
  share > 1.02 ? 0 : 1 - 1.2 * (share - 0.62) ** 2;

export function body(
  x: number,
  z: number,
  heading: number,
  long: number,
  wide: number,
  tall = 1.5,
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
    // A small car weighs little more than a tonne, a van three.
    mass: long * wide * tall * 0.5,
  };
}
export const driven = (b: Body): Driven =>
  Object.assign(b, {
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

/** Turns the front wheels: less at speed, and with the slide when the tail steps out. */
function steerTo(b: Driven, to: Controls, ahead: number, left: number, dt: number) {
  const pace = Math.abs(ahead),
    base = b.long * 1.2;
  const back = !to.wheel || to.wheel * b.hand < 0;
  b.hand = towards(b.hand, to.wheel, dt * (to.direct ? 9 : back ? 6 : 3.4));
  // The tyres are at their best a little beyond the angle of the bend itself.
  const lock = Math.min(0.62, Math.atan((base * tyres) / pace ** 2) + 0.1);
  const eased = b.hand * Math.abs(b.hand) ** (to.direct ? 0 : 0.35);
  const drift = ahead > 3 ? clamp(Math.atan2(left, ahead), -0.75, 0.75) : 0;
  // Into a slide the wheels go less far, so that it can be held.
  const into = drift * b.hand < 0 ? 1 - Math.min(0.5, Math.abs(drift)) : 1;
  const way = eased * lock * into + drift * 0.9;
  b.steer = towards(b.steer, clamp(way, -0.72, 0.72), dt * 5.5);
}

/** The engine and its gears for a moment. Returns how hard they push. */
function pullOf(b: Driven, gas: number, ahead: number, backing: boolean, dt: number) {
  if (backing || ahead < -0.5) b.gear = -1;
  else if (b.gear < 0) b.gear = 1;
  const span = () => (b.gear < 0 ? reverse : tops[b.gear - 1]);
  const pace = Math.abs(ahead) + b.wheelspin;
  const share = () => pace / span();
  b.shifting = Math.max(0, b.shifting - dt);
  b.settled += dt;
  if (b.gear > 0 && !b.shifting && b.settled > 0.55) {
    // A light foot changes up early, a braking one never. Flooring it calls
    // for a lower gear.
    const up =
        !b.braking && b.gear < tops.length && share() > 0.46 + 0.49 * gas,
      down = b.gear > 1 && pace / tops[b.gear - 2] < 0.36 + 0.42 * gas;
    if (up || down) {
      b.gear += up ? 1 : -1;
      b.shifting = up ? 0.2 : 0.13;
      b.settled = 0;
    }
  }
  // The clutch slips while the car sets off.
  const pulling = gas > 0 && !b.shifting;
  const turns = Math.max(
    idling + (pulling ? gas * 1700 : 0),
    Math.min(1.02, share()) * redline,
  );
  b.turns += (turns - b.turns) * (1 - Math.exp(-dt * 16));
  b.load = towards(b.load, pulling ? gas : 0, dt * 9);
  if (!pulling) return 0;
  const force = (gas * torque(Math.max(0.3, share())) * power) / span();
  return b.gear < 0 ? -Math.min(3.8, force) * Number(share() < 1) : force;
}

/** One short step of a car with someone at the wheel. */
export function drive(b: Driven, to: Controls, on: Footing, dt: number) {
  let [ahead, left] = speeds(b);
  steerTo(b, to, ahead, left, dt);
  const backing = to.pedal < 0 && ahead < 0.6;
  const against = to.pedal > 0 && ahead < -0.3;
  b.braking = (to.pedal < 0 && !backing) || against;
  const gas = b.braking ? 0 : Math.abs(to.pedal);
  const drivePush = pullOf(b, gas, ahead, backing, dt);
  const brake = b.braking ? brakes * Math.abs(to.pedal) * -Math.sign(ahead) : 0;

  const base = b.long * 1.2,
    nose = base * 0.46,
    tail = base - nose;
  // The weight moves back when the car sets off and forward under the brakes.
  const shift = clamp((middle * b.pull[0]) / base, -2.6, 2.6);
  const frontLoad = (gravity * tail) / base - shift,
    rearLoad = (gravity * nose) / base + shift;
  const mu = (tyres / gravity) * on.grip;
  const c = Math.cos(b.steer),
    s = Math.sin(b.steer);
  const fast = Math.hypot(ahead, left, tail * b.spin);

  // Each axle gives what its tyres can, shared between pushing and holding the bend.
  const axle = (hold: number, push: number, angle: number) => {
    const given = clamp(push, -0.93 * hold, 0.93 * hold);
    const rest = Math.sqrt(1 - (given / hold) ** 2);
    return [given, -bite(angle) * hold * rest];
  };
  const across = left + nose * b.spin;
  const frontAngle = Math.atan2(
      across * c - ahead * s,
      Math.abs(ahead * c + across * s),
    ),
    aside = left - tail * b.spin,
    rearAngle = Math.atan2(aside, Math.abs(ahead));
  // With the wheel held into a slide and the throttle open, the rear tyres spin on and hold less.
  const kept = gas > 0.6 && Math.abs(rearAngle) > 0.12 && rearAngle * b.hand < 0;
  const frontHold = mu * frontLoad,
    rearHold = mu * rearLoad * (kept ? 0.8 : 1);
  // The rear wheels brake less, which keeps the tail in line.
  const rearBrake = (0.7 * rearLoad) / gravity;
  const rearPush = drivePush * 0.68 + brake * rearBrake;
  const [fx, fy] = axle(
    frontHold,
    drivePush * 0.32 + brake * (1 - rearBrake),
    frontAngle,
  );
  let [rx, ry] = axle(rearHold, rearPush, rearAngle);
  const locked = to.handbrake && fast > 0.3;
  if (locked) {
    // Locked wheels drag against the way they slide, whichever that is.
    const over = Math.hypot(ahead, aside) || 1;
    rx = (-0.7 * rearHold * ahead) / over;
    ry = (-0.7 * rearHold * aside) / over;
  }
  const spare = Math.abs(drivePush * 0.68) - 0.9 * rearHold;
  b.wheelspin = clamp(
    b.wheelspin + (spare > 0 && !locked ? spare * 5 : -14) * dt,
    0,
    7,
  );

  // Hardly rolling, the wheels simply go where they point.
  // After a blow they are dragged along until they hold again.
  b.dazed = Math.max(0, b.dazed - dt * 1.3);
  const slow = (1 - clamp((fast - 1.2) / 2.8, 0, 1)) * (1 - b.dazed);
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
  if (!to.handbrake && ahead > 2) {
    const loose =
      clamp((Math.abs(rearAngle) - (kept ? 0.55 : 0.1)) * 5, 0, 1) * (1 - b.dazed);
    const bend = b.pull[1] / Math.max(4, ahead);
    b.spin +=
      (bend + clamp(rearAngle * 1.6, -1, 1) - b.spin) *
      loose *
      (1 - Math.exp(-dt * 6));
  }
  const settle = slow * (1 - Math.exp(-dt * 24));
  b.spin += ((ahead * Math.tan(b.steer)) / base - b.spin) * settle;
  left += (b.spin * tail - left) * settle;

  const pace = Math.abs(ahead);
  const free = !to.pedal && !to.handbrake;
  const resist =
    (0.25 + (free ? 0.75 : 0) + on.drag) * Math.min(1, pace * 2) +
    0.0014 * pace * pace +
    (to.handbrake && !locked ? 6 : 0);
  if (pace > 0.4 || to.pedal) ahead -= gravity * on.slope * dt;
  ahead = towards(ahead, 0, resist * dt);

  const over = (angle: number) => Math.max(0, Math.abs(angle) - 0.09) * fast * (1 - slow);
  b.scrub = [over(frontAngle), locked ? fast : over(rearAngle) + b.wheelspin];
  b.slide = Math.max(...b.scrub);
  setSpeeds(b, ahead, left);
  b.rolled += ahead * dt;
  if (!locked) b.rolledRear += (ahead + b.wheelspin * (backing ? -1 : 1)) * dt;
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
