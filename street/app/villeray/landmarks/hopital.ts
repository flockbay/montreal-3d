import type { Site } from "./index.ts";
import { between, facing, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "./kit.ts";
import { floor, shade } from "./metro.ts";
import { box, letters, parapet, plot, reach, row, shell, vent } from "./parts.ts";

const orange: Finish = ["brick", "#8f7564"];
const brown: Finish = ["brick", "#75675e"];
const lawn: Finish = ["gravel", "#5c6846"];
const umber: Finish = ["brick", "#665a52"];
const tan: Finish = ["brick", "#7a6b5a"];
const ribbed: Finish = ["boards", "#5a4a3d"];
const stone: Finish = ["limestone", "#bdb5a8"];
const concrete: Finish = ["limestone", "#c4c0b8"];
const membrane: Finish = ["gravel", "#cfcecb"];
const tar: Finish = ["gravel", "#8a8986"];
const cap: Finish = ["metal", "#5b5450"];
const copper: Finish = ["copper", "#7ea18d"];
const steel: Finish = ["metal", "#b9bab8"];
const beige: Finish = ["metal", "#cbbd9f"];
const white: Finish = ["paint", "#e8e6e1"];
const mortar: Finish = ["paint", "#6b5b4d"];
const dark: Finish = ["metal", "#2d2c2c"];
const soffit: Finish = ["paint", "#4f4a46"];
const blue: Finish = ["paint", "#28549a"];
const red: Finish = ["paint", "#b92a2c"];
const blinds = ["#a9adaa", "#8f9693", "#6d7678", "#525c60", "#b7b8b0"];
const old = ["#3d4748", "#8d8a78", "#2f3738", "#717a78", "#a19b86", "#4b5659"];

const low = -3.4;
const [main, storey, head] = [28.3, 3.25, 26.4];
/** Head of the windows of a storey, counted from the top. */
const heads = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => head - (from + i) * storey);

/** Tall sash windows in a stone surround: a column at each place, on each head height. */
const sashes = (at: number[], rows: number[], seed: number, w = 1.25, h = 1.85): Opening[] =>
  rows.flatMap((y, r) => at.map((a, i) => ({
    loop: rect(a - w / 2, y - h, a + w / 2, y), depth: 0.2, glass: shade(seed + r * 13 + i, old), frame: stone, frameWidth: 0.12, columns: 1, rows: 2, bar: 0.05, reveal: stone,
  })));
/** Light sliding windows with blinds, from a0 to a1. */
const sliders = (spans: P2[], rows: number[], seed: number, h = 1.9, columns = 2): Opening[] =>
  rows.flatMap((y, r) => spans.map(([a0, a1], i) => ({
    loop: rect(a0, y - h, a1, y), depth: 0.14, glass: shade(seed + r * 11 + i, blinds), frame: white, frameWidth: 0.09, columns, rows: 1, bar: 0.08,
  })));

/** A wall with its windows, or flat panes in place of them from the air. */
function wall(kit: Kit, frame: Frame, l: number, y0: number, y1: number, f: Finish, windows: Opening[]) {
  if (!kit.far) return kit.wall(frame, rect(0, y0, l, y1), f, windows);
  kit.panel(frame, rect(0, y0, l, y1), f);
  for (const { loop, glass } of windows) kit.panel(frame, loop, glass!, 0.04);
}

/** Short projecting courses that mark a corner, going left (-1) or right (1) from a. */
function courses(kit: Kit, frame: Frame, a: number, side: 1 | -1, y0: number, y1: number, w = 1.05) {
  if (kit.fine) row(y0, y1, 1.08, (y) => kit.block(frame, a + (side * w) / 2, w, y - 0.03, y + 0.03, 0, 0.04, stone, 0));
}

/** The first hospital: stepped blocks of orange brick at the corner by the park. */
function cornerBlocks(kit: Kit) {
  const all = heads(0, 7);
  const line: P2[] = [[-41.2, -47], [-41.2, -16], [-51.2, -16], [-51.2, -0.3], [-41.7, -0.3], [-41.7, 5.6], [-26.5, 5.6], [-26.5, 0.2], [-4.4, 0.2]];
  const walls = line.slice(1).map((q, i) => between(line[i], q)),
    lengths = line.slice(1).map((q, i) => reach(line[i], q));
  const windows: Opening[][] = [
    sashes([3.2, 6, 10.4, 13.2, 17.6, 20.4, 24.8, 27.8], all, 1, 0.95, 1.6),
    [],
    sashes([7.3], all, 40),
    sashes([2.1, 4.75, 7.4], all, 60, 1.25),
    sashes([2.8], all, 90, 1.2),
    [...sashes([6.3, 8.9, 11.3], heads(0, 5), 110), ...sashes([6.3, 11.3], heads(6, 6), 128)],
    sashes([2.6], heads(0, 6), 130),
    sashes([6, 9, 11.8, 14.6, 17.4, 20.2], heads(0, 6), 150, 1),
  ];
  walls.forEach((w, i) => {
    wall(kit, w, lengths[i], low, main + 0.35, orange, windows[i]);
    if (!kit.fine) return;
    // Sills run from window to window.
    if (i === 3) for (const y of all) kit.block(w, 4.75, 6.9, y - 1.86, y - 1.76, 0, 0.06, stone, 0);
    if (i === 5) for (const y of heads(0, 6)) kit.block(w, 8.8, 6.5, y - 1.86, y - 1.76, 0, 0.06, stone, 0);
  });
  courses(kit, walls[2], lengths[2], -1, 1, main);
  courses(kit, walls[3], 0, 1, 1, main);
  courses(kit, walls[4], lengths[4], -1, 1, main);
  courses(kit, walls[5], 0, 1, 1, main);
  courses(kit, walls[5], lengths[5], -1, 5, main);
  if (!kit.far) {
    kit.course(line.slice(2, 7), -0.9, [[0.06, 0], [0.06, 1.15], [0, 1.2]], stone);
    for (const a of [2.1, 4.75, 7.4]) kit.panel(walls[3], rect(a - 0.6, -0.35, a + 0.6, 0.05), dark, 0.07);
  }
  // Doors of the old hall under a copper canopy.
  const front = walls[5];
  kit.block(front, 8.6, 9.6, 4.65, 4.98, 0, 1.6, copper, 0.02);
  kit.panel(front, rect(5.2, -0.6, 11.4, 4.6), stone, 0.05);
  kit.panel(front, rect(5.9, -0.5, 10.7, 4.1), dark, 0.07);
  for (let i = 0; i < 4; i++) {
    const a = 6 + i * 1.17;
    kit.panel(front, rect(a, -0.4, a + 1.08, 1.9), shade(200 + i, old), 0.08);
    for (const y of [2, 3.05]) kit.panel(front, rect(a, y, a + 1.08, y + 0.95), shade(210 + i + y, old), 0.08);
  }
  // The rear of the south wing and the wall over the court.
  wall(kit, between([-27, -47], [-41.2, -47]), 14.2, low, main + 0.35, orange, sashes([3, 7.1, 11.2], all, 220));
  wall(kit, between([-27, -16], [-27, -47]), 31, low, main + 0.35, orange, sashes([3.5, 7.5, 11.5, 15.5, 19.5, 23.5, 27.5], heads(0, 6), 250));
  wall(kit, between([-12, -15.4], [-27, -15.4]), 15, low, main + 0.35, orange, sashes([2.5, 6, 9.5, 13], heads(0, 6), 330));
}

/** The later slab of brown brick with its wings. */
function laterSlab(kit: Kit) {
  const upper = heads(0, 4),
    f = brown;
  kit.panel(between([-4.4, 0.2], [-4.4, 0.5]), rect(0, low, 0.3, main + 0.45), f);
  // Street front: small panes, then broad pairs of windows, then a blank pier.
  const front = between([-4.4, 0.5], [31.6, 0.5]),
    a = (u: number) => u + 4.4;
  const pairs: P2[] = [[41, 42.75], [43.1, 44.9], [47.1, 48.8], [49.2, 50.9], [53.2, 54.9], [55.4, 57.1]].map(([p, q]) => [a(p - 30), a(q - 30)]);
  wall(kit, front, 36, low, main + 0.45, f, [
    ...sliders(pairs, heads(0, 5), 400),
    ...sliders([[a(-0.7), a(0.95)]], upper.slice(0, 4), 480, 2.3, 1),
    ...sliders([[a(1.9), a(3.1)], [a(5.2), a(6.9)], [a(7.2), a(8.8)]], upper.slice(0, 4), 500, 0.85, 1),
    ...sliders([[a(-0.7), a(0.9)], [a(1.5), a(3.1)], [a(5.2), a(6.9)], [a(7.2), a(8.8)]], [upper[4]], 540),
  ]);
  if (kit.fine) {
    for (const u of [10.1, 15, 27.1]) kit.panel(front, rect(a(u) - 0.03, 8.4, a(u) + 0.03, main), mortar, 0.006);
    for (const y of upper) kit.panel(front, rect(a(9.6), y + 0.24, a(29.4), y + 0.28), mortar, 0.005);
  }
  kit.panel(front, rect(a(29.25), 8.3, a(29.75), main), umber, 0.02);
  if (!kit.far) heads(0, 5).forEach((y, i) => kit.panel(front, rect(a(29.3), y - 1.2, a(29.7), y), shade(550 + i, blinds), 0.04));
  // Side toward the crossing street.
  const pier = between([31.6, 0.5], [31.6, -6]);
  kit.wall(pier, rect(0, low, 6.5, main + 0.45), f);
  const side = between([31.2, -6], [31.2, -14.6]);
  wall(kit, side, 8.6, low, main + 0.3, f, sliders([[4.5, 6.3]], heads(0, 6), 560));
  kit.panel(between([31.6, -6], [31.2, -6]), rect(0, low, 0.4, main), f);
  if (!kit.far) {
    kit.block(side, 1, 1.9, 6.4, main + 0.9, 0, 0.75, beige, 0.03);
    if (kit.fine) for (let y = 7.8; y < main; y += storey) kit.block(side, 1, 2.6, y, y + 0.08, 0, 0.8, beige, 0);
  }
  const far = between([31.7, -14.6], [31.7, -46]);
  wall(kit, far, 31.4, low, main + 0.3, f, [
    ...sliders([[1.9, 3.7], [10, 11.9], [14.3, 16], [18.4, 20.1], [22.5, 24.2], [26.6, 28.3]], [...heads(0, 3), head - 6 * storey], 580),
    ...sliders([[5.7, 6.6], [7.3, 8.2]], heads(0, 3), 640, 1.75, 1),
    ...sliders([[4, 7], [7.6, 10.6], [11.2, 14.2], [14.8, 17.8], [18.4, 21.4], [22, 25]], heads(4, 5), 660, 1.9, 3),
  ]);
  kit.panel(between([31.2, -14.6], [31.7, -14.6]), rect(0, low, 0.5, main), f);
  // Rear walls over the courts.
  const rows = heads(0, 7);
  wall(kit, between([31.7, -46.2], [16.3, -46.2]), 15.4, low, main + 0.3, f, sliders([[10, 11.7], [12.6, 14.3]], rows, 700));
  wall(kit, between([16.3, -46.2], [16.3, -14.8]), 31.4, low, main + 0.3, f, sliders([[3, 4.7], [8, 9.7], [13, 14.7], [18, 19.7], [23, 24.7], [27.6, 29.3]], rows, 720));
  wall(kit, between([16.3, -14.8], [9, -14.8]), 7.3, low, main + 0.3, f, sliders([[2.8, 4.5]], rows, 790));
  shell(kit, plot(22.6, -49.5, 28.8, -46), low, 24.8, f, undefined, [0]);
  kit.face(plot(22.6, -49.5, 28.8, -46).map(([u, v]): P3 => [u, 24.8, v]), membrane);
  // Middle wing.
  const wing = plot(-8.7, -46.5, 9, -14.8);
  const open = Array.from({ length: 6 }, (_, i): P2 => [2.4 + i * 5, 4.1 + i * 5]);
  shell(kit, wing, low, 31, f, (i) => (i === 1 || i === 3 ? sliders(open, rows, 800 + i * 60) : i === 2 ? sliders([[3, 4.7], [8, 9.7], [13, 14.7]], rows, 990) : []), kit.far ? [1, 3] : []);
  if (kit.far) for (const i of [1, 3]) wall(kit, between(wing[i], wing[(i + 1) % 4]), 31.7, low, 31, f, sliders(open, rows, 800 + i * 60));
  kit.face(wing.map(([u, v]): P3 => [u, 30.6, v]), tar);
  parapet(kit, wing, 30.6, 31, f, cap, { closed: true, thick: 0.3, out: 0.05, h: 0.1 });
  shell(kit, plot(-11.4, -18.9, -8.7, -14.6), low, 30.6, f);
  kit.face(plot(-11.4, -18.9, -8.7, -14.6).map(([u, v]): P3 => [u, 30.6, v]), membrane);
}

/** Roofs, plant rooms and machines of the tall blocks. */
function roofs(kit: Kit) {
  const y = main;
  const areas: P2[][] = [plot(-51.2, -16, -41.2, -0.3), plot(-41.7, -16, -26.5, 5.6), plot(-26.5, -15.4, 31.6, 0.4), plot(-41.2, -47, -27, -16), plot(16.3, -46.2, 31.7, -15.4)];
  for (const plan of areas) kit.face(plan.map(([u, v]): P3 => [u, y, v]), membrane);
  const edge = { thick: 0.35, out: 0.06, h: 0.12 };
  parapet(kit, [[-27, -15.4], [-27, -47], [-41.2, -47], [-41.2, -16], [-51.2, -16], [-51.2, -0.3], [-41.7, -0.3], [-41.7, 5.6], [-26.5, 5.6], [-26.5, 0.2], [-4.4, 0.2]], y, y + 0.35, orange, cap, edge);
  parapet(kit, [[-4.4, 0.5], [31.6, 0.5], [31.6, -6], [31.2, -6], [31.2, -14.6], [31.7, -14.6], [31.7, -46.2], [16.3, -46.2], [16.3, -14.8], [9, -14.8]], y, y + 0.45, brown, cap, edge);
  const rooms: [P2[], number, Finish][] = [[plot(-41.2, -28.5, -27, -6), 32.7, orange], [plot(-7.6, -16.6, 5.4, -8.3), 33.9, brown], [plot(16.4, -46, 25.5, -31.3), 33.2, brown]];
  for (const [plan, high, f] of rooms) {
    shell(kit, plan, y, high, f);
    kit.face(plan.map(([u, v]): P3 => [u, high - 0.1, v]), membrane);
    parapet(kit, plan, high - 0.1, high, f, cap, { closed: true, thick: 0.25, out: 0.05, h: 0.1 });
  }
  if (!kit.far) for (const a of [3, 7, 11]) kit.panel(facing(-41.2, -28.5, 0).move(a, 0, 22.5), rect(-0.6, 29.6, 0.6, 31), dark, 0.02);
  // Machines of the middle wing: two rows of cooling towers and ducts.
  for (const [u, v, w, h, d] of [[-1.6, -40.2, 3, 3.6, 6.4], [3.9, -40.2, 3, 3.2, 6.4], [-6.3, -38.4, 1.6, 2, 2.6], [0.4, -32.6, 5, 1.6, 2.6], [5.2, -25.3, 2.8, 2.4, 4.4], [-5, -26, 2.2, 1.6, 5]]) box(kit, [u, 30.6, v], [w, h, d], steel);
  if (kit.far) return;
  for (const [u, v] of [[-1.6, -41.8], [-1.6, -38.7], [3.9, -41.8], [3.9, -38.7]]) kit.lathe([u, 33.7, v], [[1, 0], [1.05, 0.5], [0.9, 0.52], [0.88, 0.2], [0, 0.2]], kit.sides(18), steel, { soft: false });
  for (const [p, q] of [[[-3.8, -30.6], [4.4, -23.4]], [[-6.4, -22], [6.8, -22]], [[2.2, -35.8], [2.2, -28]]] as [P2, P2][]) kit.tube([[p[0], 31.6, p[1]], [q[0], 31.6, q[1]]], 0.35, steel, 10);
  for (const [u, v, w, h, d] of [[-35, 1.5, 3.6, 1.3, 2.4], [-24, -12.4, 2.6, 1.6, 1.8], [10, -10, 2, 1.1, 1.6], [28.6, -36, 2, 1.4, 2.6], [28.6, -29, 2, 1.4, 2.6], [20, -22, 1.8, 1, 1.8], [-34, -37.4, 1.6, 1.2, 1.6]]) box(kit, [u, y, v], [w, h, d], steel);
  for (const [u, v] of [[-47, -5], [-47, -11], [-20, -6], [-15, -9], [-13, -3], [12, -4], [18, -8], [24, -4], [22, -26], [-36, -43], [-31, -33]]) vent(kit, u, y, v, steel, 0.8, 0.2);
}

/** What stands low along the street: the concrete entrance, a link, and the wide bay on its dark recess. */
function streetFront(kit: Kit) {
  // Entrance 1385: two stacked concrete boxes over a recessed door, cut by a tall glazed slit.
  const [l, r, d] = [-26.8, -17.2, 8.6];
  const f = facing(0, d);
  const box1 = plot(l, 0.2, r, d),
    box2 = plot(l, 0.2, -18.6, d - 0.55);
  shell(kit, box1, 3.1, 5.15, concrete, undefined, [2]);
  kit.face(box1.map(([u, v]): P3 => [u, 5.15, v]), membrane);
  shell(kit, box2, 5.15, 6.9, concrete, undefined, [2]);
  kit.face(box2.map(([u, v]): P3 => [u, 6.7, v]), membrane);
  parapet(kit, [[l, 0.2], [l, d - 0.55], [-18.6, d - 0.55], [-18.6, 0.2]], 6.7, 6.95, concrete, dark, { thick: 0.3, out: 0.04, h: 0.08 });
  kit.face(box1.map(([u, v]): P3 => [u, 3.1, v]).reverse(), soffit);
  if (!kit.far) kit.course([[l, 0.2], [l, d - 0.55], [-18.6, d - 0.55], [-18.6, 0.2]], 5.16, [[0.03, 0], [0.03, 0.2], [0, 0.2]], dark);
  if (kit.fine) for (let u = l + 1.5; u < -20.4; u += 1.5) for (const [y0, y1, v] of [[3.1, 5.15, d], [5.4, 6.9, d - 0.55]]) kit.panel(facing(u, v), rect(-0.012, y0, 0.012, y1), mortar, 0.006);
  kit.block(f, -20.8, 1.3, low, 3.1, -3, 0, concrete, 0.02);
  kit.block(f, -19.55, 1.2, low, 6.3, -2, 0.03, ["glass", "#343e42"], 0);
  kit.block(f, -20.2, 0.14, low, 6.4, -2, 0.08, concrete, 0);
  kit.block(f, -18.9, 0.14, low, 6.4, -2, 0.08, concrete, 0);
  kit.block(f, -18, 1.6, low, 3.1, -3, -0.4, ["glass", "#46535a"], 0);
  const back = facing(0, 5);
  kit.panel(back, rect(l, low, -21, 3.1), dark);
  for (let i = 0; i < 4; i++) kit.panel(back, rect(l + 0.6 + i * 1.25, -0.6, l + 1.75 + i * 1.25, 2.3), shade(1000 + i, old), 0.02);
  if (!kit.far) {
    letters(kit, f, "1385", -19.55, 1.9, 0.42, 0.05, white, { weight: 0.18, spacing: 0.12, width: 0.5 });
    kit.block(f, -25.4, 1.9, -0.9, 1.9, 0.1, 0.3, steel, 0.01);
    kit.panel(f, rect(-26.3, 0.3, -24.5, 1.85), blue, 0.31);
    for (const y of [1.6, 1.42, 1.1, 0.92]) kit.panel(f, rect(-26.15, y, -24.8, y + 0.06), white, 0.315);
  }
  // Link: a glazed gallery under a sloping ribbed roof.
  const link = plot(-17.2, 0.4, -5.6, 7),
    [ridge, eave] = [4.8, 3.2];
  shell(kit, link, low, eave, umber, (i) => (i ? [] : [{ loop: rect(0.3, -0.2, 11.3, 2.7), depth: 0.15, glass: ["glass", "#4b575b"], frame: dark, frameWidth: 0.08, columns: 8, rows: 2, bar: 0.06 }]), [2]);
  kit.face(plot(-17.2, 0.4, -5.6, 4.4).map(([u, v]): P3 => [u, ridge, v]), membrane);
  kit.face([[-17.2, eave, 7.3], [-5.6, eave, 7.3], [-5.6, ridge, 4.4], [-17.2, ridge, 4.4]], cap);
  kit.face([[-5.6, eave, 7.3], [-17.2, eave, 7.3], [-17.2, eave - 0.05, 6.9], [-5.6, eave - 0.05, 6.9]], cap);
  if (kit.fine) row(-17, -5.8, 0.6, (u) => kit.tube([[u, eave + 0.03, 7.3], [u, ridge + 0.03, 4.4]], 0.05, cap, 4));
  // Wide bay: two storeys of dark brick, windows in deep groups, and a ribbed corner.
  const [b0, b1, out, foot, lid] = [-5.6, 28.8, 6.3, 0.65, 8.5];
  const bay = facing(b0, out),
    at = (u: number) => u - b0;
  const groups: P2[] = [[-4.4, -1.2], [1, 4.3], [6.7, 10], [12.5, 15.7], [18.3, 21.6], [23.6, 25.8]];
  wall(kit, bay, at(25.9), foot, lid, umber, groups.flatMap(([p, q], i) => [2.1, 5.3].flatMap((y, k): Opening[] => {
    const m = p + (q - p) * 0.6;
    const pane = (s: number, t: number, n: number): Opening => ({ loop: rect(at(s), y, at(t), y + 1.75), depth: 0.45, glass: shade(1100 + i * 4 + k * 2 + n, blinds), frame: white, frameWidth: 0.08, columns: 1, rows: 2, bar: 0.06, reveal: dark });
    return i === 5 ? [pane(p + 0.9, q, 0)] : [pane(p, m, 0), pane(m + 0.15, q, 1)];
  })));
  const edge = facing(25.9, out),
    flank = between([b1, out], [b1, 0.5]);
  const ribs = (w: Frame, a0: number, a1: number, y0 = foot, y1 = lid) => {
    kit.panel(w, rect(a0, y0, a1, y1), ribbed, 0.01);
    if (kit.fine) row(a0, a1, 0.24, (a) => kit.block(w, a, 0.12, y0, y1, 0, 0.07, ribbed, 0));
  };
  ribs(bay, 0, 1.1);
  ribs(between([b0, 0.5], [b0, out]), 0, 5.8);
  ribs(edge, 0, 2.9);
  ribs(flank, 0, 1.9);
  ribs(flank, 3.9, 5.8);
  kit.panel(flank, rect(1.9, foot, 3.9, lid), umber, 0.02);
  for (const y of [2.1, 5.3]) kit.panel(flank, rect(2, y, 3.8, y + 1.75), shade(y, blinds), 0.03);
  const plan = plot(b0, 0.5, b1, out);
  kit.face(plan.map(([u, v]): P3 => [u, foot, v]).reverse(), soffit);
  kit.face(plan.map(([u, v]): P3 => [u, lid - 0.2, v]), membrane);
  parapet(kit, [[b0, 0.5], [b0, out], [b1, out], [b1, 0.5]], lid - 0.2, lid, umber, cap, { thick: 0.3, out: 0.05, h: 0.1 });
  shell(kit, plot(b0 + 0.8, 0.5, b1 - 0.8, out - 1.1), low, foot, ["limestone", "#6f6a64"], undefined, [2]);
  if (!kit.far) for (let u = -2; u < 27; u += 4.2) kit.panel(facing(u, out - 1.1), rect(-1.2, -0.3, 1.2, 0.5), dark, 0.02);
  // Steel exhaust pipe up the front of the bay.
  if (!kit.far) kit.tube([[13.8, 3.4, 6.75], [13.8, 9, 6.75], [14.1, 9.4, 6.75], [14.6, 9.45, 6.75], [16.2, 9.2, 6.75]], 0.33, steel, 14);
}

/** The glazed entrance on the crossing street, and the walled ramp of the emergency ward. */
function sideFront(kit: Kit) {
  const [u0, u1, v0, v1] = [31.2, 35.3, -25, 3.6];
  const plan = plot(u0, v0, u1, v1);
  const mullions = (n: number, l: number): Opening => ({ loop: rect(0.2, -0.9, l - 0.2, 4.2), depth: 0.12, glass: ["glass", "#5c6b68"], frame: steel, frameWidth: 0.08, columns: n, rows: 4, bar: 0.06 });
  shell(kit, plan, low, 4.3, concrete, (i, l) => (i === 0 ? [mullions(3, l)] : i === 1 ? [mullions(16, l)] : []), [3]);
  kit.course(plan, 4.3, [[0, 0], [0.7, 0.04], [0.7, 0.5], [0, 0.6]], white, { closed: true });
  kit.face(plan.map(([u, v]): P3 => [u, 4.88, v]), membrane);
  if (kit.far) return;
  kit.block(facing(u1, -2, 90), 0, 7, 2, 2.6, 0.2, 1.7, white, 0.02);
  kit.block(facing(33.2, v1), 0.2, 4.4, 2, 2.4, 0, 1.4, steel, 0.02);
  letters(kit, facing(33.2, v1), "URGENCE", 0.2, 2.5, 0.42, 1.2, red, { weight: 0.22, spacing: 0.24 });
}
function ramp(kit: Kit) {
  const plan = plot(31.7, -45.4, 38.4, -25.2);
  shell(kit, plan, low, 2.6, concrete, undefined, [3]);
  kit.face(plan.map(([u, v]): P3 => [u, 2.2, v]), tar);
  parapet(kit, plan, 2.2, 2.6, concrete, concrete, { closed: true, thick: 0.25, out: 0.03, h: 0.06 });
  shell(kit, plot(35.3, -25.2, 38.4, -12.7), low, 2.6, concrete, undefined, [2, 3]);
  kit.face(plot(35.3, -25.2, 38.4, -12.7).map(([u, v]): P3 => [u, 2.2, v]), tar);
  if (kit.far) return;
  const side = facing(38.4, -29, 90);
  for (const a of [-9, 0, 9]) kit.panel(side, rect(a - 1.6, -1.9, a + 1.6, 1.4), dark, 0.02);
  for (let y = -1.2; y < 2.4; y += 0.7) kit.block(side, 0, 32.6, y, y + 0.05, 0, 0.03, stone, 0);
}

/** The older two and four storey buildings around the car park behind. */
function pavilions(kit: Kit) {
  const blocks: { plan: P2[]; top: number; rows: number[]; skip?: number[] }[] = [
    { plan: plot(-23.5, -63.6, 23.5, -53.3), top: 7.9, rows: [6.8, 3.2, -0.4] },
    { plan: plot(-18, -53.3, -5.7, -49), top: 6.5, rows: [5.4], skip: [2] },
    { plan: plot(14, -96.4, 31, -63.4), top: 8.3, rows: [7.1, 3.5, -0.1] },
    { plan: [[-39.9, -100.9], [-27.7, -100.9], [-27.7, -107.4], [14.4, -107.4], [14.4, -102], [22.6, -102], [22.6, -129], [14.4, -129], [14.4, -127], [-27.7, -127], [-27.7, -128.4], [-39.9, -128.4]], top: 12.8, rows: [11.5, 8.1, 4.7, 1.3] },
    { plan: plot(10.8, -107.4, 26, -96.4), top: 4.6, rows: [3] },
    { plan: plot(26, -108.5, 31, -96.4), top: 3.9, rows: [2.6] },
    { plan: plot(12.5, -96, 14, -63.6), top: 3.7, rows: [2.4], skip: [1] },
    { plan: plot(-27, -65.4, -23.5, -53), top: 3.9, rows: [2.4], skip: [1] },
  ];
  blocks.forEach(({ plan, top, rows, skip = [] }, b) => {
    plan.forEach((p, i) => {
      if (skip.includes(i)) return;
      const q = plan[(i + 1) % plan.length],
        l = reach(p, q),
        n = Math.floor((l - 1) / 3.1);
      const spans = Array.from({ length: Math.max(0, n) }, (_, k): P2 => {
        const m = l / 2 + (k - (n - 1) / 2) * 3.1;
        return [m - 0.85, m + 0.85];
      });
      wall(kit, between(p, q), l, low - 0.6, top, tan, l < 2.5 ? [] : sliders(spans, rows, 1300 + b * 90 + i * 20, 1.6));
      if (kit.fine && l > 6) for (const y of rows) kit.block(between(p, q), l / 2, l - 0.8, y - 1.74, y - 1.62, 0, 0.06, stone, 0);
    });
    kit.face(plan.map(([u, v]): P3 => [u, top - 0.3, v]), membrane);
    parapet(kit, plan, top - 0.3, top, tan, cap, { closed: true, thick: 0.3, out: 0.06, h: 0.12 });
    if (kit.far || b > 3) return;
    const [u0, u1] = [Math.min(...plan.map((p) => p[0])), Math.max(...plan.map((p) => p[0]))],
      [v0, v1] = [Math.min(...plan.map((p) => p[1])), Math.max(...plan.map((p) => p[1]))];
    for (let u = u0 + 4; u < u1 - 2; u += 6.3) for (let v = v0 + (b === 3 ? 6 : 3); v < v1 - (b === 3 ? 8 : 2); v += 6) vent(kit, u, top - 0.3, v, steel, 0.6, 0.18);
  });
  // Low roofs that fill the courts between the wings.
  for (const plan of [plot(-27, -53.2, -8.7, -15), plot(9, -47, 16.4, -14.8)]) {
    shell(kit, plan, low, 1.6, umber);
    kit.face(plan.map(([u, v]): P3 => [u, 1.6, v]), tar);
  }
  if (kit.far) return;
  for (const [u, v, w, h, d] of [[-15, -30, 3, 1.4, 5], [-21, -40, 2.4, 1.2, 2.4], [-14, -45, 3, 1, 2], [12.6, -28, 2.2, 1.2, 4]]) box(kit, [u, 1.6, v], [w, h, d], steel);
  // Two oxygen tanks behind a fence by the south wing.
  for (const v of [-38.6, -42]) kit.lathe([-46.3, -0.8, v], [[1.35, 0], [1.35, 3.6], [1.1, 4.2], [0.6, 4.55], [0, 4.65]], kit.sides(24), white);
}

/** The tall blue sign on its grey post by the crossing, seen from both ways along the street. */
function streetSign(kit: Kit) {
  if (kit.far) return;
  const f = facing(26, 9.6, 90, kit.ground(26, 9.6));
  kit.block(f, 0, 0.8, -0.4, 1.6, -0.14, 0.14, steel, 0.02);
  for (const [y0, y1] of [[1.6, 2.86], [2.9, 4.1]]) kit.block(f, 0, 1.6, y0, y1, -0.2, 0.2, steel, 0.02);
  for (const side of [f, f.turn(180)]) {
    kit.panel(side, rect(-0.74, 3.18, 0.74, 4.05), blue, 0.205);
    kit.panel(side, rect(-0.74, 2.05, 0.74, 2.81), blue, 0.205);
    kit.panel(side, rect(-0.74, 1.66, 0.74, 2.03), red, 0.205);
    const words: [string, number, number][] = [["HÔPITAL JEAN-TALON", 3.36, 0.11], ["CLINIQUES EXTERNES", 2.6, 0.1], ["LIVRAISONS", 2.3, 0.1], ["URGENCE", 1.79, 0.12]];
    for (const [text, y, h] of words) letters(kit, side, text, -0.05, y, h, 0.21, white, { weight: 0.17, spacing: 0.2, width: 0.8 });
    for (const y of [3.86, 3.72]) kit.panel(side, rect(-0.62, y, 0.6, y + 0.05), white, 0.21);
  }
}

function build(kit: Kit) {
  cornerBlocks(kit);
  laterSlab(kit);
  roofs(kit);
  streetFront(kit);
  sideFront(kit);
  ramp(kit);
  pavilions(kit);
  streetSign(kit);
  if (kit.far) return;
  floor(kit, plot(-5.6, 4.6, 33.4, 8.8), lawn);
  floor(kit, plot(-52, -1, -41, 2.6), lawn);
  floor(kit, [[-39, 9.6], [-15, 9.6], [-15, 0.3], [-39, 5.2]], concrete);
}

export const hopital: Site = {
  name: "Hôpital Jean-Talon",
  roofs: [10],
  origin: [972.1, -117.11],
  degrees: -57.1506,
  radius: 135,
  build,
};
