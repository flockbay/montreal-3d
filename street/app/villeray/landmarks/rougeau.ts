import type { Site } from "./index.ts";
import { facing, rect, type Finish, type Kit, type P2 } from "./kit.ts";
import { box, handrail, letters, steps } from "./parts.ts";

const stone: Finish = ["rubble", "#ada59b"];
const concrete: Finish = ["limestone", "#b7b0a3"];
const cladding: Finish = ["metal", "#d6d4ce"];
const cap: Finish = ["metal", "#706e69"];
const roof: Finish = ["gravel", "#898a83"];
const frame: Finish = ["metal", "#292a2b"];
const glass: Finish = ["glass", "#637f8e"];
const brick: Finish = ["brick", "#9c654c"];

/** The street faces towards negative v. The glass doors stand behind the window band. */
function entrance(kit: Kit) {
  const wall = facing(0, 1.3, 180);
  for (const sign of [-1, 1]) {
    const edge = (d: number) => sign * d;
    kit.block(wall, edge(16.91), 27.38, -1.3, 4.18, -2, 0, stone, 0);
    kit.block(wall, edge(16.91), 27.4, 4.18, 4.3, -1.98, 0.08, concrete, 0);
    const end = wall.move(edge(3.23), 0).turn(-90 * sign);
    kit.glazing(end, rect(sign > 0 ? -1.9 : 0, 4.28, sign > 0 ? 0 : 1.9, 6.32), 0, { frame, glass, columns: 4 });
    for (let i = 0; i < 11; i++) {
      const x = edge(3.22 + (i + 0.5) * 2.49);
      kit.glazing(wall, rect(x - 1.245, 4.3, x + 1.245, 6.21), -0.1,
        { frame, glass, columns: 2, rows: i % 2 ? 2 : 1, bar: 0.075 });
    }
  }
  kit.glazing(wall, rect(-3.22, 1.68, 3.22, 6.4), -1.9, { frame, glass, columns: 6, rows: 3, bar: 0.11 });
  const steel: Finish = ["metal", "#aaa9a5"];
  for (const a of [-1.26, 1.26]) {
    kit.glazing(wall, rect(a - 1.17, 1.68, a + 1.17, 3.8), -1.79, { frame, glass, columns: 2, bar: 0.14 });
    if (kit.fine) for (const s of [-1, 1]) kit.block(wall, a + s * 0.16, 0.045, 2.58, 2.9, -1.73, -1.63, steel, 0);
  }
  kit.block(wall, 0, 8.1, -1.3, 1.68, -2.1, 1.2, concrete, 0);
  const foot = wall.move(0, 0, 1.2);
  const low = kit.ground(0, -4);
  steps(kit, foot, -3.96, 3.96, 1.68, 13, (1.68 - low) / 13, 0.315, concrete);
  for (const x of [-3.91, 0, 3.91])
    handrail(kit, [foot.at(x, 1.68, 0), foot.at(x, low + 0.05, 4.05)], 0.89, steel);
  // The ramp doubles back along the wall, beside the stairs.
  const landing = 0.76;
  const bottom = kit.ground(-4.1, -2.8);
  kit.slab(wall, [[4.05, -1.6], [19.5, -1.6], [19.5, landing], [4.05, 1.68]], -0.3, 1.7, concrete, { bevel: 0 });
  kit.slab(wall, [[4.05, -1.6], [19.5, -1.6], [19.5, landing], [4.05, bottom]], 1.7, 4.1, concrete, { bevel: 0 });
  handrail(kit, [wall.at(4.08, 1.68, 1.65), wall.at(19.5, landing, 1.65)], 0.95, steel, { bars: 0.2 });
  handrail(kit, [wall.at(4.08, bottom, 4.05), wall.at(19.5, landing, 4.05)], 0.95, steel);
  if (kit.far) return;
  kit.block(wall, -4.25, 1.35, 2.97, 4.08, 0.02, 0.1, cladding, 0);
  if (kit.fine) {
    letters(kit, wall, "CENTRE SPORTIF", -4.25, 3.84, 0.082, 0.102, frame);
    letters(kit, wall, "JEAN-ROUGEAU", -4.25, 3.65, 0.11, 0.102, frame);
    letters(kit, wall, "MONTRÉAL", -4.25, 3.12, 0.115, 0.102, frame);
  }
}

/** The fold runs the length of the hall. Twelve raised concrete ribs cross it. */
function hall(kit: Kit) {
  const side = facing(0, 0, 90);
  const deck: P2[] = [[0, 6.8], [-10, 5.3], [-36, 8.6]];
  const slab = (path: P2[], x: number, end: number, finish: Finish) =>
    kit.slab(side, path, x, end, finish, { bevel: 0, back: true });
  slab([[0, 6.38], [-10, 4.9], [-36, 8.18], ...deck.slice().reverse()], -31.1, 31.1, concrete);
  for (const sign of [-1, 1]) {
    const wall = facing(sign * 30.65, 0, sign * 90);
    kit.panel(wall, [[-1.3 * sign, 3.85], [-36 * sign, 3.85], [-36 * sign, 8.3], [-10 * sign, 5.08], [-1.3 * sign, 6.45]], cladding);
  }
  for (const [z, y, next, top] of [[0, 6.82, 10, 5.32], [10, 5.32, 36, 8.62]])
    kit.face([[-30.7, top, next], [30.7, top, next], [30.7, y, z], [-30.7, y, z]], roof);
  for (let i = 0; i <= 11; i++) {
    const x = (i - 5.5) * 5.57;
    slab([[0, 6.72], [-10, 5.25], [-36, 8.55], [-40.1, 3.85], [-41.6, 3.85], [-36, 8.96], [-10, 6.55], [0, 6.87]], x - 0.17, x + 0.17, concrete);
  }
  if (!kit.far) {
    for (const x of [-22.3, -11.15, 0, 11.15, 22.3])
      box(kit, [x, 7.12, 25], [1.2, 0.58, 1.3], cap, { top: cladding });
    for (const sign of [-1, 1])
      for (let z = 2; z < 36; z += 1.4)
        kit.block(facing(sign * 30.65, z, sign * 90), 0, 0.025, 4, 4.9 + Math.abs(z - 10) * 0.126, 0, 0.015, cap, 0);
  }
  // The pitched strip drops to the low brick wing on the park.
  slab([[-36, 8.56], [-41.6, 4], [-41.6, 3.6], [-36, 3.6]], -30.63, 30.63, cladding);
  for (const sign of [-1, 1]) {
    box(kit, [sign * 31.74, -1.3, 17.84], [2.54, 5.32, 33.1], stone, { top: roof });
    box(kit, [sign * 31.74, 4.02, 17.84], [2.65, 0.13, 33.2], concrete);
    box(kit, [sign * 30.3, -1.3, 37.98], [0.68, 5.25, 7.3], cladding);
  }
  const garage = facing(33.01, 0, 90);
  kit.block(garage, -5.8, 4.3, -0.5, 2.87, 0, 0.045, cladding, 0);
  kit.block(garage, -15.8, 1.48, -0.5, 2.34, 0, 0.045, cap, 0);
  if (kit.fine) for (let i = 1; i < 6; i++) kit.block(garage, -5.8, 4.3, i * 0.48, i * 0.48 + 0.02, 0.04, 0.055, concrete, 0);
}

export const rougeau: Site = {
  name: "Centre sportif Jean-Rougeau",
  roofs: [57],
  origin: [24.805, -401.065],
  degrees: 32.28,
  radius: 64,
  build(kit) {
    entrance(kit);
    hall(kit);
    box(kit, [0, -1.3, 45.3], [78, 5.3, 7.66], brick, { top: roof });
    box(kit, [0, -1.3, 46.05], [18.76, 5.42, 8.8], brick, { top: roof });
    const back = facing(0, 49.14);
    for (const sign of [-1, 1]) {
      kit.glazing(back, rect(sign * 24 - 14.4, 3.13, sign * 24 + 14.4, 3.64), 0.015, { glass, frame, columns: 21 });
      kit.block(back, sign * 24, 29.7, 3.89, 4.05, -0.4, 0.05, cap, 0);
      kit.block(back, sign * 36, 1.5, -0.3, 2.35, 0, 0.03, frame, 0);
    }
  },
};
