import type { Point } from "../geo.ts";
import type { Post, Wall } from "./obstacles.ts";

/** A car meets what stands between these heights. */
const low = 0.35,
  high = 1.1;
const cell = 0.25;
type Flat = [x: number, y: number, z: number];
/** A square with a place in it, and whether what stands there is taller than a step. */
type Square = [i: number, j: number, x: number, z: number, tall: boolean];

/** The part of a face above or below a height. */
function clipped(ring: Flat[], at: number, sign: number) {
  const kept: Flat[] = [];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    const da = (a[1] - at) * sign,
      db = (b[1] - at) * sign;
    if (da >= 0) kept.push(a);
    if (da >= 0 === db >= 0) return;
    const t = da / (da - db);
    kept.push([a[0] + (b[0] - a[0]) * t, at, a[2] + (b[2] - a[2]) * t]);
  });
  return kept;
}

/**
 * What stops a car of a shape that was drawn: posts where little stands, and lines around the rest.
 * Someone on foot walks up what ends below the height of a car. `level` is the ground under a place.
 */
export function traced(
  positions: ArrayLike<number>,
  index: ArrayLike<number> | undefined,
  level: (x: number, z: number) => number,
): { walls: Wall[]; posts: Post[] } {
  // The squares of a fine grid in which something stands at the height of a bumper.
  const taken = new Map<number, Square>();
  const key = (i: number, j: number) => (i + 40000) * 80000 + j + 40000;
  const n = index?.length ?? positions.length / 3;
  for (let t = 0; t < n; t += 3) {
    const corners = [0, 1, 2].map((k): Flat => {
      const p = (index ? index[t + k] : t + k) * 3;
      return [positions[p], positions[p + 1], positions[p + 2]];
    });
    const lowest = Math.min(corners[0][1], corners[1][1], corners[2][1]),
      highest = Math.max(corners[0][1], corners[1][1], corners[2][1]);
    const ground = level(corners[0][0], corners[0][2]);
    if (lowest > ground + high || highest < ground + low) continue;
    const tall = highest > ground + high;
    const ring = clipped(clipped(corners, ground + low, 1), ground + high, -1);
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const steps = Math.ceil((Math.hypot(a[0] - b[0], a[2] - b[2]) / cell) * 1.5) || 1;
      for (let s = 0; s < steps; s++) {
        const x = a[0] + ((b[0] - a[0]) * s) / steps,
          z = a[2] + ((b[2] - a[2]) * s) / steps,
          u = Math.floor(x / cell),
          v = Math.floor(z / cell);
        const square = taken.get(key(u, v));
        if (!square) taken.set(key(u, v), [u, v, x, z, tall]);
        else square[4] ||= tall;
      }
    });
  }
  const walls: Wall[] = [],
    posts: Post[] = [],
    seen = new Set<number>();
  for (const [start, first] of taken) {
    if (seen.has(start)) continue;
    seen.add(start);
    const group = [first];
    for (let i = 0; i < group.length; i++)
      for (const u of [-1, 0, 1])
        for (const v of [-1, 0, 1]) {
          const k = key(group[i][0] + u, group[i][1] + v),
            next = taken.get(k);
          if (!next || seen.has(k)) continue;
          seen.add(k);
          group.push(next);
        }
    if (group.length <= 4) {
      const middle = [2, 3].map((k) => group.reduce((n, g) => n + (g[k] as number), 0) / group.length) as Point;
      posts.push([...middle, 0.05 + 0.04 * group.length]);
    } else walls.push(...around(group));
  }
  return { walls, posts };
}

/** The outer lines of a group of squares, with straight stretches in one piece. */
function around(squares: Square[]): Wall[] {
  const own = new Set(squares.map(([i, j]) => i + "," + j));
  // What cannot be reached from outside belongs to it as well.
  const [x0, x1, z0, z1] = [0, 1].flatMap((k) => [
    squares.reduce((n, q) => Math.min(n, q[k as 0 | 1]), Infinity) - 1,
    squares.reduce((n, q) => Math.max(n, q[k as 0 | 1]), -Infinity) + 1,
  ]);
  const open = new Set([x0 + "," + z0]),
    ways: Point[] = [[x0, z0]];
  for (const [i, j] of ways)
    for (const [u, v] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) {
      const k = u + "," + v;
      if (u < x0 || u > x1 || v < z0 || v > z1 || own.has(k) || open.has(k)) continue;
      open.add(k);
      ways.push([u, v]);
    }
  const walls: Wall[] = [];
  // Along x and then along z: the line on either side of each square with nothing beyond it.
  for (const [along, across] of [[0, 1], [1, 0]] as const) {
    const lines = new Map<number, [at: number, tall: boolean][]>();
    for (const square of squares)
      for (const side of [0, 1]) {
        const beyond = [square[0], square[1]];
        beyond[across] += side ? 1 : -1;
        if (!open.has(beyond.join())) continue;
        const line = square[across] + side;
        lines.set(line, [...(lines.get(line) ?? []), [square[along], square[4]]]);
      }
    for (const [line, all] of lines) {
      all.sort(([a], [b]) => a - b);
      let [from] = all[0];
      all.forEach(([at, tall], i) => {
        const next = all[i + 1];
        if (next && next[0] <= at + 1 && next[1] === tall) return;
        const [a, b] = [from, at + 1].map((v) => v * cell),
          fixed = line * cell;
        walls.push([...(along ? [fixed, a, fixed, b] as const : [a, fixed, b, fixed] as const), undefined, !tall]);
        if (next) from = next[0];
      });
    }
  }
  return walls;
}
