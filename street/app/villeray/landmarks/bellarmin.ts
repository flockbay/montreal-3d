import type { Site } from "./index.ts";
import { between, facing, reach, rect, type Finish, type Kit, type P2, type P3 } from "./kit.ts";
import { box, handrail, hedge, letters, masonry, parapet, row, steps, vent, type Dressing, type Light } from "./parts.ts";

const brick: Finish = ["brick", "#5c463c"];
const stone: Finish = ["limestone", "#9d9587"];
const base: Finish = ["ashlar", "#8f8a80"];
const frame: Finish = ["paint", "#5d4c44"];
const glass: Finish = ["glass", "#4b565b"];
const garage: Finish = ["boards", "#51302a"];
const cap: Finish = ["patina", "#6f8d80"];
const felt: Finish = ["gravel", "#6b6c6c"];
const pale: Finish = ["gravel", "#b4b6b4"];
const iron: Finish = ["metal", "#26282a"];
const leaves: Finish = ["gravel", "#47503a"];

const dressing: Dressing = { depth: 0.16, frame, glass, sill: stone, frameWidth: 0.06 };
const arm = 13.05,
  hall = 15.9;
const floors: [y: number, h: number][] = [[3.35, 1.75], [6.85, 1.85], [10.3, 1.85]];
/** A wide pane between two narrow sashes. */
const wide = (kit: Kit, a: number, y: number, w: number, h: number): Light[] => kit.far ? [{ at: [a, y, w, h] }] : [
  { at: [a, y, w * 0.52, h] },
  ...[-1, 1].map((s): Light => ({ at: [a + s * w * 0.38, y, w * 0.23, h], rows: 2 })),
];
const narrow = (a: number, y: number, h: number, w = 0.85): Light => ({ at: [a, y, w, h], rows: 2 });
const cellar = (a: number, w: number): Light => ({ at: [a, 0.85, w, 1.05], leaves: 3, bare: true });

/** The entrance block, with a rounded crest and a tall stone frame around the door. */
function entrance(kit: Kit) {
  const F = facing(0, 0),
    W = 6.04;
  const crest: P2[] = [[W, hall], [4.7, hall], [4.5, hall + 0.25], [3.3, hall + 0.25], [3.1, hall + 0.55], ...[2.2, 1.1, 0, -1.1, -2.2].map((a): P2 => [a, hall + 1.35 - (a / 3.1) ** 2 * 0.65]), [-3.1, hall + 0.55], [-3.3, hall + 0.25], [-4.5, hall + 0.25], [-4.7, hall], [-W, hall]];
  const rows: [number, number][] = [[3.4, 1.6], [6.8, 1.65], [10.3, 1.65], [13.5, 1.3]];
  masonry(kit, F, [[-W, -1], [W, -1], ...crest], brick, [
    ...rows.flatMap(([y, h]) => [-4.15, 4.15].map((a) => narrow(a, y, h))),
    ...rows.slice(2).flatMap(([y, h]) => wide(kit, 0, y, 3.2, h)),
    ...wide(kit, 0, 6.7, 3.1, 1.95).map((o) => ({ ...o, bare: true })),
    { at: [0, 2.35, 3.1, 2.95], transom: 0.75, bare: true, door: { leaves: 3, wood: frame, lights: 0.8, panels: 0, glass } },
  ], dressing);
  kit.slab(F, [[-2.35, 2.2], [-1.6, 2.2], [-1.6, 5.35], [-1.6, 8.7], [1.6, 8.7], [1.6, 2.2], [2.35, 2.2], [2.35, 9.65], [-2.35, 9.65]], 0, 0.16, stone, { bevel: 0.02 });
  kit.slab(F, rect(-1.6, 5.35, 1.6, 6.65), 0, 0.1, stone, { bevel: 0 });
  kit.slab(F, rect(-2.6, 9.65, 2.6, 9.8), 0, 0.28, cap, { bevel: 0.01 });
  letters(kit, F, "25", 0, 5.65, 0.42, 0.14, iron);
  kit.slab(F, rect(-W, 12.25, W, 12.5), 0, 0.09, stone, { bevel: 0 });
  kit.slab(F, rect(-0.62, hall - 0.45, 0.62, hall + 0.72), 0, 0.08, stone, { bevel: 0.02 });
  if (kit.fine) kit.lathe(F.at(0, hall - 0.12, 0.05), [[0.3, 0], [0.34, 0.12], [0.3, 0.24]], 12, stone);
  // Dark tiles along the crest.
  if (!kit.far) for (let i = 0; i + 1 < crest.length; i++) kit.tube([F.at(...crest[i], -0.12), F.at(...crest[i + 1], -0.12)], 0.14, ["paint", "#3f332d"], 6);
  kit.slab(F, rect(-W, -1, W, 2.2), 0, 0.08, base, { bevel: 0, holes: [] });
  for (const s of [-1, 1]) masonry(kit, facing(s * W, 0, s * 90), s < 0 ? rect(-13, -1, 0, hall) : rect(0, -1, 13, hall), brick, [], dressing);
  kit.panel(F.move(0, 0, -0.35).turn(180), [[-W, hall - 0.6], [W, hall - 0.6], ...crest], brick);
  kit.panel(facing(0, -13, 180), rect(-W, 12, W, hall), brick);
  parapet(kit, [[W, 0], [W, -13], [-W, -13], [-W, 0]], hall - 0.5, hall, brick, cap, { h: 0.1, out: 0.06 });
  kit.face([[-W, hall - 0.5, 0], [W, hall - 0.5, 0], [W, hall - 0.5, -13], [-W, hall - 0.5, -13]], felt);
  kit.slab(F, rect(-2.7, -1, 2.7, 2.3), 0, 1.5, base, { bevel: 0.02 });
  if (!kit.far) steps(kit, F.move(0, 0, 1.5), -1.9, 1.9, 2.3, 12, 0.192, 0.3, stone);
  if (!kit.far) for (const s of [-1.8, 0, 1.8]) handrail(kit, [F.at(s, 2.3, 1.4), F.at(s, 0.1, 4.9)], 0.95, iron, { every: 1, bars: 0 });
}

/** One of the two arms that open towards the street like the pages of a book. */
function wing(kit: Kit, side: number) {
  const left = side < 0;
  const plan: P2[] = left
    ? [[-10.52, -15.29], [-31.71, -3.32], [-29.34, 0.88], [-31.82, 2.28], [-30.02, 5.45], [-27.57, 4.06], [-24.96, 8.65], [-6.01, -2.06]]
    : [[6.09, -2.12], [24.72, 9.44], [27.36, 5.17], [29.64, 6.58], [31.62, 3.39], [29.15, 1.86], [31.86, -2.51], [9.9, -17.1]];
  const front = left ? 6 : 0,
    rear = left ? 0 : 6;
  const long = reach(plan[front], plan[front + 1]);
  // Metres from the entrance block to the middle of each window and its width.
  const spots = left ? [[3.7, 2.7], [7.9, 2.8], [12.4, 2.75], [17.4, 2.7]] : [[2.2, 2.4], [5.7, 2.8], [10, 2.8], [14.6, 2.9], [19.9, 0.9]];
  const along = (t: number) => (left ? long - t : t);
  const crest = left ? [15.2, 20] : [12.6, 17];
  for (let i = 0; i + 1 < plan.length; i++) {
    const wall = between(plan[i], plan[i + 1]),
      l = reach(plan[i], plan[i + 1]);
    let lights: Light[] = [];
    if (i === front) {
      for (const [t, w] of spots) for (const [y, h] of floors) lights.push(...(w < 1 ? [narrow(along(t), y, h)] : wide(kit, along(t), y, w, h)));
      if (!kit.far) for (const [t, w] of spots) lights.push(cellar(along(t), w));
    } else if (i === rear) row(2.2, l - 2, kit.far ? 5.2 : 3.5, (a) => void lights.push(...floors.map(([y, h]) => ({ ...narrow(a, y, h, 1.3), leaves: 2 })), ...(kit.far ? [] : [cellar(a, 1.3)])));
    else if (l > 4) lights = [...floors.map(([y, h]) => narrow(l / 2, y, h)), ...(kit.far ? [] : [cellar(l / 2, 0.9)])];
    else if (i === 3) {
      // The stair, lit by one tall window over a small door.
      lights = [{ at: [l / 2, 6.6, 1.15, 5.4], rows: 5 }, { at: [l / 2, 1.3, 1.1, 2.5], bare: true, door: { leaves: 1, wood: garage, lights: 0.4, panels: 1, glass } }];
    }
    masonry(kit, wall, rect(0, -1, l, arm), brick, lights, dressing);
    if (!kit.far) kit.slab(wall, rect(0, -1, l, 0.8), 0, 0.09, base, { bevel: 0 });
    if (!kit.far) kit.slab(wall, rect(0, 1.95, l, 2.35), 0, 0.09, stone, { bevel: 0 });
    if (!kit.far) kit.slab(wall, rect(0, 12.35, l, 12.55), 0, 0.09, stone, { bevel: 0 });
    if (i === 3 && !kit.far) {
      kit.slab(wall, rect(l / 2 - 1.2, 4.05, l / 2 + 1.2, 4.28), 0, 1.3, cap, { bevel: 0.01 });
      kit.slab(wall, rect(l / 2 - 1.1, -1, l / 2 + 1.1, 1.25), 0, 1.3, base, { bevel: 0.01 });
      steps(kit, wall.move(0, 0, 1.3), l / 2 - 1, l / 2 + 1, 1.25, 7, 0.18, 0.28, stone);
    }
    if (i === front) {
      const [c0, c1] = crest.map(along).sort((a, b) => a - b),
        m = (c0 + c1) / 2;
      kit.slab(wall, [[c0, arm], [c1, arm], [c1, arm + 0.45], [c1 - 0.7, arm + 0.45], [m + 0.9, arm + 0.95], [m - 0.9, arm + 0.95], [c0 + 0.7, arm + 0.45], [c0, arm + 0.45]], -0.3, 0.06, brick, { bevel: 0, back: true });
      if (kit.far) continue;
      kit.slab(wall, rect(m - 0.45, arm - 0.2, m + 0.45, arm + 0.7), 0.06, 0.12, stone, { bevel: 0.01 });
      for (const a of [c0 - 0.35, c1 + 0.35]) kit.slab(wall, rect(a - 0.3, 2.35, a + 0.3, arm), 0, 0.1, brick, { bevel: 0 });
    }
  }
  parapet(kit, plan, arm - 0.4, arm, brick, cap, { h: 0.12, out: 0.08 });
  const roof = side < 0 ? felt : pale;
  kit.face(plan.map(([u, v]): P3 => [u, arm - 0.4, v]), roof);
  if (kit.far) return;
  for (const t of [0.3, 0.6, 0.85]) {
    const mid = (k: number): P2 => [plan[front][k] + (plan[front + 1][k] - plan[front][k]) * (left ? 1 - t : t), 0] as P2;
    vent(kit, mid(0)[0] + side * 3, arm - 0.4, mid(1)[0] - 5.5, ["metal", "#9da09d"], 0.6, 0.16);
  }
}

/** The garages on Saint-Laurent under two floors of rooms and a terrace. */
function garages(kit: Kit) {
  const S = facing(32.29, 0, 90),
    B = facing(0, -26.98, 180),
    top = 10.4;
  const [a0, a1] = [5.56, 26.98];
  const at = [6.5, 11.4, 14.7, 17.9, 21.3, 24.8];
  masonry(kit, S, rect(a0, 2.6, a1, top), brick, [3.75, 7.55].flatMap((y) => at.map((a, i): Light => ({ at: [a, y, i < 2 ? 0.85 : 1.75, 1.85], leaves: i < 2 ? 1 : 2, rows: 2 }))), dressing);
  masonry(kit, S, rect(a0, -1, a1, 2.6), base, [
    ...at.slice(2).map((a): Light => ({ at: [a, 0.05, 2.5, 2.3], bare: true, door: { leaves: 1, wood: garage, panels: 3, lights: 0.24, glass } })),
    { at: [11.6, 0.1, 1, 2.2], bare: true, door: { leaves: 1, wood: garage, lights: 0.5, panels: 1, glass } },
    { at: [8, 0.8, 1.5, 1.2], bare: true, leaves: 2 },
  ], dressing);
  masonry(kit, B, rect(-32.29, -1, -9.8, top), brick, [3.75, 7.55].flatMap((y) => [-29.8, -25.8, -21.8, -17.8, -13.5].map((a) => narrow(a, y, 1.7, 1))), dressing);
  for (const [wall, l, r] of [[S, a0, a1], [B, -32.29, -9.8]] as const) kit.slab(wall, rect(l, 2.6, r, 3), 0, 0.09, stone, { bevel: 0 });
  const edge: P2[] = [[31.9, -5.56], [32.29, -26.98], [9.8, -26.98]];
  kit.panel(between([28.6, -5.56], [32.29, -5.56]), rect(0, -1, 3.69, top), brick);
  parapet(kit, edge, top - 0.6, top, brick, cap, { h: 0.1, out: 0.06 });
  kit.face([[9.8, top - 0.6, -17.1], [30.2, top - 0.6, -3.5], [32.29, top - 0.6, -5.56], [32.29, top - 0.6, -26.98], [9.8, top - 0.6, -26.98]], felt);
  if (kit.far) return;
  // A low room on the terrace.
  const room: P2[] = [[22, -14.2], [28.6, -14.2], [28.6, -21], [22, -21]];
  room.forEach((p, i) => {
    const q = room[(i + 1) % 4];
    masonry(kit, between(p, q), rect(0, top - 0.7, reach(p, q), top + 1.7), brick, i === 1 ? [{ at: [1.8, top + 0.4, 1.8, 0.7], leaves: 2 }, { at: [4.9, top + 0.4, 1.8, 0.7], leaves: 2 }] : [], dressing);
  });
  kit.face(room.map(([u, v]): P3 => [u, top + 1.7, v]).reverse(), felt);
  for (const v of [-9.5, -12]) box(kit, [18, top - 0.6, v - 6], [3.6, 1.2, 1.1], ["metal", "#a9aaa6"], { turn: 90 });
}

/** The tall rear block over its podium, the room on the roof and the chimney. */
function back(kit: Kit) {
  const [l, r, f, b, top] = [-6.6, 9.85, -13, -31.6, 14];
  const views = (length: number): Light[] => {
    const list: Light[] = [];
    row(1.9, length - 1.6, 2.7, (a) => void list.push(...[...floors, [13.7, 0] as [number, number]].flatMap(([y, h]) => (h ? [narrow(a, y, h, 1.05)] : []))));
    return list;
  };
  const plan: P2[] = [[r, f], [r, b], [l, b], [l, f]];
  for (let i = 0; i < 3; i++) masonry(kit, between(plan[i], plan[i + 1]), rect(0, -1, reach(plan[i], plan[i + 1]), top), brick, views(reach(plan[i], plan[i + 1])), dressing);
  kit.panel(facing(0, f), rect(l, arm - 1, r, top), brick);
  parapet(kit, [...plan, plan[0]], top - 0.4, top, brick, cap, { h: 0.1, out: 0.06 });
  kit.face([[l, top - 0.4, f], [r, top - 0.4, f], [r, top - 0.4, b], [l, top - 0.4, b]], felt);
  const low: P2[] = [[9.94, -26.98], [9.94, -34.63], [-8.84, -34.63], [-9.07, -21.03], [-6.6, -21.03]];
  for (let i = 0; i + 1 < low.length; i++) {
    const n = reach(low[i], low[i + 1]);
    const lights: Light[] = [];
    if (n > 5 && !kit.far) row(1.8, n - 1.5, 3.2, (a) => void lights.push(narrow(a, 1.9, 1.5, 1.2)));
    masonry(kit, between(low[i], low[i + 1]), rect(0, -1, n, 4.4), brick, lights, dressing);
  }
  // Its flat roof reaches out as a canopy.
  kit.slab(facing(0, -35.4, 180), rect(-10.7, 4.4, 9.9, 4.7), -14.4, 0, cap, { bevel: 0.01 });
  for (const [w, d, u, v, y0, y1] of [[9, 9.5, 0, -11.5, hall - 0.6, hall + 1.7], [2.6, 2.6, 8, -16.2, top - 0.5, top + 3.6]] as const) box(kit, [u, y0, v], [w, y1 - y0, d], brick, { top: felt });
  if (kit.far) return;
  for (const [u, v] of [[7, -15.2], [9, -15.2], [9, -17.2]]) kit.tube([[u, top + 2.8, v], [u, top + 5.2, v]], 0.09, ["paint", "#a5a6a3"], 5);
}

/** The lawn on Jarry behind a long hedge. */
function garden(kit: Kit) {
  hedge(kit, [[-27, 21.5], [-2.4, 21.5]], 1, 1.05, leaves);
  hedge(kit, [[2.4, 21.5], [27, 21.5]], 1, 1.05, leaves);
}

export const bellarmin: Site = {
  name: "Maison Bellarmin",
  roofs: [247],
  origin: [-809.815, 691.66],
  degrees: -68.19,
  radius: 44,
  spruces: [[13.4, 12.6, 12.4, 3.4, "blue"], [22.8, 15.4, 13, 3.4, "green"], [-16.5, 12.8, 9.5, 2.7, "blue"]],
  build(kit) {
    entrance(kit);
    wing(kit, -1);
    wing(kit, 1);
    garages(kit);
    back(kit);
    garden(kit);
  },
};
