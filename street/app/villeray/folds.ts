/** The corners of a step of a band: left and right where it begins, then where it ends. */
export type Step = [x: number, y: number, z: number][];

/**
 * How far the ground stands out of a step at most, in metres. Between its corners a step is flat,
 * and the ground may fold.
 */
export function standsOut(corners: Step, ground: (x: number, z: number) => number) {
  let most = 0;
  for (const s of [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875])
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const share = [(1 - s) * (1 - t), (1 - s) * t, s * (1 - t), s * t];
      const at = (n: number) => corners.reduce((sum, c, i) => sum + share[i] * c[n], 0);
      most = Math.max(most, ground(at(0), at(2)) - at(1));
    }
  return most;
}
