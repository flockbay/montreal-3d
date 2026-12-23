import type { Site } from "./index.ts";
import { between, facing, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "./kit.ts";
import { box, cross, door, handrail, letters, pave, plot, row, steps, tiers, vent } from "./parts.ts";

const stone: Finish = ["yellowbrick", "#a19179"];
const beds: Finish[] = ["#aa9b81", "#958772", "#a18e70", "#887c6a", "#b0a38c", "#9c8468"].map((c) => ["limestone", c]);
const shingles: Finish = ["shingle", "#645850"];
const slates: Finish = ["shingle", "#55504c"];
const fascia: Finish = ["paint", "#3d332c"];
const cream: Finish = ["paint", "#cdc5b1"];
const white: Finish = ["paint", "#d2d0c9"];
const concrete: Finish = ["limestone", "#b9b5ab"];
const steel: Finish = ["metal", "#8f9696"];
const patina: Finish = ["copper", "#7f9b8c"];
const slateblue: Finish = ["paint", "#67747f"];
const timber: Finish = ["paint", "#4a413a"];
const night: Finish = ["glass", "#262c32"];
const redwood: Finish = ["boards", "#59382f"];
const iron: Finish = ["metal", "#1f2022"];
const spirePaint: Finish = ["metal", "#c9cfd2"];
const membrane: Finish = ["gravel", "#c3c2bb"];
const mesh: Finish = ["metal", "#9ba1a3"];

// The two gabled roofs cross at the same height.
const ridge = 13.45;
const pitch = 0.99;
const crossing = 6.7;
const front = 24;
const [left, right] = [-13.4, 13];
const gableTop = (d: number) => ridge - 0.4 - Math.abs(d) * pitch;

type Skip = [number, number, number, number];
const bounds = (loop: P2[]): Skip => {
  const [a, b] = [loop.map((p) => p[0]), loop.map((p) => p[1])];
  return [Math.min(...a) - 0.12, Math.min(...b) - 0.12, Math.max(...a) + 0.12, Math.max(...b) + 0.12];
};
/** Long thin stones of many tans that stand a little proud of a wall. */
function ledgestone(kit: Kit, wall: Frame, [a0, y0, a1, y1]: Skip, skip: Skip[], top = (_: number) => y1) {
  if (kit.far) return;
  const bed = 0.125;
  let seed = Math.round((wall.o[0] * 7.3 + wall.o[2] * 3.1 + a0 + y0) * 100);
  const random = () => {
    seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x297a2d39) | 0;
    return ((seed ^ (seed >>> 13)) >>> 0) / 4294967296;
  };
  for (let y = y0 + 0.02; y + bed < y1; y += bed)
    for (let a = a0 + random() * 0.8; a < a1 - 0.15; ) {
      const w = Math.min(0.25 + random() * 0.6, a1 - a);
      const high = y + (random() < 0.07 ? 2 * bed : bed) - 0.02;
      const clear =
        high < Math.min(top(a), top(a + w)) - 0.05 &&
        !skip.some(([l, b, r, t]) => a < r && a + w > l && y < t && high > b);
      const f = beds[Math.floor(random() * beds.length)];
      if (clear) {
        if (kit.fine) kit.slab(wall, rect(a, y, a + w, high), 0, 0.012 + 0.03 * random(), f, { bevel: 0 });
        else kit.panel(wall, rect(a, y, a + w, high), f, 0.012);
      }
      a += w + (kit.fine ? 0.02 : 0.6) + random() * (kit.fine ? 0.7 : 1.6);
    }
}

/** A stone wall w metres wide with its openings and its loose beds. */
function masonry(kit: Kit, W: Frame, outline: P2[], openings: Opening[], more: Skip[] = [], top?: (a: number) => number) {
  kit.wall(W, outline, stone, openings);
  const [a0, y0, a1, y1] = bounds(outline);
  ledgestone(kit, W, [a0 + 0.12, Math.max(-0.2, y0), a1 - 0.12, y1 - 0.12], [...openings.map((o) => bounds(o.loop)), ...more], top);
}

const pane = (a: number, w: number, y0: number, y1: number, more: Partial<Opening> = {}): Opening => ({
  loop: rect(a - w / 2, y0, a + w / 2, y1),
  depth: 0.18,
  glass: night,
  frame: timber,
  frameWidth: 0.07,
  reveal: white,
  sill: { finish: concrete, out: 0.09 },
  ...more,
});
const cellar = (a: number, w: number): Opening => pane(a, w, 0.8, 1.45, { columns: Math.round(w / 0.8), reveal: concrete, sill: undefined });

/** A sloping or level sheet of roof with its edge board and its pale soffit; the points run left to right from outside. */
function sheet(kit: Kit, points: P3[], f: Finish, thick = 0.3, under = cream) {
  const low = points.map(([u, y, v]): P3 => [u, y - thick, v]);
  kit.face(points, f);
  kit.face(low.slice().reverse(), under);
  points.forEach((p, i) => {
    const j = (i + 1) % points.length;
    kit.face([low[i], low[j], points[j], p], fascia);
  });
}

const glassTones: Finish[] = ["#40566a", "#4f6579", "#5c6a6e", "#6b6656", "#3c4c60", "#56707f"].map((c) => ["glass", c]);
/** The great window that fills a gable: seven lights in three rows under a clipped top. */
const great = { half: 3.92, sill: 5.5, shoulder: 8.3, top: 10.85 };
const greatTop = (a: number) => Math.min(great.top, great.shoulder + (great.half - Math.abs(a)) * 1.04);
const greatLoop = (c: number): P2[] => {
  const k = great.half - (great.top - great.shoulder) / 1.04;
  return [
    [c - great.half, great.sill], [c + great.half, great.sill], [c + great.half, great.shoulder],
    [c + k, great.top], [c - k, great.top], [c - great.half, great.shoulder],
  ];
};
function greatWindow(kit: Kit, W: Frame, c: number) {
  const F = W.move(c, 0, 0);
  const w = (2 * great.half) / 7;
  const rows = [great.sill, 7.2, 8.85, great.top];
  const k = great.half - (great.top - great.shoulder) / 1.04;
  for (let i = 0; i < 7; i++) {
    const [l, r] = [-great.half + i * w, -great.half + (i + 1) * w];
    for (let j = 0; j < 3; j++) {
      const [b, t] = [rows[j], rows[j + 1]];
      if (greatTop(l) <= b && greatTop(r) <= b) continue;
      const crest = [l, ...[-k, k].filter((x) => x > l + 0.01 && x < r - 0.01), r].map((x): P2 => [x, Math.max(b, Math.min(t, greatTop(x)))]);
      const cell: P2[] = [[l, b], [r, b], ...crest.reverse()].filter((p, n, all) => n < 2 || (p[1] > b + 0.001 && (p[0] !== all[n - 1][0] || p[1] !== all[n - 1][1]))) as P2[];
      kit.panel(F, cell, glassTones[(i * 5 + j * 3 + (i % 3)) % glassTones.length], -0.24);
      // Painted saints show as pale figures in the lights.
      if (kit.fine && j < 2) {
        const m = (l + r) / 2;
        kit.panel(F, [[m - 0.24, b + 0.2], [m + 0.24, b + 0.2], [m + 0.17, b + 0.95], [m - 0.17, b + 0.95]], glassTones[(i + j) % 2 ? 3 : 5], -0.232);
        kit.panel(F, [[m - 0.13, b + 1], [m + 0.13, b + 1], [m + 0.13, b + 1.24], [m - 0.13, b + 1.24]], ["glass", "#8f8468"], -0.232);
      }
    }
  }
  if (kit.level < 2) {
    for (let i = 1; i < 7; i++) {
      const a = -great.half + i * w;
      kit.block(F, a, 0.13, great.sill, greatTop(a) - 0.02, -0.24, 0.02, timber, 0);
    }
    for (const y of rows.slice(1, 3)) {
      const reach = Math.min(great.half, great.half - (y - great.shoulder) / 1.04);
      kit.slab(F, rect(-reach, y - 0.05, reach, y + 0.05), -0.24, -0.06, timber, { bevel: 0 });
    }
    kit.band(F, greatLoop(0), 0, 0.14, -0.24, 0.04, timber, { closed: true, bevel: 0 });
  }
  kit.slab(F, rect(-great.half - 0.25, great.sill - 0.2, great.half + 0.25, great.sill - 0.02), 0, 0.16, concrete);
  // Pale plaster between the window and the point of the gable.
  kit.panel(F, [[-1.75, great.top + 0.16], [1.75, great.top + 0.16], [0, gableTop(0) - 0.05]], cream, 0.03);
}
const greatOpening = (c: number): Opening => ({ loop: greatLoop(c), open: true, depth: 0.25, reveal: timber });

function roofs(kit: Kit) {
  const y = (d: number) => ridge - Math.abs(d) * pitch;
  const eave = 8.1;
  // Each end leans out furthest at its ridge.
  for (const s of [-1, 1]) {
    const lay = (points: P3[]) => sheet(kit, s > 0 ? points : points.reverse(), shingles);
    lay([[0, ridge, 25.4], [s * eave, y(eave), 24.65], [s * eave, y(eave), -11.2], [0, ridge, -11.2]]);
    const T = crossing + s * eave;
    const across: P3[] = [[-14.6, ridge, crossing], [-14.05, y(eave), T], [13.75, y(eave), T], [14.25, ridge, crossing]];
    sheet(kit, s > 0 ? across : across.reverse(), shingles);
  }
  if (kit.far) return;
  for (const su of [-1, 1])
    for (const sv of [-1, 1]) {
      // Metal in the valleys.
      const at = (a: number, b: number): P3 => [su * a, ridge - Math.min(a, b) * pitch + 0.03, crossing + sv * b];
      const strip = [at(0, 0), at(7.9, 7.9), at(8.3, 7.9), at(0.2, 0)];
      const other = [at(0, 0), at(0, 0.2), at(7.9, 8.3), at(7.9, 7.9)];
      for (const q of [strip, other]) kit.face(su * sv > 0 ? q.reverse() : q, steel);
    }
  for (const s of [-1, 1]) kit.tube([[0, ridge + 0.02, 25.35], [0, ridge + 0.02, -11.1]].map((p) => [p[0] + s * 0.05, p[1], p[2]] as P3), 0.07, shingles, 5);
  kit.tube([[-14.5, ridge + 0.02, crossing], [14.2, ridge + 0.02, crossing]], 0.08, shingles, 5);
  for (const [u, v] of [[1.3, 19.5], [1.3, 13.2], [-1.3, 16], [6.5, 5.4], [-7, 5.4], [-1.3, 0], [1.3, -4]] as P2[]) {
    const d = Math.abs(u) > 3 ? Math.abs(v - crossing) : Math.abs(u);
    box(kit, [u, y(d) - 0.15, v], [0.4, 0.42, 0.4], fascia, { bevel: 0.05 });
  }
}

function facade(kit: Kit) {
  const F = facing(0, front);
  const small = [-8.15, -6.8, -5.45, 5.2, 6.55, 7.9].map((a) => pane(a, 0.46, 2.7, 3.16, { sill: undefined, frame: undefined, depth: 0.16 }));
  const outline: P2[] = [[-10.3, -1], [10.1, -1], [10.1, 5.5], [7.6, 5.5], [0, gableTop(0)], [-7.6, 5.5], [-10.3, 5.5]];
  const floor = 1.25;
  masonry(kit, F, outline, [greatOpening(0), { loop: rect(-3.9, floor, 3.9, 5.2), open: true, depth: 0.35, reveal: white }, ...small],
    [[-3.6, 10.6, 3.6, 14]], (a) => (Math.abs(a) > 7.6 ? 5.5 : gableTop(a)));
  greatWindow(kit, F, 0);
  if (!kit.far)
    for (const { loop } of small) {
      const [a0, b0, a1, b1] = [loop[0][0], loop[0][1], loop[1][0], loop[2][1]];
      kit.band(F, [[a0, b0], [a1, b0], [a1, b1], [a0, b1]], 0, 0.12, 0, 0.06, white, { closed: true });
    }
  // Three pairs of red doors between white posts, under a slate blue band with the name.
  const deep = -0.33;
  kit.panel(F, rect(-3.9, floor, 3.9, 5.2), slateblue, deep);
  kit.slab(F, rect(-3.9, 4.12, 3.9, 5.2), deep, -0.03, slateblue, { bevel: 0.01, back: true });
  if (kit.level < 2) for (const a of [-3.72, -2.72, -1.62, -0.98, 0.98, 1.62, 2.72, 3.72]) kit.block(F, a, 0.13, floor, 4.12, deep, 0, white, 0.01);
  door(kit, F, 0, floor, 1.78, 2.85, deep + 0.02, { leaves: 2, wood: redwood, panels: 4, lights: 0 });
  for (const a of [-2.17, 2.17]) door(kit, F, a, floor, 0.96, 2.85, deep + 0.02, { leaves: 1, wood: redwood, panels: 4, lights: 0 });
  if (!kit.far) {
    for (const a of [-3.22, -1.3, 1.3, 3.22]) kit.slab(F, rect(a - (Math.abs(a) > 2 ? 0.4 : 0.22), floor + 0.1, a + (Math.abs(a) > 2 ? 0.4 : 0.22), 4), deep, deep + 0.05, ["paint", "#8e8f92"]);
    kit.slab(F, rect(-1.15, 4.4, 1.15, 5.08), -0.03, 0.05, ["paint", "#2b3038"]);
    letters(kit, F, "ST-MARK", 0.35, 4.72, 0.2, 0.055, white, { weight: 0.2 });
    letters(kit, F, "COPTIC ORTHODOX CHURCH", 0.35, 4.53, 0.09, 0.055, white, { weight: 0.18 });
    cross(kit, F.move(-0.78, 4.48, 0.05), 0.52, white, { t: 0.05, span: 0.5, at: 0.5, flare: 0.8 });
    for (const a of [-2.3, 2.3]) kit.block(F, a, 0.3, 5, 5.1, -0.03, 0.25, iron);
  }
  crucifix(kit, F.move(5.85, 3.75, 0));
  if (!kit.far)
    for (const a of [-4.7, 4.45]) {
      // Tall iron torches by the doors.
      const [u, , v] = F.at(a, 0, 0.3);
      kit.tube([[u, 1.35, v], [u, 3.35, v]], 0.035, iron, 6);
      kit.lathe([u, 3.3, v], [[0.05, 0], [0.17, 0.12], [0.2, 0.5], [0.24, 0.55], [0.03, 0.62]], 6, iron, { soft: false });
      for (const d of [-0.25, 0.25]) kit.tube([[u + d, 1.35, v], [u + d, 2, v], [u, 2.15, v]], 0.025, iron, 5);
    }
  entrance(kit);
}

function crucifix(kit: Kit, F: Frame) {
  const wood: Finish = ["paint", "#54402f"];
  const bronze: Finish = ["paint", "#47392d"];
  kit.block(F, 0, 0.12, 0, 2.5, 0.03, 0.15, wood);
  kit.slab(F, rect(-0.62, 1.8, 0.62, 1.92), 0.03, 0.15, wood);
  if (kit.far) return;
  for (const s of [-1, 1]) {
    kit.tube([F.at(s * 0.58, 1.95, 0.2), F.at(s * 0.32, 1.78, 0.24), F.at(s * 0.13, 1.66, 0.24)], 0.036, bronze, 7);
    kit.tube([F.at(s * 0.06, 1.1, 0.25), F.at(s * 0.05 + 0.07, 0.78, 0.34), F.at(s * 0.03, 0.38, 0.23)], 0.055, bronze, 7);
  }
  kit.tube([F.at(0, 1.68, 0.24), F.at(0.01, 1.4, 0.26), F.at(0, 1.08, 0.25)], 0.12, bronze, 9);
  kit.lathe(F.at(-0.04, 1.76, 0.26), [[0.03, 0], [0.085, 0.08], [0.08, 0.17], [0, 0.23]], 9, bronze);
}

/** The landing, its broad flight of steps and the stone planters on both sides. */
function entrance(kit: Kit) {
  const F = facing(0, front);
  const floor = 1.25;
  const foot = kit.ground(-0.6, 29) + 0.04;
  const grey: Finish = ["limestone", "#8c8983"];
  kit.face([F.at(-5.6, floor, 2.1), F.at(5.4, floor, 2.1), F.at(5.4, floor, -0.35), F.at(-5.6, floor, -0.35)], grey);
  kit.slab(F, rect(-4, -1, 2.8, floor), 0, 2.1, grey, { bevel: 0.02 });
  const rises = 9;
  steps(kit, F.move(0, 0, 2.1), -4, 2.8, floor, rises - 1, (floor - foot) / rises, 0.32, grey);
  for (const [a0, a1] of [[-5.7, -4], [2.8, 5.4]] as P2[]) {
    const m = (a0 + a1) / 2;
    for (const [d0, d1, y] of [[0, 3, 1.35], [3, 4.9, 0.78]] as P3[]) {
      const W = F.move(m, 0, 0);
      const w = a1 - a0;
      box(kit, [m, -1, front + (d0 + d1) / 2], [w, y + 1, d1 - d0], stone, { top: grey });
      for (const [G, l] of [[W.move(-w / 2, 0, d1), w], [between([a0, front + d0], [a0, front + d1]), d1 - d0], [between([a1, front + d1], [a1, front + d0]), d1 - d0]] as [Frame, number][])
        ledgestone(kit, G, [0, -0.3, l, y - 0.12], []);
      kit.course([[a0, front + d0], [a0, front + d1], [a1, front + d1], [a1, front + d0]], y - 0.1, [[0, 0], [0.06, 0], [0.06, 0.12], [-0.25, 0.12]], concrete);
    }
  }
  const slope = (floor - foot) / (rises * 0.32);
  for (const a of [-3.85, -1.7, 0.5, 2.65])
    handrail(kit, [F.at(a, floor, 1.5), F.at(a, floor, 2.15), F.at(a, floor - slope * 2.7, 4.85)], 0.92, iron, { every: 1.3, bars: 0.16, r: 0.026 });
}

/** The gabled ends that close the front on both sides, each with a door under a tall window. */
function sidePorches(kit: Kit) {
  const middle = 22.35;
  const slope = 0.78;
  for (const s of [-1, 1]) {
    const u = s < 0 ? -10.3 : 10.1;
    const W = s < 0 ? between([u, 20.4], [u, front]) : between([u, front], [u, 20.4]);
    const l = front - 20.4;
    const c = s < 0 ? middle - 20.4 : front - middle;
    const top = (a: number) => 7.2 - Math.abs(a - c) * slope;
    const bay: P2[] = [[c - 0.8, 0.15], [c + 0.8, 0.15], [c + 0.8, 6.35], [c, 6.95], [c - 0.8, 6.35]];
    masonry(kit, W, [[0, -1], [l, -1], [l, top(l)], [c, 7.2], [0, top(0)]], [{ loop: bay, open: true, depth: 0.16, reveal: white }], [], top);
    kit.panel(W, bay, white, -0.15);
    door(kit, W, c, 0.17, 1.5, 2.25, -0.14, { leaves: 2, wood: redwood, panels: 4, lights: 0 });
    kit.glazing(W, rect(c - 0.8, 3.75, c + 0.8, 5.25), -0.13, { glass: night, frame: timber, columns: 2, frameWidth: 0.07 });
    kit.slab(W, rect(c - 0.85, 3.62, c + 0.85, 3.75), -0.15, 0.06, concrete);
    kit.slab(W, rect(c - 0.8, 2.45, c + 0.8, 2.55), -0.15, -0.05, fascia, { bevel: 0 });
    kit.slab(W, rect(c - 1.1, -1, c + 1.1, 0.13), 0, 1.1, concrete);
    const out = s < 0 ? -11 : 10.75;
    const y = (v: number) => 7.55 - Math.abs(v - middle) * slope;
    for (const v of [24.65, 20]) {
      const q: P3[] = [[s * 5.7, 7.55, middle], [s * 7.5, y(v), v], [out - s * 0.15, y(v), v], [out + s * 0.1, 7.55, middle]];
      sheet(kit, s * (v - middle) > 0 ? q : q.reverse(), shingles, 0.24);
    }
  }
  // A brown awning and a ramp on the lane side.
  const canopy: Finish = ["paint", "#8a705a"];
  const roof: P3[] = [[-13.5, 2.45, 24], [-10.32, 3.05, 24], [-10.32, 3.05, 21.2], [-13.5, 2.45, 21.2]];
  sheet(kit, roof.reverse(), canopy, 0.12, canopy);
  for (const v of [21.3, 23.9]) kit.tube([[-13.4, -0.2, v], [-13.4, 2.4, v]], 0.04, mesh, 6);
  const low = kit.ground(-12.2, 27.6) + 0.04;
  kit.face([[-13.4, 0.13, 21.3], [-13.4, 0.13, 24], [-10.35, 0.13, 24], [-10.35, 0.13, 21.3]], concrete);
  kit.face([[-13.4, 0.13, 24], [-13.4, low, 27.6], [-11.9, low, 27.6], [-11.9, 0.13, 24]], concrete);
  for (const u of [-13.35, -11.95]) handrail(kit, [[u, 0.13, 24], [u, low, 27.6]], 0.95, mesh, { every: 1.8, bars: 0 });
}

/** The stone bell frame: one solid side, two slim white piers and iron rings between them, under an open spire. */
function belfry(kit: Kit) {
  const [u, v] = [7.8, 22.05];
  const h = 1.72;
  const low = 5.6;
  const high = 15.12;
  const wall = 0.42;
  const L = between([u - h, v - h], [u - h, v + h]);
  masonry(kit, L, rect(0, low, 2 * h, high), []);
  const inner = between([u - h + wall, v + h], [u - h + wall, v - h]);
  masonry(kit, inner, rect(0, low, 2 * h, high), []);
  for (const s of [-1, 1]) {
    // The solid side turns a short way around both corners, with a tall white panel on each.
    const W = facing(u, v + s * h, s > 0 ? 0 : 180);
    const a0 = s > 0 ? -h : h - 1.22;
    masonry(kit, W, rect(a0, low, a0 + 1.22, high), [], [[a0 + 0.2, 9, a0 + 1.05, 14.6]]);
    kit.slab(W, rect(a0 + 0.24, 9.1, a0 + 1, 14.5), 0, 0.07, white, { bevel: 0.03 });
    const back = facing(u, v + s * (h - wall), s > 0 ? 180 : 0);
    kit.panel(back, rect(s > 0 ? h - 1.22 : -h, low, s > 0 ? h : -h + 1.22, high), stone);
    kit.panel(facing(u - h + 1.22, v + s * (h - wall / 2), 90), rect(-wall / 2, low, wall / 2, high), stone);
    box(kit, [u + h - 0.22, low, v + s * (h - 0.22)], [0.44, high - low, 0.44], white);
    // Iron uprights carry pairs of bars with a square ring between them.
    screen(kit, W, s > 0 ? -h + 1.22 : -h + 0.44, s > 0 ? h - 0.44 : h - 1.22, low + 0.9, high);
  }
  screen(kit, facing(u + h, v, 90), -h + 0.44, h - 0.44, low + 0.9, high);
  if (!kit.far) {
    // The bell hangs on its beam.
    kit.tube([[u - h + 0.3, 12.9, v], [u + h - 0.2, 12.9, v]], 0.06, iron, 6);
    kit.lathe([u + 0.1, 11.95, v], [[0.48, 0], [0.42, 0.12], [0.3, 0.45], [0.26, 0.7], [0.12, 0.82], [0, 0.85]], kit.sides(16), ["metal", "#5d5645"]);
  }
  const cap = plot(u - 2.3, v - 2.3, u + 2.3, v + 2.3);
  kit.course(cap, high, [[-2.2, 0], [-0.02, 0], [0, 0.03], [0, 0.36], [-0.06, 0.4]], fascia, { closed: true });
  const square = (r: number) => plot(u - r, v - r, u + r, v + r);
  tiers(kit, [{ y: high + 0.4, plan: square(2.24) }, { y: high + 0.82, plan: square(1.2) }], steel);
  spire(kit, u, v);
}

function screen(kit: Kit, W: Frame, a0: number, a1: number, y0: number, y1: number) {
  if (kit.far) {
    for (const t of [0.25, 0.75]) kit.block(W, a0 + (a1 - a0) * t, 0.05, y0, y1, -0.2, -0.15, spirePaint, 0);
    return;
  }
  const m = (a0 + a1) / 2;
  const gap = (a1 - a0) * 0.27;
  for (const a of [m - gap, m + gap]) kit.block(W, a, 0.055, y0, y1, -0.22, -0.165, spirePaint, 0);
  row(y0 + 0.7, y1 - 0.5, 1.45, (y) => {
    for (const d of [-0.12, 0.12]) kit.slab(W, rect(a0, y + d - 0.02, a1, y + d + 0.02), -0.215, -0.17, spirePaint, { bevel: 0 });
    kit.band(W, rect(m - 0.14, y - 0.14, m + 0.14, y + 0.14), 0, 0.045, -0.23, -0.15, spirePaint, { closed: true, bevel: 0 });
  });
}

/** An open four-sided spire of white iron: corner legs, ladders of rings up each side and a tall mast with a cross. */
function spire(kit: Kit, u: number, v: number) {
  const [y0, y1] = [15.75, 21.6];
  const r = (y: number) => 1.6 - ((y - y0) / (y1 - y0)) * 1.28;
  const legs: P2[] = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  const at = (i: number, y: number, t = 0): P3 => {
    const [p, q] = [legs[i], legs[(i + 1) % 4]];
    return [u + (p[0] + (q[0] - p[0]) * t) * r(y), y, v + (p[1] + (q[1] - p[1]) * t) * r(y)];
  };
  for (let i = 0; i < 4; i++) {
    kit.tube([at(i, y0), at(i, y1)], 0.05, spirePaint, kit.far ? 3 : 6);
    if (kit.level > 1) continue;
    for (const t of [0.3, 0.7]) kit.tube([at(i, y0, t), at(i, y1, t)], 0.026, spirePaint, 4);
    row(y0 + 0.35, y1 - 0.15, 0.78, (y) => {
      kit.tube([at(i, y, 0), at(i, y, 1)], 0.024, spirePaint, 4);
      if (y + 0.4 < y1) kit.tube([at(i, y + 0.36, 0.3), at(i, y + 0.36, 0.7)], 0.024, spirePaint, 4);
    }, true);
  }
  kit.course(plot(u - 0.34, v - 0.34, u + 0.34, v + 0.34), y1 - 0.05, [[0, 0], [0.04, 0], [0.04, 0.1], [-0.34, 0.14]], spirePaint, { closed: true });
  kit.tube([[u, y1, v], [u, 26, v]], 0.055, spirePaint, kit.sides(8));
  cross(kit, facing(u, v, 0, 25.7), 1.35, spirePaint, { t: 0.045, span: 0.8, at: 0.66 });
}

/** A flat roof with a deep dark edge over the walls of a low wing. */
function lid(kit: Kit, [u0, v0, u1, v1]: Skip, y: number) {
  sheet(kit, plot(u0, v0, u1, v1).map(([a, b]): P3 => [a, y, b]), membrane, 0.32, cream);
  kit.course(plot(u0, v0, u1, v1), y - 0.02, [[0, 0], [0.04, 0], [0.04, 0.08], [-0.2, 0.08]], steel, { closed: true });
}

/** The two long flanks: a low wing, the glazed end of the transept and another low wing. */
function flanks(kit: Kit) {
  const near = 20.4;
  const ends = [crossing + 7.7, crossing - 7.7];
  for (const s of [-1, 1]) {
    const u = s < 0 ? left : right;
    const back = s < 0 ? -6.6 : -12.6;
    const W = s < 0 ? between([u, back], [u, near]) : between([u, near], [u, back]);
    const l = near - back;
    const at = (v: number) => (s < 0 ? v - back : near - v);
    const c = at(crossing);
    const [frontTop, rearTop] = [4.95, 5.85];
    const top = (a: number) => {
      const v = s < 0 ? back + a : near - a;
      return v > ends[0] ? frontTop : v < ends[1] ? rearTop : gableTop(v - crossing);
    };
    const line: P2[] = [near, ends[0], crossing, ends[1], back].map((v) => [at(v), v === near ? frontTop : v === back ? rearTop : gableTop(v - crossing)]);
    const outline: P2[] = [[0, 1.7], [l, 1.7], ...(s < 0 ? line : line.reverse())];
    const strip = (v: number, w: number, y0: number, y1: number, columns: number) => pane(at(v), w, y0, y1, { columns, reveal: concrete });
    const lights =
      s > 0
        ? [strip(17.6, 3.7, 3.35, 4.5, 4), strip(-2.4, 0.6, 3.9, 4.5, 1), strip(-5.5, 1.5, 3.7, 4.95, 2), strip(-9.6, 1.5, 3.7, 4.95, 2)]
        : [strip(17.6, 3.7, 3.35, 4.5, 4), strip(-5, 1.7, 3.2, 4.9, 3)];
    masonry(kit, W, outline, [greatOpening(c), ...lights], [[c - 3.6, 10.6, c + 3.6, 14]], top);
    greatWindow(kit, W, c);
    const cellars = [17.6, 10.8, 6.9, 2.9, ...(s > 0 ? [-2.4] : [-4.2])].map((v) => cellar(at(v), v === -2.4 ? 0.7 : v > 15 ? 3.4 : 2.5));
    kit.wall(W, rect(0, -1, l, 1.7), concrete, cellars);
    // Ends of the wings that face the street and the yard.
    const N = s < 0 ? between([left, near], [-10.3, near]) : between([10.1, near], [right, near]);
    const w = s < 0 ? 3.1 : 2.9;
    masonry(kit, N, rect(0, 1.7, w, frontTop), []);
    kit.panel(N, rect(0, -1, w, 1.7), concrete);
    const [e0, e1] = s < 0 ? [left - 0.7, -6] : [6, right + 0.7];
    lid(kit, [e0, 14.3, e1, near + 0.65], 5.25);
    lid(kit, s < 0 ? [e0, back - 0.6, e1, -0.6] : [4, -13.4, e1, -0.6], 6.12);
    box(kit, [s * 11, 5.25, 17.9], [2.1, 1.85, 1.9], ["metal", "#a9aba6"]);
    if (!kit.far) {
      kit.slab(facing(s * 11, 18.85), rect(-0.8, 5.5, 0.8, 6.3), 0, 0.03, ["paint", "#5f625f"], { bevel: 0 });
      for (const v of [20.1, 14.7]) kit.tube([[u + s * 0.08, 4.95, v], [u + s * 0.08, -0.1, v]], 0.05, fascia, 6);
      vent(kit, s * 10, 6.12, -3, steel);
    }
  }
  // Yard end of the left wing, then the small hipped sacristy against the nave.
  const E = between([-7.4, -6.6], [left, -6.6]);
  masonry(kit, E, rect(0, -1, 6, 5.85), []);
  const sacristy: P2[] = [[-8.4, -10.8], [-8.4, -6.6], [-4, -6.6], [-4, -10.8]];
  masonry(kit, between(sacristy[0], sacristy[1]), rect(0, -1, 4.2, 4.8), [pane(2.1, 1, 2.2, 3.8, { columns: 2 })]);
  masonry(kit, between([-2.6, -10.8], [-8.4, -10.8]), rect(0, -1, 5.8, 4.8), [pane(3.6, 1, 2.2, 3.8, { columns: 2 })]);
  kit.course([[-2.6, -11.45], [-9.05, -11.45], [-9.05, -6.6]], 4.7, [[-0.65, 0], [0, 0], [0, 0.32]], fascia);
  tiers(kit, [{ y: 5.02, plan: plot(-9.05, -11.45, -2.6, -6.6) }, { y: 6.9, plan: plot(-6.9, -9.7, -4, -8.6) }], shingles);
  box(kit, [-11.6, -0.3, -9.2], [2.6, 2, 1.9], ["paint", "#c9c4b8"]);
  for (const s of [-1, 1]) {
    const q: P3[] = [[-13.05, 2.7, -9.2], [-10.15, 2.7, -9.2], [-10.15, 1.65, -9.2 + s * 1.15], [-13.05, 1.65, -9.2 + s * 1.15]];
    kit.face(s > 0 ? q.reverse() : q, shingles);
  }
  for (const s of [-1, 1]) kit.panel(facing(-11.6 + s * 1.31, -9.2, s * 90), [[-0.95, 1.65], [0.95, 1.65], [0, 2.65]], cream);
}

/** The stone gable behind the altar with the chimney that climbs to its point. */
function rearGable(kit: Kit) {
  const B = facing(0, -10.9, 180);
  const line: P2[] = [[-7.7, 5], [7.7, 5], [7.7, gableTop(7.7)], [0, gableTop(0)], [-7.7, gableTop(7.7)]];
  masonry(kit, B, line, [pane(4.6, 0.75, 6.1, 7.2)], [], gableTop);
  kit.band(B, [[7.9, ridge - 7.9 * pitch], [0, ridge], [-7.9, ridge - 7.9 * pitch]].reverse() as P2[], 0, 0.1, -0.2, 0.32, patina, { bevel: 0 });
  const [u, v, w, d] = [0.1, -10.6, 1.9, 1.7];
  box(kit, [u, 5, v], [w, 10.1, d], stone);
  for (const [G, l] of [[facing(u, v - d / 2, 180), w], [facing(u + w / 2, v, 90), d], [facing(u - w / 2, v, -90), d], [facing(u, v + d / 2), w]] as [Frame, number][])
    ledgestone(kit, G, [-l / 2, 8.4, l / 2, 15], []);
  box(kit, [u, 15.08, v], [w + 0.2, 0.16, d + 0.2], concrete);
  if (!kit.far) for (const s of [-0.4, 0.4]) kit.lathe([u + s, 15.24, v], [[0.17, 0], [0.17, 0.5], [0.24, 0.52], [0.24, 0.62], [0, 0.72]], 10, spirePaint, { soft: false });
}

/** The two-storey presbytery under its low hipped roof. */
function presbytery(kit: Kit) {
  const [l, r, f, b] = [-9.5, 8.8, -22.9, -13.4];
  const eave = 6.35;
  const up = (a: number, w: number, columns: number) => pane(a, w, 4.05, 5.65, { columns, reveal: white, frame: white });
  const S = between([r, f], [l, f]);
  const wide = r - l;
  const low = (a: number, w: number) => pane(a, w, 1.05, 2.75, { columns: 2 });
  masonry(kit, S, rect(0, -1, wide, eave), [
    up(16.75, 2.7, 4), up(13.2, 0.95, 1), up(11.4, 0.6, 1), up(9.7, 0.95, 1), up(6.4, 0.95, 1), up(2.2, 2.4, 3),
    low(16.9, 1.25), low(14.2, 1), low(10.6, 1.25), low(2.2, 2.2),
  ], [[14.6, 0.8, 16.4, 2.9], [4.6, 0, 7.6, 4]]);
  kit.slab(S, rect(14.7, 1.05, 16.27, 2.75), 0, 0.04, white, { bevel: 0.01 });
  // The front door under its flat canopy.
  door(kit, S, 6.1, 0.35, 1.05, 2.3, 0.03, { leaves: 1, wood: ["paint", "#e0ded6"], panels: 3, lights: 0.5 });
  kit.slab(S, rect(3.4, 3.35, 8.9, 3.62), 0, 1.7, fascia, { back: true });
  sheet(kit, [S.at(3.35, 3.72, 1.75), S.at(8.95, 3.72, 1.75), S.at(8.95, 3.72, 0), S.at(3.35, 3.72, 0)], patina, 0.08);
  for (const a of [3.65, 8.65]) kit.block(S, a, 0.18, -0.4, 3.35, 1.4, 1.58, white);
  kit.slab(S, rect(3.8, -1, 8.6, 0.32), 0, 1.6, concrete);
  steps(kit, S.move(0, 0, 1.6), 5.2, 7, 0.32, 2, 0.17, 0.3, concrete);
  // Lane side: the wrapped corner window over the garage.
  const G = between([l, f], [l, b]);
  masonry(kit, G, rect(0, -1, b - f, eave), [up(1.85, 2.6, 2), pane(5.6, 0.7, 4.75, 5.55), up(8.5, 0.95, 1)], []);
  masonry(kit, between([l, b], [-3.1, b]), rect(0, -1, l * -1 - 3.1, eave), [up(1.8, 0.95, 1), up(4.4, 0.95, 1), low(1.8, 1), low(4.4, 1)]);
  masonry(kit, between([-3.1, b], [-3.1, -10.9]), rect(0, -1, 2.5, eave), []);
  masonry(kit, between([r, -12.6], [r, f]), rect(0, -1, -12.6 - f, eave), [up(2.6, 0.95, 1), up(5.4, 0.95, 1), up(8.4, 1.9, 2)]);
  // Hipped roof with a short arm to the church.
  const y = 6.68;
  const crest = 8.55;
  const [el, er, ef, eb] = [-10.25, 9.5, -23.65, -13.75];
  const mid = (ef + eb) / 2;
  const [h0, h1] = [el + 4.9, er - 4.9];
  kit.face([[er, y, ef], [el, y, ef], [h0, crest, mid], [h1, crest, mid]], slates);
  kit.face([[el, y, ef], [el, y, eb], [h0, crest, mid]], slates);
  kit.face([[er, y, eb], [er, y, ef], [h1, crest, mid]], slates);
  kit.face([[el, y, eb], [er, y, eb], [h1, crest, mid], [h0, crest, mid]], slates);
  const arm = 0.7;
  for (const s of [-1, 1]) {
    const q: P3[] = [[arm, crest, mid], [arm + s * 4.4, y, mid], [arm + s * 4.4, y, -10.9], [arm, crest, -10.9]];
    kit.face(s > 0 ? q.reverse() : q, slates);
  }
  kit.course([[er, eb], [er, ef], [el, ef], [el, eb], [-3.7, eb], [-3.7, -10.9]], y - 0.34, [[-0.8, 0], [0, 0], [0, 0.34]], fascia);
  if (!kit.far) {
    kit.course([[er, eb], [er, ef], [el, ef], [el, eb], [-3.7, eb]], y - 0.06, [[0, 0], [0.05, 0], [0.05, 0.08], [0, 0.09]], patina);
    for (const [u, v] of [[-3, -16.5], [2.5, -21], [6, -17]] as P2[]) vent(kit, u, 7.2, v, steel, 1);
  }
  garage(kit);
  sunroom(kit);
}

function garage(kit: Kit) {
  const [u0, u1, v0, v1] = [-13.2, -9.5, -21.6, -14.8];
  const door0 = between([u1, v0], [u0, v0]);
  masonry(kit, door0, rect(0, -1, 3.7, 2.95), [{ loop: rect(0.7, 0.1, 2.9, 2.25), depth: 0.22, glass: redwood, frame: ["paint", "#6a3527"], frameWidth: 0.1, reveal: ["paint", "#6a3527"], rows: 5, bar: 0.02 }]);
  masonry(kit, between([u0, v0], [u0, v1]), rect(0, -1, 6.8, 2.95), [pane(3.7, 3.6, 1.45, 2.05, { columns: 3, bar: 0.34, frame: white, reveal: concrete })]);
  masonry(kit, between([u0, v1], [u1, v1]), rect(0, -1, 3.7, 2.95), []);
  lid(kit, [u0 - 0.65, v0 - 0.6, u1, v1 + 0.5], 3.25);
  pave(kit, [-13, -29.5, -9.6, -21.7], ["gravel", "#56565a"], [1.7, 1.56], { lift: 0.12, gap: 0 });
}

/** A low glazed porch under a sloping copper roof on the street side of the presbytery. */
function sunroom(kit: Kit) {
  const [u0, u1, v0, v1] = [8.8, 13, -21.4, -14.4];
  const lights = (n: number, l: number, m: number): Opening[] => Array.from({ length: n }, (_, i) => pane((l * (i + 0.5)) / n, m, 1.4, 3.1, { columns: 2, frame: white }));
  masonry(kit, between([u1, v1], [u1, v0]), rect(0, -1, 7, 3.7), lights(4, 7, 1.4));
  for (const [p, q] of [[[u1, v0], [u0, v0]], [[u0, v1], [u1, v1]]] as [P2, P2][])
    masonry(kit, between(p, q), p[0] > q[0] ? [[0, -1], [4.2, -1], [4.2, 4.3], [0, 3.7]] : [[0, -1], [4.2, -1], [4.2, 3.7], [0, 4.3]], lights(2, 4.2, 1.3), [[0, 3.6, 5, 5]]);
  sheet(kit, [[u0, 4.65, v1 + 0.6], [u0, 4.65, v0 - 0.6], [u1 + 0.7, 3.98, v0 - 0.6], [u1 + 0.7, 3.98, v1 + 0.6]].reverse() as P3[], patina, 0.25);
  // A light canopy over the side door.
  const D = between([right, -5], [right, -12]);
  door(kit, D, 3.2, 0.2, 1.1, 2.15, 0.03, { leaves: 1, wood: ["paint", "#5a4a3e"], panels: 2, lights: 0.4 });
  sheet(kit, [D.at(0, 2.5, 2.4), D.at(6, 2.5, 2.4), D.at(6, 2.75, 0), D.at(0, 2.75, 0)], ["paint", "#a9a79c"], 0.1);
  for (const a of [0.1, 3, 5.9]) kit.tube([D.at(a, -0.2, 2.3), D.at(a, 2.4, 2.3)], 0.045, white, 6);
}

/** Tan pavers around the front corner, and the chain-link fences. */
function grounds(kit: Kit) {
  const tan: Finish = ["limestone", "#a59a87"];
  pave(kit, [13.6, -2, 21.6, 30], tan, [1.6, 1.6], { lift: 0.12, gap: 0 });
  pave(kit, [5.5, 24.2, 13.6, 30], tan, [1.62, 1.45], { lift: 0.12, gap: 0 });
  pave(kit, [10.2, 20.5, 13.6, 24.2], tan, [1.7, 1.85], { lift: 0.12, gap: 0 });
  pave(kit, [-11.8, 28.9, 5.5, 31.6], ["limestone", "#a19f98"], [1.44, 1.35], { lift: 0.12 });
  pave(kit, [-13.2, -14.8, -3.1, -6.6], ["gravel", "#6b6a66"], [1.68, 1.64], { lift: 0.12, gap: 0 });
  if (kit.far) return;
  const lines: [P2[], number][] = [
    [[[5.6, 27.2], [5.6, 30], [12.6, 30]], 1.05],
    [[[14.6, 30], [21.6, 30], [21.6, -3]], 1.05],
    [[[-16.6, 25], [-16.6, -28]], 2],
  ];
  for (const [line, h] of lines)
    for (let i = 0; i + 1 < line.length; i++) {
      const [p, q] = [line[i], line[i + 1]];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const at = (s: number, y: number): P3 => {
        const [a, b] = [p[0] + ((q[0] - p[0]) * s) / l, p[1] + ((q[1] - p[1]) * s) / l];
        return [a, kit.ground(a, b) + y, b];
      };
      const n = Math.max(1, Math.round(l / 2.6));
      for (let k = 0; k <= n; k++) kit.tube([at((l * k) / n, -0.1), at((l * k) / n, h + 0.05)], 0.035, mesh, 6);
      for (let k = 0; k < n; k++) {
        const [s, t] = [(l * k) / n, (l * (k + 1)) / n];
        for (const y of [0.08, h]) kit.tube([at(s, y), at(t, y)], 0.02, mesh, 4);
        if (!kit.fine) continue;
        // Woven wire, thinned out.
        const w = t - s;
        for (let x = -h; x < w; x += 0.3)
          for (const flip of [false, true]) {
            const [a, b] = [Math.max(0, x), Math.min(w, x + h)];
            const e = (z: number) => at(s + (flip ? w - z : z), z - x);
            kit.tube([e(a), e(b)], 0.005, mesh, 3);
          }
      }
    }
}

export const marc: Site = {
  name: "Saint-Marc Coptic Orthodox Church",
  roofs: [370],
  origin: [790.764, -329.77],
  degrees: 212.581,
  radius: 32,
  build(kit) {
    roofs(kit);
    facade(kit);
    sidePorches(kit);
    belfry(kit);
    flanks(kit);
    rearGable(kit);
    presbytery(kit);
    grounds(kit);
  },
};
