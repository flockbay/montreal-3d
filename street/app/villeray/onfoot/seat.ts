import { blend, mirrored, turnBy, type Moves, type Pose, type Worn } from "../bustle/moves.ts";
import { driver } from "./driver.ts";

/** What the shape of a car says about the place of its driver. */
export type Cabin = {
  /** Where the roof ends and begins, and where the windows do, in metres ahead of the middle. */
  roof: readonly [rear: number, front: number];
  cabin: readonly [rear: number, front: number];
  belt: number;
  wide: number;
  height: number;
  /** Where the front doors end, if the model tells. */
  pillar?: number;
  /** A bus has no door on the left: its driver gets in where the passengers do. */
  entry?: "right";
};
type Vec = [x: number, y: number, z: number];
/** Where the hips of a driver are, and what of the side of a car is their door. */
export type Place = {
  hips: Vec;
  /** How far ahead the door is hinged, and where it ends. */
  hinge: number;
  edge: number;
  /** Where someone stands who gets in or out: ahead and to the right of the middle. */
  beside: [ahead: number, right: number];
  /** -1 for the seat of the driver, on the left, and 1 for the one beside it. */
  side: -1 | 1;
};
export function placeOf({ roof, cabin, belt, wide, height, pillar }: Cabin, side: -1 | 1 = -1): Place {
  const hinge = Math.min(cabin[1] - 0.2, roof[1] + 0.6),
    edge = Math.max(hinge - 1.3, Math.min(hinge - 0.95, pillar ?? roof[1] - 0.6));
  const hips: Vec = [
    Math.min(roof[1] - 0.5, hinge - 0.72),
    Math.max(0.3, Math.min(height - 0.93, belt - 0.33)),
    side * wide * 0.42,
  ];
  return { hips, hinge, edge, beside: [hips[0], side * (wide + 0.45)], side };
}

/** On which sides of a car its driver looks for a door, the one of choice first. */
export const doorsOf = ({ entry }: Pick<Cabin, "entry">): readonly (-1 | 1)[] => (entry === "right" ? [1, -1] : [-1, 1]);

/** How long it takes to get in and out, in seconds, and what share of that the door is open. */
export const takes = { leave: 2.1, enter: 2.3 };
const smooth = (low: number, high: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - low) / (high - low)));
  return t * t * (3 - 2 * t);
};
/** How wide the door stands open, from 0 to 1. */
export const doorAt = (what: "leave" | "enter", share: number) =>
  what === "leave"
    ? smooth(0, 0.16, share) * (1 - smooth(0.82, 0.98, share))
    : smooth(0, 0.18, share) * (1 - smooth(0.8, 0.97, share));

/**
 * Someone who gets into a car or out of it, as a pose around the place beside its door where they
 * stand before or after. Out of the car they look away from it, and towards it to get in.
 */
export function seating(moves: Moves, own: Worn, { hips: seatAt, beside: spot, side }: Place) {
  // Worked out for the door on the left, and seen in a mirror for the other one.
  const hips: Vec = [seatAt[0], seatAt[1], -Math.abs(seatAt[2])],
    beside = [spot[0], -Math.abs(spot[1])];
  const { leave, enter } = moves.clips;
  const turned = Math.PI / 2;
  /** At the wheel, as someone sees it who looks away from the car or towards it. */
  const atTheWheel = (what: "leave" | "enter") => {
    const { turns, seat } = driver(moves).pose(own, hips, 0, moves.pose()),
      way = what === "leave" ? 1 : -1;
    const s = Math.sin(turned / 2) * way,
      c = Math.cos(turned / 2);
    for (let i = 0; i < turns.length; i += 4) turnBy(turns, i, 0, -s, 0, c);
    const [u, high, v] = [seat[0] - beside[0], seat[1], seat[2] - beside[1]];
    seat.set([-v * way, high, u * way]);
    return { turns, seat };
  };
  const wheel = { leave: atTheWheel("leave"), enter: atTheWheel("enter") };
  return {
    /** Which way someone stands beside the car, against the way of the car. */
    facing: (what: "leave" | "enter") => (what === "leave" ? -side : side) * turned,
    pose(what: "leave" | "enter", share: number, into: Pose) {
      // Nobody moves before the door is open.
      const t = Math.max(0, Math.min(1, what === "leave" ? (share - 0.08) / 0.84 : (share - 0.14) / 0.78));
      moves.read(what === "leave" ? leave : enter, what === "leave" ? 0.12 + 0.72 * t : 0.05 + 0.88 * t, into);
      own.fit(into);
      // How much higher or lower this seat is than the chair of the recording.
      const height = hips[1] - 0.59 * own.grown;
      const { seat, turns } = into;
      if (what === "leave") {
        // From the seat to the spot beside the door, in the frame of the car.
        const out = smooth(0.18, 0.72, t);
        const ahead = seat[0] * (1 - out),
          right = hips[2] + (beside[1] - hips[2]) * smooth(0.3, 0.8, t);
        const u = ahead + hips[0] - beside[0],
          v = right - beside[1];
        // Seen by someone who looks to the left of the car.
        const c = Math.cos(turned / 2),
          s = Math.sin(turned / 2);
        for (let i = 0; i < turns.length; i += 4) turnBy(turns, i, 0, -s, 0, c);
        seat[0] = -v;
        seat[2] = u;
        seat[1] += height * (1 - smooth(0.25, 0.6, t));
      } else {
        const inside = smooth(0.25, 0.72, t);
        seat[0] = (hips[2] - beside[1]) * inside;
        seat[2] *= 1 - inside;
        seat[1] += height * smooth(0.45, 0.8, t);
      }
      // The legs find the pedals, or leave them, before the door is in the way.
      blend(into, wheel[what], what === "leave" ? 1 - smooth(0, 0.3, share) : smooth(0.7, 1, share));
      return side > 0 ? mirrored(moves, into) : into;
    },
  };
}

/** The way to a door of a car from another place, as the next spot to walk to. */
export function aroundCar(
  [x, z]: readonly [number, number],
  [u, v]: readonly [number, number],
  [cx, cz, heading, long, wide]: readonly [number, number, number, number, number],
  /** -1 for a door on the left, 1 for one on the right. */
  side: -1 | 1 = -1,
): [x: number, z: number] {
  const c = Math.cos(heading),
    s = -Math.sin(heading);
  /** Ahead of the car, and out on the side of the door. */
  const own = (p: number, q: number): [number, number] => [
    (p - cx) * c + (q - cz) * s,
    side * ((q - cz) * c - (p - cx) * s),
  ];
  const world = (a: number, b: number): [number, number] => [cx + a * c - side * b * s, cz + a * s + side * b * c];
  const [a, b] = own(x, z),
    [d] = own(u, v);
  const room = 0.4;
  if (b > wide + 0.15) return [u, v];
  // Round the nearer end of the car: along it, then across.
  const end = Math.abs(long - a) + Math.abs(long - d) < Math.abs(long + a) + Math.abs(long + d) ? 1 : -1;
  if (Math.abs(a) >= long + 0.2) return world(Math.sign(a) * (long + room), wide + room);
  return world(end * (long + room), Math.min(b, -(wide + room)));
}
