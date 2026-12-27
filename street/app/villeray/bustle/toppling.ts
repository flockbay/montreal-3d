import type { Body } from "../driving/car.ts";
import type { Ridden } from "./bicycles.ts";
import type { Block } from "./tumble.ts";

/** A bicycle that goes on without its rider. */
export type Toppled = Ridden & { vx: number; vz: number; spin: number; fall: number; whirl: number; roll: number; bent: number };
const gravity = 9.81;

/** Where a point lies in a box on the ground, and how fast the box comes at it. */
export function meets(b: Pick<Body, "x" | "z" | "heading" | "long" | "wide" | "vx" | "vz">, x: number, z: number, room: number) {
  const c = Math.cos(b.heading),
    s = -Math.sin(b.heading);
  const u = (x - b.x) * c + (z - b.z) * s,
    v = (z - b.z) * c - (x - b.x) * s;
  const p = b.long + room - Math.abs(u),
    q = b.wide + room - Math.abs(v);
  if (p <= 0 || q <= 0) return;
  const ahead = (b.vx * c + b.vz * s) * Math.sign(u),
    aside = (b.vz * c - b.vx * s) * Math.sign(v);
  // Someone deep in the box came in by the end that moves.
  const speed = Math.max(p < 1.4 ? ahead : 0, q < 0.45 ? aside : 0);
  // The nearest way out.
  const [e, f] = q < p ? [0, Math.sign(v) || 1] : [Math.sign(u) || 1, 0];
  return { speed, deep: Math.min(p, q), out: [c * e - s * f, s * e + c * f] as const };
}

/** A bicycle without anyone on it falls over and slides until it lies still. */
export function sliding({
  level,
  hold,
  luck,
}: {
  level(x: number, z: number): number;
  hold(x: number, z: number, room: number): readonly [number, number];
  luck(): number;
}) {
  return (b: Toppled, dt: number, cars: readonly Block[]) => {
    const side = Math.sign(b.roll) || 1;
    if (Math.abs(b.roll) < 1.32) {
      b.fall += (gravity / 0.6) * Math.sin(b.roll + side * 0.12) * dt;
      b.roll += b.fall * dt;
      if (Math.abs(b.roll) >= 1.32) {
        b.roll = side * 1.32;
        // It bounces once.
        b.fall *= -0.22;
        if (Math.abs(b.fall) > 0.5) b.roll -= side * 0.01;
      }
    }
    for (const car of cars) {
      const hit = meets(car, b.x, b.z, 0.35);
      if (!hit) continue;
      const { deep, out } = hit;
      b.x += out[0] * deep;
      b.z += out[1] * deep;
      const into = Math.min(0, (b.vx - car.vx) * out[0] + (b.vz - car.vz) * out[1]);
      b.vx -= out[0] * into;
      b.vz -= out[1] * into;
      if (hit.speed > 0.3 && Math.hypot(b.vx, b.vz) < Math.hypot(car.vx, car.vz)) {
        b.spin += (luck() - 0.5) * 3;
        b.bent = Math.min(1, b.bent + hit.speed * 0.03);
      }
    }
    const speed = Math.hypot(b.vx, b.vz),
      slower = Math.max(0, speed - (Math.abs(b.roll) > 1 ? 4.6 : 1.5) * dt) / (speed || 1);
    b.vx *= slower;
    b.vz *= slower;
    b.spin *= 1 - Math.min(1, 2.2 * dt);
    const [x, z] = [b.x + b.vx * dt, b.z + b.vz * dt],
      [p, q] = hold(x, z, 0.3);
    if (p !== x || q !== z) b.vx = b.vz = 0;
    b.x = p;
    b.z = q;
    b.heading += b.spin * dt;
    b.y = level(b.x, b.z);
    // The wheels spin on in the air.
    b.whirl *= 1 - Math.min(1, 0.55 * dt);
    b.rolled += b.whirl * dt;
  };
}
