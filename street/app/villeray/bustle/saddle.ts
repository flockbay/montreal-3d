import type { Balance } from "./cyclist.ts";
import { reachFor, turnBy, type Moves, type Pose, type Worn } from "./moves.ts";

/** Tips a whole body to its right, or up at its front, about the ground under it. */
function tip({ turns, seat }: Pose, right: number, up: number) {
  const [c, s] = [Math.cos(right || up), Math.sin(right || up)],
    [half, whole] = [Math.sin((right || up) / 2), Math.cos((right || up) / 2)];
  for (let i = 0; i < turns.length; i += 4) turnBy(turns, i, right ? half : 0, 0, right ? 0 : half, whole);
  if (right) [seat[1], seat[2]] = [seat[1] * c - seat[2] * s, seat[1] * s + seat[2] * c];
  else [seat[0], seat[1]] = [seat[0] * c - seat[1] * s, seat[0] * s + seat[1] * c];
}

/** Holds someone who sits on a bicycle the way it leans and rises, with a foot on the ground while it stands. */
export function balancing(moves: Moves) {
  const leg = ["Thigh", "Calf", "Foot"].map((b) => moves.bone(`L ${b}`)) as [number, number, number],
    turned = [
      [moves.bone("Neck"), 0.4],
      [moves.bone("Head"), 0.95],
    ];
  return (pose: Pose, own: Worn, { lean, foot, look }: Pick<Balance, "lean" | "foot" | "look">, slope = 0) => {
    if (slope) tip(pose, 0, Math.atan(slope));
    if (lean) tip(pose, lean, 0);
    if (foot > 0.02) {
      const at = own.places(pose),
        k = leg[2] * 3;
      const to = [0.16, 0.09, -0.27].map((v, j) => at[k + j] + (v - at[k + j]) * foot) as [number, number, number];
      reachFor(pose, own, leg, to);
    }
    if (Math.abs(look) > 0.02)
      for (const [b, share] of turned) turnBy(pose.turns, b * 4, 0, Math.sin((look * share) / 2), 0, Math.cos((look * share) / 2));
  };
}
