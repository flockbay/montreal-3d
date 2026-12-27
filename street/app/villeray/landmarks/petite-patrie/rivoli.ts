import type { Site } from "../index.ts";
import { arch, between, circle, facing, inset, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "../kit.ts";
import { box, door, letters, parapet, row } from "../parts.ts";
import { facade, strip } from "../frontage.ts";

const stone: Finish = ["limestone", "#b9b5ac"];
const cut: Finish = ["limestone", "#c1bcb2"];
const sunk: Finish = ["limestone", "#a29d93"];
const plinth: Finish = ["limestone", "#8d8b86"];
const white: Finish = ["paint", "#cfcec9"];
const sash: Finish = ["paint", "#4b4543"];
const pane: Finish = ["glass", "#3d4850"];
const shop: Finish = ["glass", "#59646a"];
const steel: Finish = ["metal", "#a9acad"];
const red: Finish = ["paint", "#8f0e18"];
const blue: Finish = ["paint", "#6fa9c4"];
const brick: Finish = ["brick", "#3f2f28"];
const coping: Finish = ["metal", "#a7a59f"];
const felt: Finish = ["gravel", "#86837b"];
const shed: Finish = ["metal", "#7d8183"];
const iron: Finish = ["metal", "#4a4c4e"];

const wide = 28.8;
/** How far the stone front turns into rue Bélanger. */
const turned = 6;
const stage = -33.4;
const rear = -39.7;
const middle = 14.4;
/** Foot of the frieze, top of the cornice, tops of the attic at the ends and between the palmettes. */
const beam = 10.6;
const ledge = 12.45;
const low = 14.05;
const high = 15.2;
const pairs = [[8.73, 10.02], [18.78, 20.07]];

const oval = (a: number, y: number, w: number, h: number, n: number): P2[] => circle(0, 0, 0.5, n).map(([p, q]) => [a + p * w, y + q * h]);

/** A moulding along the front and its return, closed at both ends. */
function moulding(kit: Kit, y: number, profile: P2[], f: Finish) {
  kit.course([[0, 0], [wide, 0], [wide, -turned]], y, profile, f, {});
  const loop: P2[] = [...profile, [-0.02, profile.at(-1)![1]], [-0.02, profile[0][1]]];
  kit.panel(between([0, -5], [0, 0], y), loop.map(([d, h]): P2 => [5 + d, h]), f);
  kit.panel(between([wide + 2, -turned], [wide, -turned], y), loop.map(([d, h]): P2 => [2 - d, h]), f);
}

/** A fluted flat pillar with a cap of upright leaves. */
function pillar(kit: Kit, wall: Frame, a: number, w: number) {
  const d = 0.14,
    top = beam - 0.05;
  strip(kit, wall, a - w / 2, 1.5, a + w / 2, top, d, cut);
  if (kit.far) return;
  strip(kit, wall, a - w / 2 - 0.05, 1.5, a + w / 2 + 0.05, 1.68, d + 0.06, cut);
  strip(kit, wall, a - w / 2 - 0.08, top - 0.14, a + w / 2 + 0.08, top, d + 0.14, cut);
  strip(kit, wall, a - w / 2 - 0.03, top - 0.92, a + w / 2 + 0.03, top - 0.84, d + 0.05, cut);
  if (!kit.fine) return;
  strip(kit, wall, a - w / 2 - 0.03, top - 0.32, a + w / 2 + 0.03, top - 0.14, d + 0.08, cut);
  for (let i = 0; i < 6; i++) {
    const m = a + ((i + 0.5) / 6 - 0.5) * w;
    kit.panel(wall, rect(m - 0.032, 2.55, m + 0.032, top - 1), sunk, d + 0.004);
    kit.slab(wall, arch(m, top - 0.82, w / 7.5, 0.46, "round", 4), d, d + 0.05, cut, { bevel: 0.012 });
  }
  for (const s of [-1, 1]) kit.slab(wall, circle(a + s * 0.17, 2.12, 0.13, 12), d, d + 0.04, cut, { bevel: 0.015 });
}

/** An oval shield with a lily, its ribbon and its fruit. */
function shield(kit: Kit, wall: Frame, a: number, y: number, size = 1) {
  const [w, h] = [0.62 * size, 0.94 * size];
  if (kit.far) return kit.panel(wall, oval(a, y, w, h, 8), sunk, 0.02);
  const n = kit.fine ? 24 : 10;
  kit.slab(wall, oval(a, y, w, h, n), 0, 0.07, cut, { bevel: 0.02, holes: [oval(a, y, w * 0.74, h * 0.8, n)] });
  kit.panel(wall, oval(a, y, w * 0.76, h * 0.82, n), cut, 0.02);
  if (!kit.fine) return;
  kit.slab(wall, [[a, y + h * 0.3], [a - w * 0.1, y + h * 0.12], [a - w * 0.04, y - h * 0.06], [a - w * 0.1, y - h * 0.26], [a + w * 0.1, y - h * 0.26], [a + w * 0.04, y - h * 0.06], [a + w * 0.1, y + h * 0.12]], 0.02, 0.06, sunk, { bevel: 0.01 });
  kit.slab(wall, rect(a - w * 0.24, y - h * 0.09, a + w * 0.24, y - h * 0.03), 0.02, 0.06, sunk, { bevel: 0.01 });
  for (const s of [-1, 1]) {
    kit.slab(wall, oval(a + s * w * 0.17, y + h * 0.56, w * 0.32, h * 0.12, 10), 0, 0.06, cut, { bevel: 0.02 });
    for (let i = 0; i < 6; i++) kit.slab(wall, circle(a + s * w * (0.6 + 0.03 * i), y + h * (0.3 - i * 0.135), w * (0.13 - i * 0.008), 7), 0, 0.07, cut, { bevel: 0.03 });
  }
  kit.slab(wall, [[a - w * 0.2, y - h * 0.6], [a, y - h * 0.86], [a + w * 0.2, y - h * 0.6]], 0, 0.05, cut, { bevel: 0.015 });
}

/** A band of key pattern with an open middle. */
function meander(kit: Kit, wall: Frame, [l, b, r, t]: [number, number, number, number], gap: P2) {
  const w = 0.2;
  const legs: [number, number, number, number][] = [[l, t - w, r, t], [l, b, l + w, t - w], [r - w, b, r, t - w], [l + w, b, gap[0], b + w], [gap[1], b, r - w, b + w]];
  for (const [x0, y0, x1, y1] of legs) {
    strip(kit, wall, x0, y0, x1, y1, 0.035, cut);
    if (!kit.fine) {
      if (!kit.far) kit.panel(wall, inset(rect(x0, y0, x1, y1), 0.06), sunk, 0.04);
      continue;
    }
    const along = x1 - x0 > y1 - y0,
      [from, to] = along ? [x0, x1] : [y0, y1];
    const mark = (p0: number, q0: number, p1: number, q1: number) =>
      kit.panel(wall, along ? rect(p0, y0 + q0, p1, y0 + q1) : rect(x0 + q0, p0, x0 + q1, p1), sunk, 0.039);
    row(from, to, 0.24, (m) => {
      mark(m - 0.08, 0.04, m - 0.055, 0.16);
      mark(m - 0.055, 0.135, m + 0.06, 0.16);
      mark(m + 0.035, 0.08, m + 0.06, 0.135);
    });
  }
}

/** A tall window in a stone frame under a small gable. */
function gabled(kit: Kit, wall: Frame, a: number) {
  const [w, b, t] = [0.6, 4.1, 6.15];
  for (const s of [-1, 1]) strip(kit, wall, a + s * (w + 0.14) - 0.14, b - 0.05, a + s * (w + 0.14) + 0.14, t + 0.28, 0.07, cut);
  strip(kit, wall, a - w, t, a + w, t + 0.28, 0.07, cut);
  strip(kit, wall, a - 0.96, t + 0.22, a + 0.96, t + 0.33, 0.12, cut);
  strip(kit, wall, a - 0.88, t + 0.33, a + 0.88, t + 0.75, 0.12, cut);
  const roof: P2[] = [[a - 1.1, t + 0.75], [a + 1.1, t + 0.75], [a + 1.1, t + 0.86], [a, t + 1.6], [a - 1.1, t + 0.86]];
  if (kit.far) return kit.panel(wall, roof, cut, 0.15);
  kit.slab(wall, roof, 0, 0.14, cut, { bevel: 0 });
  kit.slab(wall, roof, 0.14, 0.32, cut, { bevel: 0, holes: [[[a - 0.72, t + 0.9], [a + 0.72, t + 0.9], [a, t + 1.38]]] });
}

/** The three-part window under its half round. */
function venetian(kit: Kit, wall: Frame) {
  const base = 5.82,
    top = 8.44;
  strip(kit, wall, 11.55, base - 0.28, 17.25, base, 0.3, cut);
  strip(kit, wall, 11.6, top, 17.2, top + 0.32, 0.2, cut);
  strip(kit, wall, 11.5, top + 0.52, 17.3, top + 0.72, 0.48, cut);
  strip(kit, wall, 11.6, top + 0.32, 17.2, top + 0.52, 0.3, cut);
  for (const a of [11.9, 13.16, 15.64, 16.9]) {
    if (kit.far) {
      kit.panel(wall, rect(a - 0.18, base, a + 0.18, top), cut, 0.1);
      continue;
    }
    strip(kit, wall, a - 0.24, base, a + 0.24, base + 0.12, 0.28, cut);
    kit.lathe(wall.at(a, base + 0.12, 0.02), [[0.22, 0], [0.22, 0.08], [0.18, 0.14], [0.16, top - base - 0.4], [0.18, top - base - 0.36]], kit.fine ? 16 : 8, cut);
    strip(kit, wall, a - 0.24, top - 0.22, a + 0.24, top, 0.26, cut);
    if (kit.fine) for (const s of [-1, 1]) kit.slab(wall, circle(a + s * 0.19, top - 0.22, 0.09, 12), 0.1, 0.29, cut, { bevel: 0.015 });
  }
  if (kit.fine) row(11.55, 17.25, 0.17, (m) => strip(kit, wall, m - 0.045, top + 0.4, m + 0.045, top + 0.52, 0.37, cut));
  const round = arch(middle, 9.16, 2.08, 1.06, "round", kit.far ? 6 : 20).slice(kit.far ? 0 : 2);
  kit.band(wall, round, 0, 0.27, 0, 0.13, cut);
  strip(kit, wall, middle - 0.16, 10.16, middle + 0.16, 10.62, 0.24, cut);
}

/** A pointed leaf fan on two scrolls, as on the ends of a Greek roof. */
function palmette(kit: Kit, a: number) {
  const wall = facing(a, 0, 0, high + 0.05);
  strip(kit, wall, -1.12, 0, 1.12, 0.14, 0.12, cut, -0.62);
  const leaf: P2[] = [[-0.86, 0.14], [0.86, 0.14], [0.9, 0.75], [0.8, 1.25], [0.55, 1.7], [0.25, 2], [0, 2.1], [-0.25, 2], [-0.55, 1.7], [-0.8, 1.25], [-0.9, 0.75]];
  kit.slab(wall, leaf, -0.45, 0, cut, { bevel: 0, back: true });
  if (kit.far) return;
  kit.slab(wall, leaf, 0, 0.07, cut, { bevel: 0, holes: [inset(leaf, 0.09)] });
  for (const s of [-1, 1]) {
    kit.slab(wall, circle(s * 0.93, 0.34, 0.2, kit.fine ? 18 : 8), -0.45, 0.1, cut, { bevel: 0.03, back: true });
    if (kit.fine) for (const [r, d] of [[0.27, 0.05], [0.15, 0.1]]) kit.slab(wall, circle(s * 0.33, 0.44, r, 18), 0, d, cut, { bevel: 0.03 });
  }
  if (!kit.fine) return;
  for (const t of [-68, -46, -23, 0, 23, 46, 68]) {
    const k = (t * Math.PI) / 180,
      long = 1.35 - Math.abs(t) * 0.0085;
    const at = (p: number, q: number): P2 => [q * Math.sin(k) + p * Math.cos(k), 0.62 + q * Math.cos(k) - p * Math.sin(k)];
    kit.slab(wall, [at(-0.03, 0), at(0.03, 0), at(0.1, long * 0.75), at(0.05, long * 0.95), at(-0.05, long * 0.95), at(-0.1, long * 0.75)], 0, 0.05, cut, { bevel: 0.02 });
  }
}

/** Beam, frieze, cornice, attic and gable. */
function crown(kit: Kit, wall: Frame, side: Frame) {
  moulding(kit, beam, [[0, 0], [0.16, 0], [0.16, 0.22], [0.22, 0.24], [0.22, 0.45], [0, 0.47]], cut);
  moulding(kit, 11.65, [[0, 0], [0.12, 0.02], [0.12, 0.26], [0.55, 0.32], [0.55, 0.5], [0.72, 0.72], [0.72, ledge - 11.65], [0, ledge - 11.62]], cut);
  if (!kit.far) {
    const [y0, y1] = [beam + 0.49, 11.62];
    for (const [w, l] of [[wall, wide], [side, turned]] as const) {
      row(0.2, l - 0.2, 1.57, (a) => {
        kit.slab(w, circle(a, (y0 + y1) / 2, 0.19, kit.fine ? 14 : 8), 0, 0.08, cut, { bevel: 0.03 });
        if (!kit.fine) return kit.panel(w, rect(a + 0.3, y0 + 0.06, a + 1.27, y1 - 0.06), sunk, 0.004);
        for (let i = 0; i < 9; i++) if (a + 0.37 + i * 0.11 < l) kit.panel(w, rect(a + 0.34 + i * 0.11, y0 + 0.06, a + 0.4 + i * 0.11, y1 - 0.06), sunk, 0.004);
      });
      if (kit.fine) row(0.05, l + 0.1, 0.2, (a) => strip(kit, w, a - 0.055, 11.76, a + 0.055, 11.91, 0.24, cut, 0.1));
    }
    for (const [p, q] of pairs) strip(kit, wall, p - 0.45, y0 - 0.02, q + 0.45, y1 + 0.02, 0.06, cut);
  }

  // The attic swings up to the two piers.
  const [p0, p1, q0, q1] = [8.2, 10.36, 18.44, 20.6];
  const bend = (from: number, to: number): P2[] =>
    Array.from({ length: kit.far ? 3 : 9 }, (_, i, all = kit.far ? 2 : 8): P2 => {
      const t = ((i / all) * Math.PI) / 2;
      return [from + (to - from) * Math.sin(t), low + 0.95 * (1 - Math.cos(t))];
    });
  const [left, right] = [bend(6.55, p0), bend(22.25, q1)];
  const attic: P2[] = [[0, 12.3], [wide, 12.3], [wide, low], ...right, [q1, high], [p0, high], ...left.reverse(), [0, low]];
  kit.slab(wall, attic, -0.45, 0, stone, { bevel: 0, back: true });
  kit.slab(side, rect(0.45, 12.3, turned, low), -0.45, 0, stone, { bevel: 0, back: true });
  for (const [l, r] of [[p0, p1], [q0, q1]]) strip(kit, wall, l, ledge, r, high, 0.14, stone);
  for (const [l, r] of [[0, 0.9], [wide - 0.9, wide]]) strip(kit, wall, l, ledge, r, low, 0.06, stone);
  const lid = (w: Frame, l: number, r: number, y: number) => kit.slab(w, rect(l, y, r, y + 0.1), -0.52, 0.18, coping, { bevel: 0, back: true });
  lid(wall, -0.03, 6.55, low);
  lid(wall, 22.25, wide + 0.18, low);
  lid(wall, p1, q0, high);
  lid(side, 0.52, turned, low);
  for (const a of [(p0 + p1) / 2, (q0 + q1) / 2]) palmette(kit, a);

  // The gable: a sunk field between sloping cornices.
  const [l, r, foot, top] = [7.75, 21.05, ledge - 0.02, 15.05];
  const rake = (top - foot) / (middle - l);
  const slope = (d0: number, d1: number, from: number, to: number, f: Finish) => {
    // Between two lines that run along the slopes.
    const arm = (s: number): P2[] => {
      const x = middle + s * (r - middle);
      const cutoff = (drop: number): P2 => [x - (s * drop) / rake, foot];
      return [cutoff(d0), [middle, top - d0], [middle, top - d1], cutoff(d1)];
    };
    for (const s of [-1, 1]) {
      if (kit.far) kit.panel(wall, arm(s), f, to);
      else kit.slab(wall, arm(s), from, to, f, { bevel: 0 });
    }
  };
  slope(0, 0.3, 0, 0.72, cut);
  slope(0.3, 0.55, 0, 0.45, cut);
  if (kit.far) return;
  kit.panel(wall, [[l + 1.3, foot], [r - 1.3, foot], [middle, top - 0.5]], stone, 0.02);
  if (kit.fine)
    for (const s of [-1, 1])
      row(0.1, 5, 0.2, (m) => {
        const under = (x: number, drop: number): P2 => [middle + s * x, top - drop - rake * x];
        kit.slab(wall, [under(m - 0.055, 0.7), under(m + 0.055, 0.7), under(m + 0.055, 0.54), under(m - 0.055, 0.54)], 0, 0.3, cut, { bevel: 0 });
      });
  shield(kit, wall.move(0, 0, 0.02), middle, 13.45, 1.25);
  if (kit.fine)
    for (const s of [-1, 1])
      for (const [p, q, w, h] of [[0.72, -0.42, 0.5, 0.2], [1.2, -0.5, 0.6, 0.3], [1.42, -0.34, 0.3, 0.26]]) kit.slab(wall, oval(middle + s * p, 13.45 + q, w, h, 12), 0.02, 0.12, cut, { bevel: 0.05 });
}

/** The stone front with its windows, pillars and reliefs. */
function front(kit: Kit, wall: Frame) {
  const window = { glass: pane, frame: sash, bar: 0.03, frameWidth: 0.07, depth: 0.25 };
  const shopWindow = { glass: shop, frame: steel, bar: 0.06, frameWidth: 0.07, depth: 0.18 };
  const across = (l: number, r: number, columns: number): Opening[] => [
    { loop: rect(l, 0.25, r, 2.08), columns, rows: 1, ...shopWindow },
    { loop: rect(l, 2.08, r, 3.1), columns, rows: 1, ...shopWindow },
  ];
  // The way in reaches the ground between two narrow panes.
  const [d0, d1] = [12, 16.95];
  facade(kit, wall, [[0, -0.6], [d0, -0.6], [d0, 2.35], [d1, 2.35], [d1, -0.6], [wide, -0.6], [wide, 12.35], [0, 12.35]], stone, [
    ...across(1.13, 8.15, 5),
    ...across(20.65, 27.65, 5),
    { loop: rect(10.66, 0.25, d0 - 0.06, 3.1), columns: 1, rows: 2, ...shopWindow },
    { loop: rect(d1 + 0.06, 0.25, 18.2, 3.1), columns: 1, rows: 2, ...shopWindow },
    { loop: rect(d0 + 0.02, 2.37, d1 - 0.02, 3.1), columns: 2, rows: 1, ...shopWindow },
    ...pairs.map(([p, q]) => ({ loop: rect((p + q) / 2 - 0.13, 1.35, (p + q) / 2 + 0.13, 3), ...window })),
    ...[4.65, 24.2].map((a) => ({ loop: rect(a - 0.6, 4.1, a + 0.6, 6.15), columns: 4, rows: 4, ...window })),
    { loop: rect(12.1, 5.82, 12.94, 8.44), columns: 3, rows: 6, ...window },
    { loop: rect(13.36, 5.82, 15.44, 8.44), columns: 6, rows: 6, ...window },
    { loop: rect(15.86, 5.82, 16.7, 8.44), columns: 3, rows: 6, ...window },
    { loop: arch(middle, 9.16, 2.08, 1.06, "round", 20), columns: 6, rows: 1, ...window },
  ]);
  if (kit.far) kit.panel(wall, rect(d0, -0.6, d1, 2.35), shop, -0.02);
  else {
    kit.rim(wall, rect(d0, -0.6, d1, 2.35), -0.3, 0, steel, { inward: true });
    const inner = wall.move(0, 0, -0.3);
    kit.panel(inner, rect(d0, -0.6, d1, 2.35), steel);
    kit.face([wall.at(d0, 0.02), wall.at(d1, 0.02), wall.at(d1, 0.02, -0.3), wall.at(d0, 0.02, -0.3)], plinth);
    const w = (d1 - d0) / 4;
    for (let i = 0; i < 4; i++) door(kit, inner, d0 + (i + 0.5) * w, 0.04, w - 0.06, 2.2, 0.05, { leaves: 1, wood: steel, lights: 0.93, panels: 1, glass: shop });
  }
  for (const [p, q] of pairs) {
    for (const a of [p, q]) pillar(kit, wall, a, 0.76);
    for (const s of [-1, 1]) strip(kit, wall, s < 0 ? p - 0.52 : (p + q) / 2 + 0.16, -0.6, s < 0 ? (p + q) / 2 - 0.16 : q + 0.52, 1.5, 0.22, stone);
    strip(kit, wall, (p + q) / 2 - 0.16, -0.6, (p + q) / 2 + 0.16, 1.3, 0.22, stone);
  }
  for (const a of [0.43, wide - 0.43]) corner(kit, wall, a, 0.86);
  strip(kit, wall, 0.86, 3.92, 8.3, 4.05, 0.09, cut);
  strip(kit, wall, 20.5, 3.92, wide - 0.86, 4.05, 0.09, cut);
  if (!kit.far) for (const [l, r] of [[0, 8.2], [20.6, wide]]) strip(kit, wall, l, -0.6, r, 0.2, 0.05, plinth);

  for (const [a, frame] of [[4.65, [1.5, 5, 7.67, 9.95]], [24.2, [21.25, 5, 27.3, 9.95]]] as [number, [number, number, number, number]][]) {
    gabled(kit, wall, a);
    meander(kit, wall, frame, [a - 0.9, a + 0.9]);
    for (const s of [-1, 0, 1]) shield(kit, wall, a + s * 1.57, 8.85);
    if (kit.fine)
      for (const s of [-1, 1])
        for (let i = 0; i < 7; i++) {
          const t = (i + 0.5) / 7;
          kit.slab(wall, circle(a + s * (0.42 + t * 0.74), 9.08 - Math.sin(t * Math.PI) * 0.2, 0.06 + 0.025 * Math.sin(t * Math.PI), 7), 0, 0.08, cut, { bevel: 0.03 });
        }
  }
  venetian(kit, wall);

  strip(kit, wall, 11.2, 4.2, 17.65, 5.4, 0.3, red);
  letters(kit, wall.move(0, 0, 0.3), "PHARMAPRIX", 13.85, 4.53, 0.56, 0.05, white, { weight: 0.24, width: 1.02, spacing: 0.22 });
  if (!kit.far) kit.slab(wall, circle(17.05, 4.82, 0.46, 24), 0.3, 0.34, blue, { bevel: 0 });
  if (kit.fine) kit.slab(wall, [[16.8, 4.98], [17.3, 4.98], [17.1, 4.75], [17.28, 4.52], [16.82, 4.52], [17, 4.75]], 0.34, 0.36, white, { bevel: 0 });
  for (const [p, q] of pairs) blade(kit, facing((p + q) / 2, 0));
}

/** The plain flat pillars at the corners, with a rose in the cap. */
function corner(kit: Kit, wall: Frame, a: number, w: number) {
  strip(kit, wall, a - w / 2, -0.6, a + w / 2, beam - 0.02, 0.1, stone);
  if (kit.far) return;
  strip(kit, wall, a - w / 2, -0.6, a + w / 2, 1.4, 0.17, stone);
  strip(kit, wall, a - w / 2, 1.4, a + w / 2, 1.5, 0.22, cut);
  strip(kit, wall, a - w / 2, beam - 0.4, a + w / 2, beam - 0.02, 0.24, cut);
  strip(kit, wall, a - w / 2, beam - 0.95, a + w / 2, beam - 0.88, 0.14, cut);
  if (kit.fine) kit.slab(wall, circle(a, beam - 0.64, 0.15, 14), 0.1, 0.16, cut, { bevel: 0.03 });
}

/** A narrow sign that hangs edge on between two arms. */
function blade(kit: Kit, wall: Frame, [y0, y1]: P2 = [3.85, 6.5]) {
  const at = wall.at(0, 0, 0.62);
  if (!kit.far) for (const y of [y0 - 0.1, y1 + 0.04]) kit.block(wall, 0, 0.06, y, y + 0.06, 0, 0.98, iron, 0);
  box(kit, [at[0], y0, at[2]], wall.r[0] ? [0.13, y1 - y0, 0.62] : [0.62, y1 - y0, 0.13], red, { bevel: 0, under: true });
}

/** Brick hall with its low curved roof, and the tower over the former stage. */
function hall(kit: Kit, side: Frame) {
  const long = -rear;
  const shut = { glass: white, frame: white, depth: 0.06 };
  facade(kit, side, rect(0, -0.6, turned, 12.35), stone, [
    { loop: rect(2.4, 0.2, 3.8, 3), columns: 2, rows: 2, glass: shop, frame: steel, bar: 0.06, depth: 0.18 },
    ...[3.94, 7.92].map((y) => ({ loop: rect(2.5, y, 3.7, y + 2.34), columns: 2, rows: 1, ...shut })),
  ]);
  corner(kit, side, 0.38, 0.76);
  strip(kit, side, 0.76, -0.6, turned, 0.2, 0.05, plinth);
  if (kit.fine)
    for (const y of [3.94, 7.92]) {
      strip(kit, side, 2.4, y - 0.12, 3.8, y, 0.1, cut);
      for (const a of [2.82, 3.38]) {
        row(y + 1.15, y + 2.15, 0.09, (b) => kit.panel(side, rect(a - 0.17, b, a + 0.17, b + 0.03), sunk, -0.02));
        kit.panel(side, rect(a - 0.17, y + 0.2, a + 0.17, y + 0.95), cut, -0.02);
      }
    }
  const metal = { glass: ["paint", "#4d4644"] as Finish, frame: iron, depth: 0.12 };
  facade(kit, side, rect(turned, -0.6, long, 13.1), brick, [
    { loop: rect(27, 0, 28, 2.2), ...metal },
    { loop: rect(33.8, 0, 35.6, 2.3), ...metal },
    { loop: rect(24.2, 1.4, 24.8, 3.2), ...metal },
  ]);
  strip(kit, side, turned + 1, 4.1, turned + 1.12, 7.1, 0.9, red, 0.25);
  if (!kit.far) for (const y of [4, 7.14]) kit.block(side, turned + 1.06, 0.06, y, y + 0.06, 0, 0.95, iron, 0);
  kit.panel(between([wide, rear], [0, rear]), rect(0, -0.6, wide, 13.1), brick);
  kit.panel(between([0, rear], [0, 0]), rect(0, -0.6, long, 13.1), brick);

  // The roof rises in a flat curve to the middle.
  const n = kit.far ? 2 : 10;
  const rise = (u: number) => 12.4 + 1.9 * Math.sin((Math.PI * u) / wide) ** 0.9;
  for (let i = 0; i < n; i++) {
    const [a, b] = [(wide * i) / n, (wide * (i + 1)) / n];
    kit.face([[a, rise(a), -0.3], [b, rise(b), -0.3], [b, rise(b), stage], [a, rise(a), stage]], felt);
  }
  parapet(kit, [[wide, -turned], [wide, stage]], 12.35, 13.1, brick, coping, { thick: 0.35 });
  parapet(kit, [[0, stage], [0, -0.45]], 12.35, 13.1, brick, coping, { thick: 0.35 });

  const plan: P2[] = [[0, stage], [wide, stage], [wide, rear], [0, rear]];
  plan.forEach((p, i) => kit.panel(between(p, plan[(i + 1) % 4]), rect(0, i ? 13.1 : 12.3, i % 2 ? stage - rear : wide, 20.15), brick));
  kit.face(plan.map(([u, v]): P3 => [u, 19.85, v]).reverse(), felt);
  parapet(kit, plan, 19.85, 20.15, brick, coping, { thick: 0.35, closed: true });
  box(kit, [15.8, 13.6, -22.4], [4.6, 3.95, 6], shed, { top: felt, bevel: 0 });
}

/** Former Théâtre Rivoli, by Daniel John Crighton, opened in 1926, its stone front made anew in 2025. */
export const rivoli: Site = {
  name: "Théâtre Rivoli",
  roofs: [317],
  origin: [-1072.08, 233.09],
  degrees: 212.9,
  radius: 51,
  party: { side: "left", at: 0 },
  build(kit) {
    const wall = facing(0, 0),
      side = between([wide, 0], [wide, rear]);
    front(kit, wall);
    crown(kit, wall, side);
    hall(kit, side);
  },
};
