import type { Floor } from "./frontFloors.ts";

const cell = 4;
const key = (i: number, j: number) => i * 16384 + j;
/** How much higher a step may be, and how much room a body needs above its feet. */
export const step = 0.42,
  headroom = 1.72;

/** Whether a floor lies under a place, with so much room around it. */
function under(f: Floor, x: number, z: number, room = 0) {
  let side = 0;
  for (let i = 2; i < f.length; i += 2) {
    const j = i + 2 < f.length ? i + 2 : 2;
    const ex = f[j] - f[i],
      ez = f[j + 1] - f[i + 1],
      long = Math.hypot(ex, ez);
    if (long < 1e-4) continue;
    const off = (ex * (z - f[i + 1]) - ez * (x - f[i])) / long;
    if (Math.abs(off) <= room) continue;
    const s = Math.sign(off);
    if (side && s !== side) return false;
    side = s;
  }
  return true;
}

/** The stairs, porches and balconies that someone can walk on, above the ground of the streets. */
export function floors(ground: (x: number, z: number) => number) {
  const squares = new Map<number, Floor[]>();
  const at = (x: number, z: number) => squares.get(key(Math.floor(x / cell), Math.floor(z / cell)));
  return {
    lay(all: Iterable<Floor>) {
      for (const f of all) {
        let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
        for (let i = 2; i < f.length; i += 2) {
          x0 = Math.min(x0, f[i]);
          x1 = Math.max(x1, f[i]);
          z0 = Math.min(z0, f[i + 1]);
          z1 = Math.max(z1, f[i + 1]);
        }
        for (let i = Math.floor((x0 - 0.4) / cell); i * cell <= x1 + 0.4; i++)
          for (let j = Math.floor((z0 - 0.4) / cell); j * cell <= z1 + 0.4; j++) {
            const k = key(i, j),
              here = squares.get(k);
            if (here) here.push(f);
            else squares.set(k, [f]);
          }
      }
    },
    /** What someone whose feet are at a height stands on there: the highest thing they can step onto. */
    under(x: number, z: number, y: number, room = 0.02) {
      let best = ground(x, z);
      for (const f of at(x, z) ?? [])
        if (f[0] > best && f[0] <= y + step && under(f, x, z, room)) best = f[0];
      return best;
    },
    /** Whether something is in the way of a body whose feet are at a height. */
    blocked(x: number, z: number, y: number) {
      for (const f of at(x, z) ?? [])
        if (f[0] > y + step && f[1] < y + headroom && under(f, x, z, 0.12)) return true;
      return false;
    },
    /** How much of a line is free before it meets a floor from above or below. */
    open(from: readonly [number, number, number], to: readonly [number, number, number]) {
      const [dx, dy, dz] = to.map((v, i) => v - from[i]);
      const parts = Math.ceil(Math.hypot(dx, dy, dz) / 0.2);
      for (let k = 1; k <= parts; k++) {
        const t = k / parts,
          [x, y, z] = [from[0] + dx * t, from[1] + dy * t, from[2] + dz * t],
          [low, high] = [Math.min(y, y - dy / parts), Math.max(y, y - dy / parts)];
        for (const f of at(x, z) ?? [])
          if (f[1] - 0.12 < high && f[0] + 0.12 > low && under(f, x, z, 0.1)) return (k - 1) / parts;
      }
      return 1;
    },
  };
}
export type Floors = ReturnType<typeof floors>;
