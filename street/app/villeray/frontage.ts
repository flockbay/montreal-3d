import type { Point } from "./geo";

type Span = { start: number; end: number; front: number; side: number };
export type Survey = {
  segment: number;
  origin: Point;
  axis: Point;
  spans: Span[];
};
export type Frame = { segment: number; origin: Point; axis: Point };
export type Row = Frame & {
  side: number;
  start: number;
  end: number;
  roofs: number[];
};
export type Capture = Row & { base: number; frontage: string; city?: string };

export function point(row: Frame, along: number, across: number): Point {
  const [x, z] = row.origin,
    [a, b] = row.axis;
  return [x + a * along - b * across, z + b * along + a * across];
}
export function local(row: Frame, x: number, z: number): Point {
  const [a, b] = row.axis,
    dx = x - row.origin[0],
    dz = z - row.origin[1];
  return [dx * a + dz * b, dz * a - dx * b];
}
export function nearby<T extends Row>(
  rows: T[],
  x: number,
  z: number,
  range: number,
  active: Set<T>,
) {
  return rows
    .map((row) => {
      const [u, v] = local(row, x, z);
      const d = Math.hypot(
        Math.max(0, row.start - u, u - row.end),
        v + row.side * 12,
        range,
      );
      return { row, d };
    })
    .filter(({ row, d }) => d < (active.has(row) ? 130 : 102))
    .sort((a, b) => a.d - b.d)
    .slice(0, 2)
    .map((r) => r.row);
}
