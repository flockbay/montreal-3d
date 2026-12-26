import type { Body } from "./car.ts";

export type Vec = [x: number, y: number, z: number];
/** Something stiff in the air or on the ground: where its middle is, how it is turned and how it moves. */
export type Piece = {
  at: Vec;
  /** The turn as a quaternion. */
  turn: [x: number, y: number, z: number, w: number];
  speed: Vec;
  spin: Vec;
  /** Half of its length, height and width. */
  half: Vec;
  /** Seconds in motion, and seconds that it has hardly moved. */
  age: number;
  still: number;
};

export const piece = (at: Vec, half: Vec, heading = 0): Piece => ({
  at: [...at],
  turn: [0, Math.sin(heading / 2), 0, Math.cos(heading / 2)],
  speed: [0, 0, 0],
  spin: [0, 0, 0],
  half,
  age: 0,
  still: 0,
});

/** A point of the piece, measured from its middle, as it lies in the world. */
export function placed({ at, turn }: Pick<Piece, "at" | "turn">, point: Readonly<Vec>, to: Vec = [0, 0, 0]): Vec {
  // Read one by one: this runs for every point in the air, and unpacking a list is several times slower.
  const x = turn[0],
    y = turn[1],
    z = turn[2],
    w = turn[3],
    u = point[0],
    v = point[1],
    s = point[2];
  // Twice the cross product of the axis and the point.
  const a = 2 * (y * s - z * v),
    b = 2 * (z * u - x * s),
    c = 2 * (x * v - y * u);
  to[0] = at[0] + u + w * a + y * c - z * b;
  to[1] = at[1] + v + w * b + z * a - x * c;
  to[2] = at[2] + s + w * c + x * b - y * a;
  return to;
}

/**
 * Sends a piece flying before a car. What was hit low turns over the bonnet, and what stood to one
 * side of the car flies off to that side. What weighs a lot, in tonnes, is only shoved along.
 */
export function launch(p: Piece, by: Body, hard: number, luck: () => number = Math.random, weight = 0) {
  const speed = Math.hypot(by.vx, by.vz) || 1,
    [ux, uz] = [by.vx / speed, by.vz / speed],
    light = 1 / (1 + (weight * 9) ** 2),
    pace = speed * (0.35 + 0.65 * light);
  const aside = ux * (p.at[2] - by.z) - uz * (p.at[0] - by.x),
    push = Math.sign(aside || luck() - 0.5) * (0.4 + pace * 0.13) * (0.5 + luck()),
    ahead = pace * (0.72 + 0.5 * luck());
  p.speed = [ux * ahead - uz * push, Math.min(5.5, 0.5 + hard * 0.2 * (0.5 + luck())) * light, uz * ahead + ux * push];
  // Its top falls towards the car, and it turns a little around the upright.
  const over = Math.min(9, 0.8 + pace * 0.32) * (0.5 + luck()) * light;
  p.spin = [-uz * over, (luck() - 0.5) * Math.min(7, pace * 0.5), ux * over];
  // The faster half of the pieces is only grazed.
  if (luck() < 0.4) p.spin = [-p.spin[0] * 0.6, p.spin[1], -p.spin[2] * 0.6];
  p.age = p.still = 0;
}

const gravity = 9.81,
  corners: Vec[] = [-1, 1].flatMap((u) => [-1, 1].flatMap((v) => [-1, 1].map((s): Vec => [u, v, s])));
const spot: Vec = [0, 0, 0],
  own: Vec = [0, 0, 0];
/**
 * One moment of a piece above ground of a height. It bounces and slides on its corners until it lies.
 * Says whether it still moves.
 */
export function fly(p: Piece, dt: number, floor: number) {
  const { at, speed, spin, turn, half } = p;
  p.age += dt;
  speed[1] -= gravity * dt;
  for (let i = 0; i < 3; i++) at[i] += speed[i] * dt;
  const [x, y, z, w] = turn,
    h = dt / 2;
  turn[0] += h * (spin[0] * w + spin[1] * z - spin[2] * y);
  turn[1] += h * (spin[1] * w + spin[2] * x - spin[0] * z);
  turn[2] += h * (spin[2] * w + spin[0] * y - spin[1] * x);
  turn[3] -= h * (spin[0] * x + spin[1] * y + spin[2] * z);
  const long = Math.hypot(...turn) || 1;
  for (let i = 0; i < 4; i++) turn[i] /= long;
  // A long piece is harder to turn than a short one. One number for all ways of turning is enough.
  const round = Math.max(0.004, (half[0] ** 2 + half[1] ** 2 + half[2] ** 2) / 3);
  let deepest = 0,
    touching = 0;
  for (const c of corners) {
    own[0] = c[0] * half[0];
    own[1] = c[1] * half[1];
    own[2] = c[2] * half[2];
    placed(p, own, spot);
    const deep = floor - spot[1];
    if (deep <= 0) continue;
    touching++;
    deepest = Math.max(deepest, deep);
    const rx = spot[0] - at[0],
      ry = spot[1] - at[1],
      rz = spot[2] - at[2];
    const down = speed[1] + spin[2] * rx - spin[0] * rz;
    if (down >= 0) continue;
    // Only a hard blow makes it bounce.
    const push = (-down * (down < -1 ? 1.3 : 1)) / (1 + (rx * rx + rz * rz) / round);
    speed[1] += push;
    spin[0] -= (rz * push) / round;
    spin[2] += (rx * push) / round;
    // The ground holds the corner back.
    const alongX = speed[0] + spin[1] * rz - spin[2] * ry,
      alongZ = speed[2] + spin[0] * ry - spin[1] * rx,
      along = Math.hypot(alongX, alongZ);
    if (along < 1e-4) continue;
    const arm = rx * rx + ry * ry + rz * rz,
      held = Math.min(along / (1 + arm / round), 0.55 * push + 0.35 * dt * gravity) / along;
    const [fx, fz] = [-alongX * held, -alongZ * held];
    speed[0] += fx;
    speed[2] += fz;
    spin[0] += (ry * fz) / round;
    spin[1] += (rz * fx - rx * fz) / round;
    spin[2] -= (ry * fx) / round;
  }
  // It scrapes to a stop, and the air and short hops take some speed too.
  const flat = Math.hypot(speed[0], speed[2]),
    left = flat ? Math.max(0, flat - (touching ? 7 : 2) * dt) / flat : 0;
  speed[0] *= left;
  speed[2] *= left;
  if (touching) {
    at[1] += deepest * 0.6;
    const kept = Math.exp(-dt * (touching > 1 ? 5 : 1.5));
    for (let i = 0; i < 3; i++) spin[i] *= kept;
  }
  const moves = Math.hypot(...speed) + Math.hypot(...spin) * 0.3 > 0.22;
  p.still = moves || !touching ? 0 : p.still + dt;
  if (p.still >= 0.25 && at[1] - floor > 3 * Math.min(...half)) tip(p);
  return p.still < 0.25 && p.age < 9;
}
/** Nothing thin stays balanced on its edge: it falls over its broad side. */
function tip(p: Piece) {
  const thin = p.half.indexOf(Math.min(...p.half)),
    [x, , z] = placed({ at: [0, 0, 0], turn: p.turn }, [0, 1, 2].map((i) => Number(i === thin)) as Vec);
  p.spin[0] -= z * 1.5;
  p.spin[2] += x * 1.5;
  p.still = 0;
}

/** Goes on for a moment in short steps, so that a slow machine sees the same fall. */
export function flyOn(p: Piece, dt: number, floor: number) {
  const n = Math.max(1, Math.min(8, Math.ceil(dt * 120)));
  for (let i = 0; i < n; i++) if (!fly(p, dt / n, floor)) return false;
  return true;
}
