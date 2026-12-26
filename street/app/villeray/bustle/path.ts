import type { Point } from "../geo.ts";

/** A line to travel along, by the metres from its start. */
export type Path = {
  points: Point[];
  /** Metres from the start to each point. */
  at: number[];
  long: number;
};

/** Whether a point lies on the straight line between two others, to a millimetre. */
function between([x, z]: Point, [ax, az]: Point, [bx, bz]: Point) {
  const dx = bx - ax,
    dz = bz - az,
    long = Math.hypot(dx, dz),
    along = ((x - ax) * dx + (z - az) * dz) / long;
  return along > 0 && along < long && Math.abs((x - ax) * dz - (z - az) * dx) < 1e-3 * long;
}
/** A line through some points, of which those that a straight stretch does without are left out. */
export function path(points: Point[]): Path {
  const kept: Point[] = [];
  // Those left out since the last one that was kept.
  let passed: Point[] = [];
  for (const p of points) {
    const from = kept[kept.length - 2],
      last = kept[kept.length - 1];
    if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) <= 1e-3) continue;
    if (from && [...passed, last].every((q) => between(q, from, p))) passed.push(kept.pop()!);
    else passed = [];
    kept.push(p);
  }
  const at = [0];
  for (let i = 1; i < kept.length; i++)
    at.push(
      at[i - 1] +
        Math.hypot(kept[i][0] - kept[i - 1][0], kept[i][1] - kept[i - 1][1]),
    );
  return { points: kept, at, long: at[at.length - 1] };
}

/** The point `s` metres along, straight on beyond both ends. */
export function pointAt({ points, at }: Path, s: number): Point {
  if (points.length < 2) return points[0];
  let low = 0,
    high = at.length - 2;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (at[middle] <= s) low = middle;
    else high = middle - 1;
  }
  const [x, z] = points[low],
    [u, v] = points[low + 1];
  const t = (s - at[low]) / (at[low + 1] - at[low]);
  return [x + (u - x) * t, z + (v - z) * t];
}

/** The way a path goes at `s`, as a heading. */
export function headingAt(p: Path, s: number, reach = 0.5) {
  const [x, z] = pointAt(p, s - reach),
    [u, v] = pointAt(p, s + reach);
  return Math.atan2(z - v, u - x);
}

/** Where a path comes nearest to a place: metres along, and how far off. */
export function nearestOn({ points, at }: Path, x: number, z: number) {
  let s = 0,
    off = Infinity;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1];
    const dx = points[i][0] - ax,
      dz = points[i][1] - az,
      long = at[i] - at[i - 1];
    const t = Math.max(
      0,
      Math.min(1, ((x - ax) * dx + (z - az) * dz) / long ** 2),
    );
    const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
    if (d < off) {
      off = d;
      s = at[i - 1] + t * long;
    }
  }
  return { s, off };
}

/** A smooth bend from one place and heading to another. */
export function bend(a: Point, from: number, b: Point, to: number): Path {
  const gap = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const turned = Math.abs(turnBetween(from, to));
  const arm = gap * (0.34 + 0.1 * Math.min(1.6, turned));
  const p: Point = [a[0] + Math.cos(from) * arm, a[1] - Math.sin(from) * arm],
    q: Point = [b[0] - Math.cos(to) * arm, b[1] + Math.sin(to) * arm];
  const steps = Math.max(2, Math.min(24, Math.ceil(gap / 0.9)));
  return path(
    Array.from({ length: steps + 1 }, (_, k) => {
      const t = k / steps,
        r = 1 - t;
      return [0, 1].map(
        (i) =>
          r ** 3 * a[i] +
          3 * r * r * t * p[i] +
          3 * r * t * t * q[i] +
          t ** 3 * b[i],
      ) as Point;
    }),
  );
}

export function turnBetween(from: number, to: number) {
  const d = (to - from) % (2 * Math.PI);
  return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d;
}
