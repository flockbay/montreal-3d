import type { Site } from "../index.ts";
import { between, facing, reach, rect, type Finish, type Frame, type Kit, type P2 } from "../kit.ts";
import { emblem, swingDoors } from "../metro.ts";
import { box, flatRoof, letters, plot, shell } from "../parts.ts";

const brick: Finish = ["brick", "#663d35"];
const glass: Finish = ["glass", "#17202c"];
const tint: Finish = ["glass", "#222b38"];
const blind: Finish = ["paint", "#92968f"];
const frame: Finish = ["metal", "#282528"];
const concrete: Finish = ["limestone", "#b4afa4"];
const roof: Finish = ["gravel", "#85847f"];

// Left and right ends of each bay and its distance out towards rue Jean-Talon.
const bays = [
  [-25.15, -17.1, 37.7],
  [-16.1, -8.5, 34.8],
  [-7.65, 0, 31.4],
  [0.86, 8.7, 28.64],
  [9.5, 22.64, 25.67],
];
const steps: P2[] = bays.flatMap(([a, b, v], i) => {
  const edge: P2[] = [[a, v], [b, v]];
  if (i < bays.length - 1) edge.push([b, bays[i + 1][2]]);
  return edge;
});
const base: P2[] = [
  ...steps, [30.4, 25.67], [30.4, -31.8], [4, -31.8], [4, -29.4], [-29.7, -28.5],
  [-29.7, 17.8], [-25.6, 17.8], [-25.6, 23.4], [-27.5, 23.4], [-27.5, 26.5], [-25.15, 26.5],
];
const tower: P2[] = [...steps, [29.95, 25.67], [29.95, -16], [-25.15, -16]];

/** Dark glass spandrels alternate with the rows of office windows. */
function glazing(kit: Kit, wall: Frame, width: number) {
  const count = Math.round(width / 1.54);
  const pane = width / count;
  for (let i = 0; i < 9; i++) {
    const y = 9.44 + i * 3.18;
    kit.panel(wall, rect(0, y, width, y + 1.38), i === 1 || i === 4 ? tint : blind, 0.025);
    if (kit.far) continue;
    for (let j = 0; j < count; j++) {
      const n = (i * 5 + j * j + 7 * j + 3 * i * j) % 23;
      if (n < (kit.fine ? 8 : 4)) kit.panel(wall, rect(j * pane, y, (j + 1) * pane, y + 1.38), n === 0 ? blind : glass, 0.038);
    }
    if (kit.fine)
      for (const edge of [y, y + 1.38]) kit.panel(wall, rect(0, edge - 0.04, width, edge + 0.04), frame, 0.05);
  }
  if (kit.far) return;
  for (let i = 1; i < count; i++) {
    const a = pane * i;
    kit.panel(wall, rect(a - 0.045, 8.1, a + 0.045, 36.72), frame, 0.06);
  }
}

/** Broad brick fins carry the projecting bays down to street level. */
function street(kit: Kit) {
  for (const [i, [a, b, v]] of bays.entries()) {
    const wall = facing(0, v);
    const mid = (a + b) / 2, width = b - a;
    kit.panel(wall, rect(a, 0.22, b, 3.4), glass, 0.08);
    kit.panel(wall, rect(a, 6.1, b, 8.1), tint, 0.08);
    if (!kit.far) {
      for (let x = a + 1.45; x < b; x += 1.45) {
        kit.block(wall, x, 0.08, 0.2, 3.4, 0.08, 0.18, frame, 0);
        kit.block(wall, x, 0.08, 6.1, 8.1, 0.08, 0.18, frame, 0);
      }
      kit.block(wall, mid, width, 5.84, 6.23, 0, 0.14, concrete);
    }
    if (i < 4) box(kit, [b + 0.38, -0.8, v - 1.76], [0.95, 38.4, 4], brick);
    if (i === 3) {
      kit.block(wall, mid, 4.94, 0.12, 3.46, 0.11, 0.32, frame, 0);
      swingDoors(kit, wall, mid, 0.21, 4.68, 2.54, 0.34, "JEAN-TALON", { leaves: 4 });
      const post = facing(0.38, 31.64);
      kit.slab(post, rect(-0.52, 3.56, 0.52, 4.86), 0, 0.25, frame);
      emblem(kit, post, 0, 3.56, 1.04, 0.26);
    }
  }
}

function aerial(kit: Kit) {
  const centre = 6;
  box(kit, [centre, 39.9, -8], [0.22, 10.5, 0.22], frame);
  if (!kit.fine) return;
  for (const s of [-1, 1]) {
    const x = centre + s * 0.61;
    kit.tube([[x, 39.9, -8], [x, 49, -8]], 0.055, frame, 5);
    for (let i = 0; i < 7; i++)
      kit.tube([[x, 40 + i * 1.26, -8], [centre - s * 0.61, 41.26 + i * 1.26, -8]], 0.036, frame, 4);
  }
  box(kit, [centre, 48.9, -8], [1.3, 1.4, 1.3], concrete);
}

export const tourJeanTalon: Site = {
  name: "Tour Jean-Talon",
  roofs: [92],
  origin: [-1189.5, -29.8],
  degrees: 123.6,
  radius: 47,
  build(kit) {
    shell(kit, base, -1, 5.95, brick);
    flatRoof(kit, base, 5.95, roof, concrete);
    shell(kit, tower, 5.95, 8.1, brick);
    shell(kit, tower, 8.1, 36.72, glass);
    flatRoof(kit, tower, 36.72, roof, frame);
    tower.forEach((p, i) => {
      const q = tower[(i + 1) % tower.length];
      const width = reach(p, q);
      if (width < 1) return;
      const wall = between(p, q);
      if (i <= 12 && i % 3 === 0) {
        // Each office bay projects past the low row over the shops.
        kit.block(wall, width / 2, width, 8.1, 36.72, 0, 0.82, glass, 0);
        glazing(kit, wall.move(0, 0, 0.82), width);
      } else glazing(kit, wall, width);
    });
    street(kit);
    for (const x of [-25.15, 29.95]) {
      const side = x < 0 ? -1 : 1;
      for (const v of side < 0 ? [-15, -6, 3, 12, 21, 30] : [-15, -10, 25]) {
        const width = v === -10 ? 5.8 : 1.22;
        box(kit, [x, -0.8, v], [1.2, v === -10 ? 30.8 : 40.7, width], brick);
      }
      const wall = facing(side < 0 ? -29.7 : 30.4, 0, 90 * side);
      const from = side < 0 ? -24 : -22, to = side < 0 ? 14 : 28;
      kit.block(wall, (from + to) / 2, to - from, 0.18, 3.44, 0, 0.15, glass);
      kit.block(wall, (from + to) / 2, to - from, 5.65, 6.16, 0, 0.19, concrete);
      if (!kit.far) {
        for (let a = from; a <= to; a += 7) {
          kit.block(wall, a, 0.64, 0.1, 3.5, 0.12, 0.3, brick);
          if (!kit.fine) continue;
          for (let j = 1; j < 5 && a + j * 1.4 < to; j++)
            kit.block(wall, a + j * 1.4, 0.06, 0.18, 3.4, 0.15, 0.19, frame, 0);
        }
      }
    }
    for (const x of [-22, -13, -4, 5, 14, 23]) box(kit, [x, 5.94, -16.3], [1, 30.84, 1.05], brick);
    const machinery = plot(-16.5, -15.5, 27.8, 18.8);
    shell(kit, machinery, 36.2, 39.96, concrete);
    flatRoof(kit, machinery, 39.96, roof, concrete);
    const sign = facing(27.8, 11.3, 90);
    kit.block(sign, 0, 10.4, 36.4, 40.18, 0, 0.28, frame);
    letters(kit, sign, "BELL", 0, 37.27, 2.05, 0.3, concrete, { spacing: 0.18, weight: 0.19 });
    aerial(kit);
    if (kit.far) return;
    for (let i = 0; i < 6; i++) box(kit, [-13, 39.46, 0.2 + 2 * i], [3.8, 0.8, 1.8], frame);
    for (const x of [0, 10, 20]) box(kit, [x, 5.48, -23], [5, 1.26, 3.4], concrete);
  },
};
