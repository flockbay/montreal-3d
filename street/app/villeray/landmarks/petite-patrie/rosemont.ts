import type { Site } from "../index.ts";
import { between, facing, reach, rect, type Finish, type Frame, type Kit, type P2 } from "../kit.ts";
import { bed, floor, lobby, swingDoors } from "../metro.ts";
import { box, plot } from "../parts.ts";

const masonry: Finish = ["brick", "#494549"],
  mullion: Finish = ["metal", "#25272b"],
  stone: Finish = ["limestone", "#a29e97"],
  soffit: Finish = ["boards", "#af7646"],
  cap: Finish = ["metal", "#54575a"];
const panes = ["#354650", "#394951", "#455661", "#46555c"];

/** Narrow lights along the top of the glass, and the steel bars that divide them. */
function windows(kit: Kit, wall: Frame, cuts: number[], bottom: number, top: number, rails: number[]) {
  const start = cuts[0], end = cuts[cuts.length - 1];
  for (let i = 1; i < cuts.length; i++)
    kit.panel(wall, rect(cuts[i - 1], bottom, cuts[i], top), lobby(i, panes));
  for (const x of cuts) kit.block(wall, x, 0.085, bottom, top, 0, 0.08, mullion, 0);
  if (!kit.far) for (const y of rails) kit.block(wall, (start + end) / 2, end - start, y, y + 0.063, 0, 0.069, mullion, 0);
}

/** Two pairs of swing doors beside a single pair under the same hood. */
function entrance(kit: Kit, front: Frame) {
  const street = kit.ground(front.o[0], front.o[2]) + 0.12;
  const base = front.move(0, street);
  windows(kit, base, [0.47, 1.83, 3.1, 4, 6.6, 7.43, 7.9, 8.38, 10.28], 0.08, 6.86, [2.62, 3.34, 5.66, 6.7]);
  windows(kit, base, [11.18, 12.06, 14.1, 16.01, 16.86], 0.08, 6.86, [2.62, 3.34, 5.66, 6.7]);
  kit.block(base, 10.73, 0.91, -0.16, 7.11, -0.1, 0.09, masonry, 0);
  kit.block(base, 10.73, 1.03, -0.38, 0.67, 0.08, 0.14, stone);
  kit.block(base, 12.04, 10.02, 3.32, 3.61, 0.08, 1.18, mullion);
  kit.block(base, 7.12, 0.21, 0, 3.32, 0, 1.18, mullion);
  kit.block(base, 7.26, 0.08, 0, 3.32, 0.09, 1.17, soffit, 0);
  for (const [a, leaves] of [[9.01, 2], [14.02, 4]]) {
    swingDoors(kit, base, a, 0, 0.95 * leaves + 0.09, 2.46, 0.1, "ROSEMONT", { leaves });
    if (kit.fine) box(kit, base.at(a, 3.23, 0.64), [0.68, 0.07, 0.24], ["paint", "#ffda8e"], { turn: -6, under: true });
  }
  kit.block(base, 5.3, 9.9, -0.47, 0.14, -0.12, 0.12, stone);
  kit.block(base, 12.1, 10.2, -0.44, 0.015, -0.1, 1.37, stone);
}

/** The high street hall runs at an angle to the lower wing facing the bus loop. */
export const rosemont: Site = {
  name: "Métro Rosemont",
  roofs: [835],
  origin: [14.9, 859.5],
  degrees: 123,
  radius: 21,
  build(kit) {
    const a: P2 = [-11.9, 8.3], b: P2 = [5.3, 10.3];
    const front = between(a, b);
    const width = reach(a, b);
    box(kit, [0, -0.8, -2.72], [21.9, 4.91, 13.05], masonry, { top: ["gravel", "#85837e"] });
    box(kit, [8.35, -0.7, 5.71], [5.9, 4.47, 4.83], masonry, { top: cap });
    const frontHeight = (x: number) => 7.16 + x * 0.036;
    for (const x of [0.24, width - 0.24]) kit.block(front, x, 0.48, -0.8, frontHeight(x), -5.49, 0.36, masonry);
    kit.block(front, width / 2, width - 0.1, -0.8, 7.04, -5.45, -0.19, masonry, 0);
    entrance(kit, front);
    const roof = (x: number, d: number, lift = 0) => front.at(x, frontHeight(x) + lift, d);
    const lid = (lift: number) => [roof(-0.12, 0.76, lift), roof(width + 0.12, 0.76, lift), roof(width + 0.12, -5.6, lift), roof(-0.12, -5.6, lift)];
    const under = lid(0), above = lid(0.19);
    kit.face(above, cap);
    kit.face([...under].reverse(), soffit);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      kit.face([under[i], under[j], above[j], above[i]], mullion);
    }
    kit.panel(front, [[0, 6.77], [width, 6.77], [width, frontHeight(width)], [0, frontHeight(0)]], mullion, -0.075);
    const rear = facing(0, -9.26, 180);
    windows(kit, rear, [-9, -7.5, -6, -4, 0, 2.5, 5, 7.5, 9.4], 0.18, 3.8, [2.61]);
    swingDoors(kit, rear, -2, 0.11, 3.92, 2.49, 0.13, "ROSEMONT", { leaves: 4 });
    const end = facing(-10.97, -1.93, -90);
    windows(kit, end, [-5, -3, -1, 1, 3, 5], 0.27, 3.61, [2.85]);
    if (kit.far) return;
    floor(kit, plot(-12, 9, 9.5, 13.5), stone, { lift: 0.09 });
    bed(kit, [[-10.65, 10.35], [-5.7, 11], [-8.4, 11.8], [-10.65, 11.82]], 0.31, { every: 0.65 });
    for (const x of [-4, 3.25]) box(kit, [x, 4.12, -3.4], [1.9, 0.47, 2.08], cap);
  },
};
