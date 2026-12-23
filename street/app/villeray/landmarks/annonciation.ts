import type { Site } from "./index.ts";
import {
  arch,
  between,
  facing,
  rect,
  type Finish,
  type Frame,
  type Kit,
  type Opening,
  type P2,
  type P3,
} from "./kit.ts";
import { box, chamfered, door, handrail, pave, plot, row, steps, tiers, vent } from "./parts.ts";

const brick: Finish = ["yellowbrick", "#7e7567"];
const dark: Finish = ["yellowbrick", "#686055"];
const stone: Finish = ["limestone", "#b9b1a4"];
const concrete: Finish = ["limestone", "#a29e94"];
const white: Finish = ["paint", "#dcdcd6"];
const shingles: Finish = ["shingle", "#60666b"];
const brown: Finish = ["paint", "#43332d"];
const asphalt: Finish = ["gravel", "#626366"];
const mahogany: Finish = ["paint", "#6b3d2f"];
const shutter: Finish = ["glass", "#23262a"];
const day: Finish = ["glass", "#5a6b76"];
const silver: Finish = ["metal", "#a9acab"];
const iron: Finish = ["metal", "#2b2a29"];

const front = 12.5;
const left = -6.1;
const right = 5.5;
const middle = -0.3;
const eave = 7;
const ridge = 9.55;
const floor = 1;
const porch = 9.1;
const nave: P2[] = [[left, front], [right, front], [right, -16], [middle, -19.3], [left, -16]];

/** A cross whose arms end in smaller crosses. */
function budded(kit: Kit, u: number, y: number, v: number, h: number) {
  const s = h / 1.6;
  const t = 0.035 * s;
  const heart = y + 0.95 * s;
  const bar = (p: P3, q: P3, r = t) => kit.tube([p, q], r, silver, kit.fine ? 6 : 4);
  bar([u, y - 0.1, v], [u, y + 1.6 * s, v]);
  bar([u - 0.5 * s, heart, v], [u + 0.5 * s, heart, v]);
  if (kit.far) return;
  for (const [a, b] of [[0.34, 0], [-0.34, 0], [0, 0.42], [0, -0.34]] as P2[]) {
    const [x, z] = [u + a * s, heart + b * s];
    if (a) bar([x, z - 0.13 * s, v], [x, z + 0.13 * s, v], t * 0.8);
    else bar([x - 0.13 * s, z, v], [x + 0.13 * s, z, v], t * 0.8);
  }
  if (kit.fine)
    for (const a of [0.7, 2.27, 3.84, 5.41])
      bar([u + 0.05 * s, heart, v], [u + 0.22 * s * Math.cos(a), heart + 0.22 * s * Math.sin(a), v], t * 0.6);
}

/** The eight walls of a drum or bay, r from its middle to the middle of each wall. */
const octagon = (u: number, v: number, r: number) => chamfered(u, v, 2 * r, 2 * r, r * 0.5858);

/** Tooth-like bricks under the eaves. */
function teeth(kit: Kit, wall: Frame, length: number, y: number) {
  kit.slab(wall, rect(0, y + 0.14, length, y + 0.24), 0, 0.06, brick, { bevel: 0 });
  if (kit.fine) row(0.1, length - 0.1, 0.24, (a) => kit.block(wall, a, 0.11, y, y + 0.14, 0, 0.06, brick, 0));
}

/** A narrow dark window under a blind arch of brick. */
function slot(kit: Kit, wall: Frame, a: number, y0: number, y1: number, w: number, arc: { w: number; top: number; low: number }) {
  if (kit.far) return;
  kit.band(wall, arch(a, arc.low, arc.w, arc.top - arc.low, "round", kit.sides(16)), 0, 0.2, 0, 0.06, dark, { bevel: 0.01 });
  kit.slab(wall, rect(a - w / 2 - 0.05, y0 - 0.1, a + w / 2 + 0.05, y0), 0, 0.05, dark, { bevel: 0.01 });
}
const pane = (a: number, y0: number, y1: number, w: number, columns = 1, rows = 1, glass: Finish = shutter): Opening => ({
  loop: rect(a - w / 2, y0, a + w / 2, y1),
  depth: 0.16,
  glass,
  frame: brown,
  frameWidth: 0.05,
  columns,
  rows,
  bar: 0.06,
});

function body(kit: Kit) {
  // The front opens in five arches, and one more on either side, around a deep porch.
  const F = facing(0, front);
  const arches: [number, number, number][] = [[-4.62, 1.36, 4.3], [-2.72, 1.42, 4.35], [-0.4, 2, 4.75], [1.95, 1.42, 4.35], [3.9, 1.36, 4.3]];
  const segments = kit.sides(28);
  kit.wall(F, rect(left, -0.6, right, eave), brick, arches.map(([a, w, top]) => ({ loop: arch(a, floor, w, top - floor, "round", segments), open: true, depth: 0.5 })));
  const surround = (wall: Frame, a: number, w: number, top: number) => {
    const path = arch(a, 1.75, w - 0.02, top - 1.75, "round", segments);
    kit.band(wall, path, -0.04, 0.2, -0.45, 0.07, stone);
    if (kit.fine) kit.band(wall, path, 0.24, 0.52, 0, 0.03, dark, { bevel: 0.01 });
    for (const s of [-1, 1]) kit.block(wall, a + s * (w / 2 + 0.08), 0.32, 1.62, 1.77, -0.48, 0.1, stone, 0.015);
  };
  for (const [a, w, top] of arches) surround(F, a, w, top);
  for (const a of [left + 0.27, right - 0.27]) kit.block(F, a, 0.54, -0.6, eave, 0, 0.16, brick);
  if (!kit.far) {
    kit.slab(F, rect(-0.75, 5.25, -0.05, 6.05), 0, 0.05, stone, { bevel: 0.01 });
    kit.slab(F, rect(-0.63, 5.36, -0.17, 5.94), 0.04, 0.06, ["paint", "#a08d6c"], { bevel: 0 });
    for (const [a, w] of arches) if (a !== -0.4) bench(kit, F.move(a, 0, -0.55), w);
  }
  const sides: [Frame, number, 1 | -1][] = [
    [between([right, front], [right, -16]), 28.5, 1],
    [between([left, -16], [left, front]), 28.5, -1],
  ];
  for (const [wall, length, s] of sides) {
    const at = (v: number) => (s > 0 ? front - v : v + 16);
    const bays = [4, 1.9, -0.2, -2.3, -4.4];
    const openings: Opening[] = [
      { loop: arch(at(10.7), floor, 1.8, 3.75, "round", segments), open: true, depth: 0.5 },
      ...bays.map((v) => pane(at(v), 2.35, 4.85, 0.55)),
    ];
    if (s < 0) for (const v of [2.95, 0.85]) openings.push(pane(at(v), 0.1, 0.8, 0.7));
    kit.wall(wall, rect(0, -0.6, length, eave), brick, openings);
    surround(wall, at(10.7), 1.8, 4.75);
    if (!kit.far) bench(kit, wall.move(at(10.7), 0, -0.55), 1.8);
    kit.block(wall, at(front - 0.3), 0.6, -0.6, eave, 0, 0.12, brick);
    for (const v of bays) {
      slot(kit, wall, at(v), 2.35, 4.85, 0.55, { w: 1.3, top: 5.75, low: 0.2 });
    }
    teeth(kit, wall, length, 6.25);
    for (const v of [5.6, -5.6]) if (!kit.far && (s < 0 || v > 0)) downspout(kit, wall, at(v));
    if (!kit.far && s > 0) kit.slab(wall, rect(at(7.4) - 0.2, 3.4, at(7.4) + 0.2, 3.85), 0, 0.14, white);
  }
  teeth(kit, F.move(left, 0, 0), right - left, 6.25);
  // The two walls behind the altar meet in a point.
  for (const [p, q] of [[nave[2], nave[3]], [nave[3], nave[4]]]) {
    const wall = between(p, q),
      l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const spots = [1.35, 3.25, 5.2];
    kit.wall(wall, rect(0, -0.6, l, eave), brick, [
      ...spots.map((a) => pane(a, 3.1, 4.35, 0.55)),
      ...spots.slice(1).map((a) => pane(a, -0.1, 1.25, 0.5)),
    ]);
    for (const a of spots) slot(kit, wall, a, 3.1, 4.35, 0.55, { w: 0.72, top: 5, low: a < 2 ? 1.6 : -0.1 });
    teeth(kit, wall, l, 6.25);
  }
  loggia(kit);
  // One low roof with a hip over the porch and a point over the altar.
  const out = 1;
  const edge: P2[] = [[left - out, front + 1.05], [right + out, front + 1.05], [right + out, -16.5], [middle, -20.45], [left - out, -16.5]];
  const y = 7.22;
  const at = ([u, v]: P2): P3 => [u, y, v];
  const [a, b]: P3[] = [[middle, ridge, front - 0.3], [middle, ridge, -13.2]];
  const slope = (list: P3[]) => kit.face(list, shingles);
  slope([at(edge[0]), at(edge[1]), a]);
  slope([at(edge[1]), at(edge[2]), b, a]);
  slope([at(edge[2]), at(edge[3]), b]);
  slope([at(edge[3]), at(edge[4]), b]);
  slope([at(edge[4]), at(edge[0]), a, b]);
  kit.course(edge, 6.98, [[0, 0], [0, 0.17], [0.05, 0.19], [0.05, 0.27], [-0.05, 0.27]], white, { closed: true });
  kit.face(edge.map(([u, v]): P3 => [u, 6.98, v]).reverse(), white);
  if (kit.fine) kit.tube([a, b].map(([u, h, v]): P3 => [u, h + 0.02, v]), 0.07, shingles, 6);
  budded(kit, middle, ridge, front - 0.3, 1.75);
  vent(kit, 0.4, 9.2, 5.7, silver, 0.35, 0.14);
  box(kit, [-6.1, 6.9, -15.6], [1.1, 3.4, 1.9], brick);
  box(kit, [-6.1, 10.3, -15.6], [1.2, 0.08, 2], brown);
}

function downspout(kit: Kit, wall: Frame, a: number) {
  kit.tube([wall.at(a, 7, 0.95), wall.at(a, 6.75, 0.8), wall.at(a, 6.5, 0.12), wall.at(a, 6.2, 0.08), wall.at(a, 0, 0.08)], 0.055, white, 6);
}

/** A stone bench whose ends curl up, seen between the piers. */
function bench(kit: Kit, frame: Frame, w: number) {
  const r = w / 2 + 0.05;
  const line: P2[] = [[-r, 1.62], [-r + 0.05, 1.5], [-r + 0.18, 1.45], [r - 0.18, 1.45], [r - 0.05, 1.5], [r, 1.62]];
  kit.slab(frame, [...line, ...line.slice().reverse().map(([a, b]): P2 => [a * 0.9, b + 0.12])].reverse(), 0, 0.42, white, { bevel: 0.01, back: true });
  for (const s of [-1, 1]) kit.block(frame, s * r * 0.55, 0.16, floor, 1.47, 0.08, 0.34, white, 0.01);
}

function loggia(kit: Kit) {
  const inside = 0.5;
  const W = facing(0, porch);
  kit.wall(W, rect(left, floor - 0.2, right, eave), brick);
  // Inner sides of the piers and the ceiling.
  const holes = ([[-4.62, 1.36, 4.3], [-2.72, 1.42, 4.35], [-0.4, 2, 4.75], [1.95, 1.42, 4.35], [3.9, 1.36, 4.3]] as P3[]).map(([a, w, top]) =>
    arch(-a, floor, w, top - floor, "round", kit.sides(28)),
  );
  kit.panel(facing(0, front - inside, 180), rect(-right, floor, -left, 5.4), brick, 0, holes);
  const deep = front - porch;
  const hole = (a: number) => [arch(a, floor, 1.8, 3.75, "round", kit.sides(28))];
  kit.panel(between([right - inside, porch], [right - inside, front]), rect(0, floor, deep, 5.4), brick, 0, hole(10.7 - porch));
  kit.panel(between([left + inside, front], [left + inside, porch]), rect(0, floor, deep, 5.4), brick, 0, hole(front - 10.7));
  kit.face(plot(left, porch, right, front).map(([u, v]): P3 => [u, 5.35, v]).reverse(), ["paint", "#b9b2a2"]);
  kit.face(plot(left, porch, right, front).map(([u, v]): P3 => [u, floor + 0.01, v]), concrete);
  kit.slab(W, rect(-1.6, floor, 0.8, 3.95), 0, 0.12, stone);
  door(kit, W, -0.4, floor, 2, 2.65, 0.13, { wood: mahogany, panels: 5, lights: 0 });
  if (!kit.far) {
    kit.slab(W, rect(3.05, 1.75, 4.7, 3.05), 0, 0.06, stone);
    for (const y of [2.72, 2.46, 2.2, 1.95]) kit.slab(W, rect(3.3, y, 4.45, y + 0.07), 0.05, 0.065, ["paint", "#8a857a"], { bevel: 0 });
    for (const a of [-1.65, 0.85]) {
      kit.tube([[a, floor, front + 0.35], [a, 2.6, front + 0.35]], 0.03, iron, 6);
      for (const s of [-1, 1]) {
        kit.tube([[a, 2.45, front + 0.35], [a + s * 0.2, 2.5, front + 0.35], [a + s * 0.2, 2.6, front + 0.35]], 0.015, iron, 5);
        box(kit, [a + s * 0.2, 2.6, front + 0.35], [0.15, 0.28, 0.15], ["glass", "#c8c2a6"], { top: iron });
      }
    }
  }
  // The terrace in front, its steps and the brown wooden parapets.
  const end = front + 1.35;
  const T = plot(left - 0.2, porch, right + 0.2, end);
  for (let i = 0; i < 4; i++) {
    const [p, q] = [T[i], T[(i + 1) % 4]];
    kit.panel(between(p, q), rect(0, -0.8, Math.hypot(q[0] - p[0], q[1] - p[1]), floor), i ? dark : concrete);
  }
  for (const [u0, v0, u1, v1] of [[left - 0.25, front, right + 0.25, end + 0.05], [right, porch, right + 0.25, front], [left - 0.25, porch, left, front]])
    kit.face(plot(u0, v0, u1, v1).map(([u, v]): P3 => [u, floor, v]), concrete);
  const S = facing(middle, end);
  const foot = kit.ground(middle, end + 1.7) + 0.04;
  steps(kit, S, -1.6, 1.6, floor, 5, (floor - foot) / 6, 0.32, concrete);
  kit.panel(S, rect(-1.6, 0.5, 1.6, floor), concrete, 0.02);
  for (const s of [-1, 1]) {
    const x = s * 1.68;
    const side = (a: number, turn: number) => {
      const wall = S.move(a, 0, 0).turn(turn);
      const k = turn > 0 ? -1 : 1;
      const board: P2[] = [[k * -0.9, floor + 0.05], [k * 0.05, floor + 0.05], [k * 1.75, foot + 0.1], [k * 1.75, foot + 0.75], [k * 0.05, floor + 0.85], [k * -0.9, floor + 0.85]];
      kit.panel(wall, board, mahogany);
    };
    side(x + 0.05, 90);
    side(x - 0.05, -90);
    const top: P3[] = [[-0.9, floor + 0.85, 0], [0.05, floor + 0.85, 0], [1.75, foot + 0.75, 0], [1.75, foot + 0.1, 0]];
    for (let i = 0; i < 3; i++) {
      const [[p, y], [q, z]] = [top[i], top[i + 1]];
      kit.face([S.at(x - 0.07, z, q), S.at(x + 0.07, z, q), S.at(x + 0.07, y, p), S.at(x - 0.07, y, p)], mahogany);
    }
  }
}

/** Asphalt lies all around the church, with a pale forecourt before the steps. */
function yard(kit: Kit) {
  const cell: P2 = kit.far ? [4, 4] : [1.6, 1.6];
  const lots: [number, number, number, number][] = [[5.75, -5.9, 39, 23.2], [17.4, -17.6, 40, -5.9], [-14.2, -16, left, 23.2], [-14.2, -24, 40, -16], [right, -16, 10.4, -13.4]];
  for (const lot of lots) pave(kit, lot, asphalt, cell, { lift: 0.07, gap: 0 });
  pave(kit, [left, front + 1.3, 8.5, 23.2], concrete, [1.5, 1.5], { lift: 0.13 });
}

/** Three drums with bell-shaped caps stand across the roof before the altar. */
function drums(kit: Kit) {
  const drum = (u: number, v: number, r: number, low: number, high: number, cap: number, cross: number) => {
    const walls = octagon(u, v, r);
    for (let i = 0; i < 8; i++) {
      const [p, q] = [walls[i], walls[(i + 1) % 8]],
        l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const wall = between(p, q);
      const from = Math.max(low, high - 3.6) + 0.55;
      const small = high - 3 < low;
      const y0 = small ? high - 1.35 : from;
      kit.wall(wall, rect(0, low, l, high), brick, [pane(l / 2, y0, high - 0.85, 0.36)]);
      if (kit.far) continue;
      kit.band(wall, arch(l / 2, y0 - 0.1, 0.62, high - 0.35 - y0, "round", kit.sides(12)), 0, 0.12, 0, 0.05, dark, { bevel: 0.01 });
      if (kit.fine)
        for (const s of [0.1, l - 0.1])
          for (let y = y0 - 0.2; y < high - 0.3; y += 0.24) kit.block(wall, s, 0.2, y, y + 0.12, 0, 0.05, dark, 0);
    }
    const rings = [
      { y: high - 0.06, plan: octagon(u, v, r + 0.45) },
      { y: high + 0.05, plan: octagon(u, v, r + 0.47) },
    ];
    tiers(kit, rings, white, { lid: false });
    kit.face(octagon(u, v, r + 0.45).map(([a, b]): P3 => [a, high - 0.06, b]).reverse(), white);
    const h = cap - high - 0.05;
    tiers(kit, [[1.24, 0], [0.98, 0.17], [0.9, 0.3], [0.78, 0.55], [0.6, 0.82], [0.47, 0.96], [0.16, 1.03]].map(([w, t]) => ({ y: high + 0.05 + t * h, plan: octagon(u, v, w * r + (t ? 0 : 0.06)) })), shingles);
    budded(kit, u, cap, v, cross);
  };
  drum(middle, -11.9, 1.68, 8.6, 14.3, 16.3, 1.9);
  tiers(kit, [{ y: 9.05, plan: octagon(middle, -11.9, 2.6) }, { y: 9.95, plan: octagon(middle, -11.9, 1.7) }], shingles, { lid: false });
  drum(5.15, -12, 1.6, 7, 10.2, 12.1, 1.3);
  drum(-5.75, -12, 1.6, 7, 10.2, 12.1, 1.3);
  // The left one comes down to the ground as a bay with tall windows.
  const bay = octagon(-5.75, -12, 1.62);
  for (const i of [5, 6, 7]) {
    const [p, q] = [bay[i], bay[(i + 1) % 8]],
      l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const wall = between(p, q);
    kit.wall(wall, rect(0, -0.6, l, eave), brick, [pane(l / 2, 2.3, 4.9, 0.4), pane(l / 2, 0.15, 1.05, 0.55, 1, 4)]);
    slot(kit, wall, l / 2, 2.3, 4.9, 0.4, { w: 0.85, top: 5.7, low: 1.3 });
  }
  tiers(kit, [{ y: 6.98, plan: octagon(-5.75, -12, 2.35) }, { y: 7.2, plan: octagon(-5.75, -12, 2.4) }], white, { lid: false });
  tiers(kit, [{ y: 7.2, plan: octagon(-5.75, -12, 2.4) }, { y: 7.75, plan: octagon(-5.75, -12, 1.6) }], shingles, { lid: false });
  kit.face(octagon(-5.75, -12, 2.35).map(([a, b]): P3 => [a, 6.98, b]).reverse(), white);
}

/** The house beside the church with one long and one short slope, joined to it by a lower link. */
function house(kit: Kit) {
  const [u0, u1, v0, v1] = [10.45, 17.3, -17.6, -6.3];
  const top = -15.9;
  const high = 8.95;
  const line = (v: number) => (v > top ? high - ((v - top) * 2.6) / 10.5 : high - ((top - v) * 2.35) / 2.35);
  const bronze: Omit<Opening, "loop"> = { depth: 0.12, glass: day, frame: brown, frameWidth: 0.08, bar: 0.07 };
  const w = (a0: number, y0: number, a1: number, y1: number, columns = 1, rows = 1): Opening => ({ loop: rect(a0, y0, a1, y1), ...bronze, columns, rows });
  const black = (a0: number, y0: number, a1: number, y1: number): Opening => ({ loop: rect(a0, y0, a1, y1), depth: 0.15, glass: shutter, frame: brown, frameWidth: 0.04 });
  const F = between([u0, v1], [u1, v1]);
  kit.wall(F, rect(0, -0.8, u1 - u0, line(v1) - 0.05), brick, [w(2.1, 4.55, 3.55, 5.85, 2), w(2.15, 2.2, 2.85, 2.95, 2), black(3.85, 0.9, 4.05, 3.3)]);
  const R = between([u1, v1], [u1, v0]);
  const depth = v1 - v0;
  const gable: P2[] = [[0, -0.8], [depth, -0.8], [depth, line(v0) - 0.05], [v1 - top, high - 0.05], [0, line(v1) - 0.05]];
  kit.wall(R, gable, brick, [
    w(2.15, 5.45, 2.6, 6.05), w(4.75, 5.75, 5.2, 6.35), w(7.4, 2.25, 10.75, 3.75, 3), black(0.1, 0.05, 1.45, 0.75), black(9, 0.1, 10.8, 0.85),
  ]);
  kit.wall(between([u0, v0], [u0, v1]), gable.map(([a, b]): P2 => [depth - a, b]).reverse(), brick);
  const B = between([u1, v0], [u0, v0]);
  kit.wall(B, rect(0, -0.8, u1 - u0, line(v0) - 0.05), brick, [w(0.6, 4.6, 1.6, 6, 1, 2), w(3.2, 4.6, 4.2, 6, 1, 2), w(0.5, 1.45, 1.7, 3.75, 2)]);
  for (const [wall, l] of [[F, u1 - u0], [R, depth], [B, u1 - u0]] as [Frame, number][]) kit.slab(wall, rect(0, -0.8, l, 0.05), 0, 0.03, brown, { bevel: 0 });
  // Roof with deep brown edges.
  const [l, r] = [u0 - 0.1, u1 + 0.3];
  const [f, b] = [v1 + 0.85, v0 - 0.45];
  const p = (u: number, v: number, d = 0): P3 => [u, line(v) + 0.05 + d, v];
  kit.face([p(l, f), p(r, f), p(r, top), p(l, top)], shingles);
  kit.face([p(r, b), p(l, b), p(l, top), p(r, top)], shingles);
  kit.face([p(r, f, -0.2), p(l, f, -0.2), p(l, top, -0.2), p(r, top, -0.2)], brown);
  kit.face([p(l, b, -0.2), p(r, b, -0.2), p(r, top, -0.2), p(l, top, -0.2)], brown);
  kit.face([p(l, f, -0.2), p(r, f, -0.2), p(r, f), p(l, f)], brown);
  kit.face([p(r, b, -0.2), p(l, b, -0.2), p(l, b), p(r, b)], brown);
  for (const [u, s] of [[r, 1], [l, -1]])
    for (const [q, t] of [[f, top], [top, b]]) {
      const board = [p(u, q, -0.24), p(u, t, -0.24), p(u, t, 0.02), p(u, q, 0.02)];
      kit.face(s > 0 ? board : board.reverse(), brown);
    }
  // A boxed-out window under a small metal roof, and the things that hang on the wall.
  const bay = R.move(1.2, 0, 0);
  kit.slab(bay, rect(-1.2, 1, 1.2, 2.15), 0, 0.75, brown);
  kit.slab(bay, rect(-1.2, 2.15, 1.2, 3.65), 0, 0.72, brown, { bevel: 0 });
  kit.glazing(bay, rect(-1.12, 2.2, 1.12, 3.6), 0.74, { ...bronze, columns: 3, bar: 0.12 });
  for (const s of [-1, 1]) {
    const cheek = bay.move(s * 1.2, 0, 0.36).turn(s * 90);
    kit.glazing(cheek, rect(-0.28, 2.25, 0.28, 3.55), 0.02, bronze);
  }
  kit.face([bay.at(-1.3, 3.62, 0.85), bay.at(1.3, 3.62, 0.85), bay.at(1.3, 4.05, 0), bay.at(-1.3, 4.05, 0)], ["metal", "#7c6e64"]);
  for (const s of [-1, 1]) {
    const end = [bay.at(s * 1.3, 3.62, 0), bay.at(s * 1.3, 3.62, 0.85), bay.at(s * 1.3, 4.05, 0)];
    kit.face(s > 0 ? end.reverse() : end, brown);
  }
  if (!kit.far) {
    kit.slab(R, rect(7.35, 7.7, 7.8, 8.2), 0, 0.05, white);
    kit.slab(R, rect(4.35, 1.85, 4.8, 2.5), 0, 0.03, white);
    kit.tube([R.at(6.5, 1.1, 0.08), R.at(6.5, 5.4, 0.08)], 0.045, white, 6);
    kit.slab(R, rect(6.3, 0.75, 6.75, 1.15), 0, 0.15, white);
    // A small iron balcony at the back door, over a brown stair wall.
    kit.slab(B, rect(0.2, -0.8, 2.6, 1.3), 0, 0.95, brown);
    kit.face([B.at(0.2, 1.31, 0.95), B.at(2.6, 1.31, 0.95), B.at(2.6, 1.31, 0), B.at(0.2, 1.31, 0)], concrete);
    handrail(kit, [B.at(0.25, 1.3, 0), B.at(0.25, 1.3, 0.9), B.at(2.55, 1.3, 0.9)], 0.95, iron, { every: 1.2, bars: 0.14 });
    for (const a of [2.6, 2.95, 3.3, 3.65]) kit.block(B, a + 0.17, 0.35, -0.8, 1.3 - (a - 2.25) * 0.75, 0, 0.95, brown, 0);
  }
  vent(kit, 14.8, 7.6, -11, silver, 0.5, 0.13);
  // The link has a dark open entrance under its upper floor.
  const [e, g] = [-6.7, -13.4];
  const L = between([right, e], [u0, e]);
  kit.wall(L, rect(0, -0.8, u0 - right, 6.3), brick, [
    w(2.1, 4.5, 3.75, 5.7, 2),
    { loop: rect(1.5, -0.79, 4.9, 2.65), open: true, depth: 1.6, reveal: brown },
    black(0.25, 1.4, 1.1, 2.4),
  ]);
  kit.panel(L, rect(1.5, -0.8, 4.9, 2.65), dark, -1.6);
  kit.slab(L, rect(2.4, -0.4, 3.6, 2.1), -1.6, -1.5, ["paint", "#2f2a28"]);
  if (!kit.far) kit.slab(L, rect(2.55, 0.8, 3.45, 2), -1.52, -1.48, day, { bevel: 0 });
  const K = between([u0, g], [right, g]);
  kit.wall(K, rect(0, -0.8, u0 - right, 6.6), brick, [w(0.5, 4.7, 1.2, 5.4, 2), black(0.4, 1.4, 0.65, 3.6), w(3.6, 1.5, 4.5, 5.6, 1, 3)]);
  const peak = -11.4;
  const y = [6.38, 7.28, 6.72];
  kit.face([[right, y[0], e + 0.6], [u0, y[0], e + 0.6], [u0, y[1], peak], [right, y[1], peak]], shingles);
  kit.face([[u0, y[2], g - 0.4], [right, y[2], g - 0.4], [right, y[1], peak], [u0, y[1], peak]], shingles);
  kit.slab(L, rect(0, 6.16, u0 - right, 6.38), 0, 0.6, brown);
  kit.slab(K, rect(0, 6.5, u0 - right, 6.72), 0, 0.4, brown);
  vent(kit, 8.8, 7, -9.5, iron, 0.4, 0.16);
  // Steps to the back door between the house and the altar wall.
  steps(kit, K.move(4, 0, 1), -0.85, 0.85, 1.45, 6, 0.24, 0.3, concrete);
  kit.slab(K, rect(3.15, -0.8, 4.85, 1.45), 0, 1.02, concrete);
  for (const a of [3.2, 4.8]) handrail(kit, [K.at(a, 1.45, 0.1), K.at(a, 1.45, 1), K.at(a, 0, 2.9)], 0.95, brown, { every: 1.4, r: 0.045 });
}

/** A wooden shed and a ramp along the left wall. */
function lean(kit: Kit) {
  const W = between([left, -9.8], [left, -6.3]);
  kit.wall(facing(left - 2.4, -8.05, -90), rect(-1.75, -0.6, 1.75, 2.3), mahogany, [{ loop: rect(0.2, 0.9, 1.1, 1.8), depth: 0.05, glass: white, frame: white }]);
  const end = (p: P2, q: P2, high: "left" | "right") =>
    kit.panel(between(p, q), [[0, -0.6], [2.4, -0.6], [2.4, high === "right" ? 3.1 : 2.3], [0, high === "left" ? 3.1 : 2.3]], mahogany);
  end([left - 2.4, -6.3], [left, -6.3], "right");
  end([left, -9.8], [left - 2.4, -9.8], "left");
  kit.face([W.at(-0.15, 2.22, 2.65), W.at(3.65, 2.22, 2.65), W.at(3.65, 3.2, 0), W.at(-0.15, 3.2, 0)], shingles);
  kit.face([W.at(-0.15, 2.05, 2.65), W.at(3.65, 2.05, 2.65), W.at(3.65, 2.22, 2.65), W.at(-0.15, 2.22, 2.65)], white);
  const [a, b] = [left - 2.7, left - 0.02];
  const deck = (v: number) => (v < 4.6 ? 1 : v > 13.5 ? -0.05 : 1 - ((v - 4.6) * 1.05) / 8.9);
  for (const [p, q] of [[-0.2, 4.6], [4.6, 13.5]]) {
    const inner = q > 5 ? left - 1.35 : b;
    kit.face([[a, deck(q), q], [inner, deck(q), q], [inner, deck(p), p], [a, deck(p), p]], concrete);
    kit.face([[a, -0.8, p], [a, -0.8, q], [a, deck(q), q], [a, deck(p), p]], concrete);
    kit.face([[inner, -0.8, q], [inner, -0.8, p], [inner, deck(p), p], [inner, deck(q), q]], concrete);
  }
  kit.panel(facing(0, -0.2, 180), rect(-b, -0.8, -a, 1), concrete);
  kit.panel(facing(0, 4.6), rect(left - 1.35, -0.8, b, 1), concrete);
  handrail(kit, [[b - 0.1, 1, -0.15], [a + 0.08, 1, -0.15], [a + 0.08, 1, 4.6], [a + 0.08, 0, 13.3]], 0.95, iron, { every: 1.5, bars: 0.5 });
  handrail(kit, [[left - 1.42, 1, 4.6], [left - 1.42, 0, 13.3]], 0.95, iron, { every: 1.5, bars: 0.5 });
}

export const annonciation: Site = {
  name: "Église orthodoxe roumaine de l'Annonciation",
  roofs: [722],
  origin: [-212, -306],
  degrees: 212.7,
  radius: 47,
  build(kit) {
    body(kit);
    drums(kit);
    house(kit);
    lean(kit);
    yard(kit);
  },
};
