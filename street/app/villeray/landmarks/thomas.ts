import type { Site } from "./index.ts";
import { Frame, arch, between, facing, rect, type Finish, type Kit, type P2, type P3 } from "./kit.ts";
import { chamfered, cross, door, figure, handrail, louvres, masonry, parapet, row, steps, tiers, vent, type Dressing, type Light } from "./parts.ts";

const stone: Finish = ["rockface", "#77726f"];
const trim: Finish = ["limestone", "#9c968c"];
const copper: Finish = ["copper", "#669074"];
const edge: Finish = ["patina", "#56806a"];
const oak: Finish = ["boards", "#75502f"];
const cream: Finish = ["paint", "#c3bfae"];
const pane: Finish = ["leaded", "#4a5963"];
const glass: Finish = ["glass", "#39454b"];
const felt: Finish = ["gravel", "#77787a"];
const iron: Finish = ["metal", "#262a29"];
const leaves: Finish = ["gravel", "#33432c"];
const concrete: Finish = ["limestone", "#8d8a83"];

// Every ridge meets above the crossing, at u = 0 and v = C.
const H = 13.6,
  C = -20,
  nave = 0.95,
  transept = 1.08,
  arm = 12.4,
  end = -40.6,
  eave = 4.2,
  aisle = 5.2,
  floor = 1.95;

const dressing: Dressing = { depth: 0.22, frame: cream, glass, reveal: trim, sill: trim };
const lancets = (a: number, y: number, w: number, h: number, gap: number): Light[] => [-1, 0, 1].map((k) => ({ at: [a + k * gap, y, w, h], glass: pane }));

/** A slope that faces the sky whichever way its corners run. */
function slope(kit: Kit, points: P3[]) {
  let up = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    up += p[2] * q[0] - p[0] * q[2];
  });
  kit.face(up > 0 ? points : [...points].reverse(), copper);
}

/** One corner of the crossed roofs: a slope of the nave and the slope of the transept that it meets in a valley. */
function quarter(kit: Kit, side: number, toward: number, half: number, last: number) {
  const low = H - nave * half,
    dz = (H - low) / transept,
    deep = (H - eave) / transept;
  const at = (u: number, y: number, d: number): P3 => [side * u, y, C + toward * d];
  const stop = Math.abs(last - C);
  slope(kit, [at(0, H, 0), at(half, low, dz), at(half, low, stop), at(0, H, stop)]);
  slope(kit, [at(0, H, 0), at(arm, H, 0), at(arm, eave, deep), at(half, eave, deep), at(half, low, dz)]);
  if (kit.far) return;
  kit.tube([at(0, H, 0), at(half, low, dz)], 0.06, edge, 5);
  kit.tube([at(half, low, dz), at(half, low, stop), at(0, H, stop)], 0.09, edge, 5);
  kit.tube([at(half, eave, deep), at(arm, eave, deep), at(arm, H, 0)], 0.09, edge, 5);
  if (!kit.fine) return;
  // The standing seams run from the ridge to the eaves.
  row(0.4, stop, 0.62, (d) => {
    const from = d < dz ? (d / dz) * half : half;
    kit.tube([at(0, H + 0.02, d), at(from, H - nave * from + 0.02, d)], 0.03, copper, 3);
  });
  row(0.4, arm, 0.62, (u) => {
    const d = u < half ? (u / half) * dz : deep;
    kit.tube([at(u, H + 0.02, 0), at(u, H - transept * d + 0.02, d)], 0.03, copper, 3);
  });
}

function roofs(kit: Kit) {
  const back = (H - aisle) / nave;
  for (const s of [-1, 1]) {
    quarter(kit, s, 1, s < 0 ? 9.9 : 8.4, 0.2);
    quarter(kit, s, -1, back, end - 0.1);
  }
  // The roof over the left end of the front runs on almost to the ground.
  slope(kit, [[-9.9, H - nave * 9.9, 0.2], [-10.75, H - nave * 10.75, 0.2], [-10.75, H - nave * 10.75, -4.9], [-9.9, H - nave * 9.9, -4.9]]);
  if (kit.far) return;
  kit.tube([[0, H, 0.2], [0, H, end]], 0.08, edge, 5);
  kit.tube([[-arm, H, C], [arm, H, C]], 0.08, edge, 5);
  kit.lathe([0, H - 0.1, C], [[0.3, 0], [0.3, 0.7], [0.42, 0.8], [0.12, 1.15], [0.05, 1.8], [0, 1.85]], kit.sides(10), edge);
}

/** The gabled front, with its tall window of diamond panes above three doors. */
function front(kit: Kit) {
  const F = facing(0, 0);
  const tall: P2[] = [[0, 5.95], [1.45, 7.2], [1.45, 9.5], [0, 10.95], [-1.45, 9.5], [-1.45, 7.2]];
  const doors: [a: number, w: number, h: number][] = [[-3.3, 1, 2.5], [0, 1.85, 2.75], [3.3, 1, 2.5]];
  masonry(kit, F, [[-10.6, -1], [8.4, -1], [8.4, H - nave * 8.4], [0, H], [-10.6, H - nave * 10.6]], stone, lancets(-6.6, 2.75, 0.4, 0.95, 0.72), dressing, [
    { loop: tall, depth: 0.32, reveal: trim, open: true },
    ...doors.map(([a, w, h]) => ({ loop: arch(a, floor, w, h, "segment", kit.sides(10)), depth: 0.4, reveal: trim, open: true })),
  ]);
  kit.panel(F, tall, pane, -0.3);
  if (!kit.far) {
    // Bars cross the window on the slant.
    const inside = (x: number) => [Math.abs(x) * 0.862 + 5.95, 10.95 - Math.abs(x)];
    for (const s of [-1, 1])
      for (let k = -4; k <= 4; k++) {
        const c = 8.45 + k * 0.72;
        const run: P2[] = [];
        for (let x = -1.45; x <= 1.4501; x += 0.05) {
          const y = c + s * x * 1.25,
            [lo, hi] = inside(x);
          if (y >= lo && y <= hi) run.push([x, y]);
        }
        if (run.length > 1) {
          const [p, q] = [run[0], run[run.length - 1]];
          kit.tube([F.at(p[0], p[1], -0.26), F.at(q[0], q[1], -0.26)], 0.045, cream, kit.fine ? 5 : 3);
        }
      }
    kit.band(F, tall, 0, 0.3, 0, 0.07, trim, { bevel: 0 });
  }
  for (const [a, w, h] of doors) {
    kit.panel(F, arch(a, floor, w, h, "segment", kit.sides(10)), oak, -0.39);
    door(kit, F, a, floor, w, h - 0.3, -0.38, { leaves: w > 1.2 ? 2 : 1, wood: oak, panels: 3, lights: 0.18, glass });
    if (!kit.far) kit.band(F, arch(a, floor, w, h, "segment", kit.sides(10)), 0, 0.28, 0, 0.09, trim, { bevel: 0 });
  }
  // The pointed hood above the main door.
  kit.slab(F, [[-1.55, 4.7], [-0.95, 4.85], [0, 5.02], [0.95, 4.85], [1.55, 4.7], [1.55, 5], [0, 6.35], [-1.55, 5]], 0, 0.22, trim, { bevel: 0.02 });
  if (kit.far) return;
  for (const s of [-1, 1]) {
    kit.slab(F, rect(s * 1.95 - 0.16, floor, s * 1.95 + 0.16, 10.3), 0, 0.12, trim, { bevel: 0.01 });
    kit.block(F, s * 2.4, 0.2, 3.8, 4.3, 0.05, 0.3, iron);
  }
}

/** The square tower with its cross gables, its copper spire and the saint on its front. */
function tower(kit: Kit) {
  const [u, v, r] = [6, -1.85, 2.2];
  const top = 12.4,
    sill = 14.2;
  for (const turn of [0, 90, 180, 270]) {
    const a = (turn * Math.PI) / 180;
    const F = facing(u + r * Math.sin(a), v + r * Math.cos(a), turn);
    masonry(kit, F, rect(-r, -1, r, top), stone, turn === 0 ? lancets(0, 2.6, 0.34, 0.85, 0.62) : [], dressing);
    // The shoulders at the corners stop below the bells.
    kit.slab(F, rect(-r, top - 0.05, r, top + 0.12), -0.5, 0.05, edge, { bevel: 0 });
    const B = F.move(0, 0, -0.42);
    const h = 1.72;
    kit.wall(B, [[-h, top - 1.6], [h, top - 1.6], [h, sill], [0, sill + 1.25], [-h, sill]], stone, kit.far ? [] : [{ loop: arch(0, top - 0.9, 0.85, 2.75, "pointed", kit.sides(8)), depth: 0.3, reveal: trim, open: true }]);
    louvres(kit, B, 0, top - 0.9, 0.85, 2.75, "pointed", kit.far ? 0.02 : -0.28, ["patina", "#54705f"], 0.3);
    slope(kit, [B.at(-h - 0.15, sill - 0.1, 0.18), B.at(0, sill + 1.32, 0.18), B.at(0, sill + 1.32, -h)]);
    slope(kit, [B.at(h + 0.15, sill - 0.1, 0.18), B.at(0, sill + 1.32, 0.18), B.at(0, sill + 1.32, -h)]);
    if (!kit.far) kit.tube([B.at(-h - 0.15, sill - 0.1, 0.18), B.at(0, sill + 1.32, 0.18), B.at(h + 0.15, sill - 0.1, 0.18)], 0.08, edge, 5);
    if (kit.fine) for (const s of [-1, 1]) kit.slab(F, rect(s * 1.2 - 0.09, 5, s * 1.2 + 0.09, top - 0.1), 0, 0.09, stone, { bevel: 0.01 });
  }
  const ring = (w: number) => chamfered(u, v, w, w, w * 0.293);
  tiers(kit, [{ y: sill - 0.1, plan: ring(3.5) }, { y: 15.4, plan: ring(2.75) }, { y: 24.6, plan: ring(0.2) }], copper);
  if (!kit.far) {
    kit.course(ring(1.14), 20.3, [[0, 0], [0.07, 0.06], [0.07, 0.2], [0, 0.26]], edge, { closed: true });
    for (let i = 0; i < 8; i++) {
      const [p, q] = [ring(2.75)[i], ring(0.2)[i]];
      kit.tube([[p[0], 15.4, p[1]], [q[0], 24.6, q[1]]], 0.045, edge, 4);
    }
    kit.lathe([u, 24.5, v], [[0.1, 0], [0.24, 0.16], [0.1, 0.36], [0.05, 0.8]], kit.sides(10), edge);
  }
  cross(kit, new Frame([u, 24.9, v], [1, 0, 0], [0, 0, 1]), 2.3, iron, { t: 0.06, span: 1.3 });
  const F = facing(u, v + r);
  kit.slab(F, [[-0.45, 5.1], [0.45, 5.1], [0.3, 4.6], [0, 4.35], [-0.3, 4.6]], 0, 0.55, trim, { bevel: 0.02 });
  figure(kit, F.move(0, 5.1, 0.3), 2.2, trim, { arms: "raised" });
  kit.slab(F, [[-0.55, 7.75], [0.55, 7.75], [0, 8.4]], 0, 0.7, trim, { bevel: 0.02 });
}

/** The side walls, the two porches and the gables of the transept. */
function sides(kit: Kit) {
  for (const s of [-1, 1]) {
    const out = s < 0 ? 270 : 90;
    const wall = s * (s < 0 ? 9.65 : 8.15);
    const [a0, a1] = s < 0 ? [-11.7, 0] : [0, 11.7];
    const W = facing(wall, 0, out);
    masonry(kit, W, rect(a0, -1, a1, H - nave * Math.abs(wall)), stone, lancets(s * 8.6, 2.35, 0.42, 1.25, 0.8), dressing);
    const T = facing(s * (arm - 0.2), C, out);
    const half = (H - eave) / transept - 0.15;
    const diamond: P2[] = [[0, 7.9], [0.85, 9.1], [0, 10.3], [-0.85, 9.1]];
    masonry(kit, T, [[-half, -1], [half, -1], [half, eave + 0.1], [0, H], [-half, eave + 0.1]], stone, [
      ...[-0.95, 0, 0.95].map((a): Light => ({ at: [a, 2.6, 0.62, a ? 3 : 3.5], head: "pointed", glass: pane })),
    ], dressing, [{ loop: diamond, depth: 0.25, reveal: trim, open: true }]);
    kit.panel(T, diamond, pane, -0.23);
    if (!kit.far) {
      kit.band(T, diamond, 0, 0.2, 0, 0.05, trim, { bevel: 0 });
      kit.tube([T.at(-0.43, 8.5, -0.2), T.at(0.42, 9.7, -0.2)], 0.04, cream, 4);
      kit.tube([T.at(0.43, 8.5, -0.2), T.at(-0.42, 9.7, -0.2)], 0.04, cream, 4);
    }
    const N = facing(0, C + half);
    const [n0, n1] = s < 0 ? [-arm + 0.2, -9.6] : [8.1, arm - 0.2];
    masonry(kit, N, rect(n0, -1, n1, eave + 0.1), stone, [], dressing);
    kit.panel(facing(0, C - half, 180), s < 0 ? rect(9.5, -1, arm - 0.2, eave + 0.1) : rect(-arm + 0.2, -1, -8.1, eave + 0.1), stone);
    porch(kit, s);
  }
}

/** A small gabled porch with a heavy wooden door. */
function porch(kit: Kit, s: number) {
  const P = facing(s * (s < 0 ? 11.7 : 10.3), s < 0 ? -3.2 : -5.9, s < 0 ? 270 : 90);
  const [w, deep, low, high] = [1.5, 2.3, 2.75, 4.2];
  masonry(kit, P, [[-w, -1], [w, -1], [w, low], [0, high], [-w, low]], stone, [{ at: [0, 0.3, 1.05, 2.3], head: "flat", door: { leaves: 1, wood: oak, panels: 3, lights: 0.2, glass } }], dressing);
  if (!kit.far) kit.band(P, rect(-0.53, 0.3, 0.53, 2.6), 0, 0.24, 0, 0.06, trim, { bevel: 0 });
  for (const t of [-1, 1]) {
    const side = P.move(t * w, 0, 0).turn(t * 90);
    kit.panel(side, t > 0 ? rect(0, -1, deep, low) : rect(-deep, -1, 0, low), stone);
    slope(kit, [P.at(0, high + 0.1, 0.3), P.at(t * (w + 0.35), low - 0.24, 0.3), P.at(t * (w + 0.35), low - 0.24, -deep), P.at(0, high + 0.1, -deep)]);
    if (!kit.far) kit.tube([P.at(0, high + 0.08, 0.3), P.at(t * (w + 0.35), low - 0.24, 0.3)], 0.07, edge, 5);
  }
  kit.block(P, 0, 1.9, -0.5, 0.28, 0, 1, concrete);
}

/** The flat-roofed aisles on either side of the choir and the blind gable behind. */
function choir(kit: Kit) {
  const [l, r, v0] = [-12.4, 9.6, C - (H - eave) / transept];
  const wide: Light[] = [{ at: [3, 2.6, 2, 1.2], leaves: 2 }, { at: [8.6, 2.6, 2, 1.2], leaves: 2 }];
  const long = v0 - end;
  masonry(kit, between([l, end], [l, v0]), rect(0, -1, long, aisle + 0.35), stone, [...wide, { at: [10.7, 0.9, 1, 2.2], door: { leaves: 1, wood: oak, panels: 2 } }], dressing);
  masonry(kit, between([r, v0], [r, end]), rect(0, -1, long, aisle + 0.35), stone, wide, dressing);
  const b = (H - aisle) / nave;
  masonry(kit, facing(0, end, 180), [[-r, -1], [-l, -1], [-l, aisle + 0.35], [b, aisle + 0.05], [0, H], [-b, aisle + 0.05], [-r, aisle + 0.35]], stone, [], dressing);
  for (const [p, q] of [[l, -b], [b, r]]) {
    kit.face([[p, aisle, v0], [q, aisle, v0], [q, aisle, end], [p, aisle, end]], felt);
    kit.panel(facing(0, v0), rect(p, eave - 0.2, q, aisle + 0.35), stone);
    if (!kit.far) vent(kit, (p + q) / 2, aisle, end + 3, edge, 0.5, 0.15);
  }
}

/** The presbytery: two storeys under a flat roof, joined to the church by a low passage. */
function house(kit: Kit) {
  const [l, m, r] = [-38, -24.5, -17.4];
  const [f, g, b] = [-7.33, -9.25, -17];
  const [high, low] = [7.65, 7.25];
  const upper = (a: number): Light => ({ at: [a, 5.15, 0.82, 1.2], head: "segment", rows: 2 });
  const lower = (a: number, w = 0.85): Light => ({ at: [a, 2.05, w, 1.5], rows: 2 });
  const F = between([l, f], [m, f]),
    G = between([m, g], [r, g]);
  const pairs = [2.25, 5.3, 8.25, 11.2];
  const entry = 6.65;
  masonry(kit, F, rect(0, -1, m - l, high), stone, [
    ...pairs.flatMap((a) => [upper(a - 0.54), upper(a + 0.54)]),
    ...[2.85, 10.25].flatMap((a) => [lower(a - 1.1, 0.75), lower(a, 1), lower(a + 1.1, 0.75)]),
    { at: [entry, 1.05, 1.25, 2.4], door: { leaves: 2, wood: oak, panels: 3, lights: 0.15, glass } },
  ], dressing);
  masonry(kit, G, rect(0, -1, r - m, low), stone, [...[-1.5, -0.5, 0.5, 1.5].map((k) => upper(3.4 + k)), lower(2.8, 1), lower(4, 1)], dressing);
  if (!kit.far) {
    const hood = (wall: Frame, a: number, w: number) => {
      // A carved lintel with an arch over each window.
      kit.slab(wall, [[a - w / 2, 6.2], [a + w / 2, 6.2], [a + w / 2, 6.45], [a + w / 2 - 0.3, 6.62], [a - w / 2 + 0.3, 6.62], [a - w / 2, 6.45]], 0, 0.04, trim, { bevel: 0 });
    };
    for (const a of pairs) hood(F, a, 2.2);
    hood(G, 3.4, 4.2);
    kit.slab(F, rect(0, 4.72, m - l, 4.9), 0, 0.06, trim, { bevel: 0.01 });
    kit.slab(G, rect(0, 4.72, r - m, 4.9), 0, 0.06, trim, { bevel: 0.01 });
    kit.slab(F, [[entry - 1, 3.45], [entry + 1, 3.45], [entry + 1, 3.6], [entry, 4.2], [entry - 1, 3.6]], 0, 0.14, trim, { bevel: 0.02 });
    for (const s of [-1, 1]) kit.slab(F, rect(entry + s * 0.82 - 0.18, 0.9, entry + s * 0.82 + 0.18, 3.45), 0, 0.1, trim, { bevel: 0.01 });
    cross(kit, F.move(entry + 0.1, 5.3, 0.02), 1.35, trim, { t: 0.07, span: 0.8 });
  }
  steps(kit, F.move(0, 0, 0), entry - 0.9, entry + 0.9, 1.02, 5, 0.204, 0.3, concrete);
  kit.panel(between([m, f], [m, g]), rect(0, -1, f - g, high), stone);
  const east: P2[] = [[-39.9, b], [-39.9, -9.65], [l, -9.65], [l, f]];
  const views: Light[][] = [[2, 5.2].flatMap((a) => [upper(a), lower(a)]), [], []];
  for (let i = 0; i < 3; i++) {
    const [p, q] = [east[i], east[i + 1]];
    masonry(kit, between(p, q), rect(0, -1, Math.hypot(q[0] - p[0], q[1] - p[1]), i < 2 ? low : high), stone, views[i], dressing);
  }
  masonry(kit, between([r, b], [-39.9, b]), rect(0, -1, 22.5, low), stone, [2.5, 6, 9.5, 13, 16.5, 20].flatMap((a) => [upper(a), lower(a)]), dressing);
  kit.panel(between([r, g], [r, b]), rect(0, -1, g - b, low), stone);
  kit.face([[-39.9, low - 0.25, b], [-39.9, low - 0.25, -9.65], [l, low - 0.25, -9.65], [m, low - 0.25, -9.65], [m, low - 0.25, g], [r, low - 0.25, g], [r, low - 0.25, b]], felt);
  kit.face([[l, high - 0.3, f], [m, high - 0.3, f], [m, high - 0.3, -9.65], [l, high - 0.3, -9.65]], felt);
  parapet(kit, [[l, -9.65], [l, f], [m, f], [m, -9.65]], high - 0.3, high, stone, edge, { h: 0.08, out: 0.05 });
  parapet(kit, [[m, g], [r, g], [r, b], [-39.9, b], [-39.9, -9.65], [l, -9.65]], low - 0.25, low, stone, edge, { h: 0.08, out: 0.05 });
  // Two porches with copper roofs on the garden side.
  for (const [a, c] of [[-36.8, -31.6], [-24.8, -21.1]]) {
    slope(kit, [[a, 3.6, b], [c, 3.6, b], [c, 3.1, b - 2.4], [a, 3.1, b - 2.4]]);
    if (kit.far) continue;
    kit.block(facing(0, b, 180), -(a + c) / 2, c - a, 2.85, 3.08, 0, 2.4, cream, 0.01);
    for (const u of [a + 0.15, c - 0.15]) kit.block(facing(0, b, 180), -u, 0.16, -0.5, 2.9, 2.1, 2.26, cream, 0.01);
  }
  // The passage to the church.
  const P = between([r, -13.1], [-arm + 0.2, -13.1]);
  const w = -arm + 0.2 - r;
  masonry(kit, P, rect(0, -1, w, 3.9), stone, [{ at: [1.4, 0.95, 1.05, 2.2], door: { leaves: 1, wood: oak, panels: 3, lights: 0.2, glass } }, { at: [3.6, 1.9, 0.8, 1.2] }], dressing);
  steps(kit, P, 0.7, 2.1, 0.92, 5, 0.184, 0.28, concrete);
  slope(kit, [P.at(-0.02, 3.8, 0.3), P.at(w, 3.8, 0.3), P.at(w, 5.4, -2.1), P.at(-0.02, 5.4, -2.1)]);
  slope(kit, [P.at(0, 5.4, -2.1), P.at(w, 5.4, -2.1), P.at(w, 3.8, -4.2), P.at(0, 3.8, -4.2)]);
  if (!kit.far) {
    for (const [u, v] of [[-34, -13], [-28, -12], [-20.5, -12.5]]) vent(kit, u, low - 0.25, v, ["metal", "#9a9d9a"], 0.55, 0.16);
  }
}

/** The steps up to the doors, in two flights with a paved landing between low stone walls. */
function forecourt(kit: Kit) {
  const F = facing(0, 0);
  kit.slab(F, rect(-6, -1, 8.6, floor), 0, 2.4, concrete, { bevel: 0.02 });
  steps(kit, F.move(0, 0, 2.4), -4.6, 4.6, floor, 5, 0.19, 0.34, concrete);
  kit.slab(F, rect(-7.5, -1, 9.5, 1), 2.4, 7.4, concrete, { bevel: 0.02 });
  steps(kit, F.move(0, 0, 7.4), -3, 3, 1, 5, 0.2, 0.36, concrete);
  for (const [a, b] of [[-7.6, -3.1], [3.1, 9.6]]) kit.slab(F, rect(a, -1, b, 1.35), 7.1, 7.55, stone, { bevel: 0.03 });
  if (kit.far) return;
  // Clipped cedars along the lawn of the presbytery.
  for (const [u, v, h] of [[-36.6, -4.2, 2.2], [-34.8, -4.8, 1.5], [-31.9, -3.8, 2], [-30, -4.4, 1.7], [-22.6, -5.6, 1.6], [-13.6, -4.6, 1.8]])
    kit.lathe([u, kit.ground(u, v) - 0.05, v], [[h * 0.2, 0], [h * 0.27, h * 0.16], [h * 0.2, h * 0.5], [0, h]], kit.sides(9), leaves);
  for (const s of [-1, 1]) {
    handrail(kit, [F.at(s * 2.6, floor, 2.3), F.at(s * 2.6, 1, 4.1)], 0.9, iron, { every: 1, bars: 0 });
    handrail(kit, [F.at(s * 2.6, 1, 7.3), F.at(s * 2.6, 0.1, 9.1)], 0.9, iron, { every: 1, bars: 0 });
    // Lanterns on posts beside the steps.
    const [u, v] = [s * 5.4, 7.32];
    kit.tube([[u, 1.3, v], [u, 3.2, v]], 0.06, iron, 6);
    kit.lathe([u, 3.2, v], [[0.1, 0], [0.24, 0.1], [0.2, 0.55], [0.34, 0.6], [0, 0.85]], 6, iron, { flat: true });
  }
}

export const thomas: Site = {
  name: "Église Saint-Thomas-Apôtre",
  roofs: [393],
  origin: [-1305.435, 464.725],
  degrees: -158.2,
  radius: 46,
  build(kit) {
    roofs(kit);
    front(kit);
    tower(kit);
    sides(kit);
    choir(kit);
    house(kit);
    forecourt(kit);
  },
};
