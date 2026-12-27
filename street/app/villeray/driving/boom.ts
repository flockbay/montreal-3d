import type { Point } from "../geo.ts";
import { ease } from "./springs.ts";

/** What stands between a camera and the one it follows, each as a share of the way from them to it. */
export type Between = {
  /** How far a look goes before a wall ends it. */
  sight(from: Point, to: Point): number;
  /** Where the first trunk or post begins that leaves less than so much room beside the look. */
  posts(from: Point, to: Point, room: number): number;
};

/** How far the eye stays from a wall, in metres, and how close it may come at all, as a share. */
const room = 0.35,
  least = 0.12;
/** Looks beside the eye that see a wall come: how far aside in metres, and how much each counts. */
const feelers = [
  [0.8, 0.5],
  [1.5, 0.22],
] as const;
/** How soon it comes closer for a wall, and for a post and back again, in shares a second. */
const quick = 14,
  calm = 3;
/** The most it moves for a post, and back, in metres a second. */
const steady = 1.2,
  back = 3.5;

/**
 * The arm that a camera hangs on behind someone. It only grows shorter and longer, so what the camera
 * passes never pushes it aside: it gives way to a wall that comes, and lets a trunk go by.
 */
export function boom() {
  let share = 1;
  return {
    /** How much of the arm is out now, from 0 to 1. */
    reach(dt: number, world: Between, from: Point, to: Point, most = 1) {
      const dx = to[0] - from[0],
        dz = to[1] - from[1],
        long = Math.hypot(dx, dz) || 1;
      const look = (aside: number) => world.sight(from, [to[0] - (dz / long) * aside, to[1] + (dx / long) * aside]);
      const ends = Math.min(look(0), look(room), look(-room));
      const wall = Math.min(ends < 1 ? Math.max(least, ends - 0.2 / long) : 1, most < 1 ? Math.max(least, most) : 1);
      const felt = Math.min(...feelers.map(([aside, counts]) => 1 - (1 - Math.min(look(aside), look(-aside))) * counts));
      const free = Math.min(wall, felt);
      const post = world.posts(from, to, 0.2);
      // One right behind their back cannot be kept out of the picture.
      const clear = post > 0.4 && post < 1 ? Math.min(free, post) : free;
      if (share > free) share += (free - share) * ease(quick, dt);
      else {
        const by = (clear - share) * ease(calm, dt);
        share += Math.max((-steady * dt) / long, Math.min((back * dt) / long, by));
      }
      return share;
    },
  };
}
