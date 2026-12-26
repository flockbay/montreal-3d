import type { Site } from "./index.ts";
import {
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
import { box, chamfered, cross, handrail, parapet, pave, plot, row, steps, tiers, vent } from "./parts.ts";

const brick: Finish = ["yellowbrick", "#96876f"];
const stud: Finish = ["yellowbrick", "#87775d"];
const plum: Finish = ["paint", "#553c40"];
const cream: Finish = ["limestone", "#d6d3c8"];
const soffit: Finish = ["paint", "#c9c5b8"];
const concrete: Finish = ["limestone", "#a09c93"];
const roofing: Finish = ["shingle", "#a3a9a5"];
const felt: Finish = ["gravel", "#7b7c7c"];
const copper: Finish = ["copper", "#76998a"];
const edge: Finish = ["paint", "#5f7f79"];
const night: Finish = ["glass", "#22282c"];
const day: Finish = ["glass", "#6d8796"];
const asphalt: Finish = ["gravel", "#626366"];
const iron: Finish = ["metal", "#28292b"];
const yellow: Finish = ["paint", "#c3a558"];

const heart = -22.4;
const gable = -19.2;
const wall = { south: -17, north: -27.8 };
const deck = 0.95;

/** Bricks that stand out of the wall in an even pattern. */
function studs(kit: Kit, frame: Frame, a0: number, a1: number, y0: number, y1: (a: number) => number, clear: (a: number, y: number) => boolean = () => true) {
  if (!kit.fine) return;
  let odd = false;
  for (let y = y0 + 0.3; y < 20; y += 0.33, odd = !odd) {
    let any = false;
    for (let a = a0 + (odd ? 0.42 : 0.2); a < a1 - 0.15; a += 0.44) {
      if (y > y1(a) - 0.25) continue;
      any = true;
      if (clear(a, y)) kit.slab(frame, rect(a - 0.09, y, a + 0.09, y + 0.075), 0, 0.06, stud, { bevel: 0 });
    }
    if (!any) break;
  }
}

const light = (a: number, w: number, y0: number, y1: number, more: Partial<Opening> = {}): Opening => ({
  loop: rect(a - w / 2, y0, a + w / 2, y1),
  depth: 0.14,
  glass: night,
  frame: cream,
  frameWidth: 0.06,
  bar: 0.05,
  ...more,
});

/** The tall front: three screens of concrete honeycomb over three deep doorways. */
function facade(kit: Kit) {
  const F = facing(gable, heart, -90);
  const half = 5.4;
  const line = (a: number) => 15.02 - Math.abs(a) * 0.262;
  const bays = [-2.75, 0, 2.75];
  const w = 1.36;
  const head = (c: number) => (c ? 13.25 : 13.95);
  const shape = (c: number, grow = 0): P2[] => {
    const [s, t] = [w - 0.17 + grow, head(c) - 0.2 + grow];
    return [[c - s, deck - 0.1 - grow], [c + s, deck - 0.1 - grow], [c + s, t - 0.72], [c + s * 0.35, t], [c - s * 0.35, t], [c - s, t - 0.72]];
  };
  kit.panel(F, [[-half, -1.2], [half, -1.2], [half, line(half)], [0, line(0)], [-half, line(half)]], plum, 0, bays.map((c) => shape(c, 0.1)));
  for (const s of [-1, 1]) {
    const flank: P2[] = [[s * 4.25, -1.2], [s * half, -1.2], [s * half, line(half) - 0.35], [s * 4.25, line(4.25) - 0.9]];
    kit.slab(F, flank, -0.1, 0.12, brick, { bevel: 0.01 });
  }
  const sill = 4.15;
  for (const c of bays) {
    kit.slab(F, shape(c, 0.17), -0.6, 0.42, cream, { holes: [shape(c)], bevel: 0.02 });
    const s = w - 0.17,
      t = head(c) - 0.2;
    kit.slab(F, rect(c - s, sill - 0.2, c + s, sill + 0.1), -1.7, 0.3, cream, { bevel: 0.02 });
    const field: P2[] = [[c - s, sill], [c + s, sill], [c + s, t - 0.72], [c + s * 0.35, t], [c - s * 0.35, t], [c - s, t - 0.72]];
    kit.panel(F, field, night, -0.35);
    honeycomb(kit, F, field, c, s, sill, t);
    // The doorway behind its white cheeks.
    const D = F.move(c, 0, -1.7);
    kit.slab(D, rect(-s, deck, s, sill - 0.2), -0.05, 0, cream, { bevel: 0 });
    for (const k of [-1, 1]) {
      const cheek: P3[] = [F.at(c + k * s, deck - 0.3, -1.7), F.at(c + k * s, deck - 0.3, 0), F.at(c + k * s, sill, 0), F.at(c + k * s, sill, -1.7)];
      kit.face(k > 0 ? cheek : cheek.reverse(), cream);
      kit.slab(D, rect(k * 0.5 - 0.48, deck + 0.02, k * 0.5 + 0.48, sill - 0.55), 0, 0.07, ["boards", "#4c3231"], { bevel: 0.01 });
      if (kit.fine) kit.tube([D.at(k * 0.1, 1.9, 0.1), D.at(k * 0.1, 2.25, 0.1)], 0.02, ["metal", "#9c9484"], 6);
    }
    kit.face([D.at(-s, sill - 0.2, 0), D.at(s, sill - 0.2, 0), D.at(s, sill - 0.2, 1.7), D.at(-s, sill - 0.2, 1.7)], soffit);
    kit.face([D.at(-s, deck, 1.75), D.at(s, deck, 1.75), D.at(s, deck, 0), D.at(-s, deck, 0)], concrete);
  }
  if (!kit.far) {
    kit.slab(F, rect(4.45, 2.35, 5.25, 3.15), 0.1, 0.17, cream, { bevel: 0.01 });
    for (const y of [2.95, 2.8, 2.65, 2.5]) kit.slab(F, rect(4.55, y, 5.15, y + 0.05), 0.16, 0.18, ["paint", "#777a80"], { bevel: 0 });
  }
  // A broad flight with black rails.
  const out = 1.7;
  const foot = kit.ground(gable - 4, heart) + 0.04;
  const S = F.move(0, 0, out);
  kit.slab(F, rect(-5.3, -1.6, 5.3, deck), 0, out, concrete, { bevel: 0.02 });
  kit.face([F.at(-5.3, deck, out), F.at(5.3, deck, out), F.at(5.3, deck, 0), F.at(-5.3, deck, 0)], concrete);
  const rises = Math.max(5, Math.round((deck - foot) / 0.17));
  steps(kit, S, -5.3, 5.3, deck, rises - 1, (deck - foot) / rises, 0.32, concrete);
  const run = (rises - 1) * 0.32;
  for (const a of [-4.2, -1.4, 1.4, 4.2])
    handrail(kit, [S.at(a, deck, -1.2), S.at(a, deck, -0.05), S.at(a, foot, run)], 0.9, iron, { every: 0.7, r: 0.022 });
  pave(kit, [-28.8, heart - 2.2, gable - out - run, heart + 2.2], asphalt, [0.8, 0.9], { lift: 0.12, gap: 0 });
}

/** Tall six-sided cells in staggered columns. */
function honeycomb(kit: Kit, F: Frame, field: P2[], c: number, s: number, low: number, top: number) {
  if (kit.far) {
    kit.panel(F, field, ["paint", "#8b8980"], -0.2);
    return;
  }
  const columns = 8,
    pitch = (2 * s) / (columns + 0.85),
    tall = 0.9,
    [x, y, side] = [pitch * 0.82, tall * 0.33, tall * 0.13];
  const inside = (a: number, b: number) => b < top - 0.1 - Math.max(0, Math.abs(a - c) - s * 0.35) * (0.72 / (s * 0.65));
  const cells: P2[][] = [];
  for (let i = 0; i < columns; i++) {
    const a = c + pitch * (i + 0.5 - columns / 2);
    for (let b = low + 0.3 + (i % 2 ? tall / 2 : 0); b < top; b += tall) {
      if (![-1, 1].every((k) => inside(a + k * x, b + side)) || !inside(a, b + y)) continue;
      cells.push([[a, b - y], [a + x, b - side], [a + x, b + side], [a, b + y], [a - x, b + side], [a - x, b - side]]);
    }
  }
  kit.panel(F, field, cream, 0.02, cells);
  if (kit.fine) for (const cell of cells) kit.rim(F, cell, -0.2, 0.02, cream, { inward: true });
}

/** The high nave: brick, a strip of windows and one low roof that reaches far over the front. */
function nave(kit: Kit) {
  const end = 17.3;
  const length = end - gable;
  for (const s of [1, -1]) {
    const v = s > 0 ? wall.south : wall.north;
    const W = s > 0 ? between([gable, v], [end, v]) : between([end, v], [gable, v]);
    const at = (u: number) => (s > 0 ? u - gable : end - u);
    kit.wall(W, rect(0, 8, length, 12.55), brick, [light(at(14.1), 1.7, 8.95, 12.5, { glass: day, columns: 2, rows: 3 })]);
    kit.wall(W, rect(0, 12.55, length, 13.75), plum);
    row(at(s > 0 ? gable : 12.6), at(s > 0 ? 12.6 : gable), 2.45, (a) => {
      kit.slab(W, rect(a - 0.78, 12.68, a + 0.78, 13.3), -0.02, 0.06, cream, { bevel: 0.01 });
      kit.panel(W, rect(a - 0.71, 12.74, a + 0.71, 13.24), day, 0.065);
      if (!kit.far) kit.block(W, a, 0.05, 12.74, 13.24, 0.05, 0.08, cream, 0);
    });
    kit.slab(W, rect(0, 8.5, length, 8.95), 0, 0.06, cream, { bevel: 0.01 });
    kit.block(W, at(gable + 0.35), 0.7, 0, 13.7, 0, 0.1, brick);
  }
  const line = (v: number) => 15.02 - Math.abs(v - heart) * 0.262;
  const E = between([end, wall.south], [end, wall.north]);
  const b = wall.south - wall.north;
  kit.wall(E, [[0, 0], [b, 0], [b, line(wall.north)], [b / 2, 15.02], [0, line(wall.south)]], brick);
  // Aisle ends and the front edge of the nave walls share this gable.
  const [u0, u1] = [-20.7, 18];
  const p = (u: number, v: number, d = 0): P3 => [u, 15.33 + d - Math.abs(v - heart) * 0.262, v];
  const deep = 6.15;
  for (const s of [1, -1]) {
    const v = heart + s * deep;
    const flip = (list: P3[]) => (s > 0 ? list : list.reverse());
    kit.face(flip([p(u0, v), p(u1, v), p(u1, heart), p(u0, heart)]), roofing);
    kit.face(flip([p(u1, v, -0.3), p(u0, v, -0.3), p(u0, heart, -0.3), p(u1, heart, -0.3)]), soffit);
    kit.face(flip([p(u0, v, -0.3), p(u1, v, -0.3), p(u1, v, -0.08), p(u0, v, -0.08)]), plum);
    kit.face(flip([p(u0, v, -0.08), p(u1, v, -0.08), p(u1, v), p(u0, v)]), edge);
    for (const u of [u0, u1])
      for (const [lo, hi, f] of [[-0.3, -0.08, plum], [-0.08, 0.02, edge]] as [number, number, Finish][]) {
        const end = [p(u, heart, lo), p(u, v, lo), p(u, v, hi), p(u, heart, hi)];
        kit.face((u === u0) === s > 0 ? end : end.reverse(), f);
      }
  }
  // The white cross over the front and the chimney at the back.
  const C = facing(gable - 0.1, heart, -90, 15.2);
  cross(kit, C, 2.7, cream, { t: 0.2, span: 1.7, at: 0.66 });
  box(kit, [16.4, 14.8, heart - 0.4], [1.1, 1.7, 1.1], brick);
  box(kit, [16.4, 16.45, heart - 0.4], [1.25, 0.15, 1.25], concrete);
}

/** Long low aisles on both sides under shed roofs. */
function aisles(kit: Kit) {
  const [u0, u1] = [-18.6, 18.4];
  const slope = (d: number) => 8.72 - d * 0.29;
  const deep = 8;
  for (const s of [1, -1]) {
    const inner = s > 0 ? wall.south : wall.north;
    const v = inner + s * deep;
    const L = u1 - u0;
    const W = s > 0 ? between([u0, v], [u1, v]) : between([u1, v], [u0, v]);
    const at = (u: number) => (s > 0 ? u - u0 : u1 - u);
    const strip: [number, number] = s > 0 ? [-11.5, 4.6] : [-12, 17.5];
    const openings: Opening[] = [];
    const count = Math.round((strip[1] - strip[0]) / 2.7);
    for (let i = 0; i < count; i++) {
      const u = strip[0] + ((strip[1] - strip[0]) * (i + 0.5)) / count;
      openings.push(light(at(u), 1.9, 5.25, 5.85, { glass: day, columns: 2 }), light(at(u - 0.9), 0.42, 1.6, 4.6), light(at(u + 0.5), 1.1, 0.15, 0.7, { columns: 2 }));
    }
    kit.wall(W, rect(0, -1, L, 6.3), brick, openings);
    kit.slab(W, rect(0, 6, L, 6.12), 0, 0.05, plum, { bevel: 0 });
    studs(kit, W, at(s > 0 ? -11.8 : 18), at(s > 0 ? 4.6 : -12.8), 0.9, () => 5.2, (a, y) => openings.every(({ loop }) => a < loop[0][0] - 0.2 || a > loop[2][0] + 0.2 || y < loop[0][1] - 0.15 || y > loop[2][1] + 0.1));
    for (const [front, u] of [[true, u0], [false, u1]] as [boolean, number][]) {
      const E = front === s > 0 ? between([u, inner], [u, v]) : between([u, v], [u, inner]);
      const high = front === s > 0 ? [slope(0), slope(deep)] : [slope(deep), slope(0)];
      kit.wall(E, [[0, -1.2], [deep, -1.2], [deep, high[1]], [0, high[0]]], brick);
      studs(kit, E, 0, deep, 0, (a) => high[0] + ((high[1] - high[0]) * a) / deep);
      kit.slab(E, rect(0, -1.2, deep, 0.05), 0, 0.05, concrete, { bevel: 0.01 });
    }
    // The aisle runs a little past the back wall of the nave.
    const [from, to]: P2[] = [[17.3, inner], [u1, inner]];
    kit.wall(s > 0 ? between(to, from) : between(from, to), rect(0, -1, u1 - 17.3, slope(0)), brick);
    const p = (u: number, d: number, k = 0): P3 => [u, slope(d) + 0.1 + k, inner + s * d];
    const flip = (list: P3[]) => (s > 0 ? list : list.reverse());
    const [a, b, o] = [u0 - 0.35, u1 + 0.35, deep + 0.6];
    kit.face(flip([p(a, o), p(b, o), p(b, 0), p(a, 0)]), roofing);
    kit.face(flip([p(b, o, -0.25), p(a, o, -0.25), p(a, 0, -0.25), p(b, 0, -0.25)]), soffit);
    kit.face(flip([p(a, o, -0.25), p(b, o, -0.25), p(b, o), p(a, o)]), plum);
    for (const u of [a, b]) {
      const end = [p(u, 0, -0.25), p(u, o, -0.25), p(u, o), p(u, 0)];
      kit.face((u === a) === s > 0 ? end : end.reverse(), plum);
    }
  }
  // A shallow bay on the far side and the low store against the back wall.
  box(kit, [-14.9, -1, -36.6], [3.8, 6.9, 2.4], brick, { top: felt });
  box(kit, [19.4, -1, -22.2], [2, 3.6, 13.6], ["boards", "#8b8172"], { top: felt });
  kit.slab(between([20.4, -15.4], [20.4, -29]), rect(-0.1, 2.5, 13.7, 2.72), 0, 0.12, plum);
}

/** The parish hall runs south from the aisle under its own gable. */
function hall(kit: Kit) {
  const [u0, u1, v0, v1] = [5.35, 17.75, -9, 6.2];
  const mid = 11.6;
  const line = (u: number) => 8.3 - Math.abs(u - mid) * 0.268;
  const L = between([u0, v0], [u0, v1]);
  const long = v1 - v0;
  const slim = [5.2, 6.3, 7.4, 8.5, 9.6].map((a) => light(a, 0.42, 1.5, 3.7));
  const high = [2.2, 5.2, 8.2, 11.2, 13.8].map((a) => light(a, 1.9, 5.35, 5.95, { glass: day, columns: 2 }));
  kit.wall(L, rect(0, -0.8, long, 6.45), brick, [light(1.7, 0.9, 0.6, 5, { rows: 3 }), ...slim, ...high]);
  kit.slab(L, rect(0, 5.1, long, 5.25), 0, 0.05, plum, { bevel: 0 });
  kit.slab(L, rect(0, 6, long, 6.35), 0, 0.05, plum, { bevel: 0 });
  studs(kit, L, 2.6, long, 0.2, () => 5.1, (a, y) => a > 10 && (Math.abs(a - 12) > 0.75 || y < 2.4 || y > 3.6));
  if (!kit.far) {
    kit.slab(L, rect(11.5, 2.6, 12.5, 3.5), 0, 0.08, cream);
    box(kit, [u0 - 0.3, 2.9, v0 + 10.6], [0.25, 0.3, 0.25], cream);
  }
  const R = between([u1, v1], [u1, v0]);
  kit.wall(R, rect(0, -0.8, long, 6.45), brick, [1.8, 4.6, 7.4, 10.2, 13].map((a) => light(a, 1.9, 5.35, 5.95, { glass: day, columns: 2 })));
  const S = between([u0, v1], [u1, v1]);
  kit.wall(S, [[0, -0.8], [u1 - u0, -0.8], [u1 - u0, line(u1)], [mid - u0, 8.3], [0, line(u0)]], brick);
  kit.slab(S, [[0, 6.35], [u1 - u0, 6.35], [u1 - u0, line(u1)], [mid - u0, 8.3], [0, line(u0)]], 0, 0.05, plum, { bevel: 0 });
  const p = (u: number, v: number, k = 0): P3 => [u, line(u) + 0.12 + k, v];
  const out = 6.8;
  for (const s of [-1, 1]) {
    const u = mid + s * 6.75;
    const flip = (list: P3[]) => (s > 0 ? list : list.reverse());
    kit.face(flip([p(u, out), p(u, -8.4), p(mid, -15.6), p(mid, out)]), roofing);
    kit.face(flip([p(u, -8.4, -0.25), p(u, out, -0.25), p(mid, out, -0.25), p(mid, -9, -0.25)]), soffit);
    kit.face(flip([p(u, out, -0.25), p(u, -8.4, -0.25), p(u, -8.4), p(u, out)]), plum);
    kit.face(flip([p(mid, out, -0.25), p(u, out, -0.25), p(u, out), p(mid, out)]), plum);
  }
  for (const [u, v] of [[10.2, -6.8], [12.2, -7], [9, -1.4], [10.4, -1.2], [12.3, -1.5], [14.9, -1.5], [10, 4.2], [12.3, 3.3]]) {
    vent(kit, u, line(u) + 0.05, v, ["paint", "#6d3f3b"], 0.75, 0.2);
  }
}

/** The flat-roofed house at the south end, with plum strips between its brick piers. */
function rectory(kit: Kit) {
  const plan: P2[] = [[1.7, 19.6], [5.5, 19.6], [5.5, 22.6], [7.6, 22.6], [9, 24], [13.1, 24], [14.5, 22.6], [16.7, 22.6], [16.8, 8.1], [1.7, 8.1]];
  plan.forEach((p, i) => {
    const q = plan[(i + 1) % plan.length],
      l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const W = between(p, q);
    const bays = Math.max(1, Math.round(l / 3.4));
    const holes: Opening[] = [];
    const strips: number[] = [];
    if (i === 9) strips.push(0.35, 3.9, 7.1, 10.5);
    if (i === 7) for (let k = 0; k < bays; k++) holes.push(light((l * (k + 0.5)) / bays, 1.6, 0.9, 2.2, { glass: day, columns: 2 }), light((l * (k + 0.5)) / bays, 1.6, 3.4, 4.7, { glass: day, columns: 2 }));
    if ([0, 2, 4, 6].includes(i)) for (const y of [0.9, 3.4]) holes.push(light(l / 2, Math.min(2, l * 0.6), y, y + 1.3, { glass: day, columns: 2 }));
    kit.wall(W, rect(0, -0.8, l, 5.35), brick, holes);
    for (const a of strips) {
      kit.slab(W, rect(a - 0.3, 0.35, a + 0.3, 5.1), -0.02, 0.04, plum, { bevel: 0 });
      kit.slab(W, rect(a - 0.42, 5.08, a + 0.42, 5.22), 0, 0.16, cream);
    }
    if (i === 9) {
      studs(kit, W, 0, l, 0.4, () => 5.3, (a, y) => strips.every((b) => Math.abs(a - b) > 0.45) && !(a > 1.5 && a < 2.8 && y > 2 && y < 3.1));
      if (!kit.far) kit.slab(W, rect(1.6, 2.2, 2.7, 3), 0, 0.07, cream);
    }
    kit.slab(W, rect(0, -0.8, l, 0.3), 0, 0.05, ["paint", "#5a4a45"], { bevel: 0 });
  });
  kit.face(plan.map(([u, v]): P3 => [u, 5.25, v]), felt);
  parapet(kit, plan, 5.25, 5.4, felt, plum, { closed: true, thick: 0.25 });
  // The passage to the hall and the brick housings on the roof.
  for (const [p, q] of [[[8, 6], [8, 8.2]], [[14.4, 8.2], [14.4, 6]]] as [P2, P2][]) kit.wall(between(p, q), rect(0, -0.8, 2.2, 6), brick);
  kit.face(plot(8, 6, 14.4, 8.2).map(([u, v]): P3 => [u, 6, v]), felt);
  kit.wall(facing(11.2, 8.2), rect(-3.2, 5, 3.2, 6), brick);
  box(kit, [10.9, 5.2, 10.7], [6.6, 1.1, 0.8], ["brick", "#8a6a5a"], { top: concrete });
  box(kit, [11.3, 5.2, 10.7], [2.2, 1.65, 1.2], ["brick", "#8a6a5a"], { top: concrete });
  for (const [u, v] of [[9.1, 14.2], [11.5, 13]]) box(kit, [u, 5.25, v], [1.2, 1, 2.6], ["paint", "#c4c6c4"]);
}

/** The walk from the side door to the tower, a thin roof on pale posts. */
function walk(kit: Kit) {
  const [u0, u1, v0, v1] = [-17.2, -12.3, -9, 7];
  const F = facing(0, v1);
  const plan = plot(u0, v0, u1, v1);
  kit.course(plan, 3.88, [[0, 0], [0, 0.28], [-0.1, 0.3]], plum, { closed: true });
  kit.face(plan.map(([u, v]): P3 => [u, 4.16, v]), felt);
  kit.face(plan.map(([u, v]): P3 => [u, 3.88, v]).reverse(), soffit);
  row(v0 + 1.4, v1 - 0.6, 2.85, (v) => {
    for (const u of [u0 + 0.5, u1 - 0.5]) {
      if (u < -15 && v > 1.6 && v < 6) continue;
      box(kit, [u, -0.4, v], [0.26, 4.3, 0.34], ["limestone", "#cfc3a6"]);
    }
  }, true);
  kit.slab(F, rect(u0 + 0.4, -0.6, u1 - 0.4, 0.03), -(v1 - v0), 0.2, concrete, { bevel: 0.01 });
  kit.face(plot(u0 + 0.4, v0, u1 - 0.4, v1 + 0.2).map(([u, v]): P3 => [u, 0.03, v]), concrete);
}

/** The bell tower: patterned brick, flaring louvres and a wide copper hat with a needle. */
function tower(kit: Kit) {
  const [u, v] = [-18.25, 3.95];
  const h = 1.32;
  const top = 18.75;
  const neck = 16.1;
  for (const turn of [0, 90, 180, 270]) {
    const W = facing(u, v, turn).move(0, 0, h);
    const strip = turn % 180 === 90;
    // Brick narrows into four horns between the louvres.
    const louvre: P2[] = [[-0.42, neck], [0.42, neck], [0.86, top], [-0.86, top]];
    kit.wall(W, [[-h, -1.2], [h, -1.2], [h, top - 0.75], [h - 0.18, top], [-h + 0.18, top], [-h, top - 0.75]], brick);
    kit.slab(W, louvre, 0, 0.05, plum, { bevel: 0 });
    kit.panel(W, [[-0.34, neck + 0.08], [0.34, neck + 0.08], [0.77, top], [-0.77, top]], ["dark", "#25282a"], 0.055);
    if (!kit.far)
      for (let y = neck + 0.2; y < top - 0.05; y += kit.fine ? 0.17 : 0.34) {
        const w = 0.34 + ((y - neck) * 0.43) / (top - neck);
        kit.slab(W, rect(-w, y, w, y + 0.07), 0.05, 0.12, ["metal", "#a7abaa"], { bevel: 0 });
      }
    if (strip) {
      kit.slab(W, rect(-0.36, 0.4, 0.36, neck), 0, 0.03, plum, { bevel: 0 });
      if (!kit.far)
        for (let y = 1.2; y < neck - 1.8; y += 3.1) {
          kit.slab(W, rect(-0.3, y, 0.3, y + 1.9), 0.02, 0.06, ["paint", "#8a7a74"], { bevel: 0.01 });
          kit.panel(W, rect(-0.22, y + 0.08, 0.22, y + 1.82), night, 0.065);
        }
      for (const s of [-1, 1]) kit.block(W, s * 0.62, 0.42, 0, neck, 0, 0.07, brick, 0.01);
    } else studs(kit, W, -h, h, 0.3, (a) => (Math.abs(a) < 0.75 ? neck - 0.1 : 18), (a, y) => turn !== 0 || y > 3.6 || y < 1.5);
  }
  const F = facing(u, v).move(0, 0, h);
  if (!kit.far) {
    kit.slab(F, rect(-0.75, 1.75, 0.45, 2.4), 0, 0.08, cream);
    for (const y of [2.22, 2.08, 1.94]) kit.slab(F, rect(-0.62, y, 0.3, y + 0.05), 0.07, 0.09, ["paint", "#6c7180"], { bevel: 0 });
    kit.slab(F, rect(-0.45, 2.55, 0.2, 3.35), 0, 0.06, ["paint", "#d59a35"]);
  }
  kit.slab(F, rect(-h - 0.04, -1.2, h + 0.04, 0.35), 0, 0.04, ["paint", "#6d4640"]);
  const ring = (r: number) => chamfered(u, v, 2 * r, 2 * r, r * 0.62);
  tiers(kit, [{ y: 18.3, plan: ring(1.06) }, { y: 18.9, plan: ring(1.35) }, { y: 19.08, plan: ring(2.16) }], soffit, { lid: false });
  kit.face(ring(2.16).map(([a, b]): P3 => [a, 19.08, b]).reverse(), soffit);
  tiers(kit, [{ y: 19.08, plan: ring(2.18) }, { y: 19.26, plan: ring(2.2) }, { y: 19.86, plan: ring(0.62) }, { y: 19.95, plan: ring(0.5) }], copper);
  const mast = (r: number) => plot(u - r, v - r, u + r, v + r);
  tiers(kit, [{ y: 19.85, plan: mast(0.46) }, { y: 24.6, plan: mast(0.17) }], copper, { lid: false });
  tiers(kit, [{ y: 24.6, plan: mast(0.2) }, { y: 24.75, plan: mast(0.2) }, { y: 24.76, plan: mast(0.15) }, { y: 26.3, plan: mast(0.06) }], copper);
  cross(kit, facing(u, v, 0, 26.25), 1.25, iron, { t: 0.05, span: 0.75, at: 0.68 });
}

/** Asphalt with its painted stalls, the path through the court and the iron fence along the street. */
function yard(kit: Kit) {
  const cell: P2 = kit.far ? [5, 5] : [2, 2];
  for (const lot of [[-27.8, 8.6, 1.5, 38], [-16.9, 7.2, 4.5, 8.6], [1.5, 24.4, 16, 38], [-31, 9, -27.8, 14.5]] as [number, number, number, number][])
    pave(kit, lot, asphalt, cell, { lift: 0.07, gap: 0 });
  pave(kit, [2.2, -8.4, 5.2, 7.2], ["brick", "#94796a"], [1.5, 1.95], { lift: 0.06 });
  if (kit.far) return;
  const strip = (a: P2, b: P2, w: number) => {
    const n = 3,
      l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [x, y] = [(-(b[1] - a[1]) / l) * (w / 2), ((b[0] - a[0]) / l) * (w / 2)];
    for (let i = 0; i < n; i++) {
      const at = (t: number, s: number): P3 => {
        const [p, q] = [a[0] + (b[0] - a[0]) * t + x * s, a[1] + (b[1] - a[1]) * t + y * s];
        return [p, kit.ground(p, q) + 0.09, q];
      };
      kit.face([at(i / n, 1), at((i + 1) / n, 1), at((i + 1) / n, -1), at(i / n, -1)], yellow);
    }
  };
  for (let i = 0; i <= 4; i++) strip([-11.6 + i * 2.8, 8.8], [-11.6 + i * 2.8, 13.6], 0.1);
  for (let i = 0; i <= 5; i++) strip([-17 + i * 2.8, 27], [-17 + i * 2.8, 31.8], 0.1);
  strip([-17, 27], [-3, 27], 0.1);
  const fence = (v0: number, v1: number) => {
    const at = (v: number, y: number): P3 => [-28.8, kit.ground(-28.8, v) + y, v];
    const n = Math.max(1, Math.round((v1 - v0) / 2.4));
    for (let i = 0; i < n; i++) {
      const [p, q] = [v0 + ((v1 - v0) * i) / n, v0 + ((v1 - v0) * (i + 1)) / n];
      kit.fence([-28.8, p], [-28.8, q], 1.1, "iron", () => {
        for (const y of [0.15, 0.95]) kit.tube([at(p, y), at(q, y)], 0.018, iron, 4);
        for (const v of [p, q]) kit.tube([at(v, 0), at(v, 1.2)], 0.035, iron, 5);
        if (kit.fine) row(p, q, 0.16, (v) => kit.tube([at(v, 0.1), at(v, 1.1)], 0.009, iron, 3));
      });
    }
  };
  fence(-36, heart - 2.4);
  fence(heart + 2.4, 8.8);
  fence(14.7, 38);
}

export const hongrois: Site = {
  name: "Église Notre-Dame-des-Hongrois",
  roofs: [267],
  origin: [-1023.588, 705.951],
  degrees: 22.541,
  radius: 48,
  build(kit) {
    facade(kit);
    nave(kit);
    aisles(kit);
    hall(kit);
    rectory(kit);
    walk(kit);
    tower(kit);
    yard(kit);
  },
};
