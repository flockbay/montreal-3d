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
};
export type Controls = {
  /** 1 full throttle, -1 full brake and then reverse. */
  pedal: number;
  /** 1 all the way to the left. */
  wheel: number;
  handbrake: boolean;
};
export type Driven = Body & {
  /** Where the front wheels point. */
  steer: number;
  /** Metres that the wheels have rolled. */
  rolled: number;
  /** How fast the tyres slide sideways. */
  slide: number;
  braking: boolean;
};
/** What is under the wheels. */
export type Footing = { grip: number; drag: number; slope: number };

const clamp = (v: number, low: number, high: number) =>
  Math.max(low, Math.min(high, v));
const towards = (v: number, to: number, most: number) =>
  v + clamp(to - v, -most, most);

const top = 38,
  reverse = 9,
  engine = 6.2,
  brakes = 11,
  tyres = 10.5;

export function body(
  x: number,
  z: number,
  heading: number,
  long: number,
  wide: number,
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
    // A small car weighs a tonne, a van more than two.
    mass: long * wide * 0.75,
  };
}
export const driven = (b: Body): Driven =>
  Object.assign(b, { steer: 0, rolled: 0, slide: 0, braking: false });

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

/** One short step of a car with someone at the wheel. */
export function drive(b: Driven, to: Controls, on: Footing, dt: number) {
  let [ahead, left] = speeds(b);
  const pace = Math.abs(ahead);
  // At speed a small turn of the wheel is plenty.
  const lock = 0.62 / (1 + (pace / 11) ** 1.6);
  b.steer = towards(b.steer, to.wheel * lock, dt * (to.wheel ? 2.2 : 3.2));
  const backing = to.pedal < 0 && ahead < 0.6;
  b.braking = to.pedal < 0 && !backing;
  let push = 0;
  if (to.pedal > 0)
    push =
      ahead < -0.3
        ? brakes
        : engine * to.pedal * Math.max(0, 1 - (ahead / top) ** 2);
  else if (backing) push = 3.6 * to.pedal * Math.max(0, 1 + ahead / reverse);
  else if (to.pedal < 0) push = brakes * to.pedal;
  push = clamp(push, -tyres * on.grip, tyres * on.grip);
  const free = !to.pedal && !to.handbrake;
  const resist =
    (0.25 + (free ? 1.1 : 0) + on.drag) * Math.min(1, pace * 2) +
    0.0006 * pace * pace +
    (to.handbrake ? 6 * on.grip : 0);
  ahead += push * dt;
  if (pace > 0.4 || to.pedal) ahead -= 9.81 * on.slope * dt;
  ahead = towards(ahead, 0, resist * dt);

  // The front wheels ask for a turn, and the tyres give what they can.
  const base = b.long * 1.2;
  const hold = tyres * on.grip * (to.handbrake ? 0.38 : 1);
  const wanted = (ahead * Math.tan(b.steer)) / base;
  const most = (hold * (to.handbrake ? 2.6 : 1)) / Math.max(2, pace);
  b.spin = towards(
    b.spin,
    clamp(wanted, -most, most) * (to.handbrake && pace > 3 ? 1.5 : 1),
    dt * (to.handbrake ? 5 : 11),
  );
  left = towards(left, 0, hold * dt);
  b.slide = Math.abs(left) + (to.handbrake ? Math.min(pace, 4) : 0);
  setSpeeds(b, ahead, left);
  b.rolled += to.handbrake ? 0 : ahead * dt;
  advance(b, dt);
}

/** One short step of a car that was pushed, with its wheels locked. */
export function coast(b: Body, dt: number) {
  const pace = Math.hypot(b.vx, b.vz);
  const kept = pace ? Math.max(0, pace - 3.8 * dt) / pace : 0;
  b.vx *= kept;
  b.vz *= kept;
  b.spin = towards(b.spin, 0, 4.5 * dt);
  advance(b, dt);
  return pace > 0.05 || Math.abs(b.spin) > 0.02;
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

const turning = (b: Body) => (b.mass * (b.long ** 2 + b.wide ** 2)) / 3;
/**
 * Two bodies touch at a point, or a body and something fixed. (nx, nz) points towards `a`, and
 * they overlap by `depth`. Returns how hard they met, in metres per second.
 */
export function collide(
  a: Body,
  b: Body | undefined,
  [x, z]: [number, number],
  [nx, nz]: [number, number],
  depth: number,
) {
  const share = b ? b.mass / (a.mass + b.mass) : 1;
  a.x += nx * depth * share;
  a.z += nz * depth * share;
  if (b) {
    b.x -= nx * depth * (1 - share);
    b.z -= nz * depth * (1 - share);
  }
  // A turn to the left takes a point ahead of the middle towards -z.
  const at = (o: Body): [number, number] => [
    o.vx + o.spin * (z - o.z),
    o.vz - o.spin * (x - o.x),
  ];
  const [ax, az] = at(a),
    [bx, bz] = b ? at(b) : [0, 0];
  const rx = ax - bx,
    rz = az - bz;
  const into = rx * nx + rz * nz;
  if (into >= 0) return 0;
  const along = (o: Body, ux: number, uz: number) => {
    const arm = (z - o.z) * ux - (x - o.x) * uz;
    return { arm, give: 1 / o.mass + arm ** 2 / turning(o) };
  };
  const push = (ux: number, uz: number, size: number) => {
    for (const [o, sign] of [
      [a, 1],
      [b, -1],
    ] as [Body | undefined, number][]) {
      if (!o) continue;
      const { arm } = along(o, ux, uz);
      o.vx += (sign * size * ux) / o.mass;
      o.vz += (sign * size * uz) / o.mass;
      o.spin += (sign * size * arm) / turning(o);
    }
  };
  const give = (ux: number, uz: number) =>
    along(a, ux, uz).give + (b ? along(b, ux, uz).give : 0);
  // Slow touches do not bounce.
  const bounce = -into > 1.5 ? 0.22 : 0;
  const size = (-(1 + bounce) * into) / give(nx, nz);
  push(nx, nz, size);
  const tx = -nz,
    tz = nx;
  const across = rx * tx + rz * tz;
  const rub = clamp(-across / give(tx, tz), -0.28 * size, 0.28 * size);
  push(tx, tz, rub);
  return -into;
}
