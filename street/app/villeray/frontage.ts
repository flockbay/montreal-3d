import type { Point } from "./geo";

export type Frame = { segment: number; origin: Point; axis: Point };
export type Row = Frame & {
  side: number;
  start: number;
  end: number;
  roofs: number[];
};
export type Capture = Row & {
  label: string;
  base: number;
  frontage: string;
  city?: string;
};

export function alongStreet(row: Frame) {
  return Math.atan2(-row.axis[0], -row.axis[1]);
}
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
      return { row, d, offset: Math.abs(v) };
    })
    .filter(
      ({ row, d, offset }) =>
        offset < (active.has(row) ? 48 : 34) &&
        d < (active.has(row) ? 130 : 102),
    )
    .sort((a, b) => a.d - b.d)
    .slice(0, 2)
    .map((r) => r.row);
}

export function treeRow<T extends Row>(rows: T[], x: number, z: number) {
  return rows.find((row) => {
    const [u, v] = local(row, x, z);
    return (
      u >= row.start && u <= row.end && v * row.side < 0 && Math.abs(v) < 8
    );
  });
}

// A block fits in two rows. Larger registries stream their nearest rows.
export function resident<T>(rows: T[], visible: T[]) {
  return rows.length <= 2 ? rows : visible;
}

export function leafRadius(height: number, aboveGround: number) {
  if (aboveGround < Math.max(3.3, 0.64 * height)) return 0;
  return Math.min(1.45, height * 0.069);
}

// Sightline from the opposite lane to the facade, in metres along the street.
export function viewStation(
  row: Row,
  target: number,
  trees: [number, number, number, number][],
  poles: { x: number; z: number }[] = [],
) {
  const obstacles: [number, number, number][] = [];
  function consider(x: number, z: number, clearance: number) {
    const [u, v] = local(row, x, z);
    const depth = -v * row.side;
    if (depth > 3 && depth < 9 && Math.abs(u - target) < 7)
      obstacles.push([u - target, (12 - depth) / 13.8, clearance]);
  }
  for (const [x, z] of trees) consider(x, z, 1.8);
  for (const { x, z } of poles) consider(x, z, 0.95);
  let best = 0,
    score = -Infinity;
  for (const offset of [0, -0.7, 0.7, -1.4, 1.4, -2.1, 2.1, -2.8, 2.8]) {
    if (target + offset < row.start + 3 || target + offset > row.end - 3)
      continue;
    const clearance = Math.min(
      1,
      ...obstacles.map(([u, t, r]) => Math.abs(u - offset * t) / r),
    );
    const value = clearance - 0.06 * Math.abs(offset);
    if (value > score) {
      best = offset;
      score = value;
    }
  }
  return target + best;
}
