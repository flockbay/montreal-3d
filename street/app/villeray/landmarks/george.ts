import type { Site } from "./index.ts";
import { arch, around, between, circle, facing, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "./kit.ts";
import {
  box,
  cross,
  door,
  flatRoof,
  handrail,
  louvres,
  parapet,
  plot,
  quoins,
  row,
  saddle,
  shell,
  steps,
  tiers,
  chamfered,
} from "./parts.ts";

const face: Finish = ["yellowbrick", "#9a8673"];
const buff: Finish = ["yellowbrick", "#99876c"];
const pale: Finish = ["limestone", "#b3aea4"];
const cement: Finish = ["limestone", "#98948b"];
const white: Finish = ["paint", "#c3c0b8"];
const sheet: Finish = ["copper", "#789a91"];
const trim: Finish = ["patina", "#6a8a82"];
const shingle: Finish = ["shingle", "#4f423c"];
const brown: Finish = ["metal", "#4b3d38"];
const cap: Finish = ["metal", "#5f6064"];
const wood: Finish = ["boards", "#46221b"];
const plum: Finish = ["paint", "#4a3230"];
const pane: Finish = ["leaded", "#4a5254"];
const iron: Finish = ["metal", "#1b1c1d"];
const brass: Finish = ["gilt", "#7d6a42"];
const felt: Finish = ["gravel", "#6b6964"];
const slats: Finish = ["limestone", "#77726c"];

const wallV = 15;
const floor = 1.95;
const base = 3.8;
const eighth = Math.tan(Math.PI / 8);

/** An arched window; `ring` adds a surround of pale stone. */
const light = (kit: Kit, a: number, y: number, w: number, h: number, more: Partial<Opening> = {}): Opening => ({
  loop: arch(a, y, w, h, "round", kit.sides(14)),
  depth: 0.22,
  frame: plum,
  glass: pane,
  frameWidth: 0.07,
  columns: 3,
  rows: 4,
  bar: 0.035,
  sill: { finish: white, out: 0.1, h: 0.16 },
  ...more,
});
const ring = (kit: Kit, wall: Frame, o: Opening, w = 0.17) => kit.band(wall, o.loop, 0, w, 0, 0.06, white, { bevel: 0.015 });

/** Brick strips under a sill that end on a second sill. */
function apron(kit: Kit, wall: Frame, a: number, y0: number, y1: number, w: number, f: Finish) {
  if (kit.far) return;
  for (const s of [-1, 0, 1]) kit.slab(wall, rect(a + s * w * 0.36 - 0.07, y0, a + s * w * 0.36 + 0.07, y1), 0, 0.05, f, { bevel: 0 });
  kit.slab(wall, rect(a - w * 0.62, y0 - 0.2, a + w * 0.62, y0), 0, 0.13, white);
}

/** The cement foot of the walls, with its grooves and a sloped top. */
function plinth(kit: Kit, wall: Frame, a0: number, a1: number, y: number, d = 0.1, foot = -1.2) {
  kit.slab(wall, rect(a0, foot, a1, y - 0.12), 0, d, cement);
  kit.face([wall.at(a0, y - 0.12, d), wall.at(a1, y - 0.12, d), wall.at(a1, y, 0), wall.at(a0, y, 0)], cement);
  if (kit.fine) for (const h of [2.55, 3.1]) if (h < y) kit.slab(wall, rect(a0, h, a1, h + 0.05), d, d + 0.03, cement, { bevel: 0.01 });
}

function roundCross(kit: Kit, frame: Frame, h: number, f: Finish) {
  cross(kit, frame, h, f, { t: h * 0.05, span: h * 0.74, at: 0.58, flare: 0.9, ring: h * 0.27 });
}

function tower(kit: Kit, side: number) {
  const u = side * 5.2,
    v = 13.42,
    half = 1.95,
    top = 14.2;
  const F = facing(u, v + half);
  for (const { wall, turn } of around(u, v, half * 2, half * 2)) {
    const front = turn === 0;
    const o = light(kit, side * 0.1, 8.12, 1.05, 2.95, { rows: 5 });
    const way = arch(side * 0.15, floor, 1.2, 3.2, "round", kit.sides(18));
    const outline: P2[] = [[-half, front ? -1.2 : 5], [half, front ? -1.2 : 5], [half, 12.9], [half - 0.85, top], [0.85 - half, top], [-half, 12.9]];
    kit.wall(wall, outline, front ? face : buff, front ? [o, { loop: way, depth: 0.4, open: true, reveal: pale }] : []);
    for (const s of [-1, 1]) quoins(kit, wall, s * half, -s, 11.7, 12.9, pale, { long: 0.42, short: 0.26, h: 0.3, d: 0.03 });
    if (!front && !kit.far) kit.slab(wall, rect(-0.22, 12.6, 0.22, 13), 0, 0.05, slats);
    if (!front) continue;
    apron(kit, F, side * 0.1, 6.1, 7.96, 1.2, face);
    // The door stands in two rounded stone orders.
    kit.band(F, way, 0, 0.18, -0.25, 0.08, pale);
    kit.band(F, way, 0.18, 0.4, 0, 0.16, pale);
    door(kit, F, side * 0.15, floor, 1.2, 2.55, -0.36, { leaves: 1, wood, lights: 0, panels: 5 });
    kit.glazing(F, arch(side * 0.15, floor + 2.55, 1.2, 0.65, "round", kit.sides(14)), -0.36, { glass: pane, frame: wood, columns: 3 });
  }
  // Two brick piers under sloped caps on the front, one behind on the outer side.
  const outer = facing(u + side * half, v, side * 90);
  for (const [wall, a] of [[F, -1.48], [F, 1.48], [outer, side * 1.48], [outer, -side * 1.48]] as [Frame, number][]) {
    const low = wall === outer ? 8.6 : 0;
    const w = 0.98,
      d = 0.42;
    kit.slab(wall, rect(a - w / 2, low, a + w / 2, 11.35), 0, d, face, { bevel: 0.015 });
    const [l, r] = [a - w / 2 - 0.06, a + w / 2 + 0.06];
    kit.slab(wall, rect(l, 11.35, r, 11.47), 0, d + 0.07, cap);
    kit.face([wall.at(l, 11.47, d + 0.07), wall.at(r, 11.47, d + 0.07), wall.at(r, 11.8, 0), wall.at(l, 11.8, 0)], cap);
    for (const [x, back] of [[r, false], [l, true]] as const) {
      const p = [wall.at(x, 11.47, d + 0.07), wall.at(x, 11.47, 0), wall.at(x, 11.8, 0)];
      kit.face(back ? p.reverse() : p, cap);
    }
    if (wall === F) {
      kit.slab(F, rect(a - w / 2 - 0.12, -1.2, a + w / 2 + 0.12, base - 0.35), 0, d + 0.16, cement, { bevel: 0.03 });
      const q = (x: number, y: number, z: number) => F.at(a + x, y, z);
      const [m, n] = [w / 2 + 0.12, w / 2];
      kit.face([q(-m, base - 0.35, d + 0.16), q(m, base - 0.35, d + 0.16), q(n, base, d), q(-n, base, d)], cement);
      for (const s of [-1, 1]) {
        const p = [q(s * m, base - 0.35, d + 0.16), q(s * m, base - 0.35, 0), q(s * n, base, 0), q(s * n, base, d)];
        kit.face(s > 0 ? p : p.reverse(), cement);
      }
    }
  }
  // Stone broaches and stepped copper turn the square into eight sides.
  const walls = around(u, v, half * 2, half * 2);
  walls.forEach(({ wall }, i) => {
    const next = walls[(i + 1) % 4].wall;
    kit.face([wall.at(half, 12.9), next.at(0.85 - half, top), wall.at(half - 0.85, top)], pale);
  });
  const eight = (r: number) => chamfered(u, v, r * 2, r * 2, r * (1 - eighth));
  const skirt: [number, number][] = [[2.06, 14.1], [2.06, 14.22], [1.96, 14.3], [1.96, 14.5], [1.87, 14.56], [1.87, 14.95], [1.93, 15], [1.93, 15.1], [1.78, 15.16]];
  tiers(kit, skirt.map(([r, y]) => ({ y, plan: eight(r) })), trim);
  if (!kit.far)
    for (let i = 1; i < 8; i += 2) {
      // Copper shields hang over the corners.
      const f = facing(u, v, i * 45).move(0, 0, 1.98);
      kit.face([f.at(-0.95, 14.25, 0), f.at(-0.5, 13.55, 0.45), f.at(0.5, 13.55, 0.45), f.at(0.95, 14.25, 0)], trim);
    }
  const r = 1.72,
    foot = 15.16,
    head = 17.85;
  for (let i = 0; i < 8; i++) {
    const wall = facing(u, v, i * 45).move(0, 0, r),
      h = r * eighth,
      loop = arch(0, foot + 0.36, 0.86, 1.95, "round", kit.sides(14));
    kit.panel(wall, rect(-h, foot, h, head), pale, 0, [loop]);
    kit.rim(wall, loop, -0.2, 0, pale, { inward: true });
    louvres(kit, wall, 0, foot + 0.36, 0.86, 1.5, "flat", -0.2, slats, 0.2);
    kit.panel(wall, arch(0, foot + 1.86, 0.86, 0.45, "round", kit.sides(14)), slats, -0.12);
    if (kit.fine) kit.slab(wall, rect(-h, foot + 0.24, h, foot + 0.36), 0, 0.05, pale);
  }
  tiers(kit, ([[1.78, head - 0.02], [1.86, head + 0.05], [1.86, head + 0.18], [1.68, head + 0.24]] as P2[]).map(([q, y]) => ({ y, plan: eight(q) })), trim);
  // The dome is laid in overlapping rings like a beehive.
  const rings = kit.far ? 3 : 6;
  for (let i = 0; i < rings; i++) {
    const at = (k: number): P2 => {
      const t = (k / rings) * (Math.PI / 2) * 0.97;
      return [1.66 * Math.cos(t) ** 0.86, 18.05 + 2.25 * Math.sin(t)];
    };
    const [r0, y0] = at(i),
      [r1, y1] = at(i + 1),
      lip = 0.075;
    tiers(kit, [{ y: y0 - 0.03, plan: eight(r0 + lip) }, { y: y0 + 0.07, plan: eight(r0 + lip) }, { y: y1, plan: eight(Math.max(0.05, r1)) }], sheet);
  }
  kit.lathe([u, 20.2, v], [[0.2, 0], [0.16, 0.12], [0.06, 0.2]], 8, trim);
  roundCross(kit, facing(u, v, 0, 20.3), 1.25, iron);
}

function centre(kit: Kit) {
  const F = facing(0, wallV),
    half = 3.4;
  const great = arch(0, floor, 2.45, 4.25, "round", kit.sides(30));
  const trio = [
    light(kit, 0, 7.8, 0.98, 2.4, { rows: 4 }),
    light(kit, -1.02, 7.8, 0.5, 1.5, { columns: 1, rows: 3 }),
    light(kit, 1.02, 7.8, 0.5, 1.5, { columns: 1, rows: 3 }),
  ].map((o) => ({ ...o, sill: undefined }));
  const panel = arch(0, base - 0.1, 5.05, 7.65, "round", kit.sides(44));
  // The recess of the bay reaches down to the floor at the great door.
  const recess: P2[] = [...panel, [1.225, base - 0.1], [1.225, floor], [-1.225, floor], [-1.225, base - 0.1]];
  kit.wall(F, [[-half, -1.2], [half, -1.2], [half, 13.05], [2.95, 13.05], [0, 14.2], [-2.95, 13.05], [-half, 13.05]], face, [{ loop: recess, depth: 0.16, open: true }]);
  const inner = F.move(0, 0, -0.16);
  kit.panel(inner, panel, face, 0, [...trio.map((o) => [...o.loop].reverse())]);
  for (const o of trio) {
    kit.opening(inner, o, white);
    ring(kit, inner, o, 0.16);
  }
  kit.slab(inner, rect(-1.55, 7.55, 1.55, 7.8), 0, 0.2, white);
  // A stone arch frames the bay, over a fan of upright bricks.
  kit.band(F, panel, 0, 0.42, 0, 0.12, pale);
  if (!kit.far) kit.band(inner, arch(0, 8.4, 3.85, 2.45, "round", kit.sides(40)).slice(1, -1), 0, 0.6, 0, 0.025, ["yellowbrick", "#8d7462"], { bevel: 0 });
  const D = F.move(0, 0, -0.1);
  kit.panel(D, great, ["dark", "#1d1614"], 0);
  kit.band(D, great, 0, 0.26, -0.05, 0.24, pale);
  kit.band(D, great, 0.28, 0.72, -0.05, 0.36, pale);
  door(kit, D, 0, floor, 2.45, 3.05, 0.02, { leaves: 2, wood, lights: 0, panels: 6 });
  kit.glazing(D, arch(0, floor + 3.05, 2.45, 1.2, "round", kit.sides(28)), 0.02, { glass: pane, frame: wood, columns: 1 });
  kit.slab(D, [[-0.3, 6.1], [0.3, 6.1], [0.45, 7.15], [-0.45, 7.15]], 0, 0.5, pale);
  if (!kit.far) {
    cross(kit, D.move(0, 6.3, 0.52), 0.65, pale, { t: 0.05 });
    kit.slab(F, rect(-2.62, 12.28, 2.62, 12.98), 0, 0.09, pale);
    row(-2.55, 2.55, 0.52, (a) => {
      kit.band(F, circle(a, 12.63, 0.17, kit.sides(12)), 0, 0.055, 0.09, 0.13, cement, { closed: true, bevel: 0.01 });
      if (kit.fine) kit.slab(F, [[a, 12.42], [a + 0.21, 12.63], [a, 12.84], [a - 0.21, 12.63]], 0.09, 0.115, pale, { bevel: 0.01 });
    });
    for (const s of [-1, 1]) lamp(kit, D.at(s * 1.78, 4.95, 0.55), 0.8, D.at(s * 1.78, 5.2, 0.3));
    kit.slab(F, rect(-2.62 - 0.05, 4.1, -2.3, 4.32), 0.12, 0.15, plum);
  }
  for (const s of [-1, 1]) plinth(kit, F, s > 0 ? 1.95 : -half, s > 0 ? half : -1.95, base, 0.14);
  const line: P2[] = [[-half, 13.05], [-2.95, 13.05], [0, 14.2], [2.95, 13.05], [half, 13.05]];
  kit.band(F, line, -0.32, 0, -0.35, 0.1, pale);
  kit.band(F, line, 0, 0.08, -0.45, 0.16, cap);
  kit.slab(F, [[-0.42, 13.75], [0, 13.5], [0.42, 13.75], [0.42, 14.45], [0.24, 14.65], [-0.24, 14.65], [-0.42, 14.45]], -0.35, 0.16, pale, { back: true });
  cross(kit, F.move(0, 14.6, -0.08), 1.05, pale, { t: 0.13, span: 0.76, at: 0.62 });
}

function lamp(kit: Kit, [u, y, v]: P3, h: number, bracket?: P3) {
  if (kit.far) return;
  const r = h * 0.17;
  kit.lathe([u, y, v], [[0.02, -h * 0.18], [r * 0.5, 0], [r, h * 0.08]], 6, iron, { flat: true });
  kit.lathe([u, y, v], [[r, h * 0.08], [r * 1.35, h * 0.55]], 6, ["paint", "#9f9a86"], { flat: true });
  kit.lathe([u, y, v], [[r * 1.65, h * 0.55], [r * 1.1, h * 0.7], [r * 0.35, h * 0.82], [r * 0.25, h]], 6, iron, { flat: true });
  if (bracket) kit.tube([bracket, [(u + bracket[0]) / 2, y - h * 0.3, (v + bracket[2]) / 2], [u, y - h * 0.1, v]], 0.025, iron, 5);
}

/** The lower bays beside the towers, whose front walls slope up to them. */
function bay(kit: Kit, side: number) {
  const u0 = side * 7.05,
    u1 = side * 10.5,
    v0 = 10.1,
    v1 = 14.45,
    top = 9.25;
  const middle = (u0 + u1) / 2,
    half = 1.725;
  const F = facing(middle, v1);
  const o = light(kit, side * 0.1, 5.75, 1, 2.15);
  const small = arch(side * 0.2, -0.1, 1.25, 2.3, "round", kit.sides(16));
  const peak: P2[] = side > 0 ? [[half, top], [-half, 10.95]] : [[half, 10.95], [-half, top]];
  kit.wall(F, [[-half, -1.2], [half, -1.2], ...peak], face, [o, { loop: small, depth: 0.3, open: true, reveal: pale }]);
  apron(kit, F, side * 0.1, 4.6, 5.6, 1.1, face);
  kit.slab(F, rect(-half, top - 0.55, half, top - 0.05), 0, 0.06, pale);
  kit.band(F, [[-half, side > 0 ? 10.95 : top], [half, side > 0 ? top : 10.95]], -0.2, 0.06, -0.4, 0.1, pale);
  const cut = side * 0.2;
  for (const [l, r] of [[-half, cut - 0.95], [cut + 0.95, half]]) plinth(kit, F, l, r, base);
  kit.slab(F, [[cut - 0.95, 1.9], [cut + 0.95, 1.9], [cut + 0.95, base], [cut - 0.95, base]], 0, 0.1, cement, { holes: [] });
  kit.band(F, small, 0, 0.3, 0, 0.2, pale);
  door(kit, F, cut, -0.1, 1.25, 1.75, -0.28, { leaves: 1, wood, lights: 0, panels: 3 });
  kit.glazing(F, arch(cut, 1.65, 1.25, 0.55, "round", kit.sides(12)), -0.28, { glass: pane, frame: wood });
  if (!kit.far) for (const s of [-1, 1]) lamp(kit, F.at(cut + s * 1.05, 1.55, 0.35), 0.55, F.at(cut + s * 1.05, 1.7, 0.1));
  const outer = side > 0 ? between([u1, v1], [u1, v0]) : between([u1, v0], [u1, v1]);
  const l = v1 - v0;
  const tall = light(kit, l / 2, 5.6, 1.15, 3, { rows: 5 });
  kit.wall(outer, rect(0, -1.2, l, top), buff, [tall]);
  apron(kit, outer, l / 2, 4.4, 5.45, 1.3, buff);
  plinth(kit, outer, 0, l, base - 0.4);
  kit.wall(facing(middle, v0, 180), rect(-half, -1.2, half, top), buff);
  const roof = plot(Math.min(u0, u1), v0, Math.max(u0, u1), v1);
  kit.face(roof.map(([a, b]): P3 => [a, top - 0.02, b]), trim);
  parapet(kit, side > 0 ? [[u1, v1], [u1, v0], [u0, v0]] : [[u0, v0], [u1, v0], [u1, v1]], top - 0.02, top + 0.06, buff, brown, { thick: 0.2, out: 0.16, h: 0.16 });
}

function nave(kit: Kit) {
  const half = 6.7,
    eave = 9.6,
    ridge = 13.65;
  saddle(kit, facing(0, 0), half, eave, ridge, -6.1, 14.7, shingle, { over: 0.35, edge: brown, thick: 0.28 });
  saddle(kit, facing(0, 0), 6.3, 8.05, 11.8, -9, -5.8, shingle, { over: 0.3, edge: brown, thick: 0.28 });
  for (const s of [-1, 1]) {
    const at = (v0: number, v1: number, u: number) => (s > 0 ? between([s * u, v1], [s * u, v0]) : between([s * u, v0], [s * u, v1]));
    const main = at(-5.9, 11, half),
      l = 16.9;
    const along = (v: number) => (s > 0 ? 11 - v : v + 5.9);
    const narrow = { columns: 1, rows: 4 };
    const singles = [-1.2, 6.4].map((v) => light(kit, along(v), 7.5, 0.55, 1.45, narrow));
    const trio = [-0.72, 0, 0.72].map((a) => light(kit, along(2.6) + a, 7.55, 0.5, 1.4, { ...narrow, sill: undefined }));
    kit.wall(main, rect(0, -1.2, l, eave), buff, [...singles, ...trio]);
    for (const o of [...singles, ...trio]) ring(kit, main, o, 0.13);
    kit.slab(main, rect(along(2.6) - 1.15, 7.38, along(2.6) + 1.15, 7.55), 0, 0.12, white);
    plinth(kit, main, 0, l, 2.2);
    // The low aisle and its projecting bay under brown metal roofs.
    const out = s > 0 ? 8.8 : 8,
      v0 = -2.4,
      v1 = 7.5;
    const lean = (u0: number, u1: number, a: number, b: number, low: number, high: number) => {
      const wall = at(a, b, u1),
        w = b - a,
        o = 0.4;
      const p = (x: number, y: number, d: number) => wall.at(x, y, d);
      const deep = -(u1 - u0);
      kit.face([p(-o, low, o), p(w + o, low, o), p(w, high, deep), p(0, high, deep)], brown);
      kit.face([p(w + o, low, o), p(w + o, low, deep), p(w, high, deep)], brown);
      kit.face([p(-o, low, deep), p(-o, low, o), p(0, high, deep)], brown);
      kit.slab(wall, rect(-o, low - 0.22, w + o, low), deep, o, brown, { bevel: 0.02 });
      if (kit.fine) row(0, w, 0.55, (x) => kit.tube([p(x, low + 0.02, o), p(x, high + 0.02, deep)], 0.02, brown, 4));
      for (const [x, turn] of [[0, -90], [w, 90]] as const) {
        const end = wall.move(x, 0, 0).turn(turn);
        const run = u1 - u0;
        kit.wall(end, turn < 0 ? rect(-run, -1.2, 0, low) : rect(0, -1.2, run, low), buff);
        plinth(kit, end, turn < 0 ? -run : 0, turn < 0 ? 0 : run, 2.2);
      }
      plinth(kit, wall, 0, w, 2.2);
      return wall;
    };
    const aisle = lean(half, out, v0, v1, 6.65, 7.35);
    const w = v1 - v0;
    const pair = [1.35, w - 1.35].map((a) => light(kit, a, 3.7, 0.95, 2.45, { rows: 5 }));
    kit.wall(aisle, rect(0, -1.2, w, 6.65), buff, pair);
    for (const o of pair) ring(kit, aisle, o);
    const far = s > 0 ? 10.2 : 9.6;
    const porch = lean(out, far, 0, 5.3, 5.65, 6.15);
    const set = [-1, 0, 1].map((k) => light(kit, 2.65 + k * 1.05, 3.6, k ? 0.5 : 0.75, k ? 1.35 : 1.95, { columns: k ? 1 : 2, sill: undefined }));
    kit.wall(porch, rect(0, -1.2, 5.3, 5.65), buff, set);
    for (const o of set) ring(kit, porch, o, 0.14);
    kit.slab(porch, rect(1.05, 3.4, 4.25, 3.6), 0, 0.14, white);
    const rear = at(-8.8, -5.9, 6.3);
    kit.wall(rear, rect(0, -1.2, 2.9, 8.05), buff);
    // Small hooded vents sit on the slopes.
    if (kit.fine)
      for (const v of [-3.5, 0, 7, 10.5]) {
        const slope = (ridge - eave) / half;
        box(kit, [s * 4.2, ridge - slope * 4.2 - 0.05, v], [0.45, 0.28, 0.45], brown);
      }
  }
  for (const [v, h, e, r] of [[-5.95, half, eave, ridge], [-8.8, 6.3, 8.05, 11.8]]) {
    const back = facing(0, v, 180);
    kit.wall(back, [[-h, 0], [h, 0], [h, e], [0, r], [-h, e]], buff);
    kit.band(back, [[-h - 0.3, e - 0.2], [0, r], [h + 0.3, e - 0.2]], -0.3, 0.05, 0, 0.2, brown);
    if (!kit.far) kit.slab(back, circle(0, r - 1.15, 0.3, 8), 0, 0.06, brown);
  }
}

/** The copper-roofed drum with its band of small windows. */
function drum(kit: Kit) {
  const v = 3,
    r = 2.95,
    k = 1 / Math.cos(Math.PI / 8);
  kit.lathe([0, 0, v], [[r * 1.03 * k, 11], [r * 1.03 * k, 13.75], [r * k, 13.8], [r * k, 14.65], [(r + 0.12) * k, 14.7], [(r + 0.12) * k, 14.85]], 8, brown, { flat: true, phase: 22.5, soft: false });
  if (!kit.far)
    for (let i = 0; i < 8; i++) {
      const wall = facing(0, v, i * 45).move(0, 0, r);
      for (const a of [-0.55, 0.55]) kit.glazing(wall, rect(a - 0.3, 13.85, a + 0.3, 14.55), 0.01, { glass: ["glass", "#7d8f90"], frame: trim, frameWidth: 0.05 });
    }
  kit.lathe([0, 14.85, v], [[(r + 0.14) * k, 0], [0.1, 1.4]], 8, sheet, { flat: true, phase: 22.5 });
  roundCross(kit, facing(0, v, 0, 16.15), 1.15, iron);
}

/** The low rooms behind the sanctuary and the small apse above them. */
function rear(kit: Kit) {
  const v0 = -11.4,
    v1 = -8.8,
    half = 6.32;
  const sash = (a: number, y: number, w: number, h: number, columns = 1): Opening => ({ loop: arch(a, y, w, h, "flat"), depth: 0.18, frame: plum, columns, rows: columns, sill: { finish: white } });
  const back = facing(0, v0, 180);
  kit.wall(back, rect(-half, 2, half, 5.25), buff, [-5, -3.2, 3.2, 5].map((a) => sash(a, 3.4, 0.7, 1.35)));
  kit.wall(back, rect(-half, -1.2, half, 2), cement);
  if (!kit.far) for (const a of [-4, 4]) row(0, 0.9, 0.13, (y) => kit.block(back, a, 1.6, 0.7 + y, 0.78 + y, 0, 0.05, slats, 0));
  kit.panel(back, arch(0, 3.4, 0.8, 1.65, "round", 10), plum, 0.02);
  for (const s of [-1, 1]) {
    const side = facing(s * half, (v0 + v1) / 2, s * 90);
    const d = (v1 - v0) / 2;
    kit.wall(side, [[-d, -1.2], [d, -1.2], [d, s > 0 ? 5.25 : 6.4], [-d, s > 0 ? 6.4 : 5.25]], buff);
  }
  kit.face([back.at(-half - 0.2, 5.2, 0.3), back.at(half + 0.2, 5.2, 0.3), back.at(half + 0.2, 6.45, v0 - v1), back.at(-half - 0.2, 6.45, v0 - v1)], shingle);
  kit.slab(back, rect(-half - 0.2, 5, half + 0.2, 5.2), 0, 0.3, brown);
  const plan: P2[] = [[2.75, -8.7], [1.6, -10.9], [-1.6, -10.9], [-2.75, -8.7]];
  const lip: P2[] = [[3.05, -8.7], [1.8, -11.2], [-1.8, -11.2], [-3.05, -8.7]];
  const tip: P2[] = [[0.1, -8.75], [0.1, -8.8], [-0.1, -8.8], [-0.1, -8.75]];
  tiers(kit, [{ y: 5, plan }, { y: 7.1, plan }], buff, { lid: false });
  tiers(kit, [{ y: 7.1, plan: lip }, { y: 7.4, plan: lip }, { y: 8.6, plan: tip }], brown, { lid: false });
  shell(kit, plot(6.0, -7.3, 6.9, -6.4), 7, 13.9, buff);
  parapet(kit, plot(6.0, -7.3, 6.9, -6.4), 13.7, 13.9, buff, cement, { closed: true, thick: 0.12, out: 0.05 });
}

/** The parish hall of plain brick boxes beside the church. */
function hall(kit: Kit) {
  const sash = (a: number, y: number): Opening => ({ loop: arch(a, y, 1.35, 1.5, "flat"), depth: 0.18, frame: ["paint", "#8a8078"], columns: 2, rows: 2, sill: { finish: white } });
  const windows = (_: number, l: number): Opening[] => {
    const n = Math.floor(l / 3.2);
    return Array.from({ length: n }, (_, k) => ((k + 0.5) * l) / n).flatMap((a) => [sash(a, 1.9), sash(a, 5)]);
  };
  const boxes: [P2[], number, number[]][] = [
    [plot(13.4, -7.5, 24.1, 5.3), 7.6, []],
    [plot(6.6, -10.5, 13.4, -2.4), 7.5, [1]],
    [plot(13.2, -12.7, 16.2, -7.5), 7.9, [0]],
  ];
  for (const [plan, y, skip] of boxes) {
    shell(kit, plan, -1.2, y, buff, windows, skip);
    flatRoof(kit, plan, y + 0.05, plan === boxes[1][0] ? ["gravel", "#c4c3be"] : felt, brown, { parapet: 0.3, thick: 0.25, out: 0.05, h: 0.12 });
    plan.forEach((p, i) => {
      if (!skip.includes(i)) plinth(kit, between(p, plan[(i + 1) % 4]), 0, Math.hypot(plan[(i + 1) % 4][0] - p[0], plan[(i + 1) % 4][1] - p[1]), 1.2, 0.04);
    });
  }
  const low = plot(17.6, -10.8, 24.1, -7.5);
  shell(kit, low, -1.2, 2.6, buff, undefined, [0]);
  flatRoof(kit, low, 2.65, felt, brown, { parapet: 0.2, thick: 0.2, out: 0.05, h: 0.1 });
  if (kit.far) return;
  for (const [u, v, w, h, d] of [[9.5, -5, 2.2, 1.1, 1.6], [10.6, -7.8, 1.6, 1, 1.4], [19.4, -2, 1.7, 1, 1.2], [14.8, 1.5, 1.2, 0.8, 2.8]]) box(kit, [u, 7.2, v], [w, h, d], ["paint", "#b5b5b0"]);
  // A striped awning over the door of the hall.
  const F = facing(14.7, -12.7, 180);
  door(kit, F, 0, 0.35, 1.1, 2.1, 0.02, { leaves: 1, wood: plum, lights: 0.4, panels: 1 });
  kit.face([F.at(-0.95, 2.75, 1.7), F.at(0.95, 2.75, 1.7), F.at(0.95, 3.3, 0), F.at(-0.95, 3.3, 0)], ["paint", "#a59c8a"]);
  for (const s of [-1, 1]) kit.tube([F.at(s * 0.9, 0, 1.65), F.at(s * 0.9, 2.75, 1.65)], 0.03, white, 6);
}

function stairs(kit: Kit) {
  const F = facing(0, wallV),
    ground = kit.ground(0, 21) + 0.04,
    count = 13,
    landing = 2.35,
    tread = 0.29,
    rise = (floor - ground) / count,
    half = 6.65,
    grey: Finish = ["limestone", "#83827f"];
  kit.slab(F, rect(-half, -1.2, half, floor), 0, landing, cement);
  kit.face([F.at(-half - 0.4, floor, landing), F.at(half + 0.4, floor, landing), F.at(half + 0.4, floor, -0.2), F.at(-half - 0.4, floor, -0.2)], grey);
  steps(kit, F.move(0, 0, landing), -half, half, floor, count, rise, tread, grey);
  const run = count * tread;
  for (const s of [-1, 1]) {
    // Cheek walls step down in two blocks and carry the lamps.
    kit.block(F, s * (half + 0.35), 0.75, -1.2, floor + 0.12, 0, landing + 0.7, cement, 0.03);
    kit.block(F, s * (half + 0.35), 0.95, floor + 0.12, floor + 0.3, landing - 0.4, landing + 0.8, pale, 0.03);
    kit.block(F, s * (half + 0.35), 0.75, -1.2, floor - 0.75, landing + 0.7, landing + run - 0.2, cement, 0.03);
    kit.block(F, s * (half + 0.35), 0.9, floor - 0.75, floor - 0.62, landing + 0.7, landing + run - 0.1, pale, 0.03);
    if (kit.far) continue;
    const p = F.at(s * (half + 0.35), floor + 0.3, landing + 0.2);
    kit.lathe(p, [[0.22, 0], [0.22, 0.12], [0.12, 0.3], [0.08, 0.6], [0.06, 1.7], [0.1, 1.8], [0.05, 1.9], [0.04, 2.5]], kit.sides(12), iron);
    lamp(kit, [p[0], p[1] + 2.45, p[2]], 0.75);
    for (const t of [-1, 1]) {
      kit.tube([[p[0], p[1] + 1.8, p[2]], [p[0] + t * 0.3, p[1] + 1.75, p[2]], [p[0] + t * 0.46, p[1] + 1.95, p[2]]], 0.028, iron, 6);
      lamp(kit, [p[0] + t * 0.46, p[1] + 2, p[2]], 0.65);
    }
    const guard = [F.at(s * half, floor, 0.75), F.at(s * half, floor, landing - 0.3)];
    handrail(kit, guard, 0.95, iron, { every: 1, bars: 0.16 });
  }
  for (const a of [-4.1, -1.65, 1.65, 4.1]) {
    const foot = [F.at(a, floor, landing - 0.1), F.at(a, ground, landing + run)];
    handrail(kit, foot, 0.88, iron, { every: 1.5, bars: 0.17, r: 0.022 });
    if (!kit.far) kit.tube(foot.map(([x, y, z]): P3 => [x, y + 0.91, z]), 0.03, brass, 6);
  }
  // Clay pots of geraniums stand at the foot of the steps.
  for (const s of [-1, 1]) {
    const [u, v] = [s * 7.4, wallV + landing + run + 0.6];
    const y = kit.ground(u, v);
    kit.lathe([u, y, v], [[0.32, 0], [0.42, 0.62], [0.5, 0.64], [0.5, 0.8], [0.42, 0.8]], kit.sides(16), ["paint", "#8d5a3e"]);
    kit.lathe([u, y + 0.7, v], [[0.42, 0], [0.55, 0.25], [0.4, 0.55], [0, 0.7]], kit.sides(12), ["paint", "#4b5b34"], { lobes: (t, h) => 1 + 0.16 * Math.sin(t * 7 + h * 9) });
  }
}

export const george: Site = {
  name: "Église orthodoxe antiochienne St. George",
  roofs: [686],
  origin: [578.043, 550.013],
  degrees: -57.683,
  radius: 32,
  build(kit) {
    centre(kit);
    tower(kit, -1);
    tower(kit, 1);
    bay(kit, -1);
    bay(kit, 1);
    nave(kit);
    drum(kit);
    rear(kit);
    hall(kit);
    stairs(kit);
  },
};
