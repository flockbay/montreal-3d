import * as T from "three";
import { frontageFrame, strides, type Drawing } from "../facades.ts";
import { yardRun, yardRuns, type Streets } from "../joinery.ts";
import { trimKey } from "../trims.ts";
import type { YardRun } from "../yardBars.ts";
import type { Wall } from "./obstacles.ts";

type Height = (x: number, z: number) => number;
/** A car passes under what is higher than its hood, and over what is lower than its floor. */
const hood = 1.1,
  floor = 0.35;

/** A railing or a post that stands on the ground, by the name of what a blow takes off its front. */
export type Low = { key: string; kind: "rail" | "post"; line: [number, number, number, number]; tall: number };
/** Stairs and porches, which stand, the fences, low walls and hedges of the yards, and low railings and posts. */
export type Fronts = { walls: Wall[]; yards: YardRun[]; low: Low[] };

/** What stands before these fronts and stops a car, as lines on the ground: stairs, porches and fences. */
export function frontSolids(
  drawings: Drawing[],
  ground: Height,
  streets: Streets,
  height: Height,
): Fronts {
  const p = new T.Vector3(),
    q = new T.Vector3();
  const found: Fronts = { walls: [], yards: [], low: [] };
  for (const d of drawings) {
    const frame = frontageFrame(
      d,
      ground((d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2),
    );
    const line = (a: number[], b: number[]): [number, number, number, number] => {
      p.set(a[0], 0, a[2]).applyMatrix4(frame);
      q.set(b[0], 0, b[2]).applyMatrix4(frame);
      return [p.x, p.z, q.x, q.z];
    };
    /** The side of something that a walker steps onto. */
    const edge = (a: number[], b: number[]): Wall => [...line(a, b), undefined, true];
    const steps = strides(d).flatMap(({ a, b }) =>
      Math.min(a[0][1], b[0][1]) > hood
        ? []
        : [edge(a[0], b[0]), edge(a[1], b[1]), edge(a[0], a[1])],
    );
    const porches = d.boxes.flatMap(([x, y, z, w, h, depth, , tilt]) => {
      const front = z + depth / 2;
      if (tilt || front < 0.4 || y - h / 2 > hood || y + h / 2 < floor)
        return [];
      const [left, right] = [x - w / 2, x + w / 2];
      return [
        edge([left, 0, front], [right, 0, front]),
        edge([left, 0, 0], [left, 0, front]),
        edge([right, 0, 0], [right, 0, front]),
      ];
    });
    found.walls.push(...steps, ...porches);
    for (const [n, [kind, , , , , ...rest]] of (d.parts ?? []).entries()) {
      if (kind !== "rail" && kind !== "post") continue;
      const [x, y, z, u, v, w, tall] = rest as number[];
      if (Math.min(y, v) > floor) continue;
      found.low.push({ key: trimKey(frame, [kind, n]), kind, line: line([x, y, z], [u, v, w]), tall: kind === "rail" ? tall : 2 });
    }
    for (const part of d.yard ?? [])
      for (const [a, b] of yardRuns(part, d, frame, streets, height)) found.yards.push(yardRun(part, frame, a, b));
  }
  return found;
}
