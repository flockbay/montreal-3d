import type { Body } from "./car.ts";
import { rounds, speeds } from "./car.ts";

/**
 * What a car knocks over: from its record, with how wide it is, how thick once it lies down, and its
 * weight in tonnes.
 */
export const light = {
  bins: { radius: 0.34, thick: 0.31, weight: 0.025 },
  stops: { radius: 0.06, thick: 0.18, weight: 0.02 },
  bollards: { radius: 0.07, thick: 0.05, weight: 0.004 },
  bikeSigns: { radius: 0.06, thick: 0.15, weight: 0.015 },
  cones: { radius: 0.12, thick: 0.1, weight: 0.0045 },
  drums: { radius: 0.28, thick: 0.27, weight: 0.018 },
  barricades: { radius: 0.75, thick: 0.05, weight: 0.022 },
  boards: { radius: 0.3, thick: 0.12, weight: 0.02 },
} as const;
export type Light = keyof typeof light;
/** The light things of the works in the streets, and those that always stand there. */
export type WorkThing = "cones" | "drums" | "barricades" | "boards";
export type StreetThing = Exclude<Light, WorkThing>;
export type Spot = readonly number[];

/** Finds the light things that a car runs into. */
export function lightThings(things: Partial<Record<Light, readonly Spot[]>>) {
  const cell = 8;
  const key = (i: number, j: number) => i * 4096 + j;
  const squares = new Map<number, [Light, Spot][]>();
  for (const kind of Object.keys(light) as Light[])
    for (const row of things[kind] ?? []) {
      const k = key(Math.floor(row[0] / cell), Math.floor(row[1] / cell));
      if (!squares.has(k)) squares.set(k, []);
      squares.get(k)!.push([kind, row]);
    }
  return {
    /** Takes what the car touches out of the list. */
    struck(b: Body) {
      const found: [Light, Spot][] = [];
      if (Math.hypot(b.vx, b.vz) < 0.6) return found;
      const i = Math.floor(b.x / cell),
        j = Math.floor(b.z / cell);
      const spots = rounds(b);
      for (const u of [-1, 0, 1])
        for (const v of [-1, 0, 1]) {
          const k = key(i + u, j + v),
            here = squares.get(k);
          if (!here) continue;
          const kept = here.filter((entry) => {
            const [kind, [x, z]] = entry;
            const near = b.wide + light[kind].radius;
            if (!spots.some(([p, q]) => Math.hypot(p - x, q - z) < near))
              return true;
            found.push(entry);
            return false;
          });
          if (kept.length < here.length) squares.set(k, kept);
        }
      return found;
    },
  };
}

/**
 * A car knocks something light over: it goes on a little slower, by the weight that it takes along.
 * Returns how hard that feels to whoever sits in it.
 */
export function knockedOver(kind: Light, b: Body) {
  const { weight } = light[kind];
  const left = b.mass / (b.mass + weight),
    pace = Math.hypot(b.vx, b.vz);
  b.vx *= left;
  b.vz *= left;
  return Math.min(2.8, pace * (0.06 + (6 * weight) / b.mass));
}

/** How something flies off when a car hits it, slides and ends on its side. */
export function tumble(b: Body, x: number, z: number, thick: number) {
  const pace = Math.hypot(b.vx, b.vz);
  const [, slip] = speeds(b);
  // Off to the side of the car on which it stood.
  const c = Math.cos(b.heading),
    s = -Math.sin(b.heading);
  const aside = (z - b.z) * c - (x - b.x) * s;
  const push = Math.sign(aside || slip || 1) * (0.8 + pace * 0.16);
  let vx = b.vx * 1.12 - s * push,
    vz = b.vz * 1.12 + c * push,
    vy = Math.min(4.2, 0.6 + pace * 0.24),
    hop = 0,
    tilt = 0;
  // Harder hits roll it over once more.
  const whole = Math.PI * (pace > 9 ? 2.5 : 0.5);
  const way = Math.atan2(-vz, vx);
  return {
    x,
    z,
    /** The way it falls, as a heading. */
    way,
    get tilt() {
      return tilt;
    },
    /** How high its foot is above the ground. */
    get lift() {
      return hop + thick * Math.abs(Math.sin(tilt));
    },
    /** Says whether it still moves. */
    advance(dt: number) {
      vy -= 9.81 * dt;
      hop += vy * dt;
      if (hop < 0) {
        hop = 0;
        vy = vy < -1.2 ? -vy * 0.32 : 0;
      }
      const flat = Math.hypot(vx, vz);
      const kept = flat ? Math.max(0, flat - (hop ? 0.4 : 7) * dt) / flat : 0;
      vx *= kept;
      vz *= kept;
      this.x += vx * dt;
      this.z += vz * dt;
      tilt = Math.min(whole, tilt + (2.5 + Math.min(9, pace * 0.7)) * dt);
      return tilt < whole || hop > 0 || kept > 0;
    },
  };
}
