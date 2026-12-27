import { facade, strip } from "../frontage.ts";
import type { Site } from "../index.ts";
import { arch, around, between, circle, facing, reach, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "../kit.ts";
import { box, chamfered, cross, door, flatRoof, handrail, letters, louvres, plot, row, saddle, shell, steps, tiers } from "../parts.ts";

const stone: Finish = ["rockface", "#77695a"];
const granite: Finish = ["ashlar", "#8a6b63"];
const rough: Finish = ["rockface", "#806259"];
const cream: Finish = ["limestone", "#b9b09c"];
const shingle: Finish = ["shingle", "#543a35"];
const scarlet: Finish = ["paint", "#8f2f2c"];
const copper: Finish = ["patina", "#5c8f80"];
const bronze: Finish = ["metal", "#2c4139"];
const lead: Finish = ["leaded", "#5b6670"];
const sash: Finish = ["paint", "#b9b8b0"];
const flat: Finish = ["gravel", "#7d7b75"];
const oak: Finish = ["boards", "#7d4a26"];

/** The quarry's other shades, laid here and there among the common stone. */
const shades: Finish[] = ["#8f7b5c", "#5f5a55", "#87684a", "#6b6660", "#96876c"].map((c) => ["rockface", c]);
function mixed(kit: Kit, wall: Frame, [a0, y0, a1, y1]: number[], openings: Opening[] = [], roof: (a: number) => number = () => Infinity) {
  if (!kit.fine) return;
  const boxes = openings.map(({ loop }) => [Math.min(...loop.map((p) => p[0])) - 0.3, Math.min(...loop.map((p) => p[1])) - 0.3, Math.max(...loop.map((p) => p[0])) + 0.3, Math.max(...loop.map((p) => p[1])) + 0.3]);
  let seed = Math.round(Math.abs(wall.at(0, 0)[0] * 71 + wall.at(0, 0)[2] * 37)) + 5;
  const chance = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const course = 0.38;
  for (let y = y0; y + course <= y1; y += course) {
    for (let a = a0 + chance() * 0.5; a < a1; ) {
      const l = 0.35 + chance() * 0.6,
        pick = Math.floor(chance() * 11),
        [b, t] = [a + l, y + course - 0.03];
      if (shades[pick] && b < a1 && t < Math.min(roof(a), roof(b)) && !boxes.some((o) => a < o[2] && b > o[0] && y < o[3] && t > o[1])) kit.panel(wall, rect(a, y, b, t), shades[pick], 0.022);
      a = b + 0.03;
    }
  }
}

const foot = -1.8;
/** The middle of the nave and of the crossing. */
const nave = -1.25,
  crossing = -20.3;

const lancet = (a: number, y: number, w: number, h: number, rows: number, segments = 8): Opening => ({ loop: arch(a, y, w, h, "pointed", segments), glass: lead, frame: sash, frameWidth: 0.09, rows, bar: 0.05, depth: 0.35, reveal: cream });
/** The stone of another colour that frames a window. */
function framed(kit: Kit, wall: Frame, o: Opening, w = 0.24) {
  if (!kit.far) kit.band(wall, o.loop, 0.01, w, 0, 0.05, granite, { bevel: 0.015 });
}
const small = (a: number, y: number, w: number, h: number, columns = 1): Opening => ({ loop: rect(a - w / 2, y, a + w / 2, y + h), glass: ["glass", "#3c464c"], frame: sash, frameWidth: 0.07, columns, bar: 0.07, depth: 0.3, sill: { finish: cream, h: 0.14, out: 0.05, wide: 0.05 } });
const level = (kit: Kit, plan: P2[], y: number, f: Finish) => kit.face(plan.map(([u, v]): P3 => [u, y, v]), f);

/** The wall over the great door: it climbs in steps to a low gable. */
function front(kit: Kit) {
  const wall = facing(0, 15.9);
  const [l, r] = [-10.4, 4.4];
  const top: P2[] = [[r, 23.7], [nave + 3.8, 23.7], [nave + 3.8, 24.4], [nave + 2.9, 24.4], [nave + 2.9, 25.1], [nave, 26.5], [nave - 2.9, 25.1], [nave - 2.9, 24.4], [nave - 3.8, 24.4], [nave - 3.8, 23.7], [nave - 5.4, 23.7], [nave - 5.4, 22.6], [nave - 7, 22.6], [nave - 7, 21.9], [nave - 8.1, 21.9], [nave - 8.1, 21.3], [l, 21.3]];
  const path: P2[] = [[l, foot], [r, foot], ...top];
  const lights = [lancet(nave - 2.1, 10.7, 1, 7.9, 8), lancet(nave, 10.7, 1.1, 9.7, 10), lancet(nave + 2.1, 10.7, 1, 7.9, 8)];
  facade(kit, wall, path, stone, lights);
  for (const o of lights) framed(kit, wall, o);
  mixed(kit, wall, [l, 0, r, 26], [...lights, { loop: rect(-6.6, 0, 4, 10.3) }, { loop: rect(nave - 1.7, 21.5, nave + 1.7, 24.7) }], (a) => Math.max(21.2, Math.min(25 - Math.abs(a - nave) * 0.45, 23.6)));
  const back = facing(0, 14.4, 180);
  kit.panel(back, path.map(([a, b]) => [-a, b]), stone);
  kit.rim(wall, path, -1.5, 0, stone);
  // Copper lies on every step.
  top.slice(1).forEach((q, i) => {
    const p = top[i];
    if (p[0] === q[0]) return;
    const [a, b] = [q[0] - 0.08, p[0] + 0.02];
    kit.slab(wall, [[a, q[1] - 0.05], [b, p[1] - 0.05], [b, p[1] + 0.14], [a, q[1] + 0.14]], -1.6, 0.14, copper, { bevel: 0 });
    kit.face([wall.at(a, q[1] + 0.14, 0.14), wall.at(b, p[1] + 0.14, 0.14), wall.at(b, p[1] + 0.14, -1.6), wall.at(a, q[1] + 0.14, -1.6)], copper);
  });
  // Ribs run up under the outer steps.
  if (!kit.far) for (const [a, h] of [[nave - 5.6, 22.5], [nave - 6.1, 22.5], [nave - 6.6, 22.5], [nave - 8.2, 21.2]]) strip(kit, wall, a - 0.17, foot, a + 0.17, h, 0.16, stone);
  // The low shoulder on the left.
  shell(kit, plot(-13, 11.4, l, 15.5), foot, 12.5, stone);
  flatRoof(kit, plot(-13, 11.4, l, 15.5), 12.5, flat, bronze, { parapet: 0.3, thick: 0.4 });

  // A cross of carved stone: a dove between four small panels.
  if (!kit.far) {
    const [x, y] = [nave, 23.1];
    const arm = (s: number): P2[] => [[-0.42 * s, -1.05 * s], [0, -1.5 * s], [0.42 * s, -1.05 * s], [0.42 * s, -0.42 * s], [1.05 * s, -0.42 * s], [1.6 * s, 0], [1.05 * s, 0.42 * s], [0.42 * s, 0.42 * s], [0.42 * s, 1.05 * s], [0, 1.5 * s], [-0.42 * s, 1.05 * s], [-0.42 * s, 0.42 * s], [-1.05 * s, 0.42 * s], [-1.6 * s, 0], [-1.05 * s, -0.42 * s], [-0.42 * s, -0.42 * s]].map(([a, b]) => [x + a, y + b] as P2);
    kit.slab(wall, arm(1), 0, 0.12, cream, { bevel: 0.03 });
    if (kit.fine) {
      kit.slab(wall, arm(1), 0.12, 0.2, cream, { bevel: 0.02, holes: [arm(0.86)] });
      const diamond = (r: number): P2[] => [[x, y - r], [x + r * 1.1, y], [x, y + r], [x - r * 1.1, y]];
      kit.slab(wall, diamond(0.56), 0.12, 0.21, cream, { bevel: 0.02, holes: [diamond(0.47)] });
      kit.slab(wall, [[x, y - 0.32], [x + 0.1, y - 0.05], [x + 0.4, y + 0.12], [x + 0.12, y + 0.14], [x, y + 0.32], [x - 0.12, y + 0.14], [x - 0.4, y + 0.12], [x - 0.1, y - 0.05]], 0.12, 0.2, cream, { bevel: 0.03 });
      for (const [a, b] of [[0, 1], [0, -1], [1.02, 0], [-1.02, 0]]) kit.slab(wall, circle(x + a, y + b, 0.18, 10), 0.12, 0.2, cream, { bevel: 0.05 });
    }
    for (const s of [-1, 1]) kit.slab(wall, circle(nave + s * 2.1, 20.6, 0.34, kit.sides(18)), 0, 0.09, cream, { bevel: 0.04 });
  }
  porch(kit);
}

const threshold = 2.9;
/** The portal of pink granite with three doors, its terrace and the wide steps. */
function porch(kit: Kit) {
  const wall = facing(0, 16.6);
  const [l, r, top] = [-6.4, 3.8, 10.2];
  const [a0, a1, high] = [-5.1, 2.5, 7.6];
  if (kit.far) {
    kit.panel(wall, rect(l, foot, r, top), granite);
    kit.panel(wall, rect(a0, threshold, a1, high), ["dark", "#2a211c"], 0.02);
    kit.rim(wall, rect(l, foot, r, top), -0.8, 0, granite);
  } else {
    kit.slab(wall, rect(l, foot, r, top), -0.8, 0, granite, { bevel: 0.04, holes: [rect(a0, threshold, a1, high)] });
    const deep = facing(0, 15.95);
    kit.panel(deep, rect(a0, threshold, a1, high), granite);
    [-3.85, nave, 1.35].forEach((a) => {
      kit.panel(deep, rect(a - 0.92, threshold, a + 0.92, 6.5), ["dark", "#2a211c"], 0.01);
      door(kit, deep, a, threshold, 1.8, 3.5, 0.04, { leaves: 2, wood: oak, panels: 4, lights: 0.2 });
    });
    for (const a of [-2.55, 0.05]) box(kit, [a, threshold, 16.2], [0.62, high - threshold, 0.5], granite);
    letters(kit, wall, "HAEC EST DOMUS DEI", nave, 9.05, 0.42, 0.01, cream, { spacing: 0.4 });
    letters(kit, wall, "SAINT-JEAN BERCHMANS", nave, 8.3, 0.42, 0.01, cream, { spacing: 0.3 });
  }
  strip(kit, wall, l - 0.1, top, r + 0.1, top + 0.16, 0.12, copper, -0.75);
  kit.face([wall.at(l - 0.1, top + 0.16, 0.12), wall.at(r + 0.1, top + 0.16, 0.12), wall.at(r + 0.1, top + 0.16, -0.75), wall.at(l - 0.1, top + 0.16, -0.75)], copper);
  const edge = 20.6;
  level(kit, plot(-6, 15.9, 3.5, edge), threshold, granite);
  kit.panel(facing(-6, 0, 270), rect(15.9, foot, edge, threshold), granite);
  kit.panel(facing(3.5, 0, 90), rect(-edge, foot, -15.9, threshold), granite);
  const street = kit.ground(nave, 27) + 0.05,
    count = Math.round((threshold - street) / 0.165);
  steps(kit, facing(0, edge), -5.4, 2.9, threshold, count, (threshold - street) / count, 0.38, granite, 0.03);
  // Blocks step down on either side, each ends in a lamp.
  const reachOut = count * 0.38;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const [v0, v1] = [edge + (reachOut * i) / 4, edge + (reachOut * (i + 1)) / 4 + (i === 3 ? 0.4 : 0)];
      const u = nave + s * (4.55 + i * 0.14);
      box(kit, [u, foot, (v0 + v1) / 2], [0.85, threshold + 0.75 - (i * (threshold - street)) / 4.6 - foot, v1 - v0], granite, { bevel: 0.03 });
    }
    if (kit.far) continue;
    const at: P3 = [nave + s * 4.97, threshold + 0.75 - ((threshold - street) * 3) / 4.6, edge + reachOut - 0.1];
    kit.lathe(at, [[0.17, 0], [0.15, 0.16], [0.07, 0.24], [0.055, 1.5], [0.1, 1.55]], kit.sides(12), copper);
    kit.lathe([at[0], at[1] + 1.55, at[2]], [[0.1, 0], [0.27, 0.3]], 6, ["glass", "#c9c6b4"], { flat: true });
    kit.lathe([at[0], at[1] + 1.85, at[2]], [[0.32, 0], [0.06, 0.16], [0, 0.26]], 6, copper, { flat: true });
  }
  for (const u of [-2.7, 0.2]) handrail(kit, [[u, threshold, edge], [u, street, edge + reachOut]], 0.95, copper, { every: 1.7, r: 0.028, bars: 0.6 });
}

const [tu, tv] = [7.7, 15.2];
/** The tower: a square with its corners cut, and a belfry between boxes of pink granite. */
function tower(kit: Kit) {
  const [w, cut, ring] = [7.5, 1.95, 28];
  const shaft = chamfered(tu, tv, w, w, cut);
  const walls = shaft.map((p, i) => ({ wall: between(p, shaft[(i + 1) % 8]), l: reach(p, shaft[(i + 1) % 8]), main: i % 2 === 0 }));
  walls.forEach(({ wall, l, main }, i) => {
    const seen = i === 0 || i === 2;
    const lights = main && (seen || i === 6) ? [18.7, 10, 3.6].map((y, k) => small(l / 2, y, 0.85, k === 2 ? 1.5 : 1.9)).slice(0, i === 6 ? 1 : 3) : [];
    facade(kit, wall, rect(0, foot, l, ring), stone, lights);
    mixed(kit, wall, [0.1, 0, l - 0.1, ring - 0.4], lights);
    if (kit.far) return;
    // Every edge rises in thin ribs, and the main sides carry bands below the belfry.
    for (const a of main ? [0.16, 0.5, l - 0.5, l - 0.16] : [0.18, l - 0.18]) strip(kit, wall, a - 0.14, foot, a + 0.14, ring, 0.15, stone);
    if (main) for (const y of [21.8, 23.2, 24.6, 26]) strip(kit, wall, 0.7, y, l - 0.7, y + 0.22, 0.12, stone);
  });
  // The dark gutter around the foot of the belfry.
  kit.course(shaft, ring, [[0, -0.2], [0.35, 0.1], [0.35, 0.45], [0.6, 0.6], [0.6, 0.95], [-0.5, 1.35]], bronze, { closed: true });
  const [b0, b1] = [29.2, 39.2];
  const bell = chamfered(tu, tv, 6.8, 6.8, 2.05);
  bell.forEach((p, i) => {
    const q = bell[(i + 1) % 8],
      wall = between(p, q),
      l = reach(p, q),
      m = l / 2;
    if (i % 2 === 0) {
      const [y, h, wide] = [30.6, 7.4, 1.45];
      facade(kit, wall, rect(0, b0, l, b1), stone, [{ loop: rect(m - wide / 2, y, m + wide / 2, y + h), open: true, glass: copper, depth: 0.45 }]);
      if (kit.far) return;
      louvres(kit, wall, m, y, wide, h, "flat", -0.42, copper, 0.42);
      // Plates of copper over the slats draw a long cross.
      for (const [c, b, t, s] of [[0, 0.5, 6.9, 0.2], [0, 5.2, 7.4, 0.42], [0, 2.1, 3.3, 0.36]]) kit.slab(wall, rect(m + c - s, y + b, m + c + s, y + t), -0.3, -0.12, copper, { bevel: 0 });
      for (const s of [-1, 1]) strip(kit, wall, m + s * 1.05 - 0.15, b0, m + s * 1.05 + 0.15, b1, 0.12, stone);
      return;
    }
    kit.panel(wall, rect(0, b0, l, b1), stone);
    const slab = (a: number, y0: number, y1: number, d: number, f: Finish) => {
      box(kit, [wall.at(m, 0, d / 2)[0], y0, wall.at(m, 0, d / 2)[2]], [a, y1 - y0, d], f, { turn: 45 * i, bevel: 0.05, under: true });
    };
    slab(2.3, 29, b1, 0.7, granite);
    slab(1.95, 31.7, 36.5, 1.7, granite);
    slab(2.1, 36.5, 36.7, 1.85, bronze);
  });
  const inner = (s: number, y: number) => ({ y, plan: chamfered(tu, tv, 6.8 * s, 6.8 * s, 2.05 * s) });
  tiers(kit, [inner(1.1, b1 - 0.1), inner(1.1, b1 + 0.3), inner(1.03, b1 + 0.45), inner(0.62, b1 + 1.6), inner(0.12, b1 + 2.1)], copper);
  kit.lathe([tu, b1 + 2.05, tv], [[0.3, 0], [0.14, 0.2], [0.3, 0.42], [0.3, 0.55], [0.12, 0.75]], kit.sides(14), copper);
  cross(kit, facing(tu, tv, 0, b1 + 2.7), 2, copper, { t: 0.12, span: 1.2, at: 0.62, flare: 0.3 });
}

const eave = 14.6;
function body(kit: Kit) {
  // The long walls of the nave, with four tall lights each above a row of small ones.
  const right = facing(9.2, 0, 90),
    left = facing(-11.7, 0, 270);
  const tall = (a: number): Opening => ({ loop: rect(a - 1.15, 8.7, a + 1.15, 13), glass: lead, frame: sash, frameWidth: 0.14, columns: 3, rows: 4, bar: 0.12, depth: 0.3, sill: { finish: cream, h: 0.2, out: 0.08 } });
  const bays = [8.2, 3.1, -2, -7];
  const trio = (a: number) => small(a, 1.4, 2.3, 1.4, 3);
  facade(kit, right, rect(-13, 3.9, 11.1, eave + 0.3), stone, bays.flatMap((v) => [tall(-v), small(-v, 5, 0.75, 0.9)]));
  mixed(kit, right, [-11.2, 4.1, 9.7, 13.8], bays.flatMap((v) => [tall(-v), small(-v, 5, 0.75, 0.9)]));
  facade(kit, right, rect(-13, foot, 11.1, 3.9), rough, bays.map((v) => trio(-v)));
  facade(kit, left, rect(-11.1, foot, 13, eave + 0.3), stone, bays.map((v) => tall(v)));
  if (!kit.far) strip(kit, right, -13, 3.8, 9.8, 4, 0.06, granite);
  const ridge = facing(nave, 0);
  saddle(kit, ridge, 10.45, 14.75, 25.75, -41, 14.5, shingle, { over: 0.55, edge: scarlet, thick: 0.5 });
  // The arms of the cross, each with a gable to the side.
  saddle(kit, facing(0, crossing, 90), 9.3, 15.95, 25.9, -18.3, 15.9, shingle, { over: 0.2, edge: scarlet, thick: 0.4 });
  for (const [v, turn] of [[-11, 0], [-29.6, 180]] as const) {
    const wall = facing(0, v, turn),
      s = turn ? -1 : 1;
    for (const [a, b] of [[9.2, 16.4], [-18.9, -11.7]]) kit.panel(wall, rect(Math.min(s * a, s * b), foot, Math.max(s * a, s * b), 16), stone);
  }
  for (const [wall, middle] of [[facing(16.4, 0, 90), -crossing], [facing(-18.9, 0, 270), crossing]] as const) {
    const lights = [lancet(middle - 1.9, 12, 1, 3.3, 4), lancet(middle, 12.4, 1.15, 4.7, 5), lancet(middle + 1.9, 12, 1, 3.3, 4)];
    const shape: P2[] = [[middle - 9.3, foot], [middle + 9.3, foot], [middle + 9.3, 14.9], [middle + 9.75, 15.3], [middle + 9.75, 16.1], [middle, 26.5], [middle - 9.75, 16.1], [middle - 9.75, 15.3], [middle - 9.3, 14.9]];
    facade(kit, wall, shape, stone, lights);
    mixed(kit, wall, [middle - 9.2, 9.4, middle + 9.2, 26], lights, (a) => 25.8 - Math.abs(a - middle) * 1.07);
    for (const o of lights) framed(kit, wall, o);
    kit.rim(wall, shape, -0.7, 0, stone);
    for (const s of [-1, 1]) {
      const p: P2[] = [[middle + s * 9.95, 15.95], [middle + s * 9.95, 16.3], [middle, 26.85], [middle, 26.4]];
      kit.slab(wall, p, -0.75, 0.16, scarlet, { bevel: 0 });
    }
    if (!kit.far) for (const [a, y, h] of [[0, 19.4, 2.6], [-3.1, 17.4, 1.7], [3.1, 17.4, 1.7]]) strip(kit, wall, middle + a - 0.2, y, middle + a + 0.2, y + h, 0.08, cream);
  }
  // The choir behind the crossing.
  kit.panel(right, rect(29.5, foot, 41, eave + 0.3), stone);
  kit.panel(left, rect(-41, foot, -29.5, eave + 0.3), stone);
  const rear = facing(0, -41, 180);
  kit.panel(rear, [[-9.2, foot], [11.7, foot], [11.7, 14.7], [-nave, 25.6], [-9.2, 14.7]], stone);
}

/** One of the low parts with a flat roof behind a parapet. */
function low(kit: Kit, plan: P2[], h: number, openings: Record<number, (l: number) => Opening[]> = {}) {
  shell(kit, plan, 3.9, h, stone, (i, l) => (kit.far ? [] : (openings[i]?.(l) ?? []).filter((o) => o.loop[0][1] >= 3.9)));
  shell(kit, plan, foot, 3.9, rough, (i, l) => (kit.far ? [] : (openings[i]?.(l) ?? []).filter((o) => o.loop[0][1] < 3.9)));
  flatRoof(kit, plan, h, flat, bronze, { parapet: 0.45, thick: 0.4 });
}

/** The way in from a side street: a deep porch with cut corners, an eight-sided window and a door under a copper hood. */
function sidePorch(kit: Kit, plan: P2[], face: number) {
  const top = 9;
  low(kit, plan, top);
  const [p, q] = [plan[face], plan[face + 1]],
    wall = between(p, q),
    l = reach(p, q),
    m = l / 2;
  kit.slab(wall, [[0, foot], [l, foot], [l, top + 0.12], [m + 1.6, top + 0.35], [m, top + 1.2], [m - 1.6, top + 0.35], [0, top + 0.12]], -0.5, 0.12, stone, { bevel: 0, back: true });
  mixed(kit, wall.move(0, 0, 0.12), [0, -1, l, 9], [{ loop: rect(m - 1.2, 4.2, m + 1.2, 7) }, { loop: rect(m - 2, -1, m + 2, 3.6) }]);
  for (const s of [-1, 1]) kit.slab(wall, [[m, top + 1.15], [m, top + 1.35], [m + s * 1.7, top + 0.45], [m + s * 1.7, top + 0.28]], -0.55, 0.2, bronze, { bevel: 0 });
  const ground = kit.ground(...(([u, , v]) => [u, v] as P2)(wall.at(m, 0, 1)));
  const eight: P2[] = [[m - 0.42, 4.4], [m + 0.42, 4.4], [m + 0.95, 5], [m + 0.95, 6.1], [m + 0.42, 6.75], [m - 0.42, 6.75], [m - 0.95, 6.1], [m - 0.95, 5]];
  kit.panel(wall, eight, lead, 0.14);
  if (!kit.far) {
    kit.slab(wall, eight.map(([a, b]) => [m + (a - m) * 1.28, 5.58 + (b - 5.58) * 1.24]), 0.12, 0.2, granite, { bevel: 0.02, holes: [eight] });
    for (const [a, b] of [[0, 4], [1, 5], [2, 6], [3, 7]]) kit.tube([wall.at(...eight[a], 0.17), wall.at(...eight[b], 0.17)], 0.04, sash, 4);
  }
  kit.slab(wall, rect(m - 1.6, foot, m + 1.6, ground + 3.4), 0.12, 0.28, granite, { bevel: 0.02 });
  kit.panel(wall, rect(m - 0.9, ground + 0.12, m + 0.9, ground + 2.35), oak, 0.3);
  if (!kit.far) door(kit, wall, m, ground + 0.12, 1.8, 2.23, 0.31, { leaves: 2, wood: oak, panels: 3, lights: 0.2 });
  kit.slab(wall, rect(m - 2.2, ground + 3.4, m + 2.2, ground + 3.62), 0.1, 1.2, copper, { bevel: 0.03, back: true });
  kit.face([wall.at(m - 2.2, ground + 3.63, 1.18), wall.at(m + 2.2, ground + 3.63, 1.18), wall.at(m + 2.2, ground + 3.8, 0.12), wall.at(m - 2.2, ground + 3.8, 0.12)], copper);
  kit.face([wall.at(m + 2.2, ground + 3.4, 1.2), wall.at(m - 2.2, ground + 3.4, 1.2), wall.at(m - 2.2, ground + 3.4, 0.12), wall.at(m + 2.2, ground + 3.4, 0.12)], copper);
}

function lowParts(kit: Kit) {
  const four = (a: number) => small(a, 5.8, 4.2, 1.7, 4),
    three = (a: number) => small(a, 1.4, 2.4, 1.5, 3);
  sidePorch(kit, [[16.45, -14.5], [20, -14.5], [21, -16], [21, -24.3], [19.6, -25.7], [16.45, -25.7]], 2);
  sidePorch(kit, [[-22.6, -15], [-18.95, -15], [-18.95, -25.7], [-22.2, -25.7], [-23.7, -24.4], [-23.7, -16.3]], 4);
  low(kit, plot(9.25, -13.2, 16.3, -9.8), 7.4, { 0: (l) => [small(l / 2, 1.3, 1.2, 1.6)], 1: () => [small(1.8, 1.5, 2, 1.5, 2)] });
  low(kit, plot(-18.8, -13.2, -11.75, -8.7), 7.4, { 3: () => [small(1.8, 1.5, 2, 1.5, 2)] });
  low(kit, plot(9.25, -37.5, 16.4, -29.65), 8.6, { 1: (l) => [four(l / 2 + 0.3), three(l / 2 + 1)], 2: (l) => [three(l / 2)] });
  low(kit, plot(-18.8, -42.3, 11, -37.6), 8.45, { 1: (l) => [three(l / 2)], 2: () => [6, 13, 20, 26].flatMap((a) => [three(a), small(a, 5.8, 2.4, 1.6, 3)]) });
  low(kit, plot(-18.85, -37.7, -11.75, -29.65), 8.4, { 3: () => [four(4)] });
}

/** The rectory of the same stone under a low roof, and the passage that leads to it. */
function rectory(kit: Kit) {
  low(kit, plot(-23, -0.25, -11.75, 10.1), 6.6, { 0: () => [small(3, 4, 1.1, 1.7), small(6, 4, 1.1, 1.7), small(9, 4, 1.1, 1.7), small(6, 0.9, 1.4, 2.3)], 2: () => [small(3, 4, 1.1, 1.7), small(8, 4, 1.1, 1.7)] });
  const [u0, v0, u1, v1, top] = [-43.7, -4.6, -22.9, 13.6, 11.9];
  const rows = (list: number[]) => list.flatMap((a) => [1.7, 5.3, 8.9].map((y) => small(a, y, 1.05, 1.8)));
  const sides = around((u0 + u1) / 2, (v0 + v1) / 2, u1 - u0, v1 - v0);
  sides.forEach(({ wall, half }, i) => facade(kit, wall, rect(-half, foot, half, top), stone, rows(i % 2 ? [-6.8, -2.3, 2.3, 6.8] : i ? [-8.5, -5.2, -1.8, 1.8, 5.2, 8.5] : [-8.4, -5.2, 5.2, 8.4])));
  // The bay in the middle of the front rises over the eaves in a stepped gable.
  const wall = facing(-33.4, v1);
  const shape: P2[] = [[-3.4, foot], [3.4, foot], [3.4, 13.1], [2.3, 13.1], [2.3, 13.8], [0, 14.7], [-2.3, 13.8], [-2.3, 13.1], [-3.4, 13.1]];
  const bay = wall.move(0, 0, 0.35);
  facade(kit, bay, shape, stone, [...[-1.7, 1.7].flatMap((a) => [5.3, 8.9].map((y) => small(a, y, 1.05, 1.8))), small(0, 11.9, 0.5, 1)]);
  kit.rim(bay, shape, -1.2, 0, stone);
  kit.panel(facing(-33.4, v1 - 0.85, 180), shape.map(([a, b]) => [-a, b]), stone);
  if (!kit.far) {
    door(kit, bay, 0, 0.6, 1.5, 2.5, 0.06, { leaves: 2, wood: oak, panels: 3, lights: 0.3 });
    kit.slab(bay, rect(-1.5, 3.3, 1.5, 3.5), 0, 0.9, bronze, { bevel: 0, back: true });
    kit.face([bay.at(-1.5, 3.51, 0.9), bay.at(1.5, 3.51, 0.9), bay.at(1.5, 3.51, 0), bay.at(-1.5, 3.51, 0)], bronze);
    steps(kit, bay, -1.2, 1.2, 0.6, 3, 0.18, 0.32, granite);
  }
  const grown = (d: number) => plot(u0 - d, v0 - d, u1 + d, v1 + d);
  tiers(kit, [{ y: top - 0.25, plan: grown(-0.05) }, { y: top - 0.2, plan: grown(0.65) }, { y: top + 0.1, plan: grown(0.7) }], copper, { lid: false });
  tiers(kit, [{ y: top + 0.1, plan: grown(0.7) }, { y: 14.5, plan: grown(-3.4) }], shingle, { lid: false });
  level(kit, grown(-3.4), 14.48, flat);
  if (!kit.far) {
    kit.course(grown(-3.4), 14.45, [[0.05, 0], [0.05, 0.15], [-0.2, 0.15], [-0.2, 0]], copper, { closed: true });
    row(-38, -28, 10, (u) => box(kit, [u, 13.6, 1], [1.4, 2.5, 0.9], stone, { top: cream }), true);
  }
}

export const berchmans: Site = {
  name: "Église Saint-Jean-Berchmans",
  roofs: [230],
  origin: [536, -312],
  degrees: 303.1,
  radius: 49,
  build(kit) {
    front(kit);
    tower(kit);
    body(kit);
    lowParts(kit);
    rectory(kit);
  },
};
