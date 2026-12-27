import { reachFor, turnBy, type Moves, type Pose, type Worn } from "../bustle/moves.ts";

type Vec = readonly [ahead: number, high: number, right: number];
/** No sole goes lower than this, since the floor of a low car is about there. */
const lowest = 0.28;
/** How far the back leans against the seat, and how far the toes point up on the pedals, in radians. */
const back = 0.24,
  toes = 0.6;

/** Turns some bones towards the sky ahead, as someone who leans back does. */
const tilt = ({ turns }: Pose, bones: readonly number[], by: number) => {
  for (const b of bones) turnBy(turns, b * 4, 0, 0, Math.sin(by / 2), Math.cos(by / 2));
};

/**
 * Someone at the wheel of a car, seen from the ground under its middle and looking ahead: on the
 * seat, with the legs stretched to the pedals over the floor and the hands on the wheel.
 */
export function driver(moves: Moves) {
  const named = (names: string[]) => names.map(moves.bone);
  const limb = (names: string[]) => named(names) as [number, number, number];
  const upper = moves.bones.flatMap((name, b) => (/Spine|Neck|Clavicle|Arm|Forearm|Hand/.test(name) ? [b] : []));
  const sides = ["L", "R"].map((s) => ({
    arm: limb([`${s} UpperArm`, `${s} Forearm`, `${s} Hand`]),
    leg: limb([`${s} Thigh`, `${s} Calf`, `${s} Foot`]),
    foot: named([`${s} Foot`, `${s} Toe0`]),
  }));
  return {
    /** Sits down for good. The front wheels are turned by `steer`, in radians, and the hands with them. */
    pose(own: Worn, [ahead, high, right]: Vec, steer: number, into: Pose, female = false) {
      own.fit(moves.read(moves.clips[female ? "seated f" : "seated"], 0, into));
      into.seat.set([ahead, high, right]);
      tilt(into, upper, back);
      tilt(into, [moves.bone("Head")], back * 0.25);
      const { grown } = own,
        sole = Math.max(lowest, high - 0.25);
      sides.forEach(({ leg, foot }, side) => {
        // The right foot lies on the gas, a little further than the one at rest.
        reachFor(into, own, leg, [ahead + (side ? 0.71 : 0.66) * grown, sole + 0.1 * grown, right + (side ? 0.09 : -0.14)]);
        tilt(into, foot, toes);
      });
      const turned = Math.max(-1.1, Math.min(1.1, steer * 2.2));
      sides.forEach(({ arm }, side) => {
        const a = (side ? 0.35 : Math.PI - 0.35) + turned;
        reachFor(into, own, arm, [ahead + 0.4 + 0.05 * Math.sin(a), high + 0.36 + 0.15 * Math.sin(a), right + 0.17 * Math.cos(a)]);
      });
      return into;
    },
    /** Tips someone along with the car they sit in, which rises ahead and to its right by so much over each metre. */
    tip({ turns, seat }: Pose, ahead: number, right: number) {
      const [p, r] = [Math.atan(ahead) / 2, -Math.atan(right) / 2];
      for (let i = 0; i < turns.length; i += 4) {
        turnBy(turns, i, 0, 0, Math.sin(p), Math.cos(p));
        turnBy(turns, i, Math.sin(r), 0, 0, Math.cos(r));
      }
      const [x, y, z] = seat;
      seat[0] = x - y * ahead;
      seat[2] = z - y * right;
      seat[1] = y + x * ahead + z * right;
    },
  };
}
export type Driver = ReturnType<typeof driver>;
