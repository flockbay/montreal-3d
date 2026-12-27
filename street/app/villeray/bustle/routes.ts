import type { Chore } from "../chores.ts";
import { headingAt, nearestOn, pointAt, type Path } from "./path.ts";
import type { Lane, Turning } from "./streets.ts";

type Halves = readonly [long: number, wide: number];
/** Trucks, buses and ambulances. They keep to the main streets. */
export const isLarge = ([long]: Halves) => long > 3;
/** Nothing else on the road is as long as a city bus. */
export const isBus = ([long]: Halves) => long > 5.2;

const onRight = (way: Path, s: number, x: number, z: number) => {
  const [u, v] = pointAt(way, s),
    heading = headingAt(way, s);
  return (x - u) * Math.sin(heading) + (z - v) * Math.cos(heading) > 0;
};
/** How far into a lane a bus stands when all of it is out of the crossing. */
const whole = 13;

/** The lanes along which a bus has a stop, and how far along each. */
export function* busLanes(lanes: Lane[], stops: readonly (readonly number[])[]): Chore<Map<Lane, number[]>> {
  const served = new Map<Lane, number[]>();
  for (const [x, z] of stops) {
    yield;
    let best: Lane | undefined,
      along = 0,
      least = 11;
    for (const lane of lanes) {
      const { s, off } = nearestOn(lane.drive, x, z);
      if (off < least && onRight(lane.drive, s, x, z)) [best, along, least] = [lane, Math.max(s, Math.min(whole, lane.drive.long)), off];
    }
    if (best) served.set(best, [...(served.get(best) ?? []), along].sort((a, b) => a - b));
  }
  return served;
}
/** Whether something of that size begins its way in a lane. Buses do where their lines or their stops are. */
export const suits = (size: Halves, lane: Lane, served: Pick<ReadonlyMap<Lane, unknown>, "has">) =>
  isBus(size) ? served.has(lane) : !isLarge(size) || lane.main;

/** Radians from which a turn leads back along the lane that it came from, into whoever waits behind. */
const hairpin = 2.2;
/** Metres of a street without another way out from which as many turn into it as into any other. Fewer live on a shorter one. */
const quiet = 400;
/** How much of the usual traffic a street draws: little where it ends and everyone has to come back. */
const draws = ({ turns, drive }: Lane) => (turns.every(({ turn }) => Math.abs(turn) > 2.6) ? Math.min(1, drive.long / quiet) : 1);
/** How gladly someone takes a turn: straight on and along main streets, above all in a truck. Nobody turns back round a sharp corner who can go on. */
export const liking = ({ turn, into }: Turning, size: Halves) => {
  if (Math.abs(turn) > hairpin) return 0;
  const straight = Math.abs(turn) < 0.5;
  return draws(into) ** (isLarge(size) ? 2 : 1) * (isLarge(size) ? (straight ? 8 : 1) * (into.main ? 10 : 0.2) : (straight ? 3 : 1) * (into.main ? 1.8 : 1));
};
