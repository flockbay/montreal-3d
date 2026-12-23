import type { Site } from "./index.ts";
import {
  between,
  circle,
  facing,
  rect,
  type Finish,
  type Frame,
  type Kit,
  type Opening,
  type P2,
  type P3,
} from "./kit.ts";
import { box, cross, handrail, letters, parapet, pave, plot, row, shell, steps, vent } from "./parts.ts";

const brick: Finish = ["brick", "#654f45"];
const siding: Finish = ["paint", "#a9a198"];
const sky: Finish = ["paint", "#3c79b4"];
const spire: Finish = ["shingle", "#5088bf"];
const white: Finish = ["paint", "#e3e2dc"];
const legs: Finish = ["limestone", "#dedcd4"];
const stone: Finish = ["rockface", "#c3b9a5"];
const concrete: Finish = ["limestone", "#b1aca1"];
const wood: Finish = ["shingle", "#83583d"];
const bark: Finish = ["shingle", "#5f4a43"];
const timber: Finish = ["boards", "#8d8475"];
const pale: Finish = ["gravel", "#c2c3bf"];
const felt: Finish = ["gravel", "#85868a"];
const night: Finish = ["glass", "#27303a"];
const day: Finish = ["glass", "#47565f"];
const ink: Finish = ["paint", "#4c4d50"];
const iron: Finish = ["metal", "#24262a"];

const front = 20.9;
const left = -17.3;
const right = 2.65;
const back = -9;
const nave = { left: -17.6, right: 3.05, end: 16.7 };
const roof = 8.35;
const landing = 1.52;

/** Upright ribs over a sheet of metal siding. */
function ribs(kit: Kit, wall: Frame, a: number, b: number, y0: number, y1: number, d = 0) {
  if (kit.far) return;
  row(a, b, kit.fine ? 0.24 : 0.48, (x) => kit.block(wall, x, kit.fine ? 0.07 : 0.14, y0, y1, d, d + 0.035, siding, 0));
}

/** A sash window in its white frame over a stone sill. */
const sash = (a: number, y: number, w: number, h: number, columns = 1): Opening => ({
  loop: rect(a - w / 2, y, a + w / 2, y + h),
  depth: 0.12,
  glass: day,
  frame: white,
  frameWidth: 0.09,
  columns,
  rows: 2,
  bar: 0.06,
  sill: { finish: concrete },
});

function facade(kit: Kit) {
  const F = facing(0, front);
  kit.wall(F, rect(left, -1, -13.2, 1.9), brick);
  kit.wall(F, rect(-1.2, -1, right, 1.9), brick);
  for (const [a, b] of [[left, -12.4], [-2, right]] as P2[]) {
    kit.wall(F, rect(a, 1.9, b, 7.65), siding);
    ribs(kit, F, a, b, 1.95, 7.65);
    kit.slab(F, rect(a, 1.82, b, 1.95), 0, 0.05, concrete);
  }
  kit.wall(F, rect(-12.4, 4.9, -2, 7.65), white, [
    { loop: rect(-12, 5.35, -9.75, 7.6), depth: 0.18, glass: night, frame: white, frameWidth: 0.08 },
    { loop: rect(-4.65, 5.35, -2.4, 7.6), depth: 0.18, glass: night, frame: white, frameWidth: 0.08 },
  ]);
  // The lights are parted at uneven heights.
  if (!kit.far)
    for (const [from, side] of [[-12, 1], [-2.4, -1]] as P2[]) {
      const x = (t: number) => from + side * t;
      for (const t of [0.72, 1.45, 1.62]) kit.block(F, x(t), 0.08, 5.35, 7.6, -0.17, -0.05, white, 0.01);
      for (const [p, q, y] of [[0, 0.72, 6.5], [0.72, 1.45, 6.1], [0.72, 1.45, 7.1], [1.62, 2.25, 6.75]] as P3[])
        kit.slab(F, rect(Math.min(x(p), x(q)), y, Math.max(x(p), x(q)), y + 0.07), -0.17, -0.05, white, { bevel: 0.01 });
    }
  banner(kit, F);
  kit.slab(F, rect(left - 0.02, 7.65, right + 0.02, 8.6), 0, 0.16, siding, { bevel: 0.01 });
  ribs(kit, F, left, right, 7.68, 8.58, 0.16);
  // The porch: two stone walls, a hollow front line under the canopy and three pairs of doors.
  const deep = -0.75;
  kit.panel(F, rect(-11.7, landing, -2.6, 5.2), wood, deep);
  kit.face([F.at(-11.7, 4.84, deep), F.at(-2.6, 4.84, deep), F.at(-2.6, 4.84, 0), F.at(-11.7, 4.84, 0)], white);
  for (const [a, b] of [[-12.45, -11.65], [-2.6, -1.8]] as P2[]) {
    kit.slab(F, rect(a, 0.9, b, 4.86), deep, 2, stone, { bevel: 0.02 });
    kit.slab(F, rect(a - 0.02, -1, b + 0.02, 0.92), deep, 2.03, concrete, { bevel: 0.02 });
  }
  const n = kit.far ? 4 : 14;
  const line = Array.from({ length: n + 1 }, (_, i): P2 => {
    const t = (i / n) * 2 - 1;
    return [-7.2 + t * 5.75, 1.62 + 0.62 * t * t];
  });
  const [low, high] = [4.84, 5.24];
  const rim = (y: number, out = 0) => line.map(([a, d]) => F.at(a, y, d + out));
  for (let i = 0; i < n; i++) {
    const [[a, d], [b, e]] = [line[i], line[i + 1]];
    kit.face([F.at(a, low, 0), F.at(b, low, 0), F.at(b, low, e), F.at(a, low, d)], white);
    kit.face([F.at(a, high, d), F.at(b, high, e), F.at(b, high, 0), F.at(a, high, 0)], felt);
    kit.face([F.at(a, low, d), F.at(b, low, e), F.at(b, low + 0.12, e), F.at(a, low + 0.12, d)], white);
    const [lo, hi] = [rim(low + 0.12, 0.05), rim(high + 0.05, 0.05)];
    kit.face([lo[i], lo[i + 1], hi[i + 1], hi[i]], sky);
  }
  for (const s of [0, n]) {
    const [a, d] = line[s];
    const end = [F.at(a, low, 0), F.at(a, low, d), F.at(a, high + 0.05, d + 0.05), F.at(a, high + 0.05, 0)];
    kit.face(s ? end.reverse() : end, sky);
  }
  for (const a of [-10.8, -3.5]) box(kit, [a, high, front + 1], [0.45, 0.32, 0.35], sky);
  for (const a of [-9.65, -7.2, -4.75]) {
    const [w, h] = [1.72, 2.36];
    kit.slab(F, rect(a - w / 2 - 0.1, landing, a + w / 2 + 0.1, landing + h + 0.1), deep, deep + 0.12, white, { bevel: 0.015 });
    for (const s of [-1, 1]) {
      const x = a + (s * w) / 4;
      kit.slab(F, rect(x - w / 4 + 0.01, landing + 0.03, x + w / 4 - 0.01, landing + h), deep + 0.1, deep + 0.17, ["paint", "#2a4a40"], { bevel: 0.01 });
      kit.slab(F, rect(x - s * 0.12 - 0.07, landing + 0.5, x - s * 0.12 + 0.07, landing + h - 0.35), deep + 0.16, deep + 0.185, ["paint", "#a4394a"], { bevel: 0 });
      if (kit.fine) kit.tube([F.at(a + s * 0.09, landing + 0.9, deep + 0.2), F.at(a + s * 0.09, landing + 1.35, deep + 0.2)], 0.018, iron, 6);
    }
  }
  if (!kit.far) {
    kit.slab(F, rect(-8.75, 4.22, -5.65, 4.48), deep, deep + 0.07, white, { bevel: 0.01 });
    letters(kit, F, "PEACE PAIX SHALOM", -7.2, 4.29, 0.12, deep + 0.07, ink, { width: 1.35 });
    kit.slab(F, rect(-3.8, 2.75, -2.85, 3.2), deep, deep + 0.07, white, { bevel: 0.01 });
    for (const y of [3.06, 2.96, 2.86]) kit.slab(F, rect(-3.65, y, -3, y + 0.04), deep + 0.06, deep + 0.08, ["paint", "#a4394a"], { bevel: 0 });
    for (const a of [-8.42, -5.98]) kit.block(F, a, 0.16, 3.5, 3.85, deep, deep + 0.2, iron, 0.02);
  }
  // Steps between the walls, with a planter outside each one.
  const foot = kit.ground(-7.2, 24) + 0.05;
  const S = F.move(0, 0, 0.55);
  kit.face([F.at(-11.7, landing, 0.6), F.at(-2.6, landing, 0.6), F.at(-2.6, landing, deep), F.at(-11.7, landing, deep)], concrete);
  kit.panel(F, rect(-11.7, 1, -2.6, landing), concrete, 0.6);
  steps(kit, S, -11.64, -2.61, landing, 7, (landing - foot) / 8, 0.31, concrete);
  for (const a of [-8.45, -5.95])
    handrail(kit, [F.at(a, landing, 0.4), F.at(a, landing - 0.1, 0.75), F.at(a, foot, 2.8)], 0.9, iron, { every: 1.3 });
  for (const [a, b] of [[-14.3, -12.5], [-1.75, 0.25]] as P2[]) {
    kit.slab(F, rect(a, -1, b, 0.72), 0, 1.9, concrete, { bevel: 0.03 });
    box(kit, [(a + b) / 2, 0.68, front + 1], [b - a - 0.3, 0.12, 1.5], ["gravel", "#5d5546"]);
  }
  pave(kit, [-12.4, front + 3, -1.8, front + 4.6], concrete, [1.5, 1.6]);
}

/** The banner that asks for respect between religions. */
function banner(kit: Kit, F: Frame) {
  const cloth = rect(-9.8, 5.35, -4.6, 7.62);
  kit.slab(F, cloth, 0, 0.08, white, { bevel: 0.01 });
  if (kit.level > 1) return;
  letters(kit, F, "RESPECTEZ LA RELIGION DE VOTRE VOISIN", -7.2, 6.8, 0.17, 0.08, ink, { width: 1.02, spacing: 0.2 });
  letters(kit, F, "RESPECT YOUR NEIGHBOUR'S RELIGION", -7.2, 6.55, 0.13, 0.08, ink, { width: 1.02, spacing: 0.2 });
  const mark = (a: number, r: number, inner: number, sides: number) =>
    kit.slab(F, circle(a, 7.33, r, sides), 0.08, 0.095, ink, { bevel: 0, holes: inner ? [circle(a, 7.33, inner, sides)] : [] });
  const at = (i: number) => -9.5 + i * 0.575;
  kit.slab(F, rect(at(0) - 0.02, 7.17, at(0) + 0.02, 7.49), 0.08, 0.095, ink, { bevel: 0 });
  kit.slab(F, rect(at(0) - 0.1, 7.36, at(0) + 0.1, 7.4), 0.08, 0.095, ink, { bevel: 0 });
  for (const i of [1, 3, 4, 6]) mark(at(i), 0.15, 0.11, kit.sides(18));
  for (const i of [2, 7, 8]) mark(at(i), 0.16, i === 8 ? 0 : 0.1, i === 7 ? 4 : 6);
  kit.slab(F, rect(at(5) - 0.17, 7.42, at(5) + 0.17, 7.46), 0.08, 0.095, ink, { bevel: 0 });
  kit.slab(F, rect(at(5) - 0.12, 7.34, at(5) + 0.12, 7.37), 0.08, 0.095, ink, { bevel: 0 });
  for (const s of [-1, 1]) kit.slab(F, rect(at(5) + s * 0.09 - 0.015, 7.18, at(5) + s * 0.09 + 0.015, 7.42), 0.08, 0.095, ink, { bevel: 0 });
  // People of every faith stand, kneel and bow along the lower edge.
  const grey: Finish = ["paint", "#6a6b6e"];
  const people = [0.42, 0.34, 0.4, 0.16, 0.5, 0.72, 0.16, 0.38, 0.8];
  people.forEach((h, i) => {
    const a = at(i),
      w = h < 0.2 ? 0.4 : h > 0.6 ? 0.18 : 0.2;
    kit.slab(F, [[a - w * 0.7, 5.46], [a + w * 0.7, 5.46], [a + w * 0.4, 5.46 + h * 0.82], [a - w * 0.4, 5.46 + h * 0.82]], 0.08, 0.095, grey, { bevel: 0 });
    kit.slab(F, circle(a + (h < 0.2 ? 0.2 : 0), 5.46 + h * 0.92, 0.055, 8), 0.08, 0.095, grey, { bevel: 0 });
  });
  kit.slab(F, rect(-9.7, 5.4, -4.7, 5.47), 0.08, 0.095, grey, { bevel: 0 });
}

/** A band of windows high in a wall of the nave, under a deep white eave. */
function clerestory(kit: Kit, wall: Frame, length: number, bays: number, side: Finish, deep: number) {
  const [low, high] = [5.72, 7.42];
  const bay = length / bays;
  const holes: Opening[] = Array.from({ length: bays }, (_, i) => ({
    loop: rect(i * bay + 0.34, low, (i + 1) * bay - 0.34, high),
    depth: 0.2,
    glass: day,
    frame: white,
    frameWidth: 0.07,
  }));
  kit.wall(wall, rect(0, 5.55, length, 7.6), white, holes);
  if (!kit.far)
    for (let i = 0; i < bays; i++) {
      const [a, b] = [i * bay + 0.38, (i + 1) * bay - 0.38];
      const x = (t: number) => a + (b - a) * t;
      for (const [t, y0, y1] of [[0.3, low, high], [0.66, low, 6.32], [0.76, 6.32, high]] as P3[])
        kit.block(wall, x(t), 0.055, y0, y1, -0.18, -0.08, white, 0);
      for (const y of [6.3, 6.85]) kit.slab(wall, rect(a, y, b, y + 0.055), -0.18, -0.08, white, { bevel: 0 });
    }
  kit.slab(wall, rect(0, 5.5, length, 5.62), 0, 0.12, white);
  for (let i = 1; i < bays; i++) kit.block(wall, i * bay, 0.62, 6.72, 7.62, 0, deep - 0.12, white, 0.02);
  kit.slab(wall, rect(0, 7.6, length, 8.4), 0, deep, side, { bevel: 0.01 });
}

const small = (a: number): Opening => ({
  loop: rect(a - 0.24, 2.95, a + 0.24, 3.55),
  depth: 0.14,
  glass: day,
  frame: white,
  frameWidth: 0.1,
  reveal: white,
  sill: { finish: white, out: 0.06, h: 0.08, wide: 0.05 },
});
const cellar = (a: number, w = 1.7): Opening => ({
  loop: rect(a - w / 2, 0.55, a + w / 2, 1.32),
  depth: 0.2,
  glass: day,
  frame: white,
  frameWidth: 0.05,
  columns: 3,
  rows: 2,
  bar: 0.03,
});

function body(kit: Kit) {
  // Left side along rue Lajeunesse.
  const length = nave.end - back;
  const L = between([nave.left, back], [nave.left, nave.end]);
  const bay = length / 10;
  const middles = Array.from({ length: 10 }, (_, i) => (i + 0.5) * bay);
  kit.wall(L, rect(0, 1.5, length, 5.55), brick, middles.map(small));
  kit.wall(L, rect(0, -1, length, 1.5), concrete, middles.filter((_, i) => i !== 4 && i !== 5).map((a) => cellar(a)));
  for (const i of [4, 5]) kit.slab(L, rect(middles[i] - 0.85, 0.55, middles[i] + 0.85, 1.32), -0.05, 0.02, brick, { bevel: 0 });
  clerestory(kit, L, length, 10, white, 0.9);
  const near = between([left, nave.end - 0.4], [left, front]);
  kit.wall(near, rect(0, 0.35, front - nave.end + 0.4, 8.6), brick);
  kit.slab(near, rect(0, -1, front - nave.end + 0.4, 0.4), 0, 0.03, concrete);
  for (const [a, b] of [[nave.left, left], [right, nave.right]] as P2[])
    kit.wall(between([a, nave.end], [b, nave.end]), rect(0, -1, b - a, 8.4), brick);
  // Right side behind the tower.
  const R1 = between([right, front], [right, nave.end - 0.4]);
  kit.wall(R1, rect(0, -1, front - nave.end + 0.4, 8.6), brick);
  const R = between([nave.right, nave.end], [nave.right, 9.8]);
  kit.wall(R, rect(0, 1.5, 6.9, 5.55), brick, [0.9, 3.15, 5.7].map(small));
  kit.wall(R, rect(0, -1, 6.9, 1.5), brick, [cellar(2.2, 2), cellar(5, 1.4)]);
  kit.slab(R, rect(0, 1.42, 6.9, 1.52), 0, 0.04, concrete);
  clerestory(kit, R, 6.9, 3, siding, 0.9);
  if (!kit.far) {
    kit.slab(R1, rect(1.05, 4.05, 3.55, 4.6), 0, 0.06, white, { bevel: 0.01 });
    letters(kit, R1, "ÉGLISE HOLY FAMILY CHURCH", 2.3, 4.36, 0.11, 0.06, ["paint", "#3d5276"], { width: 0.85 });
    letters(kit, R1, "7355 LAJEUNESSE AVE.", 2.3, 4.15, 0.09, 0.06, ["paint", "#a4394a"], { width: 1.2 });
  }
  const stub = between([nave.right, 9.8], [5.5, 9.8]);
  kit.wall(stub, rect(0, -1, 2.45, 7.75), brick, [
    { loop: rect(1.1, 2.2, 1.95, 4.75), depth: 0.18, glass: day, frame: white, frameWidth: 0.09, columns: 2, rows: 5, bar: 0.05, sill: { finish: concrete } },
  ]);
  if (kit.fine) for (let i = 0; i < 6; i++) kit.block(stub, 1.16 + i * 0.145, 0.022, 2.25, 3.6, 0.04, 0.06, iron, 0);
  const block = between([5.5, 9.8], [5.5, 4.4]);
  kit.wall(block, rect(0, -1, 5.4, 7.75), brick);
  kit.slab(stub, rect(-0.1, 7.75, 2.85, 8.5), 0, 0.4, siding);
  kit.slab(block, rect(-0.4, 7.75, 7.8, 8.5), 0, 0.4, siding);
  ribs(kit, block, -0.4, 7.8, 7.75, 8.45, 0.4);
  ribs(kit, R, 0, 6.9, 7.62, 8.38, 0.9);
  // Above the presbytery the nave shows as a low step.
  for (const [p, q] of [[[5.9, 2], [7.4, 2]], [[7.4, 2], [7.4, back]], [[7.4, back], [nave.left, back]]] as [P2, P2][])
    kit.wall(between(p, q), rect(0, q[0] < 0 ? -1 : 5.8, Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]), 8.5), brick);
  // One roof covers it all, pale over the front.
  const outline: P2[] = [
    [left, front + 0.16], [right, front + 0.16], [right, nave.end], [3.95, nave.end], [3.95, 10.2], [5.9, 10.2], [5.9, 2],
    [7.4, 2], [7.4, back], [-18.5, back], [-18.5, nave.end], [left, nave.end],
  ];
  const seam = 4.4;
  kit.face([[-18.5, roof, seam], [5.9, roof, seam], [5.9, roof, 2], [7.4, roof, 2], [7.4, roof, back], [-18.5, roof, back]], felt);
  kit.face(
    [[left, roof, front], [right, roof, front], [right, roof, nave.end], [3.95, roof, nave.end], [3.95, roof, 10.2], [5.9, roof, 10.2], [5.9, roof, seam], [-18.5, roof, seam], [-18.5, roof, nave.end], [left, roof, nave.end]],
    pale,
  );
  const edge = { thick: 0.2, out: 0.05, h: 0.13 };
  parapet(kit, outline, roof, 8.45, felt, sky, { ...edge, closed: true });
  // The front block stands a little higher than the eaves beside it.
  parapet(kit, [[left, nave.end], [left, front + 0.16], [right, front + 0.16], [right, nave.end]], roof, 8.6, felt, sky, edge);
  for (const [u, v] of [[-13, 10], [-1, 10], [-13, 0], [4.5, 0], [-11, 16], [-3, 16], [-13, -5.5]]) vent(kit, u, roof, v, ink, 0.35, 0.12);
  box(kit, [6.2, roof, -7.9], [1.9, 1.45, 1.3], brick, { top: concrete });
}

/** The low sanctuary under two pointed lanterns that turn their backs to each other. */
function sanctuary(kit: Kit) {
  const u0 = -17.1,
    v1 = -17.1;
  const plan: P2[] = [[4.5, back], [4.5, v1], [-0.2, v1], [-0.2, -18.7], [-14.2, -18.7], [-14.2, v1], [u0, v1], [u0, back]];
  for (let i = 0; i + 1 < plan.length; i++) {
    const [p, q] = [plan[i], plan[i + 1]];
    const l = Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]);
    const openings: Opening[] =
      i === 3
        ? [2, 5.3, 8.7, 12].map((a) => sash(a, 3.2, 1, 1.5))
        : i === 6
          ? [sash(1.7, 3.5, 0.7, 1.7), { loop: rect(5.1, 0.2, 6.2, 2.45), depth: 0.2, glass: ["paint", "#9c3a34"], frame: ["paint", "#9c3a34"], frameWidth: 0.1 }, sash(5.6, 3.5, 0.7, 1.7)]
          : i === 1 || i === 5
            ? [sash(l / 2, 3.2, 1, 1.5)]
            : [];
    kit.wall(between(p, q), rect(0, -1, l, 6.2), brick, openings);
  }
  parapet(kit, plan, 6.1, 6.25, felt, sky, { thick: 0.2, out: 0.06, h: 0.13 });
  kit.face(plan.map(([u, v]): P3 => [u, 6.1, v]), felt);
  const W = between([u0, v1], [u0, back]);
  kit.slab(W, rect(4.3, 2.72, 7.1, 2.92), 0, 2, sky, { bevel: 0.02, back: true });
  kit.slab(W, rect(4.4, -1, 7, 0.1), 0, 2.4, concrete);

  const c = -7.4,
    saddle = -11.3,
    low = 12;
  const lantern = (out: number, tip: number, peak: number, foot: number, half: number, base: number, near: number, bed: number) => {
    const p = (s: number, h: number, y: number, v: number): P3 => [c + s * h, y, v];
    const top: P3 = [c, peak, tip];
    for (const s of [-1, 1]) {
      const plane = [p(s, half, base, foot), p(s, near, bed, saddle), [c, low, saddle] as P3, top];
      kit.face(s * out > 0 ? plane : plane.reverse(), bark);
    }
    // The gable leans out over its feet; a white face is sunk between blue verges.
    const lean = (t: number, s: number, sink: number): P3 => [c + s * half * t, peak - (peak - base) * t, tip + (foot - tip) * t - out * sink];
    const flip = (list: P3[]) => (out > 0 ? list : list.reverse());
    const sink = 0.55;
    for (const s of [-1, 1]) {
      const q = (t: number, w: number, k: number): P3 => {
        const [x, y, z] = lean(t, s, k);
        return [x - s * w, y, z];
      };
      const verge = [q(0, 0, 0), q(1, 0, 0), q(1, 0.3, 0), [c, peak - 0.95, tip + (foot - tip) * 0.11] as P3];
      kit.face(flip(s < 0 ? verge : verge.reverse()), sky);
      const cheek = [q(1, 0.3, 0), [c, peak - 0.95, tip + (foot - tip) * 0.11] as P3, [c, peak - 0.95, tip + (foot - tip) * 0.11 - out * sink] as P3, q(1, 0.3, sink)];
      kit.face(flip(s < 0 ? cheek.reverse() : cheek), white);
    }
    const field = [lean(1, -1, sink), lean(1, 1, sink), lean(0.05, 0, sink)];
    kit.face(flip(field), white);
    if (!kit.far) {
      const rise: P3[] = [lean(1, -0.72, sink - 0.32), lean(1, 0.18, sink - 0.32), [c - half * 0.24, base + (peak - base) * 0.62, tip + (foot - tip) * 0.4 - out * (sink - 0.02)]];
      kit.face(flip(rise), ["shingle", "#e9e8e2"]);
      const shade = [rise[1], lean(1, 0.24, sink), rise[2]];
      kit.face(flip(shade), ["paint", "#c4c4be"]);
    }
  };
  lantern(1, -4.2, 19, -6.2, 4.7, 8.3, 3.1, 6.2);
  lantern(-1, -16.6, 17.4, -15.4, 4.7, 6.1, 2.8, 6.1);
  // A steep cross gable parts the two.
  const wide = 4,
    run = 1.6;
  for (const s of [-1, 1]) {
    const slope: P3[] = [[c - wide, 6, saddle + s * run], [c + wide, 6, saddle + s * run], [c + wide, low, saddle], [c - wide, low, saddle]];
    kit.face(s > 0 ? slope : slope.reverse(), bark);
    const end: P3[] = [[c + s * wide, 6, saddle + run], [c + s * wide, 6, saddle - run], [c + s * wide, low, saddle]];
    kit.face(s > 0 ? end : end.reverse(), white);
  }
}

function presbytery(kit: Kit) {
  const plan: P2[] = [[5.5, 4.8], [14.4, 4.8], [14.4, -0.2], [17.8, -0.2], [17.8, -15.7], [4.5, -15.7], [4.5, back], [5.5, back]];
  const pairs = (at: number[], w = 0.86, columns = 1) => at.flatMap((a) => [sash(a, 2.65, w, 1.5, columns), sash(a, 5.45, w, 1.5, columns)]);
  shell(
    kit,
    plan,
    -1,
    8.05,
    brick,
    (i) =>
      i === 0
        ? [...pairs([3.2, 5.1, 7]), { loop: rect(0.35, landing - 0.02, 1.75, 3.75), depth: 0.2, glass: ["boards", "#5b4a42"], frame: ["paint", "#54453f"], frameWidth: 0.1 }]
        : i === 1
          ? pairs([2.5], 1.7, 2)
          : i === 2
            ? pairs([1.7], 1.7, 2)
            : i === 3
              ? pairs([3.2, 5.3, 7.4, 9.5, 11.6])
              : i === 4
                ? pairs([2, 4.6, 7.2, 9.8])
                : [],
    [6, 7],
  );
  kit.face(plan.map(([u, v]): P3 => [u, 7.9, v]), pale);
  parapet(kit, plan.slice(0, 7), 7.9, 8.05, pale, sky, { thick: 0.25, out: 0.06, h: 0.15 });
  const D = facing(0, 4.8);
  kit.slab(D, rect(5.55, 4.2, 7.9, 4.32), 0, 1.75, white, { bevel: 0.01 });
  kit.slab(D, rect(5.5, 4.32, 7.95, 4.6), 0, 1.8, sky, { bevel: 0.02 });
  kit.face([D.at(5.5, 4.6, 1.8), D.at(7.95, 4.6, 1.8), D.at(7.95, 4.6, 0), D.at(5.5, 4.6, 0)], sky);
  // The garage sits below the street, and a small white shed covers the way down to the hall.
  const G = between([17.8, -0.2], [17.8, -15.7]);
  const g = kit.ground(18.2, -7);
  for (const [a, b, y] of [[4.6, 4.9, -1.4], [9.6, 9.9, -1.4], [4.9, 9.6, 1]] as P3[]) kit.slab(G, rect(a, y, b, 1.15), 0, 0.06, concrete);
  kit.panel(G, rect(4.9, -1.4, 9.6, 1), ["paint", "#4b403c"], 0.02);
  if (!kit.far) for (let y = g + 0.45; y < 0.9; y += 0.42) kit.slab(G, rect(4.9, y, 9.6, y + 0.03), 0.02, 0.035, ["paint", "#2f2826"], { bevel: 0 });
  kit.slab(G, rect(13, -1, 15.6, 2.7), 0, 1.5, ["boards", "#dad6c8"], { bevel: 0.02 });
  kit.slab(G, rect(12.9, 2.66, 15.7, 2.76), 0, 1.62, white);
  kit.face([G.at(12.9, 2.76, 1.62), G.at(15.7, 2.76, 1.62), G.at(15.7, 2.76, 0), G.at(12.9, 2.76, 0)], felt);
  kit.slab(G, rect(14.1, g, 15, g + 2.1), 1.5, 1.54, ["paint", "#983531"]);
  for (const [u, v] of [[9.5, -3], [13, -4], [12, 1.5], [15, -7.5], [9, -12.5]]) vent(kit, u, 7.9, v, iron, 0.45, 0.14);
}

/** A straight wooden ramp climbs between the legs of the tower to the side door. */
function ramp(kit: Kit) {
  const [u0, u1] = [5.55, 6.65];
  const deck = (v: number) => (v < 6.4 ? landing - 0.08 : landing - 0.08 - ((v - 6.4) * 1.55) / 14.2);
  const flat = (a: number, b: number, w0: number, w1: number) => {
    const at = (u: number, v: number): P3 => [u, deck(v), v];
    kit.face([at(w0, b), at(w1, b), at(w1, a), at(w0, a)], timber);
    for (const s of [0, 1]) {
      const u = s ? w1 : w0;
      const side: P3[] = [[u, deck(b) - 0.25, b], [u, deck(a) - 0.25, a], [u, deck(a), a], [u, deck(b), b]];
      kit.face(s ? side : side.reverse(), timber);
    }
  };
  flat(6.4, 20.6, u0, u1);
  flat(4.8, 6.4, 5.5, 8.1);
  kit.slab(facing(0, 6.4), rect(6.65, landing - 0.33, 8.1, landing - 0.08), -1.6, 0, timber);
  if (kit.far) return;
  const post = (u: number, v: number) => box(kit, [u, kit.ground(u, v) - 0.1, v], [0.1, deck(v) + 1.02 - kit.ground(u, v), 0.1], timber, { bevel: 0 });
  for (const u of [u0, u1]) {
    row(6.5, 20.4, 1.95, (v) => post(u, v), true);
    for (const up of [0.5, 0.95]) {
      const at = (v: number, y: number, d: number): P3 => [u + d, deck(v) + y, v];
      for (const s of [-1, 1]) {
        const rail = [at(20.5, up - 0.1, s * 0.03), at(6.4, up - 0.1, s * 0.03), at(6.4, up, s * 0.03), at(20.5, up, s * 0.03)];
        kit.face(s > 0 ? rail : rail.reverse(), timber);
      }
      kit.face([at(20.5, up, -0.03), at(20.5, up, 0.03), at(6.4, up, 0.03), at(6.4, up, -0.03)], timber);
    }
  }
  handrail(kit, [[8, landing - 0.08, 6.35], [8, landing - 0.08, 4.9]], 0.95, timber, { every: 1.4, r: 0.045 });
}

/** Four leaning legs carry a round shelf, the bell cage and a thin blue spire. */
function tower(kit: Kit) {
  const [u, v] = [6.3, 14.55];
  const reach = (y: number) => 1.78 - (y * 0.55) / 13.3;
  const top = 13.35;
  for (const [s, t] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
    const ring = (y: number, w: number) =>
      plot(-w, -w, w, w).map(([a, b]): P3 => [u + s * reach(y) + a, y, v + t * reach(y) + b]);
    const [low, high] = [ring(-0.8, 0.3), ring(top, 0.19)];
    for (let i = 0; i < 4; i++) kit.face([low[i], low[(i + 1) % 4], high[(i + 1) % 4], high[i]], legs);
    kit.face(high, legs);
  }
  const disc = kit.sides(40);
  kit.lathe([u, 4.18, v], [[0, 0], [2.02, 0.02], [2.06, 0.05], [2.06, 0.2], [2, 0.24], [0, 0.26]], disc, legs, { soft: false });
  // A plain white cross stands on the shelf between two legs.
  for (const s of [0, 180]) {
    const X = facing(u, v - 1.35, s);
    kit.block(X, 0, 0.11, 4.4, 7.7, -0.06, 0.06, white, 0.01);
    kit.block(X, 0, 2.7, 6.35, 6.46, -0.06, 0.06, white, 0.01);
  }
  if (kit.fine) row(5, 9.4, 0.32, (y) => kit.tube([[u - reach(y) - 0.12, y, v + reach(y) - 0.3], [u - reach(y) - 0.12, y, v + reach(y) - 0.52], [u - reach(y) + 0.14, y, v + reach(y) - 0.52], [u - reach(y) + 0.14, y, v + reach(y) - 0.3]], 0.018, iron, 5));
  // The cage.
  const w = 1.18;
  box(kit, [u, 9.05, v], [2 * w, 0.5, 2 * w], legs, { under: true });
  const steel: Finish = ["paint", "#3f638d"];
  for (const turn of [0, 90, 180, 270]) {
    const C = facing(u, v, turn).move(0, 0, 1.08);
    kit.slab(C, rect(-1.02, 9.55, 1.02, 9.68), -0.05, 0.03, steel, { bevel: 0 });
    if (kit.far) {
      for (const a of [-0.5, 0, 0.5]) kit.block(C, a, 0.09, 9.6, 12.6, -0.03, 0.03, steel, 0);
      continue;
    }
    for (const back of [0, 180]) {
      const S = back ? facing(u, v, turn + 180).move(0, 0, -1.08) : C;
      const bars: [number, number, number][] = [[-0.92, 9.6, 12.6], [-0.55, 9.6, 12.6], [-0.2, 9.6, 11.4], [0.12, 10.1, 12.6], [0.5, 9.6, 12.6], [0.92, 9.6, 12.6]];
      for (const [a, y0, y1] of bars) kit.block(S, back ? -a : a, 0.05, y0, y1, 0, 0.03, steel, 0);
      for (const [a, b, y] of [[-0.92, -0.2, 10.1], [-0.55, 0.5, 11.4], [0.12, 0.92, 10.75], [-0.92, -0.55, 10.9], [0.5, 0.92, 11.8], [-0.2, 0.5, 10.1]] as P3[])
        kit.slab(S, back ? rect(-b, y, -a, y + 0.05) : rect(a, y, b, y + 0.05), 0, 0.03, steel, { bevel: 0 });
    }
  }
  if (!kit.far)
    for (const [y, r] of [[10.2, 0.5], [11.5, 0.38]])
      kit.lathe([u, y, v], [[r, 0], [r * 0.92, 0.08], [r * 0.66, r * 0.9], [r * 0.5, r * 1.35], [0, r * 1.55]], kit.sides(20), ["metal", "#6a5b3c"]);
  // The spire comes down between the heads of the legs.
  const plan = (h: number) => plot(u - h, v - h, u + h, v + h);
  const half = (y: number) => 1.36 - ((y - 12.45) * 1.24) / 14.55;
  const courses = kit.fine ? 36 : kit.far ? 1 : 12;
  for (let k = 0; k < courses; k++) {
    const y0 = 12.45 + (14.55 * k) / courses,
      y1 = 12.45 + (14.55 * (k + 1)) / courses;
    const [a, b] = [plan(half(y0) + (kit.far ? 0 : 0.025)), plan(half(y1))];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const P = (p: P2, y: number): P3 => [p[0], y, p[1]];
      kit.face([P(a[i], y0), P(a[j], y0), P(b[j], y1), P(b[i], y1)], spire);
      if (k && kit.fine) {
        const under = plan(half(y0));
        kit.face([P(under[i], y0), P(under[j], y0), P(a[j], y0), P(a[i], y0)], spire);
      }
    }
  }
  kit.face(plan(1.36).map(([a, b]): P3 => [a, 12.46, b]).reverse(), ink);
  box(kit, [u, 26.95, v], [0.26, 0.12, 0.26], sky);
  const gold: Finish = ["gilt", "#c09a4a"];
  cross(kit, facing(u, v, 0, 27), 3.9, gold, { t: 0.055, span: 1.25, at: 0.82 });
}

/** The low iron fence around the garden at the corner. */
function fence(kit: Kit) {
  if (kit.far) return;
  const line: P2[] = [[-19.4, 15.2], [-19.4, 23.6], [-14.6, 23.6]];
  for (let i = 0; i < 2; i++) {
    const [p, q] = [line[i], line[i + 1]];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const at = (s: number, y: number): P3 => {
      const [a, b] = [p[0] + ((q[0] - p[0]) * s) / l, p[1] + ((q[1] - p[1]) * s) / l];
      return [a, kit.ground(a, b) + y, b];
    };
    for (const y of [0.15, 0.85, 1.05]) kit.tube([at(0, y), at(l / 2, y), at(l, y)], 0.02, iron, 4);
    row(0, l, 2.1, (s) => kit.tube([at(s, 0), at(s, 1.2)], 0.035, iron, 6), true);
    if (kit.fine) row(0, l, 0.14, (s) => kit.tube([at(s, 0.15), at(s, 1.12)], 0.01, iron, 3));
  }
}

export const famille: Site = {
  name: "Église Holy Family (Sainte-Famille)",
  roofs: [410, 3077],
  origin: [398.272, 465.55],
  degrees: 22.093,
  radius: 34,
  build(kit) {
    facade(kit);
    body(kit);
    sanctuary(kit);
    presbytery(kit);
    ramp(kit);
    tower(kit);
    fence(kit);
  },
};
