import type { Site } from "../index.ts";
import { arch, facing, rect, type Finish, type Frame, type Kit, type Opening, type P2 } from "../kit.ts";
import { letters, shell, steps } from "../parts.ts";
import { degrees, onMap } from "./marketSheds.ts";
import { beam, crate } from "./marketStalls.ts";

const brick: Finish = ["brick", "#6e5138"];
const smooth: Finish = ["brick", "#74573d"];
const upright: Finish = ["brick", "#7c6044"];
const pale: Finish = ["brick", "#806548"];
const sooty: Finish = ["brick", "#533e30"];
const stone: Finish = ["limestone", "#8f8878"];
const grey: Finish = ["limestone", "#77777a"];
const copper: Finish = ["copper", "#5c8f7d"];
const iron: Finish = ["paint", "#25231f"];
const oxblood: Finish = ["boards", "#2b201e"];
const steel: Finish = ["paint", "#33302b"];
const pane: Finish = ["glass", "#33424c"];
const membrane: Finish = ["paint", "#83857f"];

const half = 18.65,
  front = 11.7,
  back = -8.3,
  wing = -12.15,
  eave = 17.5,
  high = 17.92;
/** How far the garages and the main door stand in front of the wall above them. */
const garages = 0.6,
  porch = 0.8;

const light = (a: number, y0: number, y1: number, w: number): Opening => ({
  loop: rect(a - w / 2, y0, a + w / 2, y1),
  depth: 0.28,
  reveal: brick,
  glass: pane,
  frame: steel,
  frameWidth: 0.05,
  columns: w > 0.9 ? 3 : w > 0.45 ? 2 : 1,
  rows: Math.max(1, Math.round((y1 - y0) / 0.62)),
  bar: 0.04,
});
const lights = (list: number[], y0: number, y1: number, w: number) => list.map((a) => light(a, y0, y1, w));

/** A stone head over a row of windows: a lintel from `y1` to `y2` with teeth that hang down to `y0`. */
function comb(kit: Kit, wall: Frame, teeth: P2[], y0: number, y1: number, y2: number, d = 0.05) {
  if (kit.far) return;
  const loop: P2[] = teeth.flatMap(([a, b], i): P2[] => [[a, i ? y1 : y0], ...(i ? [[a, y0] as P2] : []), [b, y0], ...(i < teeth.length - 1 ? [[b, y1] as P2] : [])]);
  kit.slab(wall, [...loop, [teeth.at(-1)![1], y2], [teeth[0][0], y2]], 0, d, stone, { bevel: 0.012 });
}
const plate = (kit: Kit, wall: Frame, a: number, w: number, y0: number, y1: number, d: number, f: Finish) => {
  if (!kit.far) kit.block(wall, a, w, y0, y1, 0, d, f, 0.012);
};
const sills = (kit: Kit, wall: Frame, list: number[], y: number, w: number) => list.forEach((a) => plate(kit, wall, a, w + 0.16, y - 0.15, y, 0.1, grey));
/** Bricks on end between the windows of one storey and the next. */
const spandrel = (kit: Kit, wall: Frame, a: number, w: number, y0: number, y1: number) => {
  if (!kit.far) kit.slab(wall, rect(a - w / 2, y0, a + w / 2, y1), 0, 0.03, upright, { bevel: 0 });
};
/** A pier that steps out twice from the wall, with a stone near its head. */
function pier(kit: Kit, wall: Frame, a: number, w: number, y0: number, y1: number, cap = true) {
  if (kit.far) return;
  kit.block(wall, a, w + 0.5, y0, y1, 0, 0.1, brick, 0);
  kit.block(wall, a, w + 0.24, y0, y1, 0.1, 0.2, brick, 0);
  kit.block(wall, a, w, y0, y1 + 0.16, 0.2, 0.32, smooth, 0);
  kit.block(wall, a, w + 0.1, y1 + 0.16, y1 + 0.3, 0.02, 0.4, copper, 0);
  if (!cap) return;
  kit.block(wall, a, w + 0.06, y1 - 1.85, y1 - 1.4, 0.3, 0.42, stone);
  kit.block(wall, a, w * 0.68, y1 - 1.4, y1 - 0.55, 0.3, 0.38, stone);
}
function lantern(kit: Kit, wall: Frame, a: number, y: number, d: number) {
  if (kit.far) return;
  kit.block(wall, a, 0.2, y - 0.02, y + 0.46, d, d + 0.2, iron, 0.02);
  kit.block(wall, a, 0.13, y + 0.1, y + 0.34, d + 0.2, d + 0.225, ["paint", "#b7b2a2"], 0);
}
/** A dark double door with panes in its upper half and a light over it. */
function entrance(kit: Kit, wall: Frame, a: number, w: number, y0: number, y1: number, d: number, leaf = 2.15) {
  kit.panel(wall, rect(a - w / 2, y0, a + w / 2, y1), oxblood, d);
  if (kit.far) return;
  if (y1 - y0 > leaf + 0.4) kit.glazing(wall, rect(a - w / 2 + 0.08, y0 + leaf + 0.1, a + w / 2 - 0.08, y1 - 0.06), d + 0.02, { glass: pane, frame: iron, columns: 4, rows: 2, bar: 0.04 });
  for (const s of [-1, 1]) {
    const c = a + (s * w) / 4;
    kit.glazing(wall, rect(c - w / 4 + 0.12, y0 + 1, c + w / 4 - 0.12, y0 + leaf - 0.14), d + 0.02, { glass: pane, frame: iron, columns: 2, rows: 2, bar: 0.035 });
    kit.block(wall, c, w / 2 - 0.26, y0 + 0.2, y0 + 0.85, d, d + 0.03, oxblood);
    kit.block(wall, a + s * 0.08, 0.03, y0 + 0.95, y0 + 1.25, d, d + 0.08, ["metal", "#8d8370"], 0);
  }
  kit.block(wall, a, 0.03, y0, y0 + leaf, d, d + 0.035, iron, 0);
}
/** The copper roof over a side door, on stone brackets. */
function canopy(kit: Kit, wall: Frame, a: number, w: number, y: number, d: number) {
  kit.slab(wall, rect(a - w / 2, y, a + w / 2, y + 0.16), 0, d, ["paint", "#8b887c"], { bevel: 0 });
  kit.slab(wall, rect(a - w / 2 - 0.05, y + 0.16, a + w / 2 + 0.05, y + 0.34), 0, d + 0.06, copper, { bevel: 0.02 });
  if (kit.far) return;
  kit.slab(wall, rect(a - w / 2 + 0.3, y + 0.34, a + w / 2 - 0.3, y + 0.5), 0, d * 0.45, copper, { bevel: 0.02 });
  for (const s of [-1, 1]) for (const [h, out] of [[0.5, 0.25], [0.3, 0.5], [0.14, 0.8]]) kit.block(wall, a + s * (w / 2 - 0.5), 0.2, y - h, y, 0, d * out, stone);
}
/** Three or more steps between two low walls of concrete. */
function stoop(kit: Kit, wall: Frame, a: number, w: number, top: number, count: number, cheek: number) {
  steps(kit, wall.move(0, 0, 0.35), a - w / 2, a + w / 2, top, count, 0.18, 0.32, grey);
  kit.slab(wall, rect(a - w / 2, top - 1.5, a + w / 2, top), 0, 0.36, grey, { bevel: 0 });
  for (const s of [-1, 1]) kit.block(wall, a + s * (w / 2 + cheek / 2), cheek, top - 1.9, top + 0.12, 0, 0.35 + count * 0.32, grey, 0.04);
}
/** Stepped bands of set back brick over the twin windows. */
function crown(kit: Kit, wall: Frame, a: number, y: number) {
  if (!kit.fine) return;
  for (let k = 0; k < 4; k++) {
    kit.block(wall, a, 1.7, y + 1.25 + k * 0.13, y + 1.32 + k * 0.13, 0, 0.05, sooty, 0);
    for (const s of [-1, 1]) {
      kit.block(wall, a + s * 1.06, 0.42, y + 0.62 + k * 0.13, y + 0.69 + k * 0.13, 0, 0.05, sooty, 0);
      kit.block(wall, a + s * 1.36, 0.22, y - 0.1 + k * 0.13, y - 0.03 + k * 0.13, 0, 0.05, sooty, 0);
    }
  }
}
/** Tall twin windows over small ones, up the bay of a side door. */
function twins(kit: Kit, wall: Frame, a: number, [y0, y1, y2, y3]: number[]) {
  const at = [a - 0.54, a + 0.54];
  comb(kit, wall, [[a - 1.2, a - 0.86], [a - 0.2, a + 0.2], [a + 0.86, a + 1.2]].slice(1, 2) as P2[], y3 - 0.45, y3, y3 + 0.65);
  for (const s of [-1, 1]) plate(kit, wall, a + s * 1.06, 0.38, y3 - 0.4, y3 + 0.4, 0.05, stone);
  plate(kit, wall, a, 0.4, y1 - 0.2, y1 + 0.4, 0.05, stone);
  sills(kit, wall, at, y0, 0.6);
  sills(kit, wall, at, y2, 0.6);
  for (const u of at) spandrel(kit, wall, u, 0.6, y1 + 0.42, y2 - 0.17);
  crown(kit, wall, a, y3 + 0.2);
}

/** A garage door under its flat arch, with a row of three windows above. */
const garage = (a: number): Opening => ({ loop: arch(a, 0.04, 3.05, 4.35, "segment", 10), depth: 0.45, reveal: brick, glass: ["glass", "#20282d"], frame: ["paint", "#2a1f1d"], frameWidth: 0.09, columns: 4, rows: 6, bar: 0.06 });

function street(kit: Kit, F: Frame, foot: number) {
  const L = [-half, -7.65] as const,
    R = [13.85, half] as const;
  // The end with the old police post: two window bays around a door bay.
  const bays = [-16.45, -9.45],
    post = -12.9;
  kit.wall(F, rect(L[0], foot, L[1], high), brick, [
    ...bays.flatMap((a) => [light(a, 2.15, 4.55, 1.08), light(a, 6.8, 8.42, 1.12), light(a, 11.4, 14.65, 0.44)]),
    ...lights([post - 0.54, post + 0.54], 11.3, 14.45, 0.6),
    light(post - 0.05, 6.8, 8.4, 1.06),
    { loop: rect(post - 0.85, 1.1, post + 0.85, 4.95), depth: 0.55, open: true, reveal: stone },
  ]);
  entrance(kit, F, post, 1.7, 1.1, 4.95, -0.55, 2.35);
  for (const a of bays) {
    comb(kit, F, [[a - 0.92, a - 0.6], [a + 0.6, a + 0.92]], 8.2, 8.85, 9.25);
    comb(kit, F, [[a - 0.44, a - 0.24], [a + 0.24, a + 0.44]], 14.65, 15.05, 15.45);
    sills(kit, F, [a], 2.15, 1.08);
    sills(kit, F, [a], 6.8, 1.12);
    sills(kit, F, [a], 11.4, 0.44);
    spandrel(kit, F, a, 1.08, 4.6, 6.6);
  }
  comb(kit, F, [[post - 1.25, post - 0.88], [post - 0.16, post + 0.16], [post + 0.88, post + 1.25]], 14.1, 15, 15.4);
  plate(kit, F, post, 0.4, 10.75, 11.3, 0.05, stone);
  sills(kit, F, [post - 0.54, post + 0.54], 11.3, 0.6);
  sills(kit, F, [post - 0.05], 6.8, 1.06);
  spandrel(kit, F, post - 0.05, 1.06, 8.8, 10.7);
  // Its stone frame, with the word cut over the door.
  if (!kit.far) {
    kit.slab(F, [[post - 1.45, 1.1], [post - 0.85, 1.1], [post - 0.85, 4.95], [post + 0.85, 4.95], [post + 0.85, 1.1], [post + 1.45, 1.1], [post + 1.45, 5.65], [post - 1.45, 5.65]], 0, 0.16, stone);
    kit.slab(F, [[post - 1.12, 1.1], [post - 0.85, 1.1], [post - 0.85, 4.95], [post + 0.85, 4.95], [post + 0.85, 1.1], [post + 1.12, 1.1], [post + 1.12, 5.05], [post - 1.12, 5.05]], 0.16, 0.24, stone);
    letters(kit, F.move(0, 0, 0.16), "POLICE", post, 5.18, 0.34, 0.03, ["limestone", "#7f7969"], { weight: 0.18 });
  }
  for (const s of [-1, 1]) lantern(kit, F, post + s * 1.62, 3.5, 0);
  stoop(kit, F, post, 3.2, 1.1, 5, 0.9);
  for (const a of [-14.75, -11.05]) pier(kit, F, a, 0.62, 1.2, high - 0.25);
  for (const [a, w] of [[-17.95, 1.1], [-8.05, 0.55]]) pier(kit, F, a, w, 1.2, high, false);

  if (!kit.far) {
    for (const [a, b] of [[L[0], L[1]], R]) kit.panel(F, rect(a, 15.95, b, high), sooty, 0.01);
    for (const [a, b] of [[L[0], -14.9], [-10.9, L[1]]]) kit.slab(F, rect(a, foot, b, 1.12), 0, 0.4, grey, { bevel: 0.03 });
    kit.slab(F, rect(17.8, foot, half, 1), 0, 0.12, grey, { bevel: 0.03 });
  }

  // The other end: a door under a copper canopy.
  const side = 16.1;
  kit.wall(F, rect(R[0], foot, R[1], high), brick, [
    ...lights([side - 0.54, side + 0.54], 11.02, 14.25, 0.6),
    ...lights([side - 0.54, side + 0.54], 6.65, 8.15, 0.6),
    { loop: rect(side - 0.82, 0.6, side + 0.82, 4.4), depth: 0.5, open: true, reveal: stone },
  ]);
  entrance(kit, F, side, 1.64, 0.6, 4.4, -0.5, 2.35);
  twins(kit, F, side, [6.65, 8.15, 11.02, 14.25]);
  if (!kit.far) kit.slab(F, [[side - 1.3, 0.6], [side - 0.82, 0.6], [side - 0.82, 4.4], [side + 0.82, 4.4], [side + 0.82, 0.6], [side + 1.3, 0.6], [side + 1.3, 5.1], [side - 1.3, 5.1]], 0, 0.14, stone);
  canopy(kit, F, side, 3.2, 5.1, 1.45);
  for (const s of [-1, 1]) lantern(kit, F, side + s * 1.06, 3.4, 0.14);
  stoop(kit, F, side, 3.4, 0.6, 3, 0.75);

  // The long hall between them, over the garages.
  const halls = [-5.85, -1.05, 7.55, 11.85],
    door = 2.95;
  kit.wall(F, rect(L[1], 9.6, R[0], eave), brick, [
    ...halls.flatMap((a) => lights([a - 0.95, a, a + 0.95], 11.02, 14.2, 0.56)),
    light(door, 11.9, 14.2, 0.88),
    ...lights([door - 0.88, door + 0.88], 11.9, 14.2, 0.36),
  ]);
  if (!kit.far) kit.panel(F, rect(L[1], 15.12, R[0], eave), sooty, 0.012);
  for (const a of halls) {
    comb(kit, F, [[a - 1.52, a - 1.27], [a - 0.63, a - 0.32], [a + 0.32, a + 0.63], [a + 1.27, a + 1.52]], 13.85, 14.65, 15.1);
    sills(kit, F, [a - 0.95, a, a + 0.95], 11.02, 0.56);
  }
  comb(kit, F, [[door - 1.35, door - 1.08], [door - 0.68, door - 0.46], [door + 0.46, door + 0.68], [door + 1.08, door + 1.35]], 13.85, 14.65, 15.1);
  for (const a of [-3.4, 1.0, 5.1, 9.65]) pier(kit, F, a, 0.7, 10, eave);

  // The garages come forward under a ledge of stone.
  for (const [a0, a1, one, two, mid] of [[-7.7, 0.75, -6.02, -1.55, -3.8], [5.25, 13.85, 7.35, 11.65, 9.5]]) {
    const G = F.move(0, 0, garages);
    const upper = [one - 0.1, two + 0.1];
    kit.wall(G, rect(a0, foot, a1, 10), brick, [garage(one), garage(two), ...upper.flatMap((a) => lights([a - 0.95, a, a + 0.95], 6.87, 8.35, 0.6))]);
    kit.slab(F, rect(a0 - 0.02, 9.86, a1 + 0.02, 10.06), -0.02, garages + 0.08, stone, { bevel: 0 });
    for (const [a, s] of [[a0, -90], [a1, 90]] as const) {
      const E = facing(a, front + garages / 2, s, F.o[1]);
      kit.wall(E, rect(-garages / 2, foot, garages / 2, 9.9), brick);
    }
    if (kit.far) continue;
    for (const [w, y0, y1] of [[1.9, 10.06, 10.3], [1.1, 10.3, 10.6], [0.62, 10.6, 11]]) kit.block(F, mid, w, y0, y1, 0, garages, stone);
    for (const a of upper) {
      for (const [b, w] of [[-1.42, 0.34], [-0.475, 0.28], [0.475, 0.28], [1.42, 0.34]]) {
        kit.block(G, a + b, w, 8.12, 8.76, 0, 0.06, stone);
        kit.block(G, a + b, w, 6.45, 6.87, 0, 0.12, stone);
      }
      kit.block(G, a, 3.1, 6.7, 6.87, 0, 0.1, stone);
    }
    for (const a of [one, two]) {
      // Bricks on end fan over the arch, and boards close the foot of the door.
      const head = arch(a, 0.04, 3.05, 4.35, "segment", 10).slice(1, -1);
      kit.slab(G, [...head, [a + 1.8, 5.1], [a, 5.55], [a - 1.8, 5.1]].slice().reverse() as P2[], 0, 0.03, upright, { bevel: 0 });
      kit.block(G, a, 2.9, 0.06, a > 5 ? 1.2 : 1.7, -0.44, -0.39, oxblood, 0);
      if (a < 5) for (const b of [-0.75, 0, 0.75]) kit.block(G, a + b, 0.07, 0.06, 3.6, -0.44, -0.36, iron, 0);
      kit.block(G, a, 3, 3.62, 3.76, -0.44, -0.35, ["paint", "#2a1f1d"], 0);
      for (const s of [-1, 1]) kit.slab(G, s < 0 ? [[a - 1.72, 3.8], [a - 1.53, 3.8], [a - 1.53, 4.0], [a - 1.72, 4.75]] : [[a + 1.53, 3.8], [a + 1.72, 3.8], [a + 1.72, 4.75], [a + 1.53, 4.0]], 0, 0.05, stone);
    }
    // The stone wedge, the T and the foot of the pier between two doors.
    const pierW = two - one - 3.1;
    kit.block(G, mid, pierW, 0, 3.7, 0, 0.14, smooth, 0);
    kit.slab(G, [[mid - pierW / 2, 3.7], [mid + pierW / 2, 3.7], [mid + pierW / 2 - 0.08, 4.75], [mid + 0.42, 5], [mid + 0.4, 5.3], [mid + 0.28, 5.35], [mid + 0.28, 6.05], [mid - 0.28, 6.05], [mid - 0.28, 5.35], [mid - 0.4, 5.3], [mid - 0.42, 5], [mid - pierW / 2 + 0.08, 4.75]], 0, 0.22, stone);
    kit.block(G, mid, pierW + 0.06, foot, 1.02, 0, 0.26, grey);
    kit.slab(G, [[mid - 0.12, 6.85], [mid + 0.12, 6.85], [mid + 0.12, 7.4], [mid + 0.34, 7.45], [mid + 0.34, 8.7], [mid - 0.34, 8.7], [mid - 0.34, 7.45], [mid - 0.12, 7.4]], 0, 0.14, stone);
    lantern(kit, G, mid, 3.4, 0.22);
    // Pointed posts end the block.
    for (const a of a0 < 0 ? [a1 - 0.3] : [a0 + 0.3, a1 - 0.35]) {
      kit.block(G, a, 0.62, 0.9, 10.3, 0, 0.18, smooth, 0);
      kit.slab(G, [[a - 0.31, 10.3], [a + 0.31, 10.3], [a + 0.31, 10.75], [a, 11.15], [a - 0.31, 10.75]], -0.3, 0.2, stone, { back: true });
      kit.block(G, a, 0.72, foot, 0.95, 0, 0.26, grey);
    }
  }

  // The main door between the garages, in a stepped frame of stone.
  const P = F.move(0, 0, porch);
  const middle: P2[] = [[0.75, foot], [5.25, foot], [5.25, 10.6], [4.7, 10.6], [4.7, 11.3], [1.2, 11.3], [1.2, 10.6], [0.75, 10.6]];
  kit.wall(P, middle, brick, [
    light(door, 6.95, 8.4, 0.9),
    ...lights([door - 0.95, door + 0.95], 6.95, 8.4, 0.34),
    { loop: [[door - 0.85, 0.2], [door - 0.85, 3.75], [door - 0.62, 3.75], [door - 0.62, 4.1], [door - 0.45, 4.1], [door - 0.45, 4.4], [door + 0.45, 4.4], [door + 0.45, 4.1], [door + 0.62, 4.1], [door + 0.62, 3.75], [door + 0.85, 3.75], [door + 0.85, 0.2]], depth: 0.6, open: true, reveal: stone },
  ]);
  for (const [a, s] of [[0.75, -90], [5.25, 90]] as const) kit.wall(facing(a, front + porch / 2, s, F.o[1]), rect(-porch / 2, foot, porch / 2, 10.6), brick);
  crate(kit, [0.75, front - 0.02], [5.25, front + porch + 0.06], F.o[1] + 10.58, F.o[1] + 10.72, stone);
  crate(kit, [1.2, front - 0.02], [4.7, front + porch + 0.06], F.o[1] + 11.28, F.o[1] + 11.48, stone);
  crate(kit, [1.22, front], [4.68, front + porch], F.o[1] + 10.6, F.o[1] + 11.3, brick);
  entrance(kit, P, door, 1.72, 0.2, 4.4, -0.6, 2.4);
  if (!kit.far) {
    const step = (w: number, y: number): P2[] => [[w, y]];
    const right: P2[] = [[1.42, 4.85], [1.12, 4.85], [1.12, 5.3], [0.9, 5.3], [0.9, 5.75], [0.68, 5.75], [0.68, 6.05], [0.45, 6.05], [0.45, 6.35]];
    const inner: P2[] = [[-0.85, 0.2], [-0.85, 3.75], [-0.62, 3.75], [-0.62, 4.1], [-0.45, 4.1], [-0.45, 4.4], [0.45, 4.4], [0.45, 4.1], [0.62, 4.1], [0.62, 3.75], [0.85, 3.75], [0.85, 0.2]];
    const outline = [...step(-1.42, 0.2), ...inner, ...step(1.42, 0.2), ...right, ...right.map(([a, b]): P2 => [-a, b]).reverse()];
    kit.slab(P, outline.map(([a, b]): P2 => [a + door, b]), 0, 0.2, stone);
    // The arms of the city in the head of the frame, and the shield above the windows.
    kit.slab(P, Array.from({ length: 16 }, (_, i): P2 => [door + 0.3 * Math.cos((Math.PI * i) / 8), 5.45 + 0.42 * Math.sin((Math.PI * i) / 8)]), 0.2, 0.28, stone);
    kit.block(P, door, 0.16, 5.2, 5.72, 0.28, 0.33, stone);
    kit.block(P, door, 0.42, 5.4, 5.52, 0.28, 0.33, stone);
    kit.slab(P, [[door, 9], [door + 0.14, 9.2], [door + 0.24, 9.4], [door + 0.45, 9.4], [door + 0.7, 9.3], [door + 0.7, 9.65], [door + 0.4, 9.85], [door - 0.4, 9.85], [door - 0.7, 9.65], [door - 0.7, 9.3], [door - 0.45, 9.4], [door - 0.24, 9.4], [door - 0.14, 9.2]], 0, 0.1, stone);
    for (const [b, w] of [[-1.3, 0.3], [-0.62, 0.2], [0.62, 0.2], [1.3, 0.3]]) {
      kit.block(P, door + b, w, 8.15, 8.76, 0, 0.06, stone);
      kit.block(P, door + b, w, 6.5, 6.95, 0, 0.12, stone);
    }
    kit.block(P, door, 2.9, 6.78, 6.95, 0, 0.1, stone);
    for (const a of [1.12, 4.88]) {
      kit.block(P, a, 0.66, 0.95, 10.2, 0, 0.16, smooth, 0);
      kit.block(P, a, 0.72, foot, 1.02, 0, 0.26, grey);
    }
    for (const s of [-1, 1]) lantern(kit, P, door + s * 1.2, 2.8, 0.2);
    // The bowl that holds the flagpole.
    for (const [w, y0, y1, d] of [[0.24, 10.35, 10.5, 0.2], [0.44, 10.5, 10.62, 0.34], [0.66, 10.62, 10.76, 0.48], [0.95, 11.2, 11.5, 0.5]]) kit.block(P, door, w, y0, y1, 0, d, stone);
    const pole = (y: number) => P.at(door, y, 0.3);
    kit.tube([pole(10.7), pole(16.5)], 0.035, ["metal", "#6d6f70"], 8);
  }
  kit.slab(P, rect(door - 0.9, foot, door + 0.9, 0.2), 0, 0.3, grey, { bevel: 0 });
}

/** The wall on the market square, from the canopied door at its left to the street corner. */
function square(kit: Kit, S: Frame, foot: number) {
  const slim = [-4.1, 8.25],
    wide = 2.25,
    door = -9.35;
  const six = [-1.6, -0.96, -0.32, 0.32, 0.96, 1.6].map((b) => wide + b),
    three = [wide - 1.38, wide, wide + 1.38];
  kit.wall(S, rect(-front, foot, front, eave), brick, [
    ...slim.flatMap((a) => [light(a, 1.45, 4.3, 1.15), ...lights([a - 1.45, a + 1.45], 1.45, 4.3, 0.32), light(a, 6.8, 8.35, 1.15), light(a, 10.1, 11.4, 1.15), light(a, 12.2, 14.55, 0.5)]),
    ...lights(six, 12.55, 14.85, 0.34),
    ...lights(three, 10.4, 11.55, 0.8),
    ...lights(three, 7.15, 8.55, 0.8),
    light(wide, 1.75, 4.55, 0.92),
    ...lights([wide - 1.38, wide + 1.38], 1.75, 4.55, 0.6),
    ...lights([door - 0.54, door + 0.54], 11.1, 14.1, 0.58),
    ...lights([door - 0.54, door + 0.54], 8.4, 9.75, 0.58),
    ...lights([door - 0.54, door + 0.54], 5.55, 6.3, 0.56),
    { loop: rect(door - 0.86, 0.3, door + 0.86, 2.75), depth: 0.45, open: true, reveal: stone },
  ]);
  if (!kit.far) kit.panel(S, rect(-front, 15.9, front, eave), sooty, 0.012);
  for (const a of slim) {
    comb(kit, S, [[a - 0.92, a - 0.62], [a + 0.62, a + 0.92]], 10.95, 11.45, 11.8);
    comb(kit, S, [[a - 0.55, a - 0.27], [a + 0.27, a + 0.55]], 14.2, 14.95, 15.35);
    plate(kit, S, a, 1.3, 11.8, 12.15, 0.05, stone);
    for (const y of [1.45, 6.8, 10.1]) sills(kit, S, [a], y, 1.15);
    sills(kit, S, [a - 1.45, a + 1.45], 1.45, 0.32);
    spandrel(kit, S, a, 1.15, 4.35, 6.62);
    spandrel(kit, S, a, 1.15, 8.4, 9.92);
  }
  if (!kit.far) {
    // One frame of stone holds the six slits and the windows under them.
    const [a, b] = [wide - 2.15, wide + 2.15];
    kit.slab(S, rect(a, 14.85, b, 15.6), 0, 0.05, stone, { bevel: 0 });
    for (const x of [a, b - 0.35]) kit.slab(S, rect(x, 11.2, x + 0.35, 14.85), 0, 0.05, stone, { bevel: 0 });
    for (let k = 0; k < 5; k++) kit.slab(S, rect(six[k] + 0.17, 12.55, six[k + 1] - 0.17, 14.85), 0, 0.045, stone, { bevel: 0 });
    kit.slab(S, rect(a + 0.35, 12.3, b - 0.35, 12.55), 0, 0.12, grey);
    kit.slab(S, rect(a + 0.35, 11.95, b - 0.35, 12.3), 0, 0.05, stone, { bevel: 0 });
    for (const s of [-1, 1]) {
      plate(kit, S, wide + s * 0.69, 0.3, 11.25, 11.95, 0.05, stone);
      plate(kit, S, wide + s * 0.72, 0.34, 4.1, 5, 0.05, stone);
      plate(kit, S, wide + s * 2.05, 0.5, 4.1, 5, 0.05, stone);
    }
    sills(kit, S, three, 10.4, 0.8);
    sills(kit, S, three, 7.15, 0.8);
    sills(kit, S, three, 1.75, 0.8);
    for (const x of three) spandrel(kit, S, x, 0.8, 8.6, 10.2);
    spandrel(kit, S, wide, 0.92, 4.6, 6.95);
    kit.slab(S, [[door - 1.45, 0.3], [door - 0.86, 0.3], [door - 0.86, 2.75], [door + 0.86, 2.75], [door + 0.86, 0.3], [door + 1.45, 0.3], [door + 1.45, 4.5], [door - 1.45, 4.5]], 0, 0.14, stone);
    for (const s of [-1, 1]) kit.glazing(S, rect(door + s * 0.54 - 0.28, 3.3, door + s * 0.54 + 0.28, 4), 0.15, { glass: pane, frame: iron, columns: 2, rows: 2, bar: 0.03 });
  }
  twins(kit, S, door, [8.4, 9.75, 11.1, 14.1]);
  entrance(kit, S, door, 1.72, 0.3, 2.75, -0.45, 2.3);
  canopy(kit, S, door, 3.3, 4.9, 1.5);
  for (const s of [-1, 1]) lantern(kit, S, door + s * 1.16, 1.95, 0.14);
  for (const a of [-0.9, 5.5]) lantern(kit, S, a, 3.95, 0.32);
  stoop(kit, S, door, 3.1, 0.3, 3, 0.75);
  for (const a of [5.5, -0.95]) pier(kit, S, a, 1.1, 0.7, eave);
  pier(kit, S, -6.75, 0.5, 0.7, eave, false);
  pier(kit, S, front - 0.75, 0.9, 0.7, eave + 0.4, false);
  kit.slab(S, rect(-7.0, foot, front + 0.05, 0.72), 0, 0.42, grey, { bevel: 0.03 });
  kit.slab(S, rect(-front - 0.05, foot, -11.5, 0.72), 0, 0.2, grey, { bevel: 0.03 });
}

/** The arched roof, its ends rounded off towards the outer walls. */
function vault(kit: Kit, y: number) {
  const n = kit.far ? 6 : kit.fine ? 24 : 12,
    end = half - 0.4,
    [v0, v1] = [back + 0.4, front - 0.4];
  const low = y + eave - 0.08;
  // Across the arch: how far along, and how high it stands there.
  const line = Array.from({ length: n + 1 }, (_, i) => {
    const t = (2 * i) / n - 1;
    return { v: v0 + ((v1 - v0) * i) / n, rise: 2.4 * (1 - t * t) };
  });
  line.slice(1).forEach((b, i) => {
    const a = line[i];
    const at = (u: number, { v, rise }: typeof a): [number, number, number] => [u, low + rise, v];
    const edge = (u: number, { v }: typeof a): [number, number, number] => [u, low, v];
    const crest = ({ rise }: typeof a) => end - rise * 1.05;
    kit.face([at(-crest(b), b), at(crest(b), b), at(crest(a), a), at(-crest(a), a)], membrane);
    kit.face([edge(-end, b), at(-crest(b), b), at(-crest(a), a), edge(-end, a)], membrane);
    kit.face([at(crest(b), b), edge(end, b), edge(end, a), at(crest(a), a)], membrane);
  });
}

/** Fire station 31 of 1931: a long brick front of garages in the Art Deco manner, with a hose tower at the rear. */
function station(kit: Kit) {
  const y = kit.ground(0, front + 2);
  const foot = -1.3;
  const plan: P2[] = [[-half, front], [half, front], [half, back], [wing, back], [wing, -front], [-half, -front]];
  street(kit, facing(0, front, 0, y), foot);
  square(kit, facing(-half, 0, -90, y), foot);
  // The rear walls: darker brick below, a paler one where they were laid again.
  const seam = 13.6;
  shell(kit, plan, y + foot, y + seam, brick, (i, l) => {
    if (i === 2)
      return [
        ...[3.2, 7.6, 17.2, 20.2].flatMap((a) => lights([a - 0.62, a, a + 0.62], y + 10.3, y + 13.3, 0.42)),
        ...[17, 18.1, 26.6].map((a) => light(a, y + 6.5, y + 8, a > 20 ? 1.05 : 0.6)),
        ...[16.6, 28.6].map((a) => light(a, y + 2.2, y + 4.2, 0.7)),
        ...lights([26, 27], y + 10.3, y + 13.3, 0.5),
      ].filter(() => l > 20);
    return [];
  }, [0, 5]);
  shell(kit, plan, y + seam, y + eave, pale, () => [], [0, 5]);
  kit.course(plan, y + eave, [[0, -0.12], [0.1, -0.1], [0.1, 0.1], [-0.42, 0.1]], copper, { closed: true });
  // The two ends of the front rise a little over the roof.
  for (const [a, b] of [[-half, -7.65], [13.85, half]]) crate(kit, [a, front - 0.42], [b, front - 0.01], y + eave - 0.05, y + high, sooty);
  for (const [a, b] of [[-half - 0.08, -7.6], [13.8, half + 0.08]]) crate(kit, [a, front - 0.5], [b, front + 0.1], y + high, y + high + 0.16, copper, { under: true });
  crate(kit, [half - 0.42, front - 4.6], [half - 0.01, front - 0.42], y + eave - 0.05, y + high, pale);
  crate(kit, [half - 0.5, front - 4.6], [half + 0.08, front - 0.42], y + high, y + high + 0.16, copper, { under: true });
  vault(kit, y);
  // The flat roof over the wing.
  kit.face([[-half + 0.4, y + eave - 0.06, back + 0.42], [wing - 0.4, y + eave - 0.06, back + 0.42], [wing - 0.4, y + eave - 0.06, -front + 0.4], [-half + 0.4, y + eave - 0.06, -front + 0.4]], membrane);

  // The corner on the driveway thickens towards the ground.
  const E = facing(half, 0, 90, y);
  if (!kit.far) {
    [[12, 0.1], [9.9, 0.2], [7.6, 0.3], [4.7, 0.42]].forEach(([top, d]) => kit.slab(E, rect(-front, foot, -front + 1.5, top), 0, d, brick, { bevel: 0 }));
    kit.slab(E, rect(-front, foot, -back, 0.8), 0, 0.1, grey, { bevel: 0 });
    kit.slab(facing(0, back, 180, y), rect(-half, foot, -wing, 0.45), 0, 0.08, grey, { bevel: 0 });
    kit.slab(facing(-15.4, -front, 180, y), rect(-3.25, foot, 3.25, 0.45), 0, 0.08, grey, { bevel: 0 });
    kit.slab(facing(-17.4, -front, 180, y), rect(-0.5, -0.4, 0.5, 1.75), 0, 0.05, ["paint", "#3c4144"], { bevel: 0 });
  }

  // The tower where the hoses hang to dry.
  const [t0, t1, s0, s1] = [3.5, 7.8, -front, -7.4];
  const tower: P2[] = [[t0, s1], [t1, s1], [t1, s0], [t0, s0]];
  const slits = (i: number, l: number) => (i === 0 ? [] : [...lights([l / 2 - 0.42, l / 2 + 0.42], y + 20.9, y + 22.4, 0.42), light(l / 2, y + 18.6, y + 20, 0.42)]);
  shell(kit, tower, y + foot, y + seam, brick, (i, l) => (i === 0 ? [] : [light(l / 2, y + 10.6, y + 12.1, 0.42), light(l / 2, y + 6.9, y + 8.4, 0.42)]));
  shell(kit, tower, y + seam, y + 23.75, pale, slits);
  kit.course(tower, y + 23.75, [[0, -0.02], [0.09, 0], [0.09, 0.16], [-0.35, 0.16]], copper, { closed: true });
  kit.face([[t0 + 0.2, y + 23.8, s1 - 0.2], [t1 - 0.2, y + 23.8, s1 - 0.2], [t1 - 0.2, y + 23.8, s0 + 0.2], [t0 + 0.2, y + 23.8, s0 + 0.2]], membrane);
  for (const v of [s0 + 1.2, s0 + 3]) beam(kit, [t0 - 0.55, y + 23.3, v], [t0, y + 23.3, v], 0.16, 0.2, iron, true);

  // The chimney, the low annex with its terrace and the porch at the foot of the tower.
  crate(kit, [-4.95, back - 1.05], [-3.55, back + 0.25], y + foot, y + 19.3, brick);
  crate(kit, [-5.05, back - 1.15], [-3.45, back + 0.35], y + 19.3, y + 19.45, grey, { under: true });
  const annex: P2[] = [[t1, back], [14.75, back], [14.75, -front + 0.2], [t1, -front + 0.2]];
  shell(kit, annex, y + foot, y + 6, brick, (i, l) => (i === 2 ? lights([l * 0.25, l * 0.6], y + 1.6, y + 3.9, 1) : []), [0, 3]);
  kit.course(annex, y + 6, [[0, -0.1], [0.1, -0.08], [0.1, 0.1], [-0.35, 0.1]], copper, { closed: true });
  kit.face([[t1, y + 6.04, back], [14.6, y + 6.04, back], [14.6, y + 6.04, -front + 0.35], [t1, y + 6.04, -front + 0.35]], ["gravel", "#77756e"]);
  if (!kit.far) {
    const rail = (h: number): [number, number, number][] => [[t1, y + h, -front + 0.4], [14.5, y + h, -front + 0.4], [14.5, y + h, back]];
    kit.tube(rail(7.05), 0.025, iron, 6);
    kit.tube(rail(6.55), 0.018, iron, 6);
    for (const u of [t1 + 0.1, 10, 12.2, 14.5]) kit.tube([[u, y + 6, -front + 0.4], [u, y + 7.05, -front + 0.4]], 0.022, iron, 6);
    crate(kit, [0.6, back - 2], [t0, back], y + foot, y + 2.1, brick);
    kit.face([[0.45, y + 2.1, back - 2.15], [0.45, y + 2.6, back], [t0, y + 2.6, back], [t0, y + 2.1, back - 2.15]], copper);
    kit.face([[0.45, y + 2.1, back - 2.15], [0.45, y + 2.1, back], [0.45, y + 2.6, back]], copper);
    kit.slab(facing(-1.4, back, 180, y), rect(-1.1, -0.45, 1.1, 2.3), 0, 0.05, oxblood, { bevel: 0 });
  }
}

export const caserne31: Site = {
  name: "Caserne 31",
  roofs: [621],
  origin: onMap(25.25, 152.6),
  degrees,
  radius: 24,
  build: station,
};
