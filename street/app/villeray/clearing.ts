import type { Point } from "./geo";

/** Points along the middle of a car. */
export const alongCar = (x: number, z: number, heading: number): Point[] =>
  [-2, -1, 0, 1, 2].map((d) => [
    x + Math.cos(heading) * d,
    z - Math.sin(heading) * d,
  ]);

type Viewer = { x: number; z: number };

/** Whether the viewer stands in this car, or almost. */
export const inCar = (viewer: Viewer, x: number, z: number, heading: number) =>
  alongCar(x, z, heading).some(([u, v]) => Math.hypot(u - viewer.x, v - viewer.z) < 1.3);

function toSegment([x, z]: Point, a: Point, b: Point) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1];
  const t = Math.max(
    0,
    Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)),
  );
  return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
}

/**
 * The space kept free around a viewer set down at `eye` to look at a front, and around the
 * `viewer` who walks on from there.
 */
export function clearing(eye: Point, front?: [Point, Point], viewer?: Viewer) {
  let corners: Point[] = [];
  if (front) {
    const [a, b] = front;
    const wide = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    // The middle of a long front is enough.
    const share = Math.min(0.5, 4 / wide);
    const at = (t: number): Point => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
    ];
    corners = [eye, at(0.5 - share), at(0.5 + share)];
  }
  const away = (p: Point) => {
    if (!corners.length) return Infinity;
    const sides = corners.map((a, i) => {
      const b = corners[(i + 1) % 3];
      return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    });
    if (sides.every((s) => s >= 0) || sides.every((s) => s <= 0)) return 0;
    return Math.min(
      ...corners.map((a, i) => toSegment(p, a, corners[(i + 1) % 3])),
    );
  };
  const near = (p: Point, reach: number) =>
    Math.hypot(p[0] - eye[0], p[1] - eye[1]) < reach;
  return {
    car: (x: number, z: number, heading: number) =>
      alongCar(x, z, heading).some((p) => near(p, 4.2) || away(p) < 1.1) ||
      (!!viewer && inCar(viewer, x, z, heading)),
    thing: (x: number, z: number) => near([x, z], 3.5) || away([x, z]) < 2.2,
    /** Whether the viewer has walked off. */
    left: (x: number, z: number) => !near([x, z], 15),
  };
}
