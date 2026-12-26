import type { Point } from "../geo";
import { rounds, snag, type Body } from "./car.ts";
import { outline, touches, trace, type Outline, type Touches } from "./contact.ts";
import { paceLost, paceToBreak } from "./timber.ts";

/** A tree among the posts: its number and the thickness of its trunk in centimetres. */
export type Rooted = { index: number; girth: number };
/** A tree that was hit, how hard, by what, and whether it broke. */
export type Struck = Rooted & { broken: boolean; hard: number; by: Body };
/** A straight piece of wall, or a post with its radius, which may not stand there all year. */
export type Wall = [
  ax: number,
  az: number,
  bx: number,
  bz: number,
  frail?: undefined,
  /** The side of a stair or a porch, which someone on foot climbs. */
  climbed?: boolean,
  /** Whether it is there now. */
  standing?: () => boolean,
];
export type Post = [
  x: number,
  z: number,
  radius: number,
  tree?: Rooted,
  standing?: () => boolean,
];

const cell = 16;
const key = (i: number, j: number) => i * 4096 + j;

const own = outline(),
  other = outline(),
  alone = touches(),
  none: never[] = [];

/** What a car cannot drive through, kept by the squares of the ground it touches. */
export function obstacles() {
  const walls = new Map<number, Wall[]>(),
    posts = new Map<number, Post[]>();
  // Trees that lie on the ground, and those hit since the last question.
  const felled = new Set<Post>();
  /** A felled tree, or something that is not there at this time of year. */
  const gone = (p: Post) => felled.has(p) || p[4]?.() === false;
  let hits: Struck[] = [];
  /** Breaks a tree that a car runs into fast enough. Says how much speed that took. */
  function snap(b: Body, post: Post, x: number, z: number) {
    const [u, v, , tree] = post;
    if (!tree) return;
    const pace = Math.hypot(b.vx, b.vz),
      away = Math.hypot(x - u, z - v) || 1;
    const into = -(b.vx * (x - u) + b.vz * (z - v)) / away;
    if (into <= 0 || Math.max(into, pace * 0.6) < paceToBreak(tree.girth)) return;
    felled.add(post);
    const lost = Math.min(pace * 0.6, paceLost(tree.girth));
    hits.push({ ...tree, broken: true, hard: into, by: { ...b } });
    snag(b, [u, v], lost);
    return lost;
  }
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
  /** The nearest place with so much room around it, for someone on foot or for a camera. */
  function roomAt(x: number, z: number, room: number, onFoot: boolean): Point {
    const k = key(Math.floor(x / cell), Math.floor(z / cell));
    const from = (u: number, v: number, least: number) => {
      const d = Math.hypot(x - u, z - v);
      if (d >= least || !d) return;
      x = u + ((x - u) / d) * least;
      z = v + ((z - v) / d) * least;
    };
    for (const p of posts.get(k) ?? []) if (!gone(p)) from(p[0], p[1], p[2] + room);
    for (const [ax, az, bx, bz, , climbed, standing] of walls.get(k) ?? []) {
      if ((onFoot && climbed) || standing?.() === false) continue;
      const ex = bx - ax,
        ez = bz - az;
      const t = ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez);
      const on = Math.max(0, Math.min(1, t));
      from(ax + ex * on, az + ez * on, room);
    }
    return [x, z];
  }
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
        ?.some((p) => Math.hypot(p[0] - x, p[1] - z) < p[2] + room && !gone(p)) ?? false,
    /** The trees that were hit since this was last asked. */
    struck() {
      const all = hits;
      if (all.length) hits = [];
      return all;
    },
    /** Every felled tree stands again. */
    stand() {
      felled.clear();
      hits = [];
    },
    /**
     * Adds what a car touches here to a list. A young tree that breaks is not in it. Returns the
     * speed that such trees took.
     */
    gather(b: Body, shape: Outline, list: Touches) {
      const k = key(Math.floor(b.x / cell), Math.floor(b.z / cell));
      let lost = 0;
      for (const post of posts.get(k) ?? none) {
        const [x, z, r, tree] = post;
        if (Math.abs(x - b.x) + Math.abs(z - b.z) >= 9 || gone(post)) continue;
        const before = list.count;
        if (!list.post(b, shape, x, z, r) || !tree) continue;
        const touch = list.all[before];
        // The part of the car that meets it, as far from the trunk as the trunk is thick.
        const taken = snap(b, post, touch.x + touch.nx * r, touch.z + touch.nz * r);
        if (taken !== undefined) {
          lost = Math.max(lost, taken);
          list.keep(before);
        } else if (touch.hard > 2) hits.push({ ...tree, broken: false, hard: touch.hard, by: { ...b } });
      }
      for (const w of walls.get(k) ?? none) if (w[6]?.() !== false) list.wall(b, shape, w[0], w[1], w[2], w[3]);
      return lost;
    },
    /** Pushes a car out of all it touches. Returns the hardest knock. */
    meet(b: Body) {
      trace(own, b);
      alone.clear();
      let hardest = this.gather(b, own, alone);
      for (let i = 0; i < alone.count; i++) hardest = Math.max(hardest, alone.all[i].hard);
      if (alone.count) alone.solve();
      return hardest;
    },
    /** The nearest place with so much room around it, for something light like a camera. */
    clear: (x: number, z: number, room: number) => roomAt(x, z, room, false),
    /** The nearest place where someone on foot has so much room. They climb stairs and porches. */
    hold: (x: number, z: number, room: number) => roomAt(x, z, room, true),
    /** How far a straight look goes before a wall ends it, as a share of its length. */
    sight(from: Point, to: Point, onFoot = false) {
      let share = 1;
      const dx = to[0] - from[0],
        dz = to[1] - from[1];
      const k = key(Math.floor(from[0] / cell), Math.floor(from[1] / cell));
      for (const [ax, az, bx, bz, , climbed, standing] of walls.get(k) ?? []) {
        if ((onFoot && climbed) || standing?.() === false) continue;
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
  trace(own, a);
  trace(other, b);
  alone.clear();
  if (!alone.cars(a, own, b, other)) return 0;
  alone.solve();
  return Math.max(alone.all[0].hard, alone.count > 1 ? alone.all[1].hard : 0);
}
