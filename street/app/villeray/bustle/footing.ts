import { turnBy, type Pose } from "./moves.ts";

/** How high the ground is at a place. */
export type Underfoot = (x: number, z: number) => number;
/** How a foot stands: the height under it, and how the ground rises ahead of it and to its right. */
export type Sole = { height: number; ahead: number; right: number };

/** Metres from the ankle to the heel, to the ball of the foot and to its sides. */
const heel = 0.05,
  ball = 0.14,
  half = 0.045;
/** What rises more than this under one foot is a step and no slope. */
const steepest = 0.36;

/** What a foot with its ankle at a place stands on. Half over the edge of a step, it stands on the step. */
export function soleOn(level: Underfoot, x: number, z: number, heading: number): Sole {
  const c = Math.cos(heading),
    s = Math.sin(heading);
  const back = level(x - c * heel, z + s * heel),
    front = level(x + c * ball, z - s * ball);
  const ahead = (front - back) / (heel + ball);
  if (Math.abs(ahead) > steepest) return { height: Math.max(back, front), ahead: 0, right: 0 };
  const height = back + ahead * heel;
  const right = (level(x + s * half, z + c * half) - level(x - s * half, z - c * half)) / (2 * half);
  return { height, ahead, right: Math.abs(right) > steepest ? 0 : right };
}

/** How much of a foot is down, by the height of its ankle over what it stands on. */
export const down = (ankle: number) => {
  const t = Math.max(0, Math.min(1, (0.24 - ankle) / 0.11));
  return t * t * (3 - 2 * t);
};
/** How high the body goes over two feet at different heights: near the lower one, so that both reach. */
export const between = (a: number, b: number) => Math.min(a, b) * 0.62 + Math.max(a, b) * 0.38;

/** Lays a foot and its toes along the ground, by a share from 0 to 1. */
export function layFoot({ turns }: Pose, bones: readonly number[], { ahead, right }: Pick<Sole, "ahead" | "right">, share: number) {
  const pitch = (Math.atan(ahead) * share) / 2,
    roll = (Math.atan(right) * share) / 2;
  if (Math.abs(pitch) + Math.abs(roll) < 0.002) return;
  for (const b of bones) {
    // The toes go up about the axis to the right, and the right side about the way ahead.
    turnBy(turns, b * 4, 0, 0, Math.sin(pitch), Math.cos(pitch));
    turnBy(turns, b * 4, -Math.sin(roll), 0, 0, Math.cos(roll));
  }
}
