import type { Site } from "../index.ts";
import { arch, around, between, circle, facing, reach, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "../kit.ts";
import { box, chamfered, cross, door, figure, flatRoof, letters, plot, row, saddle, steps, tiers, vent } from "../parts.ts";

const stone: Finish = ["rockface", "#8a8276"];
const plinth: Finish = ["rockface", "#7b756c"];
const buff: Finish = ["limestone", "#ab9a7e"];
const block: Finish = ["ashlar", "#918a7c"];
const white: Finish = ["ashlar", "#b9b6ae"];
const brown: Finish = ["patina", "#4b332a"];
const copper: Finish = ["copper", "#5f9481"];
const trim: Finish = ["patina", "#67a08c"];
const shade: Finish = ["patina", "#2f4a42"];
const brick: Finish = ["brick", "#6b3f33"];
const slate: Finish = ["paint", "#4a5054"];
const panel: Finish = ["paint", "#5d6a69"];
const glass: Finish = ["glass", "#33424c"];
const night: Finish = ["glass", "#1d2429"];
const gold: Finish = ["gilt", "#a88a3e"];
const wood: Finish = ["boards", "#33261f"];
const felt: Finish = ["gravel", "#87857d"];
const iron: Finish = ["metal", "#1c1d1e"];

/** The middle of each tower, and half its width. */
const at = 13.45;
const deep = -4.1;
const half = 4.1;

const pane = (loop: P2[], columns = 2, rows = 2): Opening => ({ loop, depth: 0.32, frame: slate, glass, frameWidth: 0.06, columns, rows, bar: 0.05 });
/** Windows are cut into a wall from close by and lie on it from afar. */
function pierced(kit: Kit, wall: Frame, loop: P2[], f: Finish, windows: Opening[], always: Opening[] = []) {
  kit.wall(wall, loop, f, kit.far ? always : [...windows, ...always]);
  if (kit.far) for (const o of windows) kit.panel(wall, o.loop, o.glass ?? glass, 0.03);
}
/** A plain band of cut stone along a wall. */
const band = (kit: Kit, wall: Frame, l: number, r: number, b: number, t: number, d = 0.08, f = buff) => kit.slab(wall, rect(l, b, r, t), 0, d, f, { bevel: kit.fine ? 0.02 : 0 });

/** The main cornice in dark sheet metal over its row of teeth. */
function cornice(kit: Kit, plan: P2[], y: number, closed = false) {
  kit.course(plan, y, [[0, 0], [0.16, 0.05], [0.16, 0.5], [0.62, 0.56], [0.66, 0.8], [0.9, 0.95], [1, 1.3], [1.06, 1.35], [1.06, 1.48], [0, 1.66]], brown, { closed });
  if (kit.far) return;
  const n = closed ? plan.length : plan.length - 1;
  for (let i = 0; i < n; i++) {
    const p = plan[i],
      q = plan[(i + 1) % plan.length],
      wall = between(p, q),
      l = reach(p, q);
    if (l > 1.2) row(0.1, l - 0.1, kit.fine ? 0.42 : 0.84, (a) => kit.slab(wall, rect(a - 0.1, y + 0.28, a + 0.1, y + 0.52), 0.16, 0.42, brown, { bevel: 0 }));
  }
}

/** A tall slit with windows on four floors and green panels between them. */
function slit(kit: Kit, wall: Frame, a: number): Opening {
  const loop = arch(a, 6.1, 1.05, 12.4, "round", kit.sides(14));
  if (kit.far) {
    kit.panel(wall, loop, panel, 0.03);
    return { loop, open: true };
  }
  kit.panel(wall, loop, panel, -0.3);
  for (const [b, t] of [[6.3, 8.4], [9.45, 11.4], [12.45, 14.5]]) kit.glazing(wall, rect(a - 0.5, b, a + 0.5, t), -0.27, { glass, frame: slate, columns: 2, rows: 2, bar: 0.05, frameWidth: 0.06 });
  kit.glazing(wall, arch(a, 16.3, 1, 2.17, "round", kit.sides(14)), -0.27, { glass, frame: slate, columns: 2, rows: 3, bar: 0.05, frameWidth: 0.06 });
  kit.band(wall, arch(a, 17.8, 1.05, 0.7, "round", kit.sides(14)).slice(1, -1), 0, 0.3, 0, 0.05, stone, { bevel: 0 });
  return { loop, depth: 0.32, open: true };
}

function tower(kit: Kit, side: number) {
  const u = side * at;
  const square = (h: number) => plot(u - h, deep - h, u + h, deep + h);
  for (const { wall, turn } of around(u, deep, half * 2, half * 2)) {
    const front = turn === 0,
      outer = turn === (side > 0 ? 90 : 270);
    const seen = front || outer,
      a = front ? side * 0.7 : 0;
    const eye = pane(rect(a - 0.45, 20.75, a + 0.45, 21.75), 1, 1);
    const holes = seen ? [slit(kit, wall, a)] : [];
    pierced(kit, wall, rect(-half, -1.2, half, 22.2), stone, seen ? [eye] : [], kit.far ? [] : holes);
    band(kit, wall, -half, half, 19.75, 20.1, 0.14);
    if (kit.far) band(kit, wall, -half, half, 20.1, 22.2, 0.02);
    else kit.slab(wall, rect(-half, 20.1, half, 22.2), 0, 0.07, buff, { bevel: 0, holes: seen ? [eye.loop] : [] });
    if (seen) kit.slab(wall, rect(-half, -1.2, half, 3.4), 0, 0.14, plinth);
    const upper = wall.move(0, 0, -0.22);
    pierced(kit, upper, rect(-half + 0.22, 23.6, half - 0.22, 28.4), stone, [-0.95, 0, 0.95].map((x) => pane(rect(x - 0.26, 25, x + 0.26, 26.9), 1, 1)));
    belfry(kit, facing(u, deep, turn));
  }
  cornice(kit, square(half), 22.2, true);
  kit.course(square(half - 0.22), 28.35, [[0, 0], [0.12, 0.06], [0.12, 0.26], [0.42, 0.42], [0.55, 0.7], [0.55, 0.8], [0, 0.92]], brown, { closed: true });
  kit.face(square(half).map(([a, b]): P3 => [a, 29.2, b]), trim);
  crown(kit, u);
  // A small porch with a pediment leads to the stairs of the tower.
  const F = facing(side * 14.9, 0);
  if (kit.far) return kit.slab(F, [[-1.9, 0], [1.9, 0], [1.9, 4.2], [0, 4.9], [-1.9, 4.2]], 0, 0.7, buff);
  const hole = rect(-0.75, 1.2, 0.75, 3.5);
  kit.slab(F, rect(-1.8, 0, 1.8, 4.1), 0, 0.6, buff, { holes: [hole] });
  door(kit, F, 0, 1.2, 1.5, 2.3, 0.1, { wood, panels: 2, lights: 0.4 });
  kit.slab(F, [[-2.05, 4.1], [2.05, 4.1], [2.05, 4.35], [0, 5.05], [-2.05, 4.35]], 0, 0.85, buff);
  kit.slab(F, [[-1.3, 4.36], [1.3, 4.36], [0, 4.8]], 0.85, 0.9, white, { bevel: 0 });
}

/** One open arch of a belfry between its pilasters, under a pediment. Its frame stands in the middle of the tower. */
function belfry(kit: Kit, middle: Frame) {
  const h = 3,
    F = middle.move(0, 0, h);
  const hole = arch(0, 29.75, 2.5, 5.1, "round", kit.sides(20));
  kit.panel(F, rect(-h, 29.15, h, 35.5), trim, 0, [hole]);
  kit.panel(F.move(0, 0, -0.5).turn(180), rect(-h, 29.15, h, 35.5), shade, 0, [hole]);
  kit.rim(F, hole, -0.5, 0, trim, { inward: true });
  for (const s of [-1, 1])
    for (const a of kit.far ? [2.5] : [2.72, 1.68]) {
      kit.slab(F, rect(s * a - 0.24, 29.15, s * a + 0.24, 35.3), 0, 0.16, trim, { bevel: 0.02 });
      if (kit.far) continue;
      kit.slab(F, rect(s * a - 0.34, 29.15, s * a + 0.34, 29.75), 0, 0.26, trim);
      kit.slab(F, rect(s * a - 0.33, 34.85, s * a + 0.33, 35.2), 0, 0.26, trim);
    }
  if (!kit.far) {
    kit.band(F, hole.slice(1, -1), 0, 0.3, 0, 0.12, trim);
    kit.block(F, 0, 0.4, 34.6, 35.3, 0, 0.24, trim);
    for (const s of [-1, 1]) kit.slab(F, rect(s * 1.5 - 0.3, 33.3, s * 1.5 + 0.3, 33.55), -0.5, 0.2, trim);
  }
  // The pediment over the entablature.
  const rake: P2[] = [[-3.3, 36.3], [3.3, 36.3], [0, 37.45]];
  kit.slab(middle, rake, 0, 3.12, shade, { bevel: 0 });
  for (const s of [-1, 1]) {
    const run: P2[] = [[s * 3.6, 36.2], [s * 3.6, 36.46], [0, 37.85], [0, 37.55]];
    kit.slab(middle, run, 0, 3.6, trim, { bevel: 0.04 });
  }
  if (!kit.far) kit.lathe(middle.at(3.02, 36.3, 3.02), [[0.42, 0], [0.42, 0.6], [0.28, 0.72], [0.46, 1.45], [0.52, 1.6], [0.3, 1.75], [0, 2.05]], 4, trim, { flat: true, phase: 45 });
}

/** The entablature and the ribbed dome of a tower with its cross. */
function crown(kit: Kit, u: number) {
  const square = (h: number) => plot(u - h, deep - h, u + h, deep + h);
  kit.course(square(3), 35.3, [[0.1, 0], [0.2, 0.08], [0.2, 0.42], [0.34, 0.54], [0.56, 0.7], [0.6, 0.85], [0.6, 1], [0, 1.08]], trim, { closed: true });
  kit.face(square(2.9).map(([a, b]): P3 => [a, 35.3, b]).reverse(), shade);
  const bell: P2[] = [[2.72, 36.3], [2.66, 37.4], [2.5, 38.5], [2.24, 39.6], [1.92, 40.7], [1.54, 41.8], [1.08, 42.8], [0.74, 43.3]];
  tiers(kit, bell.filter((_, i) => !kit.far || i % 2 === 0 || i === 7).map(([h, y]) => ({ y, plan: chamfered(u, deep, h * 2, h * 2, h * 0.36) })), copper);
  tiers(kit, ([[0.86, 43.28], [0.86, 43.45], [0.52, 43.55], [0.44, 43.9], [0.58, 44], [0.34, 44.12], [0.22, 44.6], [0.12, 44.8]] as P2[]).map(([h, y]) => ({ y, plan: square(h).map(([a, b]): P2 => [a, b]) })), trim);
  cross(kit, facing(u, deep, 0, 44.6), 3, trim, { t: 0.15, span: 1.7 });
  if (kit.far) return;
  // Ribs climb the four corners and swell below the lantern.
  const rib: P2[] = bell.map(([h, y]) => [h * 1.16 + (y > 40 && y < 42 ? 0.34 : 0.16), y]);
  for (const turn of [45, 135]) kit.slab(facing(u, deep, turn), [...rib, ...rib.map(([r, y]): P2 => [-r, y]).reverse()], -0.17, 0.17, trim, { back: true, bevel: 0.03 });
  for (const turn of [0, 90, 180, 270]) {
    const F = facing(u, deep, turn);
    // Laps of copper cross every side, below a round light in its own small gable.
    for (let i = 0; i + 1 < bell.length; i++)
      for (const t of kit.fine ? [0.25, 0.5, 0.75, 1] : [1]) {
        const h = bell[i][0] + (bell[i + 1][0] - bell[i][0]) * t,
          y = bell[i][1] + (bell[i + 1][1] - bell[i][1]) * t;
        kit.tube([F.at(-h * 0.64, y, h + 0.01), F.at(h * 0.64, y, h + 0.01)], 0.025, trim, 4);
      }
    kit.slab(F, [[-0.6, 40.6], [0.6, 40.6], [0.6, 41.7], [0.42, 42.05], [0, 42.2], [-0.42, 42.05], [-0.6, 41.7]], 0.9, 2.12, trim);
    kit.panel(F, circle(0, 41.45, 0.34, kit.sides(18)), shade, 2.13);
    kit.band(F, circle(0, 41.45, 0.34, kit.sides(18)), 0, 0.15, 2.1, 2.22, trim, { closed: true });
  }
}

/** The gabled front with its great arch of glass between two broad piers. */
function front(kit: Kit) {
  const v = 0.9,
    F = facing(0, v),
    w = 6.95;
  const great = arch(0, 1.3, 10, 18.7, "round", kit.sides(44));
  const slope = (a: number) => 30 - Math.abs(a) * 0.66;
  const niche = arch(0, 23.9, 1.2, 2.5, "round", kit.sides(16));
  const pairs = [-2.1, 2.1].map((a) => pane(rect(a - 0.52, 23, a + 0.52, 24.4), 3, 1));
  pierced(kit, F, [[-w, -1.2], [w, -1.2], [w, slope(w)], [0, slope(0)], [-w, slope(w)]], stone, pairs, [{ loop: great, depth: 2.2, reveal: buff, open: true }, ...(kit.far ? [] : [{ loop: niche, depth: 0.5, reveal: buff, open: true }])]);
  const head = arch(0, 15, 10, 5, "round", kit.sides(44)).slice(1, -1);
  kit.band(F, head, 0, 0.75, 0, 0.16, buff);
  kit.band(F, head, 0.75, 1.45, 0, 0.26, buff);
  for (const s of [-1, 1]) {
    kit.slab(F, rect(s * 5.75 - 0.78, 14.5, s * 5.75 + 0.78, 15), -0.4, 0.34, buff);
    band(kit, F, s > 0 ? 5 : -6.5, s > 0 ? 6.5 : -5, 13.9, 14.4, 0.12);
    // Copper caps the slopes of the gable.
    const run: P2[] = [[s * w, slope(w) - 0.1], [s * w, slope(w) + 0.45], [0, slope(0) + 0.45], [0, slope(0) - 0.1]];
    kit.slab(F, run, -1.3, 0.35, trim, { back: true });
    kit.slab(F, run.map(([a, b], i): P2 => [a, i === 1 || i === 2 ? b - 0.56 : b - 0.6]), 0, 0.16, buff);
  }
  kit.block(F, 0, 1.6, 20.05, 22, 0.02, 0.42, buff);
  // Copper covers the back of the gable above the roof.
  kit.panel(facing(0, v - 1.25, 180), [[-w, 20], [w, 20], [w, slope(w)], [0, slope(0)], [-w, slope(w)]], trim);
  box(kit, [0, 29.8, v - 0.2], [1.5, 1.1, 1.2], trim);
  if (!kit.far) {
    kit.panel(F, niche, buff, -0.5);
    kit.band(F, niche.slice(1, -1), 0, 0.24, 0, 0.12, buff);
    kit.slab(F, rect(-0.95, 23.55, 0.95, 23.9), -0.5, 0.45, buff);
    figure(kit, F.move(0, 23.9, -0.12), 1.95, gold);
  }

  // The wall of glass stands back under the vault, with an open balcony in its middle.
  const G = F.move(0, 0, -2.2);
  const sheet = arch(0, 10.2, 10, 9.8, "round", kit.sides(44));
  kit.panel(G, sheet, glass, 0);
  if (!kit.far) {
    const rise = (a: number) => 15 + Math.sqrt(Math.max(0, 25 - a * a));
    for (const [a, t] of [[-3.55, 0.09], [-2.6, 0.06], [-1.25, 0.2], [0, 0.12], [1.25, 0.2], [2.6, 0.06], [3.55, 0.09]]) kit.slab(G, rect(a - t / 2, 10.2, a + t / 2, rise(Math.abs(a) + t)), 0, 0.1, slate, { bevel: 0 });
    for (const [y, t] of [[11.6, 0.1], [12.2, 0.2], [13.4, 0.1], [14.9, 0.3], [15.6, 0.1], [17.5, 0.22], [18.8, 0.08]]) {
      const a = y > 15 ? Math.sqrt(25 - (y - 15 + t) ** 2) : 5;
      kit.slab(G, rect(-a, y - t / 2, a, y + t / 2), 0, 0.13, slate, { bevel: 0 });
    }
    kit.slab(G, sheet, 0, 0.14, slate, { bevel: 0, holes: [arch(0, 10.35, 9.7, 9.5, "round", kit.sides(44))] });
    // Opaque casements break the pattern.
    for (const [a, y] of [[-3.05, 13.5], [3.05, 13.5], [-3.05, 10.4], [3.05, 10.4], [-3.05, 15.75], [3.05, 15.75], [-0.62, 15.75], [0.62, 15.75]]) kit.slab(G, rect(a - 0.4, y, a + 0.4, y + 1.25), 0, 0.07, slate, { bevel: 0.02 });
    kit.panel(G, rect(-1.15, 11.5, 1.15, 14.7), night, 0.145);
    for (const s of [-1, 1]) kit.slab(G, rect(s * 0.57 - 0.5, 11.5, s * 0.57 + 0.5, 12.65), 0.15, 0.2, panel);
  }

  // Three round arches carry the parapet below the glass.
  const L = F.move(0, 0, -0.9);
  const doors = [-2.95, 0, 2.95].map((a) => arch(a, 1.3, 1.75, 5.3, "round", kit.sides(20)));
  kit.wall(L, rect(-5, 1.3, 5, 10.3), buff, kit.far ? [] : doors.map((loop) => ({ loop, depth: 0.9, open: true })));
  kit.face([L.at(-5, 10.3, 0), L.at(5, 10.3, 0), L.at(5, 10.3, -1.3), L.at(-5, 10.3, -1.3)], buff);
  if (kit.far) for (const d of doors) kit.panel(L, d, night, 0.03);
  else {
    for (const [i, d] of doors.entries()) {
      kit.band(L, d.slice(1, -1), 0, 0.36, 0, 0.1, buff);
      kit.block(L, (i - 1) * 2.95, 0.34, 6.55, 7.2, 0, 0.24, buff);
      kit.panel(L, d, night, -0.9);
      if (i === 1) door(kit, L, 0, 1.3, 1.75, 2.6, -0.85, { wood: slate, panels: 0, lights: 0.8 });
      else kit.glazing(L, d, -0.88, { glass: night, frame: slate, columns: 2, rows: 3 });
      const a = (i - 1) * 3.2;
      kit.slab(L, rect(a - 1.15, 9.15, a + 1.15, 9.95), 0, 0.06, buff, { bevel: 0.02 });
      if (kit.fine) for (const o of [-0.75, 0, 0.75]) kit.band(L, circle(a + o, 9.55, 0.24, 16), 0, 0.07, 0.06, 0.1, buff, { closed: true });
    }
    kit.slab(L, rect(-5, 8.5, 5, 8.85), 0, 0.28, buff);
    kit.slab(L, rect(-5, 10.12, 5, 10.35), 0, 0.2, buff);
    kit.slab(L, rect(-5, 7.6, 5, 7.75), 0, 0.08, buff);
  }

  for (const s of [-1, 1]) {
    const middle = s * 9.02,
      pier = facing(middle, 1.6),
      wide = 2.08;
    const floors = [[15.2, 2.2], [12.1, 2.1], [9, 2.1], [6.35, 1.65], [3.7, 1.2]].map(([y, h]) => pane(rect(-0.49, y, 0.49, y + h), 2, 1));
    const eye = pane(rect(-0.48, 20.75, 0.48, 21.75), 2, 1);
    pierced(kit, pier, rect(-wide, -1.2, wide, 22.2), stone, [...floors, eye]);
    if (kit.fine) for (const [y] of [[15.2], [12.1], [9], [6.35]]) for (const b of [0.15, 1]) kit.tube([pier.at(-0.6, y + b, 0.08), pier.at(0.6, y + b, 0.08)], 0.025, iron, 5);
    if (kit.far) band(kit, pier, -wide, wide, 20.1, 22.2, 0.02);
    else kit.slab(pier, rect(-wide, 20.1, wide, 22.2), 0, 0.07, buff, { bevel: 0, holes: [eye.loop] });
    kit.slab(pier, rect(-wide, -1.2, wide, 2.6), 0, 0.14, plinth);
    for (const q of [-1, 1]) {
      const cheek = pier.move(q * wide, 0, 0).turn(q * 90),
        long = 4.8,
        [l, r] = q > 0 ? [0, long] : [-long, 0];
      kit.panel(cheek, rect(l, -1.2, r, 25.1), stone);
      band(kit, cheek, l, r, 20.1, 22.2, 0.07);
      band(kit, cheek, l, r, 19.75, 20.1, 0.14);
    }
    band(kit, pier, -wide, wide, 19.75, 20.1, 0.14);
    kit.panel(facing(middle, -3.2, 180), rect(-wide, 16, wide, 25.1), stone);
    const line: P2[] = [[middle - wide, -2.4], [middle - wide, 1.6], [middle + wide, 1.6], [middle + wide, -2.4]];
    cornice(kit, line, 22.2);
    kit.panel(pier, rect(-wide, 23.6, wide, 25.1), buff, -0.15);
    kit.slab(pier, rect(-wide + 0.4, 23.95, wide - 0.4, 24.75), -0.15, -0.06, buff);
    box(kit, [middle, 25, -0.85], [wide * 2 + 0.5, 0.55, 5.4], trim, { under: true });
  }
}

/** The raised garden before the front, behind a white wall, with the stair to the doors. */
function terrace(kit: Kit) {
  const [high, edge] = [1.3, 5];
  const F = facing(0, edge);
  for (const s of [-1, 1]) {
    const [l, r] = s > 0 ? [2.6, 17.4] : [-17.4, -2.6];
    kit.slab(F, rect(l, -1, r, 1.75), -0.3, 0, white, { back: true, bevel: 0.03 });
    kit.slab(F, rect(l - 0.04, 1.75, r + 0.04, 1.87), -0.36, 0.06, white);
    kit.panel(facing(s * 17.4, 0, s * 90), s > 0 ? rect(-edge, -1, 0, 1.8) : rect(0, -1, edge, 1.8), white);
    kit.panel(facing(s * 2.6, 0, -s * 90), s > 0 ? rect(1.8, -1, edge, 1.8) : rect(-edge, -1, -1.8, 1.8), white);
    kit.face([[l, edge - 0.3], [r, edge - 0.3], [r, 0], [l, 0]].map(([u, v]): P3 => [u, high, v]), felt);
    if (kit.far) continue;
    // Clipped bushes stand behind the wall.
    for (let i = 0; i < 5; i++) kit.lathe([s * (4 + i * 1.7), high - 0.1, 3.6 + (i % 2) * 0.3], [[0.3, 0], [0.75, 0.35], [0.8, 0.75], [0.55, 1.1], [0, 1.25]], kit.sides(11), ["leaves", i % 2 ? "#3d4b2b" : "#47552f"]);
  }
  kit.face([F.at(-2.6, high, -2.3), F.at(2.6, high, -2.3), F.at(2.6, high, -5), F.at(-2.6, high, -5)], buff);
  steps(kit, facing(0, 2.7), -2.55, 2.55, high, 7, 0.17, 0.33, white);
  if (kit.fine) letters(kit, F, "6655", 8, 1.15, 0.36, 0, iron);
}

/** A balcony with a front of grey plates. */
function perch(kit: Kit, wall: Frame, a: number, w: number, y: number, d0: number, d1: number) {
  kit.block(wall, a, w, y - 0.22, y, d0, d1, block, 0);
  if (kit.far) return;
  const n = Math.max(2, Math.round(w / 1.7));
  row(a - w / 2, a + w / 2, w / n, (m) => kit.slab(wall, rect(m - w / n / 2 + 0.06, y + 0.06, m + w / n / 2 - 0.06, y + 1.12), d1 - 0.06, d1, panel, { bevel: 0, back: true }));
  kit.tube([wall.at(a - w / 2, y + 1.16, d1 - 0.03), wall.at(a + w / 2, y + 1.16, d1 - 0.03)], 0.03, slate, 5);
}

/** One long side: the nave, the arm with its deep arch of balconies, and the rear corner. */
function flank(kit: Kit, s: number) {
  const nave = facing(s * 13.3, 0, s * 90);
  // Places along the wall run towards the street on the left side and away from it on the right.
  const p = (v: number) => -s * v,
    span = (v0: number, v1: number): P2 => [Math.min(p(v0), p(v1)), Math.max(p(v0), p(v1))];
  const [l, r] = span(-8.2, -31.6);
  const columns = [-11.2, -17, -22.8, -28.6].map(p);
  const bays: Opening[] = columns.flatMap((a) => [4.6, 7.4, 10.2].map((y): Opening => ({ loop: rect(a - 1.35, y, a + 1.35, y + 2.45), depth: 1.1, reveal: block, open: true, glass: night })));
  const tops = columns.map((a) => pane(rect(a - 1.4, 14.7, a + 1.4, 16), 4, 1));
  const ground = columns.map((a) => pane(rect(a - 1.35, 1.6, a + 1.35, 3.7), 3, 1));
  pierced(kit, nave, rect(l, -1.2, r, 17), stone, [...bays, ...tops, ...ground]);
  if (!kit.far)
    for (const o of bays) kit.glazing(nave, o.loop, -1.1, { glass: night, frame: slate, columns: 3, rows: 1 });
  for (const a of columns) for (const y of [4.6, 7.4, 10.2]) perch(kit, nave, a, 2.7, y, -1.1, 0.55);
  band(kit, nave, l, r, 13.7, 14.3);
  kit.slab(nave, rect(l, 16.75, r, 17.1), 0, 0.85, trim);

  // The arm ends in a gable over an arch four floors high.
  const mid = -37.7,
    w = 6.1,
    arm = facing(s * 18, mid, s * 90);
  const slope = (a: number) => 26 - Math.abs(a) * 0.68;
  const vault = arch(0, 4.4, 6.9, 15.3, "round", kit.sides(32));
  pierced(kit, arm, [[-w, -1.2], [w, -1.2], [w, slope(w)], [0, slope(0)], [-w, slope(w)]], stone, [pane(rect(-0.2, 22.2, 0.2, 24), 1, 1)], [{ loop: vault, depth: 2.4, reveal: block, open: true }]);
  kit.panel(arm, vault, night, -2.4);
  if (!kit.far) for (const y of [4.4, 7.4, 10.4, 13.5]) kit.glazing(arm, rect(-3.3, y, 3.3, y + 2.5), -2.35, { glass: night, frame: slate, columns: 6, rows: 1 });
  for (const y of [4.45, 6.6, 9.5, 12.5, 15.8]) perch(kit, arm, 0, 6.9, y, -2.4, y < 5 ? -0.1 : 0.1);
  const ring = arch(0, 16, 6.9, 3.7, "round", kit.sides(32)).slice(1, -1);
  kit.band(arm, ring, 0, 1.05, 0, 0.14, buff);
  for (const q of [-1, 1]) {
    kit.slab(arm, rect(q * 4.75 - 1.35, 15.5, q * 4.75 + 1.35, 16.05), 0, 0.12, buff);
    const run: P2[] = [[q * (w + 0.3), slope(w) - 0.25], [q * (w + 0.3), slope(w) + 0.25], [0, slope(0) + 0.4], [0, slope(0) - 0.1]];
    kit.slab(arm, run, -0.6, 0.3, trim, { back: true });
    const cheek = arm.move(q * w, 0, 0).turn(q * 90);
    kit.panel(cheek, q > 0 ? rect(0, -1.2, 11, slope(w)) : rect(-11, -1.2, 0, slope(w)), stone);
  }
  kit.slab(arm, rect(-w, -1.2, w, 4.3), 0, 0.2, plinth);
  box(kit, [s * 17.8, 25.9, mid], [0.8, 0.9, 0.8], trim);
  if (!kit.far) cross(kit, arm.move(0, 26.7, -0.2), 1.1, trim, { t: 0.09, span: 0.7 });
  saddle(kit, facing(0, mid, s * 90), 6, 21, 24.9, 2, 17.5, copper, { over: 0, edge: trim });

  // An older bay and a plain newer one finish the side.
  const bay = facing(s * 18, 0, s * 90),
    [b0, b1] = span(-43.8, -49.6);
  const tall = arch((b0 + b1) / 2, 6.3, 1.2, 8.3, "round", kit.sides(14));
  pierced(kit, bay, rect(b0, -1.2, b1, 16.6), stone, [{ ...pane(tall, 2, 9) }]);
  kit.slab(bay, rect(b0, 15.2, b1, 15.9), 0, 0.1, buff);
  kit.slab(bay, rect(b0, 16.6, b1, 17), 0, 0.35, trim);
  kit.slab(bay, rect(b0, -1.2, b1, 4), 0, 0.15, plinth);
  if (!kit.far) {
    const a = (b0 + b1) / 2;
    kit.block(bay, a, 1.5, 0.2, 2.7, 0.15, 0.3, buff);
    door(kit, bay, a, 0.2, 1, 2.2, 0.31, { leaves: 1, wood: slate, panels: 2 });
  }
  const later = facing(s * 16.4, 0, s * 90),
    [n0, n1] = span(-49.6, -58.4);
  const rows = [2.7, 5.4, 8.3, 11.2];
  pierced(kit, later, rect(n0, -1.2, n1, 14.4), block, rows.flatMap((y) => [-51.2, -55.7].map((v) => pane(rect(p(v) - 0.8, y, p(v) + 0.8, y + 1.95), 2, 1))));
  kit.panel(facing(s * 17.2, -49.6, 180), rect(-0.8, -1.2, 0.8, 16.6), stone);
  kit.panel(facing(s * 14.5, -58.4, 180), rect(-1.9, -1.2, 1.9, 14.4), block);
  const flat = (u0: number, u1: number, v0: number, v1: number, y: number, thick = 0.35) => flatRoof(kit, plot(Math.min(s * u0, s * u1), v1, Math.max(s * u0, s * u1), v0), y, felt, trim, { parapet: 0.6, out: 0.06, thick });
  flat(11, 18, -43.8, -49.6, 17);
  flat(11, 16.4, -49.6, -58.4, 14.5);
}

/** The new rear on avenue Saint-Dominique, with a gable and three stacks of balconies. */
function rear(kit: Kit) {
  const F = facing(0, -59.9, 180),
    w = 12.9;
  const slope = (a: number) => 23.7 - Math.abs(a) * 0.66;
  const deepened = (a: number, wide: number, y: number, h: number): Opening => ({ loop: rect(a - wide / 2, y, a + wide / 2, y + h), depth: 1.6, reveal: block, open: true, glass: night });
  const recesses = [-6.9, 0, 6.9].flatMap((a) => {
    const wide = a ? 3.2 : 5;
    return [deepened(a, wide, 7.3, 7.2), deepened(a, wide, 4.3, 1.4), ...(a ? [] : [deepened(a, wide, 16, 2)])];
  });
  const windows = [2.9, 5.8, 8.8, 11.7].flatMap((y) => [-10.75, -9.65, 9.65, 10.75].map((a) => pane(rect(a - 0.3, y, a + 0.3, y + 1.95), 1, 2)));
  const attic = [-0.9, 0.9].map((a) => pane(rect(a - 0.55, 18.8, a + 0.55, 20), 2, 1));
  pierced(kit, F, [[-w, -1.2], [w, -1.2], [w, 17], [5.4, 17], [5.4, slope(5.4)], [0, slope(0)], [-5.4, slope(5.4)], [-5.4, 17], [-w, 17]], block, [...windows, ...attic, ...recesses]);
  if (!kit.far) for (const o of recesses) kit.glazing(F, o.loop, -1.6, { glass: night, frame: slate, columns: 3, rows: o.loop[2][1] - o.loop[0][1] > 5 ? 3 : 1 });
  for (const a of [-6.9, 0, 6.9]) for (const y of [8.9, 11.8]) perch(kit, F, a, a ? 3.2 : 5, y, -1.6, 0.12);
  for (const s of [-1, 1]) {
    kit.panel(facing(s * w, 0, s * 90), s > 0 ? rect(49.6, -1.2, 59.9, 17) : rect(-59.9, -1.2, -49.6, 17), block);
    const run: P2[] = [[s * 5.65, slope(5.65) - 0.12], [s * 5.65, slope(5.65) + 0.3], [0, slope(0) + 0.35], [0, slope(0) - 0.08]];
    kit.slab(F, run, -0.4, 0.3, brown, { back: true });
    kit.slab(F, rect(s > 0 ? 5.4 : -w, 16.8, s > 0 ? w : -5.4, 17.1), -0.3, 0.12, trim, { back: true });
    kit.panel(facing(s * 5.4, 0, s * 90), s > 0 ? rect(50, 16, 59.9, slope(5.4)) : rect(-59.9, 16, -50, slope(5.4)), block);
  }
  saddle(kit, facing(0, 0), 5.4, slope(5.4), slope(0), -59.6, -50, copper, { over: 0.05, edge: trim });
}

/** The long copper roof with skylights, hipped at the rear. */
function roof(kit: Kit) {
  const [ridge, eave, w, end, last] = [27.2, 17.05, 14, -49.5, -60.1];
  const k = (ridge - eave) / w;
  for (const s of [-1, 1]) {
    const side: P3[] = [[0, ridge, -0.3], [0, ridge, end], [s * w, eave, last], [s * w, eave, -0.3]];
    kit.face(s < 0 ? side : side.reverse(), copper);
    if (kit.far) continue;
    if (kit.fine)
      row(end, -0.4, 0.62, (v) => kit.tube([[0, ridge + 0.015, v], [s * w, eave + 0.015, v]], 0.022, trim, 4));
    for (const [u, v] of [[9.5, -13], [9.5, -19], [9.5, -26], [5.5, -16], [5.5, -23], [6, -30], [10, -52.5]]) {
      const p = (a: number, b: number, up: number): P3 => [s * (u + a), ridge - (u + a) * k + up, v + b];
      const ring = (g: number, up: number) => [p(-0.65 + g, -0.45 + g, up), p(0.65 - g, -0.45 + g, up), p(0.65 - g, 0.45 - g, up), p(-0.65 + g, 0.45 - g, up)];
      const put = (f: P3[], c: Finish) => kit.face(s > 0 ? f.reverse() : f, c);
      const [foot, top, inner] = [ring(0, 0), ring(0, 0.22), ring(0.08, 0.23)];
      put(top, white);
      put(inner, glass);
      foot.forEach((q, i) => put([foot[i], top[i], top[(i + 1) % 4], foot[(i + 1) % 4]].reverse(), white));
    }
  }
  kit.face([[-w, eave, last], [0, ridge, end], [w, eave, last]], copper);
  if (kit.far) return;
  kit.tube([[0, ridge, -0.3], [0, ridge, end]], 0.12, trim, 6);
  for (const s of [-1, 1]) kit.tube([[0, ridge, end], [s * w, eave, last]], 0.09, trim, 6);
  for (const v of [-22, -34, -45]) box(kit, [0, 26.8, v], [1, 1.2, 1.5], trim);
}

/** The walled garden over the garage, on rue Saint-Zotique. */
function court(kit: Kit) {
  const wall = facing(-18, -19.9, 270);
  kit.slab(wall, rect(-11.5, -1.2, 11.5, 2.9), -0.25, 0, block, { back: true });
  kit.slab(wall, rect(-11.5, 2.9, 11.5, 3.05), -0.3, 0.05, buff);
  kit.face([[-18, -31.5], [-18, -8.3], [-13.3, -8.3], [-13.3, -31.5]].map(([u, v]): P3 => [u, 1.5, v]), felt);
}

/** The former presbytery beside the church, in the same grey stone, and the low link between them. */
function presbytery(kit: Kit) {
  const [l, r, v, back, top] = [22.7, 39.3, -1.9, -23.2, 9.4];
  const F = facing((l + r) / 2, v),
    w = (r - l) / 2;
  const sash = (a: number, y: number, wide: number, h: number) => pane(rect(a - wide / 2, y, a + wide / 2, y + h), 1, 2);
  const green = (o: Opening): Opening => ({ ...o, frame: shade, sill: { finish: buff, h: 0.18 } });
  const entry = arch(0.4, 1.4, 1.5, 3, "round", kit.sides(18));
  pierced(kit, F, rect(-w, -1.2, w, top), stone, [...[-3.6, 3, 6].map((a) => green(sash(a, 6.1, 1.15, 2.1))), green(sash(-3.6, 2, 1.15, 2.3)), ...[-3.6, 3.4, 5.8].map((a) => green(sash(a, 0, 1.1, 0.7)))], kit.far ? [] : [{ loop: entry, depth: 0.5, open: true, reveal: buff }]);
  if (kit.far) kit.panel(F, entry, night, 0.03);
  else {
    door(kit, F, 0.4, 1.4, 1.5, 2.2, -0.45, { wood: shade, panels: 1, lights: 0.6 });
    kit.panel(F, arch(0.4, 3.6, 1.5, 0.8, "round", kit.sides(18)), glass, -0.44);
    kit.band(F, entry.slice(1, -1), 0, 0.4, 0, 0.35, buff);
    for (const s of [-1, 1]) kit.block(F, 0.4 + s * 1.15, 0.42, 1.2, 3.7, 0, 0.5, buff);
    kit.slab(F, [[-1.15, 4.6], [1.95, 4.6], [1.95, 4.9], [0.4, 5.6], [-1.15, 4.9]], 0, 0.55, buff);
    kit.slab(F, rect(-0.75, 6, 1.55, 8.4), 0, 0.08, buff, { holes: [rect(-0.5, 6.25, 1.3, 8.15)] });
  }
  steps(kit, F, -0.7, 1.5, 1.4, 8, 0.17, 0.3, buff);
  // A bay window of four tall lights.
  kit.slab(F, rect(2.6, -1.2, 7, 5), 0, 0.8, stone, { bevel: 0.02 });
  for (const a of [3.2, 4.25, 5.35, 6.4]) kit.glazing(F, rect(a - 0.42, 1.9, a + 0.42, 4.4), 0.82, { glass, frame: shade, rows: 2 });
  kit.slab(F, rect(2.5, 4.8, 7.1, 5.15), 0, 0.95, buff);
  band(kit, F, -w, w, 5.3, 5.55);
  const plan = plot(l, back, r, v);
  plan.forEach((a, i) => {
    if (!i) return;
    const b = plan[(i + 1) % 4],
      wall = between(a, b),
      long = reach(a, b);
    const holes: Opening[] = [];
    for (const y of [1.8, 6.1]) row(1, long - 1, 3.6, (x) => holes.push(green(sash(x, y, 1.1, 2.1))));
    pierced(kit, wall, rect(0, -1.2, long, top), brick, holes);
  });
  flatRoof(kit, plan, top, felt, trim, { parapet: 0.5, out: 0.1 });
  kit.slab(F, rect(-w - 0.2, 8.65, w + 0.2, 8.95), 0, 0.6, trim);
  for (const a of [-w + 0.6, w - 0.6]) kit.block(F, a, 1.2, 8.95, 10.5, -0.6, 0.12, stone);
  kit.slab(F, [[-1.6, 9.4], [2.4, 9.4], [2.4, 10.3], [1, 10.7], [-0.2, 10.7], [-1.6, 10.3]], -0.4, 0.1, buff, { back: true });
  if (!kit.far) vent(kit, 33, 9, -14, trim, 0.9, 0.5);

  const L = facing(20.1, -2.2);
  const pair = rect(-0.9, 1.6, 0.9, 4.4);
  pierced(kit, L, rect(-2.6, -1.2, 2.6, 5.6), stone, [], kit.far ? [] : [{ loop: pair, depth: 0.3, open: true }]);
  if (kit.far) kit.panel(L, pair, shade, 0.03);
  else door(kit, L, 0, 1.6, 1.8, 2.8, -0.3, { wood: shade, panels: 1, lights: 0.6 });
  steps(kit, L, -1.2, 1.2, 1.6, 9, 0.18, 0.28, block);
  kit.panel(facing(20.1, -10.8, 180), rect(-2.6, -1.2, 2.6, 5.6), brick);
  flatRoof(kit, plot(17.5, -10.8, 22.7, -2.2), 5.6, felt, trim, { parapet: 0.4, out: 0.25 });
}

export const delacroix: Site = {
  name: "Place Delacroix, ancienne église Saint-Jean-de-la-Croix",
  roofs: [216],
  // Its front turns to boulevard Saint-Laurent.
  origin: [-1069.8, 796.5],
  degrees: 33,
  radius: 63,
  build(kit) {
    front(kit);
    for (const side of [-1, 1]) {
      tower(kit, side);
      flank(kit, side);
    }
    terrace(kit);
    rear(kit);
    roof(kit);
    court(kit);
    presbytery(kit);
  },
};
