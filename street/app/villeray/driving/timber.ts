import { rounds, speeds, type Body } from "./car.ts";

/** Tonnes of an ordinary car, for which the speeds below hold. */
const usual = 1.6;
/** The thickest trunk that a car of so many tonnes fells at any speed, in centimetres. */
const thickest = (mass: number) => (mass < 2.4 ? 22 : 26);
/** The slowest speed at which a car breaks a trunk, in metres per second, from its thickness in centimetres. */
export const paceToBreak = (girth: number, mass = usual) =>
  girth > thickest(mass) ? Infinity : (girth <= 12 ? 1 + girth / 6 : 3 + (girth - 12) * 1.1) * Math.sqrt(usual / mass);
/** The speed that breaking a trunk takes from a car. */
export const paceLost = (girth: number, mass = usual) => 0.35 + (1.3 * (girth / 12) ** 2 * usual) / mass;

/** Which way a plant leans: a line on the ground (x and z) to turn around, as long as the angle. */
export type Lean = [number, number];
const leanTo = (vx: number, vz: number, angle: number): Lean => {
  const whole = Math.hypot(vx, vz) || 1;
  return [(vz / whole) * angle, (-vx / whole) * angle];
};
const share = 1 / 120;
/** Goes on in short steps, so that a slow machine sees the same fall. */
function inSteps(dt: number, step: (dt: number) => boolean) {
  const n = Math.max(1, Math.round(dt / share));
  let moving = true;
  for (let i = 0; i < n && moving; i++) moving = step(dt / n);
  return moving;
}

/** How a young tree goes down before a car: it leans on its root, breaks off and is thrown ahead. */
export function topple(
  by: Body,
  tree: { x: number; z: number; height: number; radius: number },
) {
  const pace = Math.hypot(by.vx, by.vz) || 1;
  const [, slip] = speeds(by);
  const c = Math.cos(by.heading),
    s = -Math.sin(by.heading);
  // Off to the side of the car on which it stood.
  const aside = (tree.z - by.z) * c - (tree.x - by.x) * s;
  // Even a tree right before the middle rolls off to one side.
  const side = Math.sign(aside || slip || 1);
  const push = side * Math.max(0.45, Math.min(1, Math.abs(aside) / by.wide)) * (0.5 + pace * 0.2);
  let vx = by.vx * 0.85 - s * push,
    vz = by.vz * 0.85 + c * push,
    vy = Math.min(2, pace * 0.1),
    hop = 0,
    tilt = 0,
    turning = Math.min(4.4, 0.7 + pace * 0.24);
  const [wx, wz] = [vx, vz];
  // Its crown keeps the trunk off the ground.
  const rest = Math.acos(Math.max(0.08, Math.min(0.4, (0.45 * tree.radius) / (0.6 * tree.height))));
  return {
    x: tree.x,
    z: tree.z,
    get tilt() {
      return tilt;
    },
    get lean() {
      return leanTo(wx, wz, tilt);
    },
    /** How high its foot is above the ground. */
    get lift() {
      return hop;
    },
    /** Says whether it still moves. */
    advance(dt: number) {
      return inSteps(dt, (dt) => {
        turning += ((1.5 * 9.81) / tree.height) * Math.sin(tilt) * dt;
        tilt += turning * dt;
        if (tilt >= rest) {
          tilt = rest;
          turning = turning > 0.9 ? -0.2 * turning : 0;
        }
        // Until then the root holds it.
        if (tilt < 0.2 && turning > 0) return true;
        vy -= 9.81 * dt;
        hop += vy * dt;
        if (hop <= 0) hop = vy = 0;
        const flat = Math.hypot(vx, vz);
        const kept = flat ? Math.max(0, flat - (hop ? 1 : 8) * dt) / flat : 0;
        vx *= kept;
        vz *= kept;
        this.x += vx * dt;
        this.z += vz * dt;
        return kept > 0 || hop > 0 || turning !== 0 || tilt < rest;
      });
    },
  };
}

/** How a tree that stops a car shakes, from how hard they met. */
export function sway(by: Body, hard: number, girth: number) {
  const most = Math.min(0.05, (hard * 0.16) / Math.max(15, girth));
  const [vx, vz] = by.vx || by.vz ? [by.vx, by.vz] : [Math.cos(by.heading), -Math.sin(by.heading)];
  let time = 0,
    lean: Lean = [0, 0];
  return {
    get lean() {
      return lean;
    },
    advance(dt: number) {
      time += dt;
      const left = most * Math.exp(-time * 2.4);
      const moving = left > 0.0006;
      lean = moving ? leanTo(vx, vz, left * Math.sin(time * 15)) : [0, 0];
      return moving;
    },
  };
}

/** How a shrub gives way under a car, as shares of its height and width. */
export function squash(by: Body) {
  const { vx, vz } = by;
  let time = 0;
  const done = () => Math.min(1, time / 0.22);
  return {
    get tall() {
      return 1 - 0.62 * done();
    },
    get wide() {
      return 1 + 0.2 * done();
    },
    get lean() {
      return leanTo(vx, vz, 0.5 * done());
    },
    advance(dt: number) {
      time += dt;
      return time < 0.22;
    },
  };
}

/** Finds the low plants that a car runs over, from their places, radii and numbers. */
export function lowPlants(plants: readonly (readonly [x: number, z: number, radius: number, index: number])[]) {
  const cell = 8;
  const key = (i: number, j: number) => i * 4096 + j;
  const squares = new Map<number, (typeof plants)[number][]>();
  for (const p of plants) {
    const k = key(Math.floor(p[0] / cell), Math.floor(p[1] / cell));
    if (!squares.has(k)) squares.set(k, []);
    squares.get(k)!.push(p);
  }
  const flat = new Set<number>();
  return {
    /** Those it touches now for the first time. */
    struck(b: Body) {
      const found: number[] = [];
      if (Math.hypot(b.vx, b.vz) < 0.6) return found;
      const i = Math.floor(b.x / cell),
        j = Math.floor(b.z / cell),
        spots = rounds(b);
      for (const u of [-1, 0, 1])
        for (const v of [-1, 0, 1])
          for (const [x, z, radius, index] of squares.get(key(i + u, j + v)) ?? []) {
            const near = b.wide + radius * 0.5;
            if (flat.has(index) || !spots.some(([p, q]) => Math.hypot(p - x, q - z) < near)) continue;
            flat.add(index);
            found.push(index);
          }
      return found;
    },
    stand: () => flat.clear(),
  };
}
