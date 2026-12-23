import type { Site } from "./index.ts";
import {
  arch,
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
import { door, flatRoof, handrail, pave, plot, row, shell, steps, windows } from "./parts.ts";

const rubble: Finish = ["rockface", "#b0aea7"];
const smooth: Finish = ["limestone", "#aeaba4"];
const white: Finish = ["paint", "#dbd6c9"];
const concrete: Finish = ["limestone", "#a19d94"];
const marker: Finish = ["limestone", "#d2cfc6"];
const cedar: Finish = ["boards", "#a6743f"];
const steel: Finish = ["paint", "#6b2a26"];
const blue: Finish = ["paint", "#4d718c"];
const night: Finish = ["glass", "#1a222b"];
const day: Finish = ["glass", "#3a4b60"];
const shingles: Finish = ["shingle", "#6d777a"];
const pale: Finish = ["gravel", "#a2a7a5"];
const felt: Finish = ["gravel", "#77756f"];
const bell: Finish = ["metal", "#33332c"];

const face = 20.5;
const right = 2;
const left = -15.6;
const crest = 15.05;
const bend = -6.9;
const eave = 5.95;
const terrace = 1.72;
const slope = (crest - eave) / (bend - left);
const fall = (u: number) => Math.min(crest, eave + (u - left) * slope);

/** Split stones that stand out of a wall and catch the light. */
function split(kit: Kit, wall: Frame, [a0, b0, a1, b1]: number[], count: number, inside: (a: number, b: number) => boolean = () => true) {
  if (kit.far) return;
  const chance = (i: number, k: number) => {
    const x = Math.sin(i * 127.1 + k * 311.7 + a0 * 17.3) * 43758.5453;
    return x - Math.floor(x);
  };
  const course = 4.2 / 13;
  for (let i = 0; i < count; i++) {
    const w = 0.22 + 0.4 * chance(i, 1),
      h = course * (0.34 + 0.4 * chance(i, 2)),
      a = a0 + w / 2 + (a1 - a0 - w) * chance(i, 3),
      b = b0 + course * Math.floor(((b1 - b0) / course) * chance(i, 4)) + course * 0.18;
    if (![-1, 1].every((s) => inside(a + (s * w) / 2, b - 0.1) && inside(a + (s * w) / 2, b + h + 0.1))) continue;
    const tone: Finish = ["limestone", ["#c9c7bf", "#b9b6ad", "#a3a19b"][Math.floor(3 * chance(i, 5))]];
    const block: P2[] = [[a - w / 2, b], [a + w / 2, b + 0.02], [a + w / 2 - 0.03, b + h], [a - w / 2 + 0.02, b + h - 0.02]];
    if (kit.fine) kit.slab(wall, block, 0, 0.03 + 0.05 * chance(i, 6), tone, { bevel: 0.02 });
    else kit.panel(wall, block, tone, 0.03);
  }
}

function facade(kit: Kit) {
  const F = facing(0, face);
  const entry = rect(-14.9, terrace, -2.1, 4.85);
  const round = circle(-6.7, 9.4, 0.98, kit.sides(40));
  kit.wall(F, [[left, -1.5], [right, -1.5], [right, crest + 0.1], [bend, crest + 0.1], [left, eave + 0.1]], rubble, [
    { loop: entry, open: true, depth: 1, reveal: smooth },
    { loop: round, depth: 0.45, reveal: smooth, glass: day, frame: white, columns: 5, rows: 5, bar: 0.1, frameWidth: 0.12 },
  ]);
  kit.band(F, round, 0.01, 0.14, 0, 0.06, smooth, { closed: true });
  if (!kit.far) {
    // Four plain stones point at the round window and small crosses stand on either side.
    for (const s of [-1, 1]) {
      kit.slab(F, rect(-6.7 + s * 1.62 - 0.16, 8.9, -6.7 + s * 1.62 + 0.16, 9.95), 0, 0.12, marker);
      kit.slab(F, rect(-6.9, 9.4 + s * 1.62 - 0.22, -6.5, 9.4 + s * 1.62 + 0.22), 0, 0.12, marker);
    }
    for (const a of [-11.8, -9.9, -3.55, -1.75]) {
      kit.slab(F, rect(a - 0.05, 7.35, a + 0.05, 8.1), 0, 0.07, marker, { bevel: 0.01 });
      kit.slab(F, rect(a - 0.22, 7.72, a + 0.22, 7.82), 0, 0.07, marker, { bevel: 0.01 });
    }
  }
  split(kit, F, [left, 5.4, right, crest], 720, (a, b) => b < fall(a) - 0.1 && Math.hypot(a + 6.7, b - 9.4) > 1.9);
  split(kit, F, [-2, 0.4, right, 5.4], 70);
  // The gable stands clear of the roof under a thin metal edge.
  const line: P2[] = [[left - 0.05, eave + 0.05], [bend, crest + 0.1], [right, crest + 0.1]];
  kit.band(F, line, 0, 0.09, -0.5, 0.07, ["paint", "#5b3a35"]);
  const B = facing(0, face - 0.45, 180);
  kit.panel(B, [[-right, crest - 0.6], [-right, crest + 0.1], [-bend, crest + 0.1], [-left, eave + 0.1], [-left, eave - 0.8]], rubble);
  // Screens of cedar slats, three pairs of doors and a notice board under the canopy.
  const deep = -0.9;
  kit.panel(F, entry, night, deep);
  kit.slab(F, rect(-14.9, 4.55, -2.1, 4.85), deep, deep + 0.16, cedar);
  kit.slab(F, rect(-14.9, terrace, -2.1, terrace + 0.16), deep, deep + 0.16, concrete);
  row(-14.8, -9.9, kit.far ? 0.8 : 0.2, (a) => kit.block(F, a, kit.far ? 0.4 : 0.075, terrace, 4.6, deep, deep + 0.18, cedar, 0));
  for (const a of [-14.85, -12.35, -9.8, -3.05, -2.18]) kit.block(F, a, 0.16, terrace, 4.6, deep, deep + 0.22, cedar);
  kit.panel(F, rect(-3, terrace, -2.2, 4.6), cedar, deep + 0.04);
  if (!kit.far) kit.slab(F, rect(-2.95, 3.05, -2.25, 4.2), deep, deep + 0.14, white);
  for (let i = 0; i < 6; i++) {
    const w = 6.6 / 6,
      a = -9.72 + w * (i + 0.5);
    const lights = kit.far ? [] : [-1, 1].map((s) => rect(a + s * 0.24 - 0.11, terrace + 0.75, a + s * 0.24 + 0.11, 4.35));
    kit.slab(F, rect(a - w / 2 + 0.015, terrace + 0.04, a + w / 2 - 0.015, 4.58), deep, deep + 0.09, cedar, { holes: lights, bevel: 0.01 });
    if (kit.fine) {
      const x = a + (i % 2 ? -1 : 1) * (w / 2 - 0.1);
      kit.tube([F.at(x, 2.7, deep + 0.1), F.at(x, 2.72, deep + 0.17), F.at(x, 3.05, deep + 0.17), F.at(x, 3.07, deep + 0.1)], 0.014, ["metal", "#2b2520"], 6);
    }
  }
  // The canopy runs past the low corner.
  kit.slab(F, rect(-16.4, 4.95, -1.6, 5.18), -0.1, 1.95, white, { bevel: 0.04, back: true });
  kit.face([F.at(-16.4, 4.95, -0.1), F.at(-1.6, 4.95, -0.1), F.at(-1.6, 4.95, 1.95), F.at(-16.4, 4.95, 1.95)], white);
  kit.slab(F, rect(-16.5, 5.18, -1.5, 5.26), -0.1, 2.05, ["paint", "#5d5a55"]);
  kit.face([F.at(-16.5, 5.26, 2.05), F.at(-1.5, 5.26, 2.05), F.at(-1.5, 5.26, 0), F.at(-16.5, 5.26, 0)], felt);
}

/** Eleven bays along the right wall repeat one frame of white concrete lights. */
function lights(kit: Kit) {
  const near = 20.05;
  const wall = between([right, near], [right, -30]);
  const bay = 4.55,
    module = 2.36,
    top = 14.35;
  const annex = 6.6;
  kit.wall(between([right, face], [right, near]), rect(0, -1.5, face - near, crest + 0.1), rubble);
  for (let k = 0; k < 11; k++) {
    const middle = near - 17.95 + k * bay,
      behind = near - middle < -10;
    const holes: P2[][] = [];
    const floor = behind ? annex : 0.1;
    for (let m = 0; m < 6; m++) {
      const y1 = top - m * module;
      for (let i = 0; i < 4; i++) {
        const a = middle + [-1.42, -0.49, 0.49, 1.42][i];
        const w = 0.78;
        for (const half of [0, 1]) {
          const t = y1 - (half ? module / 2 : 0),
            b = t - module / 2 + 0.13;
          if (b < floor || (k === 0 && t < 3.6)) continue;
          holes.push(!half && i % 2 === 0 ? arch(a, b, w, t - b, "round", kit.sides(14)) : rect(a - w / 2, b, a + w / 2, t));
        }
      }
    }
    const from = Math.max(0, middle - bay / 2),
      to = Math.min(near + 30, middle + bay / 2);
    kit.panel(wall, rect(from, behind ? 6 : -1.5, to, top + 0.15), white, 0, holes);
    kit.panel(wall, rect(middle - 1.9, behind ? 6 : 0, middle + 1.9, top), day, -0.2);
    if (!kit.far) for (const hole of holes) kit.rim(wall, hole, -0.2, 0, white, { inward: true });
    // Broad piers part the bays and a slimmer one splits each.
    if (k < 10) kit.block(wall, middle + bay / 2, 0.62, behind ? 6 : -1.5, top + 0.15, 0, 0.14, white, 0.03);
    kit.block(wall, middle, 0.16, k === 0 ? 2.6 : behind ? 6 : 0, top, 0, 0.08, white, 0.02);
    for (const s of [-1, 1])
      kit.lathe(wall.at(middle + s * 1.05, 14.7, -0.2), [[0, 0], [0.92, 0], [0.98, 0.06], [0.98, 0.3], [0.9, 0.36], [0, 0.4]], kit.sides(32), white);
  }
  kit.slab(wall, rect(0, 14.5, near + 30, 15), -0.3, 0.12, white);
  // A curved canopy over the side door in the first bay.
  const at = near - 17.95;
  kit.slab(wall, rect(at - 1.95, 2.45, at + 1.95, 3.35), 0, 0.12, white);
  const edge: P3[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = Math.PI * (i / 12);
    edge.push(wall.at(at - 2.05 * Math.cos(t), 2.42, 1.15 * Math.sin(t)));
  }
  const green: Finish = ["paint", "#3a4a44"];
  kit.face([...edge].reverse(), white);
  kit.face(edge.map(([u, y, v]): P3 => [u, y + 0.2, v]), green);
  for (let i = 0; i < 12; i++) {
    const [p, q] = [edge[i], edge[i + 1]];
    kit.face([p, q, [q[0], q[1] + 0.2, q[2]], [p[0], p[1] + 0.2, p[2]]], green);
  }
  kit.panel(wall, rect(at - 1.9, 0, at + 1.9, 2.42), night, 0.02);
  row(at - 1.85, at - 0.3, 0.2, (a) => kit.block(wall, a, 0.08, 0, 2.42, 0.02, 0.14, cedar, 0));
  door(kit, wall, at + 0.8, 0.05, 1.9, 2.3, 0.03, { leaves: 2, wood: cedar, lights: 0.6, panels: 1 });
  kit.panel(wall, rect(0, -1.5, near + 30, 0.35), concrete, 0.16);
}

function roof(kit: Kit) {
  const v0 = -30,
    v1 = face - 0.4;
  const p = (u: number, y: number, v: number): P3 => [u, y, v];
  kit.face([p(bend, crest - 0.12, v1), p(right, crest - 0.08, v1), p(right, crest - 0.08, v0), p(bend, crest - 0.12, v0)], pale);
  const low = left - 0.45,
    lowY = eave - 0.45 * slope;
  kit.face([p(low, lowY, v1), p(bend, crest - 0.12, v1), p(bend, crest - 0.12, v0), p(low, lowY, v0)], shingles);
  const L = facing(low, (v0 + v1) / 2, -90),
    half = (v1 - v0) / 2;
  kit.slab(L, rect(-half, lowY - 0.22, half, lowY), -0.6, 0.05, white);
  if (!kit.far) {
    kit.tube([p(bend, crest - 0.1, v0), p(bend, crest - 0.1, v1)], 0.07, white, 6);
    row(v0, v1, 4.5, (v) => {
      kit.block(facing(0.2, v), 0, 0.5, crest - 0.1, crest + 0.3, -0.25, 0.25, ["paint", "#c4c8c6"]);
      kit.lathe([-4.2, crest - 0.1, v + 1.6], [[0.1, 0], [0.1, 0.35], [0.2, 0.38], [0, 0.5]], 10, white);
    });
    // Red metal treads climb the slope behind the gable.
    row(left + 0.6, bend - 0.2, 0.72, (u) => {
      const y = fall(u) - 0.12;
      kit.block(facing(u, 19.55), 0, 0.5, y - 0.3, y + 0.42, -0.45, 0.45, steel);
    });
  }
  const R = facing(0, v0, 180);
  kit.wall(R, [[-right, 6], [-left, 6], [-bend, crest - 0.1], [-right, crest - 0.05]], rubble);
}

const sash = (more: Partial<Opening> = {}): Omit<Opening, "loop"> => ({
  depth: 0.25,
  reveal: smooth,
  glass: night,
  frame: white,
  columns: 2,
  rows: 2,
  sill: { finish: smooth },
  ...more,
});

function wings(kit: Kit) {
  // Along the lane a strip of windows sits right under the eave.
  const wall = between([-15.35, -11.1], [-15.35, 15.1]),
    l = 26.2;
  kit.wall(wall, rect(0, -1.5, l, 4.35), rubble, windows(1, l - 1, 7, 0.9, 1.2, 1.3, "flat", sash()));
  kit.wall(wall.move(0, 0, 0.12), rect(0, 4.35, l, 5.75), white, windows(0.2, l - 0.2, 18, 4.5, 1.2, 1, "flat", { depth: 0.12, glass: day, frame: white, frameWidth: 0.05, reveal: white }));
  kit.face([wall.at(0, 4.35, 0), wall.at(l, 4.35, 0), wall.at(l, 4.35, 0.12), wall.at(0, 4.35, 0.12)].reverse(), white);
  // The low aisle at the rear wraps around both sides.
  const aisle: P2[] = [[-17.75, -11.1], [-15.35, -11.1], [-15.35, -30], [2, -30], [2, -11.3], [5.15, -11.3], [5.15, -29.9], [2.7, -29.9], [2.7, -34.7], [-17.75, -34.7]];
  aisle.forEach((p, i) => {
    if (i > 0 && i < 4) return;
    const q = aisle[(i + 1) % aisle.length],
      w = between(p, q),
      length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const holes =
      i === 5 ? windows(0.8, length - 0.8, 7, 1.1, 1.5, 3.9, "flat", sash({ rows: 4, glass: day })) : i === 9 ? windows(1, length - 1, 8, 3.6, 1.6, 1.3, "flat", sash()) : length > 5 ? windows(1, length - 1, 5, 3, 1.2, 1.8, "flat", sash()) : [];
    kit.wall(w, rect(0, -1.5, length, 6.55), rubble, holes);
    kit.slab(w, rect(0, 6.35, length, 6.62), -0.3, 0.1, white);
  });
  const lid = (u0: number, v0: number, u1: number, v1: number, y: number, f = felt) =>
    kit.face([[u0, y, v1], [u1, y, v1], [u1, y, v0], [u0, y, v0]], f);
  lid(-17.75, -34.7, -15.35, -11.1, 6.5);
  lid(-15.35, -34.7, 2.7, -30, 6.5);
  lid(2, -29.9, 5.15, -11.3, 6.5);
  // A lower passage leads to the parish hall.
  const passage = plot(-6.4, -41.2, 2.7, -34.7);
  shell(kit, passage, -1.5, 5.4, rubble, (i, length) => (i === 1 ? windows(0.6, length - 0.6, 3, 1, 1.4, 2.6, "flat", sash()) : i === 3 ? windows(0.6, length - 0.6, 3, 1.6, 1.2, 1.8, "flat", sash()) : []), [0, 2]);
  flatRoof(kit, passage, 5.7, felt, white, { parapet: 0.15, thick: 0.25 });
  const hall = plot(-13.5, -54.7, 4.85, -41.1);
  shell(kit, hall, -1.5, 8, rubble, (i, length) =>
    [1.1, 4.5].flatMap((y) => windows(0.9, length - 0.9, i % 2 ? 5 : 7, y, 1.5, 1.8, "flat", sash())),
  );
  if (!kit.far) for (const [i, p] of hall.entries()) {
    const q = hall[(i + 1) % 4];
    kit.slab(between(p, q), rect(0, 3.75, Math.hypot(q[0] - p[0], q[1] - p[1]), 3.95), 0, 0.07, smooth);
  }
  flatRoof(kit, hall, 8.1, felt, smooth, { parapet: 0.2, thick: 0.3 });
  shell(kit, plot(-2.2, -42.6, -1, -41.4), 7.8, 9.5, ["brick", "#84635a"]);
  flatRoof(kit, plot(-2.2, -42.6, -1, -41.4), 9.5, ["dark", "#171616"], smooth, { parapet: 0.2, thick: 0.2 });
  if (!kit.far) row(-52, -43, 3, (v) => [-9, -4, 1].forEach((u) => kit.lathe([u, 7.9, v], [[0.12, 0], [0.12, 0.4], [0.25, 0.42], [0, 0.6]], 8, ["metal", "#3e3f3e"])));
}

/** Two stone prongs hold a red steel frame full of bells. */
function tower(kit: Kit) {
  const [u0, u1, v0, v1] = [-15.7, -11.1, 15.1, 17.5];
  const [a0, a1] = [-14.2, -12.6];
  const foot = 16.8,
    top = 27.05;
  const plan = plot(u0, v0, u1, v1);
  const c = (u0 + u1) / 2,
    half = (u1 - u0) / 2;
  for (const [v, turn] of [[v1, 0], [v0, 180]] as const) {
    const [p, q] = turn ? [c - a1, c - a0] : [a0 - c, a1 - c];
    kit.panel(facing(c, v, turn), [[-half, -1.5], [half, -1.5], [half, top], [q, top], [q, foot], [p, foot], [p, top], [-half, top]] as P2[], rubble);
  }
  for (const [v, turn] of [[v1, 0], [v0, 180]] as const)
    split(kit, facing(c, v, turn), [-half, 0, half, top], 420, (a, b) => b < foot - 0.7 || Math.abs(a) > 0.95);
  for (const [p, q] of [[1, 2], [3, 0]]) split(kit, between(plan[p], plan[q]), [0, 0, v1 - v0, top], 230);
  for (const [p, q] of [[1, 2], [3, 0]]) kit.wall(between(plan[p], plan[q]), rect(0, -1.5, v1 - v0, top), rubble);
  kit.wall(between([a0, v1], [a0, v0]), rect(0, foot, v1 - v0, top), smooth);
  kit.wall(between([a1, v0], [a1, v1]), rect(0, foot, v1 - v0, top), smooth);
  kit.face([[a0, foot, v1], [a1, foot, v1], [a1, foot, v0], [a0, foot, v0]], smooth);
  for (const [p, q] of [[u0, a0], [a1, u1]]) flatRoof(kit, plot(p, v0, q, v1), top, ["paint", "#4a3a37"], ["paint", "#58302c"], { parapet: 0.05, thick: 0.1, out: 0.07, h: 0.12 });
  frame(kit, [a0 - 0.02, a1 + 0.02], [v0 - 0.25, v1 + 0.28]);
}
function frame(kit: Kit, [a0, a1]: P2, [b0, b1]: P2) {
  const spring = 33.3,
    c = (a0 + a1) / 2,
    r = (a1 - a0) / 2 - 0.08,
    foot = 16.2;
  const bar = (p: P3, q: P3, w = 0.09) => {
    if (!kit.far) {
      kit.tube([p, q], w, steel, 4);
      return;
    }
    // From the air the posts are plain strips.
    if (p[0] === q[0] && p[2] === q[2])
      for (const turn of [0, 90, 180, 270]) kit.panel(facing(p[0], p[2], turn), rect(-0.12, p[1], 0.12, q[1]), steel, 0.12);
  };
  for (const v of [b0, b1]) {
    for (const u of [c - r, c + r]) bar([u, foot, v], [u, spring, v]);
    if (kit.far) continue;
    const bow = Array.from({ length: 13 }, (_, i): P3 => {
      const t = (Math.PI * i) / 12;
      return [c - r * Math.cos(t), spring + r * Math.sin(t) * 1.05, v];
    });
    kit.tube(bow, 0.09, steel, 6);
    kit.tube(bow.map(([u, y, w]): P3 => [c + (u - c) * 0.72, spring + (y - spring) * 0.72, w]), 0.045, steel, 5);
  }
  // A curved hood over the uppermost bell.
  const n = kit.far ? 4 : 12;
  for (let i = 0; i < n; i++) {
    const p = (k: number, v: number, over = 0.06): P3 => {
      const t = (Math.PI * k) / n;
      return [c - (r + over) * Math.cos(t), spring + (r + over) * 1.05 * Math.sin(t), v];
    };
    kit.face([p(i, b1 + 0.05), p(i + 1, b1 + 0.05), p(i + 1, b0 - 0.05), p(i, b0 - 0.05)], steel);
    kit.face([p(i, b1, 0), p(i + 1, b1, 0), p(i + 1, b0, 0), p(i, b0, 0)].reverse(), steel);
  }
  const middle = (b0 + b1) / 2;
  const levels = [17.6, 20.4, 23.1, 25.7, 28.2, 30.5, 32.6];
  levels.forEach((y, i) => {
    const size = 0.76 - i * 0.05;
    kit.lathe([c, y - size * 0.75, middle + (i % 2 ? -0.35 : 0.35)], [[size, 0], [size * 0.93, size * 0.12], [size * 0.7, size * 0.55], [size * 0.55, size * 1.1], [size * 0.4, size * 1.4], [0, size * 1.5]], kit.sides(18), bell);
    if (kit.far) return;
    const h = y + size * 0.85;
    for (const u of [c - r, c + r]) kit.tube([[u, h, b0], [u, h, b1]], 0.05, steel, 4);
    for (const v of [b0, b1]) kit.tube([[c - r, h, v], [c + r, h, v]], 0.05, steel, 4);
    kit.tube([[c - r, h, middle], [c + r, h, middle]], 0.07, steel, 4);
    if (kit.fine) for (const u of [c - r, c + r]) kit.tube([[u, h, b0], [u, h - 1.3, b1]], 0.03, steel, 4);
  });
  if (kit.fine) row(foot + 0.3, spring, 0.42, (y) => kit.tube([[c - 0.2, y, b0 + 0.05], [c + 0.2, y, b0 + 0.05]], 0.015, steel, 4));
  if (!kit.far) {
    // A cross on a tall mast at the rear of the frame.
    const v = b0 + 0.1;
    kit.tube([[c, spring + r, v], [c, 40.2, v]], 0.05, steel, 6);
    kit.tube([[c - 0.75, 38.7, v], [c + 0.75, 38.7, v]], 0.05, steel, 6);
    for (const [u, y] of [[c - 0.75, 38.7], [c + 0.75, 38.7]]) kit.tube([[u, y - 0.2, v], [u, y + 0.2, v]], 0.04, steel, 5);
    kit.tube(circle(c, 38.7, 0.34, 17).concat([[c + 0.34, 38.7]]).map(([u, y]): P3 => [u, y, v]), 0.03, steel, 5);
  }
}

function lamp(kit: Kit, u: number, v: number, y: number) {
  if (kit.far) return;
  kit.lathe([u, y - 0.4, v], [[0.14, 0], [0.12, 0.5], [0.07, 0.6], [0.07, 3.6], [0, 3.6]], 10, blue);
  const globe = (a: number, b: number, h: number) =>
    kit.lathe([a, h, b], Array.from({ length: 9 }, (_, i): P2 => [0.24 * Math.sin((Math.PI * i) / 8), 0.24 - 0.24 * Math.cos((Math.PI * i) / 8)]), kit.sides(16), ["paint", "#e6e3da"]);
  globe(u, v, y + 3.3);
  for (const s of [-1, 1]) {
    kit.tube([[u, y + 2.75, v], [u + s * 0.55, y + 2.75, v], [u + s * 0.55, y + 3.05, v]], 0.045, blue, 6);
    globe(u + s * 0.55, v, y + 3.05);
  }
}

/** The raised terrace, its two flights and the lamps beside them. */
function approach(kit: Kit) {
  const end = 30,
    half = 6.4,
    c = -6.9;
  const edge = plot(-14.6, face - 0.95, 1.2, end);
  shell(kit, edge, -1, terrace, ["rubble", "#8b8880"], undefined, [0, 2]);
  kit.wall(facing(c, end), rect(-7.7, -1, 8.1, terrace), concrete);
  const level = (u0: number, u1: number, v0: number, v1: number, y: number) =>
    kit.face([[u0, y, v1], [u1, y, v1], [u1, y, v0], [u0, y, v0]], concrete);
  level(-14.6, 1.2, face - 0.95, end, terrace);
  const F = facing(c, end);
  const foot = kit.ground(c, 34.4) + 0.04;
  steps(kit, F, -half, half, terrace, 4, 0.165, 0.34, concrete);
  const mid = terrace - 4 * 0.165;
  kit.slab(F, rect(-half - 0.2, -1, half + 0.2, mid), 0, 3, concrete);
  level(c - half, c + half, end + 0.1, end + 3, mid);
  steps(kit, F.move(0, 0, 3), -half, half, mid, 6, (mid - foot) / 6, 0.34, concrete);
  for (const s of [-1, 1]) {
    kit.block(F, s * (half + 0.35), 0.55, -1, terrace + 0.02, -0.2, 0.9, ["rubble", "#8b8880"], 0.03);
    kit.block(F, s * (half + 0.35), 0.55, -1, mid + 0.02, 0.9, 3.4, ["rubble", "#8b8880"], 0.03);
    handrail(kit, [F.at(s * 4.4, terrace, -0.3), F.at(s * 4.4, mid, 1.75), F.at(s * 4.4, mid, 2.9), F.at(s * 4.4, foot, 4.8)], 0.95, blue, { every: 1.4, r: 0.03, bars: 0 });
    handrail(kit, [F.at(s * 4.4, terrace - 0.35, -0.3), F.at(s * 4.4, mid - 0.35, 1.75), F.at(s * 4.4, mid - 0.35, 2.9), F.at(s * 4.4, foot - 0.35, 4.8)], 0.95, blue, { every: 9, r: 0.02 });
    lamp(kit, c + s * 7.6, 29, kit.ground(c + s * 7.6, 29) + 0.3);
    lamp(kit, c + s * 7.6, 35.4, kit.ground(c + s * 7.6, 35.4));
  }
}

export const gregoire: Site = {
  name: "Église Saint-Grégoire-le-Grand",
  roofs: [311],
  origin: [339.217, -731.77],
  degrees: -57.72,
  radius: 57,
  build(kit) {
    facade(kit);
    lights(kit);
    roof(kit);
    wings(kit);
    tower(kit);
    approach(kit);
    pave(kit, [-13.3, 35, -0.5, 39.5], concrete, [2.1, 1.5]);
  },
};
