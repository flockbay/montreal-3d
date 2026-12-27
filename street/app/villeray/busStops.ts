import { axisPoint, lengthOf } from "./axes.ts";
import type { Point } from "./geo.ts";

type Row = readonly number[];
/** The post of a stop: its place, the way to the road, and how far along the kerb its shelter stands, if it has one. */
export type Stop = number[];
type Street = readonly [points: Point[], right: number, left: number, ...rest: unknown[]];
type Streets = {
  axes: readonly Street[];
  crosswalks: readonly Point[][];
} & Partial<Record<(typeof standing)[number], readonly Row[]>>;

const standing = ["lamps", "signals", "stops", "hydrants", "poles", "post", "racks", "bins"] as const;
/** Metres from the middle of a crosswalk to a post, to the end of a shelter and to a bus that waits. */
const clear = { post: 4.5, shelter: 3.6, bus: 2.6 };
/** How far along the kerb a stop moves at most. */
const most = 24;
const bus = 12.5;

/** How near a straight piece comes to a place. */
function off([x, z]: Point, [a, b]: Point, [c, d]: Point) {
  const [u, v] = [c - a, d - b];
  const t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1)));
  return Math.hypot(a + u * t - x, b + v * t - z);
}
const offLine = (p: Point, line: Point[]) => line.slice(1).reduce((least, to, i) => Math.min(least, off(p, line[i], to)), Infinity);

/** The street that a stop belongs to: its number, how far along and how far to the right. */
function beside(axes: readonly Street[], x: number, z: number) {
  let best: { street: Street; s: number; aside: number } | undefined;
  for (const street of axes) {
    let along = 0;
    const [points] = street;
    for (let i = 1; i < points.length; i++) {
      const [[a, b], [c, d]] = [points[i - 1], points[i]];
      const long = Math.hypot(c - a, d - b) || 1,
        [u, v] = [(c - a) / long, (d - b) / long];
      const s = (x - a) * u + (z - b) * v,
        aside = (z - b) * u - (x - a) * v;
      if (s > -1 && s < long + 1 && Math.abs(aside) < Math.abs(best?.aside ?? 16)) best = { street, s: along + s, aside };
      along += long;
    }
  }
  return best;
}

/**
 * Moves the stops along the kerb until nobody who crosses the street has the post, the shelter or a
 * bus that waits there in their way.
 */
export function clearStops(stops: Stop[], streets: Streets) {
  const things = standing.flatMap((kind) => streets[kind] ?? []);
  for (const stop of stops) {
    const [x, z, out, shelter = 0] = stop;
    const here = beside(streets.axes, x, z);
    if (!here) continue;
    const { street, s, aside } = here,
      [points, right, left] = street,
      side = Math.sign(aside),
      // Beyond the kerb where it is not drawn in for a crossing.
      kerb = Math.max(Math.abs(aside), (side > 0 ? right : left) + 0.55) * side,
      long = lengthOf(points);
    // Buses come along with the kerb on their right.
    const [u, v] = [Math.sin(out), Math.cos(out)];
    const reach = most + bus + 8;
    const about = (u: number, v: number, room: number) => Math.abs(u - x) < room && Math.abs(v - z) < room;
    // No crosswalk is longer than this.
    const crossed = streets.crosswalks.filter((line) => about(...line[0], reach + 50) && offLine([x, z], line) < reach),
      near = things.filter((t) => about(t[0], t[1], reach));
    const suits = ([px, pz]: Point, along: number) => {
      const at = (ahead: number, road = 0): Point => [px + u * ahead + Math.cos(out) * road, pz + v * ahead - Math.sin(out) * road];
      const covers = along ? [along - 1.9, along, along + 1.9].map((d) => at(d)) : [];
      return (
        crossed.every(
          (line) =>
            offLine([px, pz], line) >= clear.post &&
            covers.every((p) => offLine(p, line) >= clear.shelter) &&
            [0, 3, 6, 9, bus].every((back) => offLine(at(-back, 2), line) >= clear.bus),
        ) &&
        (px === x || near.every((t) => Math.hypot(t[0] - px, t[1] - pz) > 0.9)) &&
        near.every((t) => covers.every(([a, b]) => (along === shelter && px === x) || Math.hypot(t[0] - a, t[1] - b) > 1.4))
      );
    };
    let best: { spot: Point; along: number } | undefined;
    for (let far = 0; far <= most && !best; far += 0.5)
      for (const way of far ? [1, -1] : [1]) {
        const at = s + way * far;
        if (at < 3 || at > long - 3) continue;
        const spot: Point = far ? axisPoint(points, at, kerb) : [x, z];
        const along = [shelter, -shelter].find((along) => suits(spot, along));
        if (along !== undefined) best ??= { spot, along };
      }
    if (!best) continue;
    [stop[0], stop[1]] = best.spot.map((v) => Math.round(v * 100) / 100);
    if (shelter) stop[3] = best.along;
  }
  return stops;
}
