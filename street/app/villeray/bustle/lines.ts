import type { Calendar } from "./busTimes.ts";
import type { Chore } from "../chores.ts";
import type { Point } from "../geo.ts";
import { headingAt, path, pointAt, turnBetween, type Path } from "./path.ts";
import type { Lane, Turning } from "./streets.ts";

/** One way that a bus line takes through the city. */
export type BusLine = { index: number; number: string; name: string; way: Path };
/** The file of the lines: rows of a number, a name, a direction, and a first place with the steps from there. */
export type LinesFile = { calendar: Calendar; lines: [number: string, name: string, sign: string, corners: number[]][] };
/** Where a lane lies on the way of a line, in metres from its start. */
export type Served = { line: BusLine; s: number };
export type LinesHere = ReadonlyMap<Lane, readonly Served[]>;

/** The lines of a file, seen from the middle of a map that lies somewhere in the city. */
export function busLines({ lines }: LinesFile, [x0, z0]: Point = [0, 0]): BusLine[] {
  return lines.map(([number, name, , corners], index) => {
    let [x, z] = [-x0, -z0];
    const points: Point[] = [];
    for (let i = 0; i < corners.length; i += 2) points.push([(x += corners[i]), (z += corners[i + 1])]);
    return { index, number, name, way: path(points) };
  });
}

/** Metres between the places by which lanes and lines are compared, how far apart they may lie, and how askew. */
const apart = 12,
  beside = 16,
  askew = 0.6;
const cell = 20;
const key = (i: number, j: number) => i * 65536 + j;

/** Which lines go along each lane. */
export function* linesAlong(lanes: readonly Lane[], lines: readonly BusLine[]): Chore<Map<Lane, Served[]>> {
  type Spot = { x: number; z: number; heading: number; lane: number; k: number };
  const squares = new Map<number, Spot[]>(),
    many: number[] = [];
  let [west, north, east, south] = [Infinity, Infinity, -Infinity, -Infinity];
  lanes.forEach(({ drive }, lane) => {
    const n = (many[lane] = Math.max(2, Math.ceil(drive.long / apart)));
    for (let k = 0; k < n; k++) {
      const s = ((k + 0.5) / n) * drive.long,
        [x, z] = pointAt(drive, s),
        at = key(Math.floor(x / cell), Math.floor(z / cell));
      const spot = { x, z, heading: headingAt(drive, s), lane, k };
      if (squares.has(at)) squares.get(at)!.push(spot);
      else squares.set(at, [spot]);
      [west, north, east, south] = [Math.min(west, x), Math.min(north, z), Math.max(east, x), Math.max(south, z)];
    }
  });
  const found = new Map<Lane, Served[]>();
  for (const line of lines) {
    yield;
    const { points, at, long } = line.way;
    /** For each lane that the line comes along, where it passes each of its places. */
    const met = new Map<number, Map<number, number>>();
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      if (Math.max(a[0], b[0]) < west || Math.min(a[0], b[0]) > east || Math.max(a[1], b[1]) < north || Math.min(a[1], b[1]) > south) continue;
      const heading = Math.atan2(a[1] - b[1], b[0] - a[0]);
      for (let s = at[i - 1]; s < at[i]; s += apart / 2) {
        const [x, z] = pointAt(line.way, s),
          [u, v] = [Math.floor(x / cell), Math.floor(z / cell)];
        for (let p = u - 1; p <= u + 1; p++)
          for (let q = v - 1; q <= v + 1; q++)
            for (const spot of squares.get(key(p, q)) ?? []) {
              if (Math.hypot(spot.x - x, spot.z - z) > beside || Math.abs(turnBetween(spot.heading, heading)) > askew) continue;
              if (!met.has(spot.lane)) met.set(spot.lane, new Map());
              const own = met.get(spot.lane)!;
              if (!own.has(spot.k)) own.set(spot.k, s);
            }
      }
    }
    for (const [lane, passed] of met) {
      if (passed.size < many[lane] * 0.75) continue;
      const s = Math.min(long, ...passed.values());
      if (!found.has(lanes[lane])) found.set(lanes[lane], []);
      found.get(lanes[lane])!.push({ line, s });
    }
  }
  return found;
}

/**
 * The turn that keeps a bus on its line, and where on the line that brings it. Where a short piece of
 * the way is missing it looks some crossings ahead. Of lanes side by side it takes the one with the stops.
 */
export function nextOnLine(lines: LinesHere, lane: Lane, { line, s }: Served): { turning: Turning; served: Served } | undefined {
  const on = (lane: Lane, after: number) => lines.get(lane)?.find((other) => other.line === line && other.s > after);
  // Coming back to its line it kept to where it left it, and the lane tells how far it is by now.
  const here = on(lane, s);
  if (here && here.s < s + 1200) s = here.s;
  let edge: { lane: Lane; first?: Turning; gone: number }[] = [{ lane, gone: lane.drive.long }];
  const seen = new Set([lane]);
  for (let depth = 0; depth < 3; depth++) {
    let best: { turning: Turning; served: Served } | undefined,
      least = Infinity;
    const further: typeof edge = [];
    for (const { lane, first, gone } of edge)
      for (const turning of [...lane.turns, ...lane.forBuses]) {
        const start = first ?? turning,
          served = on(turning.into, s + 1);
        const cost = served && served.s + (turning.into.outer ? 0 : 30);
        // A line that comes by again much later is not the way on.
        if (cost !== undefined && cost < least && cost < s + gone + 400) {
          // Until it is back on its way, it keeps to where it left it.
          best = { turning: start, served: depth ? { line, s } : served! };
          least = cost;
        }
        if (seen.has(turning.into)) continue;
        seen.add(turning.into);
        further.push({ lane: turning.into, first: start, gone: gone + turning.into.drive.long });
      }
    if (best) return best;
    edge = further;
  }
}
