import { ease, turnBetween } from "../driving/springs.ts";
import type { Point } from "../geo.ts";

/** A car on the ground: its middle, its way, and half of its length and width. */
export type Box = readonly [x: number, z: number, heading: number, long: number, wide: number];
/** What someone on foot meets. */
export type Ways = {
  /** The nearest place with so much room to walls, posts and fences. */
  hold(x: number, z: number, room: number): Point;
  /** Whether nobody can be there: in a building, or in water. */
  shut(x: number, z: number): boolean;
  /** How high someone stands there who comes from a height. */
  floor(x: number, z: number, y: number): number;
  /** Whether a stair or a porch is in the way of a body at a height. */
  blocked(x: number, z: number, y: number): boolean;
  /** The cars around. */
  cars(x: number, z: number): readonly Box[];
};
/** What the player asks for: a direction, how hard, from 0 to 1, and whether to sprint. */
export type Wish = {
  way: number;
  push: number;
  sprint: boolean;
  /** The same as whoever rides takes it, from -1 to 1: the pedals or the brakes, and the bars to the right. */
  ahead?: number;
  aside?: number;
};

/** Metres a second at a walk, a jog and a sprint, for a grown person. */
export const paces = { walk: 1.45, jog: 3.15, sprint: 5.9 };
const girth = 0.27,
  gravity = 9.81,
  // Enough to come over a low fence.
  leap = 3.1;
/** How far someone may drop without a jump, like over the edge of a balcony. */
const drop = 1;

/** How fast a push on the stick asks to go. */
export function paceFor({ push, sprint }: Wish) {
  if (push < 0.08) return 0;
  if (sprint) return paces.sprint;
  if (push < 0.55) return paces.walk * Math.max(0.55, push / 0.55);
  return paces.walk + (paces.jog - paces.walk) * Math.min(1, (push - 0.55) / 0.3);
}

/**
 * Takes something from one place of the ground to another one, around whatever is there. Nothing
 * comes up a step that is higher than `climb`.
 */
export function passage(ways: Ways, girth: number, climb = Infinity) {
  return (from: Point, to: Point, y: number, airborne = false): Point => {
    // Whoever jumps comes over fences and bushes.
    let [u, v] = airborne ? to : ways.hold(...to, girth);
    for (const [cx, cz, way, long, wide] of ways.cars(u, v)) {
      const c = Math.cos(way),
        s = -Math.sin(way);
      const a = (u - cx) * c + (v - cz) * s,
        b = (v - cz) * c - (u - cx) * s;
      const p = long + girth - Math.abs(a),
        q = wide + girth - Math.abs(b);
      if (p <= 0 || q <= 0) continue;
      const [e, f] = q < p ? [0, Math.sign(b || 1) * q] : [Math.sign(a || 1) * p, 0];
      u += c * e - s * f;
      v += s * e + c * f;
    }
    const stands = (p: number, q: number) => {
      if ((ways.shut(p, q) && !ways.shut(...from)) || ways.blocked(p, q, y)) return false;
      const floor = ways.floor(p, q, y);
      return floor <= y + climb && (airborne || floor > y - drop);
    };
    // Along whichever side is free.
    const sides: Point[] = [[u, v], [u, from[1]], [from[0], v]];
    return sides.find((side) => stands(...side)) ?? from;
  };
}

/** Someone who walks and runs where the player wants, and never through a thing. */
export function stroller(x: number, z: number, heading: number, ways: Ways) {
  const me = {
    x,
    z,
    heading,
    /** The height of the feet, and how fast they rise. */
    y: ways.floor(x, z, Infinity),
    rise: 0,
    airborne: false,
    /** Metres a second over the ground. */
    pace: 0,
    /** How fast it turns, in radians a second to the left. */
    turning: 0,
    /** How hard the last landing was, in metres per second, until it is asked. */
    landed: 0,
    /** Rides a bicycle. */
    astride: false,
  };
  const pass = passage(ways, girth);
  return {
    me,
    /** Springs off the ground, if the feet are on it. */
    jump() {
      if (me.airborne) return;
      me.airborne = true;
      me.rise = leap;
    },
    advance(dt: number, wish: Wish) {
      const asked = paceFor(wish);
      const off = asked ? turnBetween(me.heading, wish.way) : 0;
      // Nobody turns round at a run.
      const target = asked * (Math.abs(off) > 0.6 ? Math.max(0.12, Math.cos(Math.min(Math.PI / 2, Math.abs(off) - 0.6))) : 1);
      const nimble = me.airborne ? 1 : 11 - 6.5 * Math.min(1, me.pace / paces.sprint);
      const turn = Math.max(-nimble, Math.min(nimble, off * 9));
      me.turning += (turn - me.turning) * ease(16, dt);
      const by = me.turning * dt;
      me.heading = turnBetween(0, me.heading + (Math.abs(by) > Math.abs(off) && asked ? off : by));
      if (!me.airborne) {
        const rate = target > me.pace ? (me.pace > paces.jog ? 4.5 : 8) : 13;
        me.pace += Math.max(-rate * dt, Math.min(rate * dt, target - me.pace));
        if (!asked && me.pace < 0.05) me.pace = 0;
      }
      const far = me.pace * dt,
        steps = Math.max(1, Math.ceil(far / 0.09));
      const [x, z] = [me.x, me.z];
      const c = Math.cos(me.heading),
        s = -Math.sin(me.heading);
      for (let i = 0; i < steps; i++) [me.x, me.z] = pass([me.x, me.z], [me.x + (c * far) / steps, me.z + (s * far) / steps], me.y, me.airborne);
      // Whoever runs against a wall comes to a stop.
      if (dt > 0 && far > 0) {
        const done = Math.hypot(me.x - x, me.z - z) / dt;
        if (done < me.pace * 0.7) me.pace += (Math.max(done, 0) - me.pace) * ease(10, dt);
      }
      const floor = ways.floor(me.x, me.z, me.y);
      if (me.airborne || floor < me.y - 0.5) {
        me.airborne = true;
        me.rise -= gravity * dt;
        me.y += me.rise * dt;
        if (me.rise <= 0 && me.y <= floor) {
          me.landed = -me.rise;
          Object.assign(me, { y: floor, rise: 0, airborne: false });
        }
      } else me.y = floor;
    },
  };
}
export type Stroller = ReturnType<typeof stroller>;
