import type { Point } from "../geo";
import { collide, rounds, type Body } from "./car.ts";

/** A straight piece of wall, or a post with its radius, which may not stand there all year. */
export type Wall = [ax: number, az: number, bx: number, bz: number];
export type Post = [x: number, z: number, radius: number, standing?: () => boolean];

const cell = 16;
const key = (i: number, j: number) => i * 4096 + j;

/** What a car cannot drive through, kept by the squares of the ground it touches. */
export function obstacles() {
  const walls = new Map<number, Wall[]>(),
    posts = new Map<number, Post[]>();
  function file<V>(
    map: Map<number, V[]>,
    value: V,
    [x0, z0, x1, z1]: number[],
  ) {
    for (let i = Math.floor(x0 / cell); i * cell <= x1; i++)
      for (let j = Math.floor(z0 / cell); j * cell <= z1; j++) {
        const k = key(i, j),
          at = map.get(k);
        if (at) at.push(value);
        else map.set(k, [value]);
      }
  }
  // Wider than any car and as far as the camera stays behind it, so that one look at the square
  // under its middle is enough.
  const margin = 9;
  return {
    outline(ring: Point[]) {
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length];
        if (a[0] === b[0] && a[1] === b[1]) return;
        this.wall([a[0], a[1], b[0], b[1]]);
      });
    },
    wall(w: Wall) {
      file(walls, w, [
        Math.min(w[0], w[2]) - margin,
        Math.min(w[1], w[3]) - margin,
        Math.max(w[0], w[2]) + margin,
        Math.max(w[1], w[3]) + margin,
      ]);
    },
    post(p: Post) {
      const r = p[2] + margin;
      file(posts, p, [p[0] - r, p[1] - r, p[0] + r, p[1] + r]);
    },
    /** Whether a post stands within so many metres of a place. */
    posted: (x: number, z: number, room: number) =>
      posts
        .get(key(Math.floor(x / cell), Math.floor(z / cell)))
        ?.some(
          ([u, v, r, standing]) =>
            Math.hypot(u - x, v - z) < r + room && (!standing || standing()),
        ) ?? false,
    /** Pushes a car out of all it touches. Returns the hardest knock. */
    meet(b: Body) {
      const k = key(Math.floor(b.x / cell), Math.floor(b.z / cell));
      let hardest = 0,
        spots = rounds(b);
      const touch = (n: number, x: number, z: number, radius: number) => {
        const dx = spots[n][0] - x,
          dz = spots[n][1] - z,
          d = Math.hypot(dx, dz),
          depth = b.wide + radius - d;
        if (depth <= 0 || !d) return;
        const knock = collide(b, undefined, [x, z], [dx / d, dz / d], depth);
        hardest = Math.max(hardest, knock);
        spots = rounds(b);
      };
      for (const [x, z, r, standing] of posts.get(k) ?? [])
        if (Math.abs(x - b.x) + Math.abs(z - b.z) < 9 && (!standing || standing()))
          for (let n = 0; n < spots.length; n++) touch(n, x, z, r);
      for (const [ax, az, bx, bz] of walls.get(k) ?? []) {
        const ex = bx - ax,
          ez = bz - az,
          whole = ex * ex + ez * ez;
        for (let n = 0; n < spots.length; n++) {
          const [u, v] = spots[n];
          const t = Math.max(
            0,
            Math.min(1, ((u - ax) * ex + (v - az) * ez) / whole),
          );
          touch(n, ax + ex * t, az + ez * t, 0);
        }
      }
      return hardest;
    },
    /** The nearest place with so much room around it, for something light like a camera. */
    clear(x: number, z: number, room: number): Point {
      const k = key(Math.floor(x / cell), Math.floor(z / cell));
      const from = (u: number, v: number, least: number) => {
        const d = Math.hypot(x - u, z - v);
        if (d >= least || !d) return;
        x = u + ((x - u) / d) * least;
        z = v + ((z - v) / d) * least;
      };
      for (const [u, v, r, standing] of posts.get(k) ?? [])
        if (!standing || standing()) from(u, v, r + room);
      for (const [ax, az, bx, bz] of walls.get(k) ?? []) {
        const ex = bx - ax,
          ez = bz - az;
        const t = ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez);
        const on = Math.max(0, Math.min(1, t));
        from(ax + ex * on, az + ez * on, room);
      }
      return [x, z];
    },
    /** How far a straight look goes before a wall ends it, as a share of its length. */
    sight(from: Point, to: Point) {
      let share = 1;
      const dx = to[0] - from[0],
        dz = to[1] - from[1];
      const k = key(Math.floor(from[0] / cell), Math.floor(from[1] / cell));
      for (const [ax, az, bx, bz] of walls.get(k) ?? []) {
        const ex = bx - ax,
          ez = bz - az;
        const cross = dx * ez - dz * ex;
        if (Math.abs(cross) < 1e-9) continue;
        const t = ((ax - from[0]) * ez - (az - from[1]) * ex) / cross,
          s = ((ax - from[0]) * dz - (az - from[1]) * dx) / cross;
        if (t > 0 && t < share && s >= 0 && s <= 1) share = t;
      }
      return share;
    },
  };
}
export type Obstacles = ReturnType<typeof obstacles>;

/** Two cars that overlap push each other apart. Returns how hard they met. */
export function bump(a: Body, b: Body) {
  if (Math.hypot(a.x - b.x, a.z - b.z) > a.long + b.long) return 0;
  let deepest = 0,
    at: Point = [0, 0],
    way: Point = [0, 0];
  for (const [x, z] of rounds(a))
    for (const [u, v] of rounds(b)) {
      const dx = x - u,
        dz = z - v,
        d = Math.hypot(dx, dz),
        depth = a.wide + b.wide - d;
      if (depth <= deepest || !d) continue;
      deepest = depth;
      way = [dx / d, dz / d];
      at = [u + way[0] * b.wide, v + way[1] * b.wide];
    }
  return deepest ? collide(a, b, at, way, deepest) : 0;
}
