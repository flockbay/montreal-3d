import type { Point } from "../geo.ts";
import type { Vec } from "./tumbling.ts";

/** Something tall that is hit at its foot. */
export type Felling = {
  /** The middle of its foot on the ground. */
  foot: Readonly<Vec>;
  tall: number;
  /** The way it falls, one metre long. */
  way: Point;
  /** How fast the car met it, in metres per second. */
  hard: number;
  /** The heading of what sticks out on one side, which rolls out from under it. */
  arm?: number;
  /** Half of its thickness where it lies. */
  thick?: number;
  /** It stays on its foot and only leans so far, from an angle at which it leant before. */
  lean?: number;
  from?: number;
};

const gravity = 9.81,
  bounce = 0.24;
const smooth = (t: number) => t * t * (3 - 2 * t);
/** The shortest turn that brings an arm to one side of the way it falls. */
function rollOut(arm: number, [x, z]: Point) {
  const off = arm - Math.atan2(-z, x);
  const turn = (to: number) => Math.atan2(Math.sin(to - off), Math.cos(to - off));
  const [left, right] = [turn(Math.PI / 2), turn(-Math.PI / 2)];
  return Math.abs(left) < Math.abs(right) ? left : right;
}

/**
 * How far from upright something tall comes to rest that falls over a foot: against a wall so many
 * metres away, or on the highest of what `level` finds under it.
 */
export function leanOn(foot: Readonly<Vec>, way: Point, tall: number, level: (x: number, z: number) => number, wall = Infinity) {
  let angle = wall < tall ? Math.asin(wall / tall) : Math.PI / 2;
  const reach = tall * Math.sin(angle);
  for (let s = 1; s <= reach; s += 0.5)
    angle = Math.min(angle, Math.PI / 2 - Math.atan2(level(foot[0] + way[0] * s, foot[2] + way[1] * s) - foot[1], s));
  return angle;
}

/** The fall of something tall over its foot, which slides along with the push, or how it leans and stays. */
export function falls({ foot, tall, way, hard, arm, thick = 0.1, lean, from = 0 }: Felling) {
  const start = [...foot] as Vec;
  const roll = arm === undefined || lean !== undefined ? 0 : rollOut(arm, way);
  let turning = lean === undefined ? 0.5 + Math.min(1.1, hard * 0.045) : 0,
    slide = lean === undefined ? Math.min(6, hard * 0.32) : 0,
    rest: number | undefined,
    room: number | undefined,
    age = 0;
  const one = {
    foot: [...foot] as Vec,
    way,
    tall,
    /** It stays on its foot. */
    stays: lean !== undefined,
    /** How far it is from upright, in radians. */
    angle: from,
    /** Goes on for a moment. `rests` says how far it can fall. Says whether it still moves. */
    go(dt: number, level: (x: number, z: number) => number, wall?: () => number | undefined) {
      age += dt;
      if (lean !== undefined) {
        const t = Math.min(1, age / 1.6);
        one.angle = lean - (lean - from) * (1 - t) ** 2 * Math.cos(t * 9);
        return t < 1;
      }
      const many = Math.max(1, Math.ceil(dt * 120)),
        step = dt / many;
      if (room === undefined) {
        const found = wall?.() ?? Infinity;
        room = found < tall ? found : Infinity;
      }
      for (let i = 0; i < many; i++) {
        // The foot stops short of a house.
        slide = room > 0.35 ? Math.max(0, slide - 5.5 * step) : 0;
        room -= slide * step;
        one.foot[0] += way[0] * slide * step;
        one.foot[2] += way[1] * slide * step;
        turning += ((1.5 * gravity) / tall) * Math.sin(one.angle) * step;
        one.angle += turning * step;
        // Where it will lie is settled once, as late as possible.
        if (rest === undefined && one.angle > 0.3) rest = leanOn(one.foot, way, tall, level);
        const most = Math.min(rest ?? Infinity, room < Infinity ? Math.asin(Math.max(0, room) / tall) : Infinity);
        if (one.angle < most) continue;
        one.angle = most;
        // Close to upright it hardly springs back, or it would fall over the other way.
        turning = -Math.min(turning * bounce, Math.sqrt((3 * gravity) / tall) * Math.sin(most / 2));
        slide *= 0.5;
        if (-turning < 0.12) return false;
      }
      one.foot[1] = level(one.foot[0], one.foot[2]);
      return age < 12;
    },
    /** Where a point goes that was at `p` while it stood. */
    carry(p: Readonly<Vec>, to: Vec = [0, 0, 0]): Vec {
      const share = lean === undefined ? smooth(Math.min(1, one.angle / Math.max(0.3, rest ?? Math.PI / 2))) : 0,
        turn = roll * share;
      const [x, y, z] = [p[0] - start[0], p[1] - start[1], p[2] - start[2]],
        c = Math.cos(turn),
        s = Math.sin(turn),
        u = x * c + z * s,
        w = z * c - x * s;
      const ahead = u * way[0] + w * way[1],
        up = Math.cos(one.angle),
        over = Math.sin(one.angle);
      const far = ahead * up + y * over - ahead;
      to[0] = one.foot[0] + u + way[0] * far;
      to[1] = one.foot[1] + y * up - ahead * over + thick * over * share;
      to[2] = one.foot[2] + w + way[1] * far;
      return to;
    },
    /** The way a side faces that faced `n` while it stood. */
    face(n: Readonly<Vec>, to: Vec = [0, 0, 0]): Vec {
      const [a, b] = [one.carry([start[0] + n[0], start[1] + n[1], start[2] + n[2]], to), one.carry(start)];
      for (let i = 0; i < 3; i++) to[i] = a[i] - b[i];
      return to;
    },
  };
  return one;
}
export type Fall = ReturnType<typeof falls>;
/** Where its top is. */
export const topOf = (one: Fall): Vec => {
  const [x, y, z] = one.foot,
    long = one.tall * Math.sin(one.angle);
  return [x + one.way[0] * long, y + one.tall * Math.cos(one.angle) + 0.1, z + one.way[1] * long];
};
