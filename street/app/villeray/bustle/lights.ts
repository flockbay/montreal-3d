import type { Point } from "../geo.ts";

/** x, z, heading of the lamps, on a main street, and which half of the turns it belongs to. */
export type Signal = readonly number[];
export type Colour = "green" | "yellow" | "red";
export type Turn = {
  /** Where in the cycle this crossing is when the clock starts. */
  late: number;
  signals: Signal[];
  /** Those that were knocked over. With one of them gone, everyone stops at the line and takes turns. */
  dark?: ReadonlySet<Signal>;
};
/** Whether the lights of a crossing no longer tell who goes. */
export const blind = ({ dark }: Turn) => Boolean(dark?.size);

const green = 17,
  yellow = 3,
  pause = 2;
const half = green + yellow + pause;
/** Seconds from the moment that people may set out until the cars across get their green. */
export const crossingTime = half;
/** How long a light takes until it is the same again. */
export const cycle = half * 2;

/** Seconds since the green of a group began. */
const since = ({ late }: Turn, group: number, clock: number) =>
  (((clock + late + (group ? 0 : half)) % cycle) + cycle) % cycle;

export function colourOf(turn: Turn, group: number, clock: number): Colour {
  const t = since(turn, group, clock);
  return t < green ? "green" : t < green + yellow ? "yellow" : "red";
}

/** Seconds left for people to walk along with a green light. */
export const walkLeft = (turn: Turn, group: number, clock: number) =>
  Math.max(0, green + yellow + pause - since(turn, group, clock));

/** Seconds at the end of it during which the hand blinks, so that nobody sets out any more, and the last with a hand that stays. */
const blinking = 9,
  over = 2;
export type Figure = "walk" | "blinking" | "hand";
/** What the walking signal beside a light shows. */
export function figureOf(turn: Turn, group: number, clock: number): Figure {
  const left = walkLeft(turn, group, clock);
  return left > blinking ? "walk" : left > over ? "blinking" : "hand";
}

/** Which half of the turns lets those pass who travel this way. */
export function groupFor({ signals }: Turn, heading: number) {
  let best = 0,
    group = 1;
  for (const [, , facing, , go] of signals) {
    // Both ways along a street have their green together, and the street across it the other one.
    const along = Math.abs(Math.cos(heading - facing)),
      over = Math.abs(Math.sin(heading - facing));
    const most = Math.max(along, over);
    if (most > best) {
      best = most;
      group = along > over ? go : 1 - go;
    }
  }
  return group;
}

/** Whether two crossings side by side name the two halves of their turns the other way round. */
function swapped(a: Turn, b: Turn) {
  let votes = 0;
  for (const [, , one, , group] of a.signals)
    for (const [, , other, , theirs] of b.signals) {
      const along = Math.abs(Math.cos(one - other));
      if (along > 0.9 || along < 0.3) votes += along > 0.9 === (group === theirs) ? -1 : 1;
    }
  return votes > 0;
}

/** Gives every signal to its crossing. Crossings side by side take their turns together. */
export function turnsAt(nodes: Point[], signals: readonly Signal[]) {
  const turns = new Map<number, Turn>();
  for (const s of signals) {
    let best = -1,
      least = 32;
    nodes.forEach(([x, z], n) => {
      const d = Math.hypot(x - s[0], z - s[1]);
      if (d < least) {
        least = d;
        best = n;
      }
    });
    if (best < 0) continue;
    if (!turns.has(best)) turns.set(best, { late: 0, signals: [] });
    turns.get(best)!.signals.push(s);
  }
  const lit = [...turns.keys()];
  const settled = new Set<number>();
  for (const n of lit) {
    if (settled.has(n)) continue;
    turns.get(n)!.late = (Math.abs(nodes[n][0] * 0.053 + nodes[n][1] * 0.071) * 10) % cycle;
    const row = [n];
    while (row.length) {
      const m = row.pop()!;
      if (settled.has(m)) continue;
      settled.add(m);
      for (const o of lit)
        if (
          !settled.has(o) &&
          Math.hypot(nodes[o][0] - nodes[m][0], nodes[o][1] - nodes[m][1]) < 40
        ) {
          const [mine, theirs] = [turns.get(m)!, turns.get(o)!];
          theirs.late = swapped(mine, theirs) ? (mine.late + half) % cycle : mine.late;
          row.push(o);
        }
    }
  }
  return turns;
}
