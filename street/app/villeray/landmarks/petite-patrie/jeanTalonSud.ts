import type { Site } from "../index.ts";
import { between, reach, rect, type Finish, type P2 } from "../kit.ts";
import { emblem, swingDoors } from "../metro.ts";
import { letters, shell } from "../parts.ts";

const brick: Finish = ["brick", "#494548"],
  cap: Finish = ["metal", "#a5a39c"],
  steel: Finish = ["metal", "#b5b6b1"],
  charcoal: Finish = ["paint", "#28272a"];

// The lift makes the west wall kick out towards the street.
const plan: P2[] = [[-3.9, 8.9], [4.7, 7.4], [4.8, -8.3], [-4.2, -8.3], [-4.2, 1], [-6, 1.4]];

export const jeanTalonSud: Site = {
  name: "Métro Jean-Talon, édicule sud",
  roofs: [1133],
  origin: [-1243.8, 31.3],
  degrees: 122.4,
  radius: 12,
  build(kit) {
    const front = between(plan[0], plan[1]),
      left = between(plan[5], plan[0]);
    shell(kit, plan, -0.65, 4.94, brick, undefined, [0]);
    shell(kit, plan, 4.94, 5.09, cap);
    kit.face(plan.map(([x, z]) => [x, 5.09, z]), ["gravel", "#c1bdb0"]);
    const opening = rect(3.66, 0.04, 7.81, 4.76);
    kit.panel(front, rect(0, -0.65, reach(plan[0], plan[1]), 4.94), brick, 0, [opening]);
    kit.rim(front, opening, -0.29, 0, charcoal, { inward: true });
    kit.panel(front, opening, ["hall", "#253038"], -0.29);
    const inner = front.move(0, 0, -0.23);
    swingDoors(kit, inner, 5.75, 0.06, 3.47, 2.43, 0, "JEAN-TALON", { leaves: 4 });
    for (const x of [3.7, 4, 5.1, 6.15, 7.48, 7.77])
      kit.block(inner, x, 0.065, x > 4 && x < 7 ? 2.49 : 0.04, 4.76, -0.05, 0.08, steel, 0);
    for (const y of [2.5, 3.25, 4.5, 4.73]) kit.block(inner, 5.74, 4.14, y - 0.03, y + 0.03, -0.04, 0.08, steel, 0);
    const blade = front.move(3.22, 0, 0.59);
    kit.block(blade, 0, 0.23, 3.12, 4.57, -0.61, 0.59, cap);
    for (const side of [-90, 90]) emblem(kit, blade.turn(side), 0, 3.14, 1.12, 0.12);
    if (kit.far) return;
    letters(kit, front, "430", 3.17, 2.34, 0.15, 0.025, steel);
    kit.block(front, 0.75, 0.42, 1.38, 1.68, 0, 0.05, ["paint", "#af4933"]);
    for (const x of [0.62, 1.46]) {
      kit.panel(left, rect(x, 2.58, x + 0.72, 4.27), charcoal, 0.01);
      if (kit.fine) for (let i = 0; i < 14; i++) kit.block(left, x + 0.36, 0.72, 2.6 + i * 0.12, 2.63 + i * 0.12, 0.01, 0.06, brick, 0);
    }
  },
};
