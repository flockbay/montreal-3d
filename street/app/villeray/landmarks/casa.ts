import type { Site } from "./index.ts";
import {
  between,
  circle,
  facing,
  reach,
  rect,
  type Finish,
  type Frame,
  type Kit,
  type Opening,
  type P2,
  type P3,
} from "./kit.ts";
import { box, door, letters, parapet, pave, plot, row, steps, vent } from "./parts.ts";

const brick: Finish = ["brick", "#74604a"];
const orange: Finish = ["brick", "#a26b45"];
const stone: Finish = ["limestone", "#a89f8f"];
const footing: Finish = ["ashlar", "#a49e91"];
const fresh: Finish = ["brick", "#a26a4e"];
const strip: Finish = ["limestone", "#b1a892"];
const zinc: Finish = ["metal", "#4a4d50"];
const seam: Finish = ["metal", "#5a5f64"];
const mullion: Finish = ["metal", "#2b2d30"];
const pane: Finish = ["glass", "#39474f"];
const sky: Finish = ["glass", "#7f929a"];
const dim: Finish = ["glass", "#1f272b"];
const black: Finish = ["paint", "#1b1b1c"];
const frost: Finish = ["glass", "#8fb0ab"];
const concrete: Finish = ["limestone", "#8b8a85"];
const felt: Finish = ["gravel", "#8b8c86"];
const steel: Finish = ["metal", "#a0a3a4"];
const cap: Finish = ["metal", "#77797a"];
const wood: Finish = ["boards", "#8a5530"];

// The bowed end is a part of a circle, whose axis leans a little to the left.
const [cu, cv, r, axis] = [2.1, 9.2, 6.3, -5.3];
const floor = -1.6;

/** Part of a drum between two bearings, from the profile [out, y]. */
const drum = (kit: Kit, from: number, to: number, shape: P2[], f: Finish) =>
  kit.lathe(
    [cu, 0, cv],
    shape.map(([o, y]) => [r + o, y]),
    Math.max(1, Math.round((to - from) / (kit.fine ? 3 : kit.far ? 18 : 7))),
    f,
    { from, to, soft: false },
  );
const spoke = (t: number, out = 0, y = 0) => facing(cu, cv, t, y).move(0, 0, r + out);

/** A hole in the drum with its reveals and glass. */
function porthole(kit: Kit, from: number, to: number, y0: number, y1: number, deep: number, columns: number, rows: number, glass: Finish) {
  drum(kit, from, to, [[-deep, y0], [-deep, y1]], glass);
  for (const [t, s] of [[from, 1], [to, -1]]) {
    const w = facing(cu, cv, t);
    const side = [w.at(0, y0, r), w.at(0, y1, r), w.at(0, y1, r - deep), w.at(0, y0, r - deep)];
    kit.face(s > 0 ? side.reverse() : side, brick);
  }
  drum(kit, from, to, [[0, y1], [-deep, y1]], stone);
  drum(kit, from, to, [[-deep, y0], [0, y0]], stone);
  if (kit.far) return;
  const bar = 0.04;
  for (let i = 0; i <= rows; i++) {
    const y = Math.min(y1 - bar, Math.max(y0 + bar, y0 + ((y1 - y0) * i) / rows));
    drum(kit, from, to, [[-deep, y - bar], [-deep + 0.05, y - bar], [-deep + 0.05, y + bar], [-deep, y + bar]], mullion);
  }
  const edge = (bar / r) * (180 / Math.PI);
  for (let i = 0; i <= columns; i++) {
    const t = Math.min(to - edge, Math.max(from + edge, from + ((to - from) * i) / columns));
    kit.slab(spoke(t, -deep), rect(-bar, y0, bar, y1), 0, 0.06, mullion, { bevel: 0 });
  }
}

function rotunda(kit: Kit) {
  const [l, e] = [-90, 90];
  // Low windows in the stone foot.
  const low = [-5.75, 38.5, 74.9].flatMap((t): P2[] => {
    const w = t === 38.5 ? 5 : 5.75;
    return t < 0 ? [[axis - w, axis + w]] : [[t - w, t + w], [2 * axis - t - w, 2 * axis - t + w]];
  }).sort((a, b) => a[0] - b[0]);
  drum(kit, l, e, [[0, floor], [0, 0.15]], footing);
  let at = l;
  for (const [a, b] of [...low, [e, e]]) {
    if (a > at) drum(kit, at, a, [[0, 0.15], [0, 0.96]], footing);
    if (b > a) porthole(kit, Math.max(l, a), b, 0.15, 0.96, 0.3, 2, 1, dim);
    at = b;
  }
  drum(kit, l, e, [[0, 0.96], [0, 1.24], [0.1, 1.28], [0.1, 1.42], [0, 1.52]], footing);
  drum(kit, l, e, [[0, 1.5], [0, 3.12]], brick);
  drum(kit, l, e, [[0, 3.1], [0.14, 3.14], [0.14, 3.24], [0, 3.32]], stone);
  // Large windows and orange panels take turns between the two ledges.
  const half: [number, number, number, Finish][] = [
    [0, 14.3, 4, pane], [14.3, 26.6, 0, orange], [26.6, 51.1, 4, pane], [51.1, 72.7, 0, orange], [72.7, 78.3, 1, pane], [78.3, 100, 0, brick],
  ];
  porthole(kit, axis - 14.3, axis + 14.3, 3.3, 5.5, 0.22, 4, 3, pane);
  for (const side of [-1, 1])
    for (const [a, b, columns, f] of half.slice(1)) {
      const t = [axis + side * a, axis + side * b].sort((p, q) => p - q);
      const [from, to] = [Math.max(l, t[0]), Math.min(e, t[1])];
      if (to <= from) continue;
      if (columns) porthole(kit, from, to, 3.3, 5.5, 0.22, columns, 3, f);
      else drum(kit, from, to, [[0, 3.3], [0, 5.5]], f);
    }
  drum(kit, l, e, [[0, 5.46], [0.12, 5.5], [0.12, 5.62], [0, 5.68]], stone);
  drum(kit, l, e, [[0, 5.66], [0, 7.2]], brick);
  drum(kit, l, e, [[0.03, 7.18], [0.03, 7.78]], stone);
  drum(kit, l, e, [[0.03, 7.76], [0.1, 7.78], [0.1, 7.88], [-0.4, 7.9], [-0.4, 6.72]], cap);
  const n = kit.sides(60);
  kit.face(
    Array.from({ length: n + 1 }, (_, i): P3 => {
      const t = ((l + ((e - l) * i) / n) * Math.PI) / 180;
      return [cu + (r - 0.35) * Math.sin(t), 6.74, cv + (r - 0.35) * Math.cos(t)];
    }),
    ["boards", "#8a8479"],
  );
  // The name follows the curve on a plaque.
  drum(kit, axis - 39, axis + 39, [[0, 6.1], [0.05, 6.1], [0.05, 6.74], [0, 6.74]], strip);
  if (kit.level > 1) return;
  const word = "CASA . D'ITALIA";
  const wide = (c: string) => (c === " " ? 1.7 : c === "." ? 1.6 : c === "'" ? 1.4 : c === "I" ? 2.2 : 4.6);
  const whole = [...word].reduce((sum, c) => sum + wide(c), 0);
  let x = -whole / 2;
  for (const c of word) {
    const t = axis + ((x + wide(c) / 2) / whole) * 58;
    if (c === ".") kit.slab(spoke(t, 0.05), circle(0, 6.42, 0.065, 12), 0, 0.03, black);
    else if (c !== " ") letters(kit, spoke(t, 0.05), c, 0, 6.24, 0.36, 0, black, { weight: 0.27, width: 0.98 });
    x += wide(c);
  }
  for (const s of [-1, 1])
    for (const [y, w] of [[6.52, 0.1], [6.42, 0.17], [6.32, 0.1]])
      kit.block(spoke(axis + s * 34.5, 0.05), 0, w * 2, y - 0.022, y + 0.022, 0, 0.03, black, 0);
}

/** Four ribs of stone set in the brick. */
function grille(kit: Kit, wall: Frame, a0: number, a1: number, y0: number, y1: number) {
  kit.slab(wall, rect(a0, y0, a1, y1), 0, 0.03, stone, { bevel: 0 });
  if (kit.far) return;
  const n = 4,
    h = (y1 - y0) / n;
  for (let i = 0; i < n; i++) kit.slab(wall, rect(a0, y0 + h * i + 0.035, a1, y0 + h * (i + 1) - 0.035), 0.03, 0.12, stone, { bevel: 0.035 });
}

/** The tall block over the old door, with its stone pylon. */
function entrance(kit: Kit) {
  const wall = between([9, 9.15], [9, 4.2]),
    l = 4.95,
    top = 10.05;
  const m = 2.2;
  kit.wall(wall, rect(0, floor, l, top), brick, [
    { loop: rect(1.42, 0.35, 2.98, 9.65), depth: 0.35, open: true },
  ]);
  const back = -0.35;
  kit.panel(wall, rect(1.42, 5.7, 2.98, 9.65), orange, back);
  kit.panel(wall, rect(1.42, 0.35, 2.98, 5.7), brick, back);
  for (const s of [-1, 1]) {
    kit.glazing(wall, rect(m + s * 0.6 - 0.18, 4.15, m + s * 0.6 + 0.18, 5.6), back + 0.03, { frame: mullion, glass: dim, rows: 2, frameWidth: 0.05 });
    if (!kit.far) kit.block(wall, m + s * 0.6, 0.38, 5.6, 5.74, back, back + 0.12, stone);
  }
  kit.slab(wall, rect(0, 8.92, 1.42, top), 0, 0.05, stone);
  kit.slab(wall, rect(2.98, 8.92, l, top), 0, 0.05, stone);
  kit.block(wall, m, 1.7, 9.6, 10.38, -0.4, 0.12, stone);
  kit.block(wall, m, 1.8, 10.38, 10.46, -0.45, 0.17, cap, 0.01);
  // Three rounded shafts rise from the hood to above the roof.
  kit.block(wall, m, 0.86, 3.7, 10.78, back, 0.16, stone);
  kit.block(wall, m, 0.96, 10.78, 10.86, back, 0.24, cap, 0.01);
  if (!kit.far)
    for (const x of [-0.29, 0, 0.29]) {
      kit.lathe(wall.at(m + x, 4.75, 0.14), [[0.14, 0], [0.14, 5.95]], kit.sides(12), stone);
      if (kit.fine)
        for (const [w, b, h] of [[0.15, 3.72, 0.95], [0.12, 4.6, 0.32]])
          kit.block(wall, m + x, w, b, b + h, 0.1, 0.36, stone, 0.04);
    }
  grille(kit, wall, 0.45, 0.98, 7.72, 8.34);
  grille(kit, wall, 3.48, 4.02, 7.72, 8.34);
  const mast = wall.at(m, 0, 0.42);
  kit.tube([[mast[0], 8.6, mast[2]], [mast[0], 14.4, mast[2]]], 0.045, steel);
  if (!kit.far) for (const y of [8.75, 9.15, 9.5]) kit.block(wall, m, 0.16, y, y + 0.2, 0.1, 0.5, mullion, 0.02);
  // The doorway in white stone.
  kit.slab(wall, rect(0.95, 3.46, 3.6, 3.68), 0, 0.42, footing);
  for (const [a, w] of [[1.2, 0.44], [3.15, 0.56]]) kit.block(wall, a, w, floor, 3.46, -0.35, 0.3, footing, 0.09);
  door(kit, wall, 2.14, 0.4, 1.45, 2.66, -0.12, { leaves: 2, wood, lights: 0.7, panels: 1, glass: dim });
  kit.block(wall, 2.14, 1.45, 3.06, 3.46, -0.3, 0.02, footing);
  steps(kit, wall.move(0, 0, 0.35), 0.9, 3.6, 0.38, 4, 0.13, 0.3, concrete, 0.3);
  kit.block(wall, 2.2, 2.5, floor, 0.38, -0.2, 0.42, concrete);
  if (!kit.far) {
    for (const a of [0.88, 3.72]) {
      kit.block(wall, a, 0.13, 2.85, 3.1, 0.02, 0.16, ["paint", "#c9c8c0"], 0.02);
    }
    kit.slab(wall, rect(0.55, 1.95, 0.85, 2.4), 0, 0.05, ["gilt", "#7a6228"]);
    kit.slab(wall, rect(3.62, 1.95, 4.2, 2.45), 0, 0.04, ["paint", "#c9c9c4"]);
  }
  foot(kit, wall, 0, 0.95, []);
  foot(kit, wall, 3.45, l, []);
}

/** White stone at the bottom of a brick wall, with its low windows. */
function foot(kit: Kit, wall: Frame, a0: number, a1: number, lights: P2[]) {
  const holes = lights.map(([a, w]) => rect(a - w / 2, 0, a + w / 2, 0.92));
  kit.slab(wall, rect(a0, floor, a1, 1.26), 0, 0.06, footing, { holes, bevel: 0 });
  kit.slab(wall, rect(a0, 1.26, a1, 1.5), 0, 0.14, footing, { bevel: 0.04 });
  holes.forEach((loop, i) =>
    kit.glazing(wall, loop, 0.005, { glass: dim, frame: mullion, frameWidth: 0.05, columns: lights[i][1] > 0.6 ? 2 : 1 }),
  );
}

function auditorium(kit: Kit) {
  const u = 10.4,
    top = 9.42;
  const wall = between([u, 3.4], [u, -19]);
  const l = 22.4;
  const thirds = [[5.72, 6.2], [6.76, 7.24], [7.82, 8.3], [10.2, 10.68], [11.26, 11.74], [12.34, 12.82], [14.66, 15.14], [15.72, 16.2], [16.76, 17.24]];
  const holes = thirds.map(([a, b]): Opening => ({ loop: rect(a, 3.25, b, 8.78), depth: 0.4, open: true }));
  kit.wall(wall, rect(0, floor, l, top), brick, holes);
  for (const [a, b] of thirds) {
    kit.glazing(wall, rect(a, 3.25, b, 7.12), -0.4, { frame: ["paint", "#2c2023"], glass: dim, frameWidth: 0.07 });
    if (kit.fine) kit.block(wall, (a + b) / 2, b - a, 3.95, 4.02, -0.4, -0.33, ["paint", "#2c2023"], 0);
    kit.block(wall, (a + b) / 2, b - a, 7.1, 7.34, -0.42, -0.1, stone);
    kit.panel(wall, rect(a, 7.34, b, 8.78), orange, -0.16);
  }
  // The stone band steps over the piers between the windows.
  let from = 0;
  for (const g of [0, 3, 6]) {
    kit.slab(wall, rect(from, 8.76, thirds[g][0], top), 0, 0.06, stone, { bevel: 0 });
    for (const [a, b] of thirds.slice(g, g + 3)) kit.panel(wall, rect(a, 8.76, b, top), stone, -0.02);
    for (const i of [g, g + 1]) {
      const [a, b] = [thirds[i][1], thirds[i + 1][0]];
      kit.block(wall, (a + b) / 2, b - a - 0.1, 3.25, 8.76, 0, 0.12, brick, 0);
      kit.block(wall, (a + b) / 2, b - a - 0.06, 8.76, 9.52, -0.3, 0.18, stone);
      kit.block(wall, (a + b) / 2, b - a, 9.52, 9.58, -0.35, 0.22, cap, 0.01);
    }
    from = thirds[g + 2][1];
  }
  kit.slab(wall, rect(from, 8.76, l, top), 0, 0.06, stone, { bevel: 0 });
  kit.slab(wall, rect(5.42, 3.08, 17.85, 3.25), 0, 0.18, stone);
  grille(kit, wall, 0.9, 4.3, 7.6, 8.2);
  grille(kit, wall, 18.8, 22.15, 7.6, 8.2);
  for (const a of [2.92, 20.2]) {
    kit.slab(wall, rect(a - 0.32, 3.25, a + 0.32, 5.9), 0, 0.05, stone);
    kit.block(wall, a - 0.06, 0.26, 3.25, 5.9, 0.05, 0.16, stone, 0.05);
    kit.slab(wall, rect(a - 0.5, 3.12, a + 0.5, 3.26), 0, 0.2, stone);
  }
  if (!kit.far)
    for (const [a, s] of [[4.9, 1], [9.4, 1], [13.8, -1], [18.28, -1]]) {
      // A bundle of rods with an axe blade: the emblem of its day.
      kit.lathe(wall.at(a, 7.22, 0.1), [[0.16, 0], [0.17, 0.75], [0.19, 0.78], [0.19, 0.86], [0.17, 0.89], [0.17, 1.54], [0, 1.56]], kit.sides(12), stone, { soft: false });
      kit.slab(wall, rect(a + s * 0.27 - 0.13, 8.08, a + s * 0.27 + 0.13, 8.54), 0, 0.14, stone);
    }
  foot(kit, wall, 0, l, [[2.95, 0.38], ...thirds.map(([a, b]): P2 => [(a + b) / 2 + 0.03, 0.62]), [20.15, 0.38]]);
  // Both ends turn into the building on a quarter circle.
  for (const [v, from, to] of [[3.4 - 0.05, 0, 90], [-19 + 0.05, 90, 180]]) {
    const q = 0.95;
    const turn = (shape: P2[], f: Finish) =>
      kit.lathe([u - q, 0, v], shape.map(([o, y]) => [q + o, y]), kit.sides(12), f, { from, to, soft: false });
    turn([[0.06, floor], [0.06, 1.24], [0.14, 1.28], [0.14, 1.46], [0, 1.52]], footing);
    turn([[0, 1.5], [0, 8.78]], brick);
    turn([[0.06, 8.76], [0.06, top]], stone);
    turn([[0.06, top], [0.12, top], [0.12, top + 0.08], [-0.4, top + 0.09], [-0.4, 9]], cap);
    kit.lathe([u - q, 9.0, v], [[q, 0], [0, 0.01]], kit.sides(12), felt, { from, to });
  }
  parapet(kit, [[u, 3.4], [u, -19]], 9, top, brick, cap, { h: 0.09, thick: 0.4, out: 0.12 });
  const end = facing(u - 1.6, -19.95, 180);
  kit.wall(end, rect(-0.65, floor, 0.65, top), brick);
  kit.slab(end, rect(-0.65, 8.76, 0.65, top), 0, 0.06, stone);
  kit.wall(facing(9.2, 4.34), rect(-0.3, floor, 0.3, top), brick);
  kit.face([[-4.4, 9, 4], [9.45, 9, 4.3], [9.45, 9, 3.4], [10.4, 9, 3.4], [10.4, 9, -19], [9.45, 9, -19.9], [-4.4, 9, -19.9]], felt);
}

/** Dark metal frames in rows of glass. Every wall is given from its left end. */
function curtain(kit: Kit, wall: Frame, a0: number, a1: number, bands: [number, number, Finish][], every: number, out: number, start = 0) {
  for (const [y0, y1, f] of bands) kit.panel(wall, rect(a0, y0, a1, y1), f, out);
  if (kit.far) return;
  for (const y of [...bands.map((b) => b[0]), bands[bands.length - 1][1]])
    kit.block(wall, (a0 + a1) / 2, a1 - a0 + 0.12, y - 0.04, y + 0.04, out - 0.05, out + 0.1, mullion, 0.01);
  const [y0, y1] = [bands[0][0], bands[bands.length - 1][1]];
  for (let a = a0 + (start || every); a < a1 - 0.2; a += every) kit.block(wall, a, 0.05, y0, y1, out, out + 0.05, mullion, 0);
  for (const a of [a0, a1]) kit.block(wall, a, 0.1, y0, y1, out - 0.05, out + 0.04, zinc, 0);
}
const storey: [number, number, Finish][] = [
  [5.1, 5.92, sky], [5.92, 6.55, zinc], [6.55, 7.5, sky], [7.5, 8.42, sky], [8.42, 9.3, sky], [9.3, 9.95, zinc],
];

function wing(kit: Kit) {
  const top = 10.6;
  const [l, rt, back, frontV] = [-13.35, 8.75, -32.45, 14.1];
  const band = (wall: Frame, a0: number, a1: number) => {
    kit.slab(wall, rect(a0, 1.26, a1, 1.5), 0, 0.02, strip, { bevel: 0 });
    kit.slab(wall, rect(a0, floor, a1, 0.05), 0, 0.03, concrete, { bevel: 0 });
  };
  // The end towards the park of the métro, with its name.
  const rear = between([rt, back], [l, back]),
    w = rt - l;
  const shift = 0.55;
  const at = (a: number) => a - shift;
  kit.wall(rear, rect(0, floor, w, top), fresh, [
    { loop: rect(at(13.8), 0.15, at(16.1), 9.95), depth: 0.12, open: true, reveal: zinc },
  ]);
  band(rear, 0, at(13.8));
  band(rear, at(16.1), w);
  const box0 = 0.4;
  curtain(kit, rear, -box0, at(13.25), storey, 3.05, box0, 1.55);
  kit.block(rear, at(13.52), 0.54, floor, 10.85, 0, 0.42, fresh, 0);
  kit.block(rear, at(13.52), 0.6, 10.85, 10.92, -0.35, 0.46, cap, 0.01);
  curtain(kit, rear, at(13.8), at(16.1), [[0.15, 0.95, dim], [0.95, 2.1, zinc], [2.1, 3.15, dim], [3.15, 4.2, dim], [4.2, 5.1, dim], ...storey], 9, -0.1);
  const sign = rect(at(2.35), 2.95, at(10.6), 3.55);
  kit.slab(rear, sign, 0, 0.05, strip);
  letters(kit, rear, "MAISON", at(4.62), 3.03, 0.44, 0.05, black, { weight: 0.27, spacing: 0.14, width: 1.02 });
  letters(kit, rear, "D'ITALIE", at(8.35), 3.03, 0.44, 0.05, black, { weight: 0.27, spacing: 0.14, width: 1.02 });
  if (!kit.far) {
    kit.slab(rear, circle(at(6.32), 3.25, 0.09, 16), 0.05, 0.09, black);
    for (const s of [-1, 1]) for (const i of [0, 1, 2]) kit.block(rear, at(6.48) + s * (3.86 - i * 0.0) - s * (0.13 * i) * 0.5, 0.36 - i * 0.12, 3.02 + i * 0.07, 3.09 + i * 0.07, 0.05, 0.09, black, 0);
  }

  // The street side below the glass box: slits between brick piers.
  const street = between([rt, -24.6], [rt, back]);
  const deep = -24.6 - back;
  const slits = [[0.35, 0.8], [1.65, 2.2], [2.5, 2.85], [3.2, 3.7], [4.15, 4.5], [5.3, 5.65], [5.85, 6.3], [6.75, 7.1]];
  const slit = (list: number[][]) =>
    list.map(([a, b]): Opening => ({ loop: rect(a, 0.12, b, 5.05), depth: 0.25, frame: mullion, glass: pane, frameWidth: 0.05, reveal: zinc }));
  kit.wall(street, rect(0, floor, deep, top), fresh, slit(slits));
  const crossing = (wall: Frame, list: number[][], end: number) => {
    let from = 0;
    for (const [a, b] of [...list, [end, end]]) {
      if (a > from) band(wall, from, a);
      if (b > a && !kit.far) kit.block(wall, (a + b) / 2, b - a, 1.26, 1.5, -0.25, -0.1, strip, 0);
      from = b;
    }
  };
  crossing(street, slits, deep);
  curtain(kit, street, 0, deep + box0, storey, 3.05, box0, 1.0);
  const over = (loop: P3[]) => {
    kit.face(loop, zinc);
    kit.face([...loop].reverse().map(([a, , c]): P3 => [a, 5.06, c]), zinc);
  };
  over([[rt + box0, 9.97, -24.6], [rt + box0, 9.97, back - box0], [rt, 9.97, back], [rt, 9.97, -24.6]]);
  const lid = (a: number, d: number): P3 => {
    const p = rear.at(a, 9.97, d);
    return p;
  };
  over([lid(0, 0), lid(-box0, box0), lid(at(13.25), box0), lid(at(13.25), 0)]);
  kit.wall(facing(rt, -24.6).move(box0 / 2, 0, 0), rect(-box0 / 2, 5.06, box0 / 2, 9.97), zinc);

  // The older low link, with standing seams above it.
  const link = between([9.25, -19.9], [9.25, -24.6]);
  kit.wall(link, rect(0, floor, 4.7, 7.15), brick);
  kit.slab(link, rect(0, 6.6, 4.7, 7.15), 0, 0.05, stone);
  foot(kit, link, 0, 4.7, []);
  kit.face([[8.6, 7.1, -24.6], [8.6, 7.1, -19.9], [9.25, 7.1, -19.9], [9.25, 7.1, -24.6]], cap);
  const clad = between([8.6, -19.9], [8.6, -24.6]);
  kit.panel(clad, rect(0, 6.9, 4.7, 10.2), seam);
  if (kit.fine) row(0, 4.7, 0.42, (a) => kit.block(clad, a, 0.03, 7.1, 10.2, 0, 0.05, zinc, 0));

  // The long side towards the parking lot.
  const lot = between([l, back], [l, frontV]),
    long = frontV - back;
  const pairs = [[9.9, 10.15], [10.75, 11.5], [12.15, 12.5], [14.2, 14.55], [15.1, 15.9], [16.5, 16.85], [18.55, 18.95], [19.4, 20.2], [20.85, 21.25]].map((p) => p.map((a) => a + 0.1));
  kit.wall(lot, rect(0, floor, long, top), fresh, [
    ...slit(pairs),
    { loop: rect(1.25, -0.2, 2.15, 3.95), depth: 0.12, open: true, reveal: zinc },
    { loop: rect(2.95, 1.5, 4.9, 3.95), depth: 0.5, open: true, reveal: zinc },
    ...[25.5, 30, 34.5].map((a): Opening => ({ loop: rect(a, 6.8, a + 1.1, 8.6), depth: 0.2, frame: mullion, glass: pane, rows: 2 })),
  ]);
  crossing(lot, [[1.25, 2.15], [2.95, 4.9], ...pairs], long);
  door(kit, lot, 1.7, -0.2, 0.9, 2.6, -0.1, { leaves: 1, wood: ["paint", "#64696d"], lights: 0.25, panels: 0 });
  kit.panel(lot, rect(1.25, 2.4, 2.15, 3.95), ["paint", "#64696d"], -0.1);
  kit.panel(lot, rect(2.95, 1.5, 4.9, 3.95), ["metal", "#6b6d6d"], -0.48);
  if (kit.fine) row(1.5, 3.95, 0.11, (y) => kit.block(lot, 3.92, 1.95, y - 0.01, y + 0.01, -0.48, -0.46, mullion, 0));
  kit.block(lot, 3.92, 2.3, floor, 1.48, -0.5, 0.25, concrete);
  // A ramp falls away along the wall.
  const p = (a: number, y: number, d: number) => lot.at(a, y, d);
  const g = kit.ground(-15, -20);
  kit.face([p(2.6, 0.75, 2.2), p(15, g, 2.2), p(15, g, 0), p(2.6, 0.75, 0)], concrete);
  kit.slab(lot, [[2.4, floor], [15, floor], [15, g + 0.15], [2.4, 0.95]], 2.2, 2.4, concrete, { back: true });
  kit.wall(lot.move(2.4, 0, 1.1).turn(-90), rect(-1.1, floor, 1.1, 0.95), concrete);
  curtain(kit, lot, 2.9, 21.75, storey, 2.35, box0, 0.65);
  over([p(21.75, 9.97, box0), p(21.75, 9.97, 0), p(2.9, 9.97, 0), p(2.9, 9.97, box0)].reverse());
  for (const [a, s] of [[2.9, -90], [21.75, 90]]) kit.panel(lot.move(a, 0, box0 / 2).turn(s), rect(-box0 / 2, 5.06, box0 / 2, 9.97), pane);
  if (!kit.far) {
    kit.lathe(p(8, 5.0, 0.7), [[0, -0.3], [0.28, -0.3], [0.32, 0.3], [0, 0.3]], 14, steel);
    kit.block(lot, 7.2, 1.5, 4.85, 5.15, 0, 0.5, steel, 0.06);
    if (kit.fine) for (const a of [13.3, 17.7]) for (const y of [0.45, 0.6, 0.75, 0.9]) kit.block(lot, a, 0.9, y, y + 0.07, 0, 0.03, steel, 0);
  }

  // Roof and parapets.
  kit.face([[l, 10, frontV - 1], [-5.6, 10, 12.2], [-6, 10, 9.2], [-4.4, 10, 9.2], [-4.4, 10, -19.9], [rt, 10, -19.9], [rt, 10, back], [l, 10, back]], felt);
  parapet(kit, [[rt, -24.6], [rt, back], [l, back], [l, frontV]], 10, top, fresh, cap, { h: 0.08 });
  const divide = between([-4.4, -19.9], [-4.4, 4]);
  kit.panel(divide, rect(0, 8.9, 23.9, 10.25), brick);
  parapet(kit, [[-4.4, 4], [-4.4, -19.9]].reverse() as P2[], 10, 10.25, brick, cap, { h: 0.08 });
}

/** Glass and grey metal between the bowed end and the brick pier on the left. */
function lobby(kit: Kit) {
  const f = facing(0, 13.2);
  const pier: P2[] = plot(-14, 11.8, -12.85, 14.35);
  pier.forEach((a, i) => {
    const b = pier[(i + 1) % 4];
    kit.wall(between(a, b), rect(0, floor, reach(a, b), 10.85), fresh);
  });
  box(kit, [-13.42, 10.85, 13.08], [1.28, 0.09, 2.65], cap);
  // The great pane, a storey high box of glass in front of it and the dark hall behind.
  const bands: [number, number, Finish][] = [[-0.1, 2.55, dim], [2.55, 4.3, dim], [4.3, 5.6, dim], [5.6, 8.9, dim], [8.9, 9.8, dim]];
  curtain(kit, f, -12.85, -5.95, bands, 1.15, 0);
  curtain(kit, f, -12.7, -6.45, [[5.6, 8.9, pane]], 1.04, 0.75);
  for (const [a, s] of [[-12.7, -90], [-6.45, 90]]) kit.panel(f.move(a, 0, 0.375).turn(s), rect(-0.375, 5.6, 0.375, 8.9), pane);
  for (const [y, up] of [[8.94, true], [5.56, false]] as const) {
    const q = [f.at(-12.7, y, 0.78), f.at(-6.45, y, 0.78), f.at(-6.45, y, 0), f.at(-12.7, y, 0)];
    kit.face(up ? q : q.reverse(), zinc);
  }
  door(kit, f, -11.2, -0.1, 1.9, 2.5, 0.04, { leaves: 2, wood: mullion, lights: 0.92, panels: 0, glass: pane });
  // The dark side follows the bowed end back to the hall.
  const side: P2[] = [[-5.95, 13.2], [-5.6, 11.6], [-5.75, 10.2], [-5.9, 9.1]];
  for (let i = 0; i + 1 < side.length; i++) {
    const w = between(side[i], side[i + 1]),
      n = reach(side[i], side[i + 1]);
    kit.panel(w, rect(0, floor, n, 9.8), ["metal", "#303438"]);
    if (!kit.far) for (const y of [2.2, 4.4, 6.6, 8.8]) kit.block(w, n / 2, n, y - 0.02, y + 0.02, 0, 0.03, mullion, 0);
  }
  kit.wall(facing(-5.05, 9.1), rect(-0.95, floor, 0.95, 9.8), ["glass", "#1c2327"]);
  // The roof edge in grey panels, carried on one round column.
  const edge: P2[] = [[-12.85, 14.35], [-5.5, 14.75], [-4.85, 12.8], [-4.6, 10.6], [-4.7, 9.15]];
  kit.course(edge, 9.8, [[-0.6, 0], [0, 0], [0.05, 0.78], [-0.05, 0.82], [-0.3, 0.82]], zinc);
  kit.face([...edge, [-12.85, 9.15] as P2].map(([u, v]): P3 => [u, 10.5, v]), felt);
  kit.face([...edge, [-12.85, 9.15] as P2].map(([u, v]): P3 => [u, 9.82, v]).reverse(), zinc);
  if (kit.fine) row(0, 7.3, 1.2, (a) => kit.block(between(edge[0], edge[1]), a, 0.02, 9.85, 10.55, 0, 0.055, mullion, 0));
  kit.lathe([-5.75, floor, 14.3], [[0.23, 0], [0.23, 9.8 - floor]], kit.sides(18), ["metal", "#8f9496"]);
  // The flat canopy and the lantern of frosted glass.
  box(kit, [-10.9, 4.25, 14.7], [5.6, 0.4, 3], ["metal", "#3a3d40"], { under: true });
  for (const { a, b } of plot(-15.3, 14, -13.35, 16.1).map((a, i, all) => ({ a, b: all[(i + 1) % 4] })))
    curtain(kit, between(a, b), 0, reach(a, b), [[0.05, 1.2, frost], [1.2, 2.4, frost], [2.4, 3.6, frost], [3.6, 4.8, frost], [4.8, 6, frost]], 0.97, 0);
  box(kit, [-14.32, 5.95, 15.05], [2.1, 0.12, 2.2], mullion);
  box(kit, [-14.32, -1, 15.05], [2.1, 1.1, 2.2], concrete);
}

function tops(kit: Kit) {
  const wall = between([-4.4, 9.15], [9, 9.15]);
  kit.wall(wall, rect(0, floor, 13.4, 10.05), brick);
  kit.slab(wall, rect(0, 9.35, 13.4, 10.05), 0, 0.05, stone);
  foot(kit, wall, 12.4, 13.4, []);
  kit.wall(between([9, 4.05], [-4.4, 4.05]), rect(0, 8.9, 13.4, 10.05), brick);
  kit.face([[-4.4, 9.55, 9.15], [9, 9.55, 9.15], [9, 9.55, 4.05], [-4.4, 9.55, 4.05]], felt);
  parapet(kit, [[-4.4, 9.15], [9, 9.15], [9, 4.05], [-4.4, 4.05]], 9.55, 10.05, brick, cap, { closed: true, h: 0.09 });
  const unit: Finish = ["metal", "#9a9c9a"];
  const units: number[][] = [
    [-7.5, 10, -13.5, 2.1, 1.4, 2.9], [-10.6, 10, -2.2, 4.4, 1.1, 1.5], [-8.1, 10, 4.5, 3.5, 1.3, 2.9], [3.1, 9, -13.4, 2.6, 1.5, 2],
    [3.1, 9, -4.2, 2.6, 1.5, 2], [3.2, 9, 1.5, 1.7, 1.5, 2.6], [3.3, 9.55, 6.4, 1.9, 1.1, 2.8], [2.6, 10, -25, 1.7, 1.4, 4], [5.4, 10, -25.4, 1.9, 1.2, 5],
    [-5.6, 10, -21.3, 4.4, 1.1, 1.5], [5, 9.6, -20, 1.7, 1.5, 3.6], [-8.2, 10, 8.4, 1.6, 1, 1.2], [-7.6, 10, -30, 1.4, 1, 1.4],
  ];
  for (const [u, y, v, w, h, d] of units) {
    box(kit, [u, y, v], [w, h, d], unit, { bevel: 0.04 });
    if (kit.fine) {
      const s = facing(u, v, 90).move(0, 0, w / 2);
      row(-d / 2 + 0.2, d / 2 - 0.2, 0.16, (a) => kit.block(s, a, 0.05, y + 0.25, y + h - 0.2, 0, 0.02, ["metal", "#6f7170"], 0));
    }
    if (!kit.far && w * d > 5) kit.lathe([u, y + h, v], [[0.42, 0], [0.42, 0.14], [0.36, 0.14], [0.36, 0.05], [0, 0.05]], kit.sides(18), ["metal", "#6f7170"], { soft: false });
  }
  if (!kit.far) kit.block(facing(1.6, -24), 0, 3.4, 10.5, 10.95, -1.2, -0.7, steel, 0.05);
  for (const [u, y, v] of [[-1.6, 9, -16.5], [7.2, 9, -16.5], [-1.6, 9, -6.8], [7.2, 9, -6.8], [-1.5, 9, 0.5], [7, 9, -0.5], [-3.2, 9.55, 7], [7.2, 9.55, 7], [6.4, 6.74, 11.4], [-0.6, 6.74, 13.9], [4.6, 6.74, 13.9]])
    vent(kit, u, y, v, steel, 0.7, 0.2);
}

function build(kit: Kit) {
  rotunda(kit);
  entrance(kit);
  auditorium(kit);
  wing(kit);
  lobby(kit);
  tops(kit);
  if (!kit.far) {
    pave(kit, [-12.6, 14.4, 13.4, 17.7], ["limestone", "#8f8c84"], [1.5, 1.4]);
    pave(kit, [6.5, 9.2, 13.4, 14.4], ["limestone", "#8f8c84"], [1.45, 1.3]);
    pave(kit, [9.05, 4, 13.4, 9.2], ["limestone", "#8f8c84"], [1.5, 1.3]);
  }
}

export const casa: Site = {
  name: "Casa d'Italia",
  roofs: [426],
  origin: [583.58, 626.72],
  degrees: 22.17,
  radius: 36,
  build,
};
