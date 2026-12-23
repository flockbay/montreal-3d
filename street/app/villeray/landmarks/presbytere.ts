import type { Site } from "./index.ts";
import { between, facing, reach, rect, type Finish, type Kit, type P2, type P3 } from "./kit.ts";
import { box, corbels, handrail, lean, masonry, parapet, pickets, quoins, row, steps, vent, type Dressing, type Light } from "./parts.ts";

const stone: Finish = ["rockface", "#7c7a78"];
const smooth: Finish = ["limestone", "#918e88"];
const brick: Finish = ["brick", "#623a35"];
const white: Finish = ["paint", "#cfcfca"];
const door: Finish = ["paint", "#8f8c80"];
const glass: Finish = ["glass", "#3b474e"];
const cornice: Finish = ["metal", "#5a5b59"];
const rust: Finish = ["metal", "#6e4a3a"];
const felt: Finish = ["gravel", "#63656a"];
const iron: Finish = ["metal", "#26282a"];
const statue: Finish = ["paint", "#dad9d3"];

const rear = -11.3,
  top = 12.75,
  floors = [2.62, 6.45, 9.9];
// The bay turns the corner at an angle between the two streets.
const plan: P2[] = [[-10.8, rear], [-10.87, -2.98], [-12.59, -1.17], [-9.58, 1.71], [-7.94, 0], [7.94, 0], [8.05, rear]];

const dressing: Dressing = { depth: 0.2, frame: white, glass, reveal: smooth, frameWidth: 0.07, sill: smooth, lintel: smooth, lintelSize: [0.36, 0.16, 0.02] };
const sash = (a: number, y: number, w = 1): Light => ({ at: [a, y, w, y > 9 ? 2 : 2.08], rows: 2 });
/** Two sashes on either side of a stone post. */
const pair = (a: number, y: number, w = 0.76): Light[] => [-1, 1].map((s) => sash(a + s * (w / 2 + 0.17), y, w));
const cellar = (a: number): Light => ({ at: [a, 0.75, 1, 0.75], bare: true, leaves: 2 });

function walls(kit: Kit) {
  const lengths = plan.slice(1).map((p, i) => reach(plan[i], p));
  const lights: Light[][] = [
    [...floors.flatMap((y) => [...pair(2, y, 0.8), sash(4.95, y), sash(7, y)]), cellar(2), cellar(6)],
    floors.map((y) => sash(lengths[1] / 2, y)),
    [...floors.flatMap((y) => pair(lengths[2] / 2, y, 0.95)), cellar(lengths[2] / 2)],
    floors.map((y) => sash(lengths[3] / 2, y)),
    [
      ...floors.flatMap((y) => [sash(0.98, y), sash(3.62, y), sash(9.44, y), ...pair(12.5, y)]),
      ...floors.slice(1).flatMap((y) => pair(7.2, y)),
      { at: [7.2, 2, 1.7, 2.7], transom: 0.62, door: { wood: door, lights: 0.62, panels: 1, glass } },
      cellar(0.98),
      cellar(12.5),
    ],
    [...floors.flatMap((y) => [1.9, 5.2, 8.6].map((a) => sash(a, y))), cellar(5.2)],
  ];
  for (let i = 0; i + 1 < plan.length; i++) {
    const red = i === 0 || i === 5,
      wall = between(plan[i], plan[i + 1]);
    masonry(kit, wall, rect(0, -1, lengths[i], top), red ? brick : stone, lights[i], dressing);
    kit.slab(wall, rect(0, -1, lengths[i], 0.7), 0, 0.05, smooth, { bevel: 0 });
    if (red || !kit.fine) continue;
    // Smooth jambs join the windows of the stone front to their sills and lintels.
    for (const { at: [a, y, w, h] } of lights[i]) {
      if (y < 2.5) continue;
      for (const s of [-1, 1])
        for (const t of [0.12, 0.62]) kit.slab(wall, rect(a + s * (w / 2 + 0.1) - 0.1, y + h * t, a + s * (w / 2 + 0.1) + 0.1, y + h * t + 0.3), 0, 0.02, smooth, { bevel: 0 });
    }
    for (const [a, s] of [[0, 1], [lengths[i], -1]] as const) quoins(kit, wall, a, s, 0.7, top - 0.2, smooth, { long: 0.45, short: 0.28, h: 0.36, d: 0.03 });
  }
  const street = plan.slice(1, 6);
  kit.course(street, 1.9, [[0, 0], [0.07, 0.02], [0.07, 0.22], [0, 0.28]], smooth);
  // The pressed metal cornice follows the stone front and the side on the avenue.
  kit.course(plan.slice(0, 6), top - 0.35, [[0.02, 0], [0.08, 0.04], [0.08, 0.35], [0.2, 0.45], [0.42, 0.62], [0.46, 0.8], [0.46, 0.92], [0, 0.98]], cornice);
  if (kit.fine) for (let i = 0; i < 5; i++) corbels(kit, between(plan[i], plan[i + 1]), 0.25, lengths[i] - 0.25, top + 0.05, 0.62, [0.1, 0.24, 0.26], cornice);
  parapet(kit, [plan[5], plan[6], plan[0]], top - 0.4, top + 0.3, brick, cornice, { h: 0.08, out: 0.05 });
  const D = between(plan[2], plan[3]);
  row(0.45, lengths[2] - 0.45, 0.9, (a) => kit.block(D, a, 0.5, top + 0.6, top + 0.98, -0.3, 0.1, cornice));
  kit.face(plan.map(([u, v]): P3 => [u, top + 0.1, v]), felt);
  kit.panel(between(plan[0], plan[6]).move(0, 0, 0), rect(0, -1, 18.85, top), brick);
  if (kit.far) return;
  for (const [u, v] of [[-6, -4], [3.5, -3.5], [6, -8.2], [-1, -6]]) vent(kit, u, top + 0.1, v, ["metal", "#a3a5a3"], 0.6, 0.18);
  box(kit, [3, top + 0.1, -10.6], [0.8, 1.5, 0.8], brick);
}

/** The long covered gallery at the back, held on curved brackets. */
function gallery(kit: Kit) {
  const B = between(plan[6], plan[0]),
    wide = 18.85,
    deep = 1.8;
  masonry(kit, B, rect(0, -1, wide, top), brick, floors.flatMap((y) => [2.4, 6.2, 12, 16.2].map((a) => sash(a, y))).concat([{ at: [9.2, 5.5, 1, 2.6], transom: 0.4, door: { leaves: 1, wood: white, lights: 0.5, panels: 1, glass } }]), dressing);
  kit.slab(B, rect(0, 5.22, wide, 5.46), 0, deep, white, { bevel: 0.01 });
  lean(kit, B, -0.15, wide + 0.15, 9.3, 8.35, deep + 0.3, rust, white, { fascia: 0.24, seams: 0.6 });
  row(0.1, wide - 0.1, 3.1, (a) => {
    kit.block(B, a, 0.12, 5.46, 8.3, deep - 0.16, deep - 0.04, white, 0.01);
    if (!kit.far) kit.tube([B.at(a, 3.9, 0.05), B.at(a, 4.45, 0.42), B.at(a, 4.9, 1), B.at(a, 5.2, 1.65)], 0.05, iron, 5);
  }, true);
  if (kit.far) return;
  handrail(kit, [B.at(0.1, 5.46, 0), B.at(0.1, 5.46, deep - 0.1), B.at(wide - 0.1, 5.46, deep - 0.1), B.at(wide - 0.1, 5.46, 0)], 1.02, white, { every: 3, bars: 0.15, r: 0.025 });
}

/** The stone stair, the fence on the street and the white statue on the lawn. */
function grounds(kit: Kit) {
  const F = facing(-0.74, 0);
  const landing = 1.3;
  kit.slab(F, rect(-1.4, -0.6, 1.4, 1.98), 0, landing, smooth, { bevel: 0.02 });
  steps(kit, F.move(0, 0, landing), -1.15, 1.15, 1.98, 11, 0.18, 0.29, smooth);
  for (const s of [-1, 1]) {
    const cheek = F.move(s * 1.27, 0, landing).turn(90);
    kit.slab(cheek, [[-3, -0.6], [0, -0.6], [0, 1.98], [-0.25, 1.98], [-3, 0.25]], -0.13, 0.13, smooth, { back: true, bevel: 0.01 });
    if (!kit.far) handrail(kit, [F.at(s * 1.27, 1.98, 0.06), F.at(s * 1.27, 1.98, landing), F.at(s * 1.27, 0.2, landing + 3)], 0.98, iron, { every: 2, bars: 0.14 });
  }
  const line = 5.2;
  pickets(kit, [[-12.6, line], [-2.2, line]], 1.05, iron);
  pickets(kit, [[0.7, line], [7.9, line]], 1.05, iron);
  if (kit.far) return;
  const g = kit.ground(-8.9, 2.9);
  box(kit, [-8.9, g - 0.1, 2.9], [0.42, 0.55, 0.42], smooth);
  kit.lathe([-8.9, g + 0.45, 2.9], [[0.2, 0], [0.19, 0.12], [0.15, 0.5], [0.18, 0.85], [0.16, 1.02], [0.06, 1.1], [0.1, 1.2], [0.09, 1.32], [0, 1.4]], kit.sides(12), statue);
}

export const presbytere: Site = {
  name: "Presbytery of Sainte-Cécile",
  roofs: [1253],
  origin: [246.825, 815.685],
  degrees: -67.5,
  radius: 19,
  build(kit) {
    walls(kit);
    gallery(kit);
    grounds(kit);
  },
};
