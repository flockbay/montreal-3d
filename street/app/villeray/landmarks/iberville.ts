import type { Site } from "./index.ts";
import { between, circle, facing, rect, type Finish, type Kit, type P2, type P3 } from "./kit.ts";
import { emblem, floor, leaning, shade, swingDoors } from "./metro.ts";
import { box, door, letters, parapet, row, vent } from "./parts.ts";

const concrete: Finish = ["limestone", "#8d867a"];
const smooth: Finish = ["limestone", "#a29b8d"];
const groove: Finish = ["limestone", "#5f5a51"];
const red: Finish = ["brick", "#69483b"];
const cladding: Finish = ["metal", "#6b3a32"];
const lightLine: Finish = ["paint", "#c9c2ba"];
const darkLine: Finish = ["paint", "#4a2d29"];
const dark: Finish = ["metal", "#25211e"];
const under: Finish = ["paint", "#4c4740"];
const membrane: Finish = ["gravel", "#a9a9a4"];
const felt: Finish = ["gravel", "#6d6c69"];
const steel: Finish = ["metal", "#9a9b98"];
const pavers: Finish = ["brick", "#83716a"];
const asphalt: Finish = ["gravel", "#5f5e5c"];
const enamel: Finish = ["brick", "#d4d3cc"];
const fieldstone: Finish = ["rockface", "#6f6e6a"];
const brown: Finish = ["brick", "#7a6a58"];
const stairRed: Finish = ["metal", "#7d2f2a"];
const blue: Finish = ["paint", "#1c3d88"];
const white: Finish = ["paint", "#eceae4"];
const curtain: Finish = ["glass", "#a3a58c"];
const panes = ["#2c3436", "#38444a", "#24292a", "#46545a"];

const low = -1.3;
// The underside and the top of the concrete band, the roof behind it, the wall and the glass under it.
const [eave, band, roof] = [3.4, 4.65, 4.02];
const [wallLine, glassLine] = [-1.5, -2.2];

/** Rough upright ribs of concrete between two heights that may change along the wall. */
function ribs(kit: Kit, wall: ReturnType<typeof between>, a0: number, a1: number, foot: (a: number) => number, head: (a: number) => number, lean = 0) {
  if (!kit.fine) return;
  row(a0, a1, 0.17, (a, i) => {
    const y0 = foot(a) + 0.02 * Math.sin(i * 5.1),
      y1 = head(a);
    kit.slab(wall, [[a - 0.045, y0], [a + 0.045, y0], [a + 0.04 - lean * (y1 - y0), y1], [a - 0.04 - lean * (y1 - y0), y1]], 0, 0.035, concrete, { bevel: 0 });
  });
}

/** A strip of windows over a concrete sill, set back under the band. */
function strip(kit: Kit, u0: number, u1: number, columns: number, seed: number) {
  const wall = facing(0, glassLine);
  kit.panel(wall, rect(u0, low, u1, 1.1), smooth, 0.1);
  kit.face([[u0, 1.1, glassLine + 0.1], [u1, 1.1, glassLine + 0.1], [u1, 1.1, glassLine], [u0, 1.1, glassLine]], smooth);
  kit.panel(wall, rect(u0, 1.1, u1, eave), dark);
  const each = (u1 - u0) / (kit.far ? 1 : columns);
  row(u0, u1, each, (x, i) => {
    kit.panel(wall, rect(x - each / 2 + 0.035, 1.17, x + each / 2 - 0.035, 2.72), shade(seed + i, panes), 0.01);
    kit.panel(wall, rect(x - each / 2 + 0.035, 2.8, x + each / 2 - 0.035, eave - 0.05), shade(seed + i + 50, panes), 0.01);
  });
}

/** Brick that stands forward under the band, from u0 to u1. */
function pier(kit: Kit, u0: number, u1: number) {
  kit.wall(facing(u0, wallLine), rect(0, low, u1 - u0, eave), red);
  kit.panel(between([u1, wallLine], [u1, glassLine]), rect(0, low, 0.7, eave), red);
  kit.panel(between([u0, glassLine], [u0, wallLine]), rect(0, low, 0.7, eave), red);
  if (!kit.far) kit.block(facing(u0, wallLine), (u1 - u0) / 2, u1 - u0, low, 0.16, 0, 0.03, smooth);
}

/** The low hall along the street with its heavy ribbed band. */
function hall(kit: Kit) {
  const [l, r, back] = [-26.9, 13.8, -14.8];
  const front = facing(0, 0);
  const line: P2[] = [[-0.7, back], [l, back], [l, 0], [r, 0]];
  kit.course(line.slice(1), eave, [[-0.5, 0], [0, 0], [0, band - eave], [-0.35, band - eave], [-0.35, roof - eave]], concrete);
  ribs(kit, front, l + 0.05, r - 0.05, () => eave - 0.03, () => band - 0.02);
  ribs(kit, between([l, back], [l, 0]), 0.05, 14.75, () => eave - 0.03, () => band - 0.02);
  if (!kit.far) for (const u of [-18.6, -9.8, -1.6, 7]) kit.panel(front, rect(u - 0.012, eave, u + 0.012, band), groove, 0.037);
  kit.face([[l + 0.4, eave + 0.01, 0], [l + 0.4, eave + 0.01, -3], [r, eave + 0.01, -3], [r, eave + 0.01, 0]], under);
  kit.face([[l, eave + 0.01, 0], [l, eave + 0.01, back], [l + 1.4, eave + 0.01, back], [l + 1.4, eave + 0.01, 0]], under);
  kit.face([[l + 0.3, roof, back], [l + 0.3, roof, -0.3], [r, roof, -0.3], [r, roof, -21.6], [4.9, roof, -21.6], [4.8, roof, -15.8], [-0.7, roof, back]], membrane);
  // Brick walls, glass and the doors.
  const end = -25.9;
  pier(kit, end, -24.5);
  kit.wall(between([end, back], [end, wallLine]), rect(0, low, wallLine - back, eave), red, []);
  strip(kit, -24.5, -12.1, 14, 3);
  pier(kit, -12.1, -6.2);
  strip(kit, -6.2, 2.1, 9, 31);
  const wall = facing(0, glassLine);
  kit.panel(wall, rect(2.1, low, 2.75, eave), smooth, 0.12);
  kit.panel(wall, rect(6.6, low, 7.7, eave), smooth, 0.12);
  for (const [u, side] of [[2.75, 1], [6.6, -1]]) kit.panel(side > 0 ? between([u, glassLine + 0.12], [u, glassLine - 0.1]) : between([u, glassLine - 0.1], [u, glassLine + 0.12]), rect(0, low, 0.22, eave), smooth);
  kit.panel(wall, rect(2.75, 0, 6.6, eave), dark);
  for (const [i, u] of [3.72, 5.63].entries()) {
    swingDoors(kit, wall, u, 0.08, 1.88, 2.42, 0.01, i ? "" : "D'IBERVILLE");
    kit.panel(wall, rect(u - 0.9, 2.6, u + 0.9, eave - 0.07), shade(70 + i, panes), 0.015);
  }
  kit.block(wall, 4.675, 3.85, low, 0.08, 0, 0.5, smooth);
  pier(kit, 7.7, 13.8);
  const last = facing(0, wallLine);
  letters(kit, last, "2400", 8.35, 2.02, 0.14, 0.02, white, { weight: 0.15 });
  if (!kit.far) {
    door(kit, last, 13, 0.1, 1, 2.1, 0.02, { leaves: 1, wood: ["paint", "#6d5a50"], panels: 0, lights: 0 });
    kit.block(last, 11.1, 0.4, 2.2, 2.65, 0, 0.08, white);
    for (const u of [-22, -18, -14, -10, -4, -0.5, 3, 6.4, 9.5]) kit.lathe([u, 3.12, -0.95], [[0, 0], [0.12, 0], [0.12, 0.29]], kit.sides(12), dark);
  }
  // Rear walls of brick.
  for (const [p, q] of [[[-0.7, back], [l + 1, back]], [[4.8, -15.8], [-0.7, back]], [[4.9, -21.6], [4.8, -15.8]], [[13.9, -21.6], [4.9, -21.6]]] as [P2, P2][])
    kit.wall(between(p, q), rect(0, low, Math.hypot(q[0] - p[0], q[1] - p[1]), band), red);
  parapet(kit, [[13.9, -21.6], [4.9, -21.6], [4.8, -15.8], [-0.7, back], [l, back]], roof, band, concrete, smooth, { thick: 0.35, out: 0.02 });
  kit.panel(between([13.9, -19.6], [13.9, -21.6]), rect(0, low, 2, band), red);
  // The open shaft behind the hall.
  const pit: P2[] = [[5.2, -18.2], [9.9, -18.2], [9.9, -21.3], [5.2, -21.3]];
  kit.face(pit.map(([u, v]): P3 => [u, roof + 0.02, v]), ["dark", "#1b1a19"]);
  kit.course(pit, roof, [[0, 0], [0.3, 0], [0.3, 0.62], [0, 0.62]], smooth, { closed: true });
}

/** A roof volume whose top rises to a leaning end with a strip of glass. */
type Rise = { lowEnd: number; highFoot: number; highTop: number; y0: number; y1: number; v0: number; v1: number };
/** Side wall outline, and its two frames. Lengths run along u from the front or the rear. */
function rise(kit: Kit, { lowEnd, highFoot, highTop, y0, y1, v0, v1 }: Rise, f: Finish, top: Finish) {
  const foot = 3.9,
    flip = lowEnd > highFoot;
  const outline = (s: 1 | -1): P2[] => [[lowEnd * s, foot], [highFoot * s, foot], [highTop * s, y1], [lowEnd * s, y0]];
  const front = facing(0, v0),
    rear = facing(0, v1, 180);
  kit.panel(front, outline(1), f);
  kit.panel(rear, outline(-1), f);
  const low = flip ? between([lowEnd, v0], [lowEnd, v1]) : between([lowEnd, v1], [lowEnd, v0]);
  kit.panel(low, rect(0, foot, v0 - v1, y0), f);
  kit.face([[lowEnd, y0, v0], [highTop, y1, v0], [highTop, y1, v1], [lowEnd, y0, v1]].map((p) => p as P3)[flip ? "reverse" : "slice"](), top);
  const end = flip ? leaning([highFoot, foot, v1], [highFoot, foot, v0], [highTop, y1, v1]) : leaning([highFoot, foot, v0], [highFoot, foot, v1], [highTop, y1, v0]);
  kit.panel(end, rect(0, 0, v0 - v1, Math.hypot(highFoot - highTop, y1 - foot)), f);
  return { front, rear, end, tall: Math.hypot(highFoot - highTop, y1 - foot), wide: v0 - v1 };
}
/** A flat strip along the edges of a side wall and of the roof over it. */
function edges(kit: Kit, { lowEnd, highTop, y0, y1, v0, v1 }: Rise, f: Finish) {
  if (kit.far) return;
  for (const v of [v0, v1]) {
    const s = v === v0 ? 1 : -1;
    kit.slab(facing(0, v, s > 0 ? 0 : 180), [[lowEnd * s, y0 - 0.12], [highTop * s, y1 - 0.12], [highTop * s, y1 + 0.05], [lowEnd * s, y0 + 0.05]], -0.12, 0.04, f, { bevel: 0.01, back: true });
  }
}

function concreteMonitor(kit: Kit) {
  const shape: Rise = { lowEnd: -23.8, highFoot: -7.9, highTop: -9.05, y0: 5.92, y1: 9.85, v0: -1.6, v1: -13.7 };
  const { front, rear, end, tall, wide } = rise(kit, shape, smooth, felt);
  const lean = 1.15 / 5.95,
    slope = (shape.y1 - shape.y0) / (shape.highTop - shape.lowEnd);
  const head = (a: number) => {
    // Where a rib that starts at a on the roof meets the slanted top.
    const y = shape.y0 + (a - shape.lowEnd) * slope;
    return (y + slope * lean * roof) / (1 + slope * lean) - 0.1;
  };
  ribs(kit, front, -21.2, -10.3, () => roof, head, lean);
  if (!kit.far)
    for (const a of [-21.3, -15.6, -10.2]) {
      const y = head(a);
      for (const [wall, s] of [[front, 1], [rear, -1]] as const) kit.panel(wall, [[(a - 0.05) * s, roof], [(a + 0.05) * s, roof], [(a + 0.05 - lean * (y - roof)) * s, y], [(a - 0.05 - lean * (y - roof)) * s, y]], groove, 0.012);
    }
  edges(kit, shape, smooth);
  kit.panel(end, rect(0.9, 1.5, wide - 0.9, tall - 0.7), dark, 0.01);
  const n = kit.far ? 1 : 8,
    each = (wide - 1.8) / n;
  for (let i = 0; i < n; i++) kit.panel(end, rect(0.9 + i * each + 0.06, 1.6, 0.9 + (i + 1) * each - 0.06, tall - 0.8), shade(80 + i, ["#4a565b", "#5c6a70", "#39444a"]), 0.03);
  if (!kit.far) for (let i = 0; i <= n; i++) kit.block(end, 0.9 + i * each, 0.09, 1.5, tall - 0.7, 0.01, 0.12, steel, 0.01);
}

function redMonitor(kit: Kit) {
  const shape: Rise = { lowEnd: 12.2, highFoot: -4.95, highTop: -3.6, y0: 8.55, y1: 11.15, v0: -2.5, v1: -13.7 };
  const { front, rear, end, tall, wide } = rise(kit, shape, cladding, felt);
  edges(kit, shape, dark);
  const lean = 1.35 / 7.25;
  // Thin dark and light lines run down the metal, some over half its height.
  const lines: [number, number, number, boolean][] = [
    [-2.6, 0.5, 1, false], [-3.6, 0, 0.42, false], [-2.55, 0, 0.5, true], [-0.7, 0.45, 1, false], [-1.2, 0, 0.45, false], [0.75, 0.55, 0.95, true], [1.25, 0, 0.97, true],
    [2.05, 0, 0.4, false], [2.7, 0.45, 0.9, false], [3.3, 0, 0.42, true], [3.9, 0, 0.4, false], [5.5, 0, 0.92, false], [5.9, 0, 0.35, true], [8.1, 0.35, 0.95, true], [8.9, 0.3, 0.9, false], [8.95, 0, 0.2, true], [10.9, 0.25, 0.97, true],
  ];
  if (!kit.far)
    for (const [a, t0, t1, bright] of lines) {
      const top = shape.y1 - ((a - shape.highTop) * (shape.y1 - shape.y0)) / (shape.lowEnd - shape.highTop) - 0.25,
        h = top - 4.6;
      const x = (t: number) => a + lean * h * t,
        y = (t: number) => 4.6 + h * t;
      const w = bright ? 0.055 : 0.07;
      for (const [wall, s] of [[front, 1], [rear, -1]] as const)
        kit.panel(wall, ([[x(t0) - w, y(t0)], [x(t0) + w, y(t0)], [x(t1) + w, y(t1)], [x(t1) - w, y(t1)]] as P2[]).map(([p, q]): P2 => [p * s, q]), bright ? lightLine : darkLine, 0.012);
    }
  kit.panel(end, rect(0.3, tall - 2.3, wide - 0.3, tall - 0.3), dark, 0.01);
  const n = kit.far ? 1 : 9,
    each = (wide - 0.7) / n;
  for (let i = 0; i < n; i++) kit.panel(end, rect(0.35 + i * each + 0.04, tall - 2.2, 0.35 + (i + 1) * each - 0.04, tall - 0.4), shade(110 + i, ["#51606a", "#5f707a", "#43515a"]), 0.03);
  // A ladder at the foot of the leaning end and pipes by the low one.
  if (kit.fine) {
    for (const s of [0, 0.45]) kit.tube([[-5.3, roof, -12.6 + s], [-4.5, 7.6, -12.6 + s]], 0.025, dark, 6);
    row(4.2, 7.4, 0.32, (y) => kit.tube([[-5.3 + ((y - 4.02) / 3.58) * 0.8, y, -12.6], [-5.3 + ((y - 4.02) / 3.58) * 0.8, y, -12.15]], 0.014, dark, 5));
    kit.tube([[11.7, 4.1, -2.35], [11.7, 5.6, -2.35], [11.9, 6.1, -2.4]], 0.06, steel, 8);
    kit.tube([[11.35, 4.1, -2.35], [11.35, 5.2, -2.35], [11.7, 5.9, -2.4]], 0.06, steel, 8);
  }
}

/** The optician on the corner: white glazed brick, fieldstone and a strip of windows. */
function shop(kit: Kit) {
  const [l, r, b, top] = [13.8, 26.5, -19.6, 7.95];
  const front = facing(l, 0),
    side = between([r, 0], [r, b]),
    rear = between([r, b], [l, b]);
  const [s0, s1] = [5.35, 6.85];
  /** Windows between piers of fieldstone, all in one strip under a thin steel lip. */
  const upstairs = (wall: typeof front, a0: number, a1: number, count: number, seed: number) => {
    kit.opening(wall, { loop: rect(a0, s0, a1, s1), depth: 0.2, open: true }, enamel);
    kit.panel(wall, rect(a0, s0, a1, s1), fieldstone, -0.18);
    row(a0 + 0.05, a1 - 0.05, (a1 - a0 - 0.1) / count, (x, i) => {
      kit.panel(wall, rect(x - 0.44, s0, x + 0.44, s1), dark, -0.16);
      kit.panel(wall, rect(x - 0.38, s0 + 0.07, x + 0.38, s1 - 0.07), shade(seed + i, ["#6c7b80", "#8a969a", "#4c585c", "#7e8a86"]), -0.14);
    });
    if (!kit.far) for (const y of [s0 - 0.04, s1 + 0.04]) kit.block(wall, (a0 + a1) / 2, a1 - a0 + 0.1, y - 0.04, y + 0.04, -0.18, 0.07, dark, 0.01);
  };
  const shopWindow = (wall: typeof front, a0: number, a1: number, columns: number, seed: number, glass?: Finish) => {
    kit.panel(wall, rect(a0, 0.85, a1, 3.45), dark, 0.02);
    const each = (a1 - a0) / columns;
    row(a0, a1, each, (x, i) => kit.panel(wall, rect(x - each / 2 + 0.05, 0.92, x + each / 2 - 0.05, 3.38), glass ?? shade(seed + i, panes), 0.035));
    if (!kit.far) kit.block(wall, (a0 + a1) / 2, a1 - a0 + 0.1, 0.77, 0.86, 0, 0.12, smooth, 0.01);
  };
  // Street front.
  kit.panel(front, rect(0, 3.45, r - l, top), enamel, 0, [rect(1.35, s0, 11.8, s1)]);
  upstairs(front, 1.35, 11.8, 8, 130);
  kit.panel(front, rect(0, low, r - l, 3.45), fieldstone, 0, [rect(0.45, 0.08, 1.75, 3.2)]);
  kit.opening(front, { loop: rect(0.45, 0.08, 1.75, 3.2), depth: 1.1, reveal: ["paint", "#9a978c"], open: true }, fieldstone);
  door(kit, front, 1.1, 0.08, 1.1, 2.2, -1.08, { leaves: 1, wood: dark, panels: 0, lights: 0.82 });
  kit.panel(front, rect(0.45, 2.28, 1.75, 3.2), dark, -1.09);
  shopWindow(front, 2.35, 6.6, 3, 140);
  shopWindow(front, 8.1, 11.9, 3, 146);
  door(kit, front, 7.35, 0.08, 1.2, 2.3, 0.02, { leaves: 1, wood: dark, panels: 0, lights: 0.85 });
  kit.panel(front, rect(6.7, 2.4, 8, 3.42), dark, 0.03);
  // Side street.
  const stone = 17.4;
  kit.panel(side, rect(0, 3.45, stone, top), enamel, 0, [rect(0.75, s0, stone - 0.1, s1)]);
  upstairs(side, 0.75, stone - 0.1, 10, 150);
  kit.panel(side, rect(0, low, stone, 3.45), fieldstone);
  [0.95, 4.2, 7.5, 10.95, 14.4].forEach((a, i) => shopWindow(side, a, a + 2.8, 2, 160 + i * 3, i === 4 ? curtain : undefined));
  kit.slab(side, rect(stone, low, -b, top), -0.3, 0.12, fieldstone, { bevel: 0.02 });
  // The blue sign turns the corner.
  for (const [wall, a0, a1] of [[front, 2, 12.75], [side, -0.05, 6.9]] as const) {
    kit.slab(wall, rect(a0, 3.72, a1, 4.72), 0, 0.14, blue, { bevel: 0.01 });
    if (kit.far) continue;
    const x = a0 + 1.35;
    for (const s of [-1, 1]) {
      kit.panel(wall, circle(x + s * 0.42, 4.22, 0.36, kit.sides(20)).map(([p, q]): P2 => [x + s * 0.42 + (p - x - s * 0.42) * 1.25, 4.22 + (q - 4.22) * 0.85]), white, 0.145);
      kit.panel(wall, circle(x + s * 0.42, 4.22, 0.3, kit.sides(20)).map(([p, q]): P2 => [x + s * 0.42 + (p - x - s * 0.42) * 1.25, 4.22 + (q - 4.22) * 0.8]), blue, 0.15);
      letters(kit, wall, s < 0 ? "N" : "T", x + s * 0.42, 4.1, 0.24, 0.155, white, { weight: 0.18 });
    }
    letters(kit, wall, "CENTRE VISUEL IBERVILLE", wall === front ? 7.4 : 4.55, 4.28, wall === front ? 0.27 : 0.18, 0.145, white, { weight: 0.17, spacing: 0.2 });
    letters(kit, wall, "593-9899", wall === front ? 11.4 : 5.8, 3.92, 0.2, 0.145, ["paint", "#e8a33a"], { weight: 0.18 });
  }
  // Rear, with the red stair.
  kit.wall(rear, rect(0, low, r - l, top), brown, [2, 3.6, 5.2, 6.7, 10, 11.4].map((x, i) => ({ loop: rect(x - 0.45, 5.4, x + 0.45, 6.95), depth: 0.15, glass: shade(180 + i, ["#6c7b80", "#4c585c", "#8a969a"]), frame: white, frameWidth: 0.06, columns: 2, sill: { finish: smooth, out: 0.05, h: 0.08 } })));
  kit.panel(between([l, b], [l, -15]), rect(0, low, 4.6, top), brown);
  kit.wall(between([l, -15], [l, 0]), rect(0, roof, 15, top), brown);
  kit.panel(between([l, -2.4], [l, 0]), rect(0, low, 2.4, roof), fieldstone);
  if (!kit.far) {
    door(kit, rear, 8.4, 4.05, 0.95, 2.6, 0.02, { leaves: 1, wood: white, panels: 1, lights: 0.4 });
    kit.block(rear, 8.8, 2.4, 3.95, 4.05, 0, 1.3, stairRed, 0.02);
    const n = kit.fine ? 17 : 6;
    for (let i = 0; i < n; i++) kit.block(rear, 7.4 - (i * 4.2) / n, 0.28, 3.95 - ((i + 1) * 3.95) / (n + 1), 3.99 - ((i + 1) * 3.95) / (n + 1), 0.15, 1.15, stairRed, 0);
    for (const d of [0.15, 1.15]) {
      kit.tube([rear.at(7.6, 3.95, d), rear.at(3.2, 0.05, d)], 0.05, stairRed, 6);
      kit.tube([rear.at(3.2, 0.95, d), rear.at(7.6, 4.95, d), rear.at(10, 4.95, d)], 0.025, stairRed, 6);
    }
    for (const a of [7.7, 8.9, 10]) kit.tube([rear.at(a, 0, 1.2), rear.at(a, 4.95, 1.2)], 0.035, stairRed, 6);
    kit.block(rear, 2.6, 1.1, 3.5, 4.2, 0, 0.05, blue, 0.01);
    box(kit, [15.6, 3.1, -20], [0.9, 0.7, 0.4], white);
  }
  const plan: P2[] = [[l, 0], [r, 0], [r, b], [l, b]];
  parapet(kit, plan, 7.6, top, enamel, dark, { thick: 0.3, out: 0.05, h: 0.1, closed: true });
  kit.face([[l, 7.6, 0], [r, 7.6, 0], [r, 7.6, b], [l, 7.6, b]], felt);
  for (const u of [15.6, 18.9, 22.2, 25]) for (const v of [-2.2, -5.6, -9, -12, -15.2, -17.6]) if ((u + v) % 3 < 2) vent(kit, u, 7.6, v, steel, 0.5, 0.12);
  box(kit, [21, 7.6, -11.6], [2.4, 1.1, 1.8], steel);
}

function build(kit: Kit) {
  hall(kit);
  concreteMonitor(kit);
  redMonitor(kit);
  shop(kit);
  // The sign stands out from the band, square to the street.
  const sign = facing(4.4, 0.75, 90);
  kit.slab(sign, rect(-0.6, 3.42, 0.6, 4.92), -0.13, 0.13, steel, { bevel: 0.02, back: true });
  for (const f of [sign, sign.turn(180)]) emblem(kit, f, 0, 3.42, 1.18, 0.132);
  if (!kit.far) {
    kit.block(facing(4.4, 0), 0, 0.12, 3.7, 4.5, 0, 0.18, dark, 0);
    floor(kit, [[-26.9, -2.2], [7.7, -2.2], [7.7, 0], [-26.9, 0]], pavers);
    floor(kit, [[26.4, -0.5], [30.2, -1], [31, -2.5], [31, -25], [26.4, -25]], asphalt);
    floor(kit, [[13.9, -19.5], [26.4, -19.5], [26.4, -25], [13.9, -25]], asphalt);
    if (kit.fine)
      for (const u of [-23, -21.8, -19, -17.6, -14.5]) kit.tube([[u, 0.05, -0.9], [u, 0.75, -0.9], [u, 0.85, -0.65], [u, 0.85, -0.35], [u, 0.75, -0.1], [u, 0.05, -0.1]], 0.03, steel, 6);
  }
}

export const iberville: Site = {
  name: "Métro D'Iberville",
  roofs: [512],
  origin: [1482.04, -866.98],
  degrees: 121.73,
  radius: 40,
  build,
};
