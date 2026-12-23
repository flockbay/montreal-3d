import type { Point } from "./geo";

/** The point `s` metres along a line, `off` metres to its right. */
export function axisPoint(points: Point[], s: number, off: number): Point {
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1],
      [u, v] = points[i],
      l = Math.hypot(u - x, v - z);
    if (s <= l || i === points.length - 1) {
      const t = s / l;
      return [
        x + (u - x) * t - ((v - z) / l) * off,
        z + (v - z) * t + ((u - x) / l) * off,
      ];
    }
    s -= l;
  }
  return points[0];
}

export const lengthOf = (points: Point[]) =>
  points
    .slice(1)
    .reduce(
      (l, p, i) => l + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]),
      0,
    );

/** Whether any part of a line comes within `reach` of a place. */
export const passes = (points: Point[], [cx, cz]: Point, reach: number) =>
  points.some(([x, z], k) => {
    const q = points[k + 1] ?? points[k];
    const dx = q[0] - x,
      dz = q[1] - z;
    const t = Math.max(
      0,
      Math.min(1, ((cx - x) * dx + (cz - z) * dz) / (dx * dx + dz * dz || 1)),
    );
    return Math.hypot(x + dx * t - cx, z + dz * t - cz) < reach;
  });

/** Middles of the traffic lanes, in metres to the right of the axis; `known` where cycle lanes move them. */
export function lanesOf(
  right: number,
  left: number,
  main: number,
  oneway: number,
  known?: number[],
) {
  if (known) return known;
  if (oneway) {
    if (!main) return [0];
    // Clear of the cars parked on both sides.
    const a = Math.max(-1.8, 3.3 - left),
      b = Math.min(1.8, right - 3.3);
    return b - a > 2.8 ? [a, b] : [(a + b) / 2];
  }
  return main && right + left > 15 ? [-5, -1.7, 1.7, 5] : [-1.75, 1.75];
}
