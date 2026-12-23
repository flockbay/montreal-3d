import type { Site } from "./index.ts";
import { arch, between, facing, rect, type Finish, type Kit, type P2, type P3 } from "./kit.ts";
import { box, handrail, letters, masonry, parapet, row, steps, vent, type Dressing, type Light } from "./parts.ts";

const brick: Finish = ["brick", "#63473f"];
const annexBrick: Finish = ["brick", "#61453d"];
const stone: Finish = ["limestone", "#a09a8d"];
const base: Finish = ["limestone", "#96938b"];
const frame: Finish = ["paint", "#54433c"];
const glass: Finish = ["glass", "#46545c"];
const coping: Finish = ["metal", "#694540"];
const red: Finish = ["paint", "#70453f"];
const roofing: Finish = ["gravel", "#b9bab6"];
const iron: Finish = ["metal", "#26282a"];
const grille: Finish = ["dark", "#3a3d3e"];
const tin: Finish = ["metal", "#a5a7a5"];

const W = 27.77,
  D = 19.03,
  top = 17.1;
const storeys: [y: number, h: number][] = [[2.65, 1.85], [6.35, 1.95], [10.15, 1.95], [13.95, 2.05]];
const dressing: Dressing = { depth: 0.16, frame, glass, sill: stone };
/** Three broad windows side by side: one classroom. */
const room = (a: number, y: number, h: number): Light[] => [-2.2, 0, 2.2].map((d) => ({ at: [a + d, y, 1.72, h], leaves: 2, rows: 2 }));
const landing = (a: number, y: number, h: number): Light[] => [-1.15, 0, 1.15].map((d) => ({ at: [a + d, y, d ? 0.6 : 0.85, h], rows: 2 }));

/** The avenue front: classrooms between two tall arched bays. */
function front(kit: Kit) {
  const F = facing(0, 0);
  const lights: Light[] = [];
  storeys.forEach(([y, h], i) => {
    for (const a of [0, -22.6, 22.6]) lights.push(...room(a, y, h));
    for (const a of [-14.9, 14.9]) if (i) lights.push(...landing(a, y - (i < 3 ? 0.35 : 0), h * (i < 3 ? 0.62 : 1)));
    if (i > 1) for (const a of [-8, 8]) lights.push(...room(a, y, h));
  });
  lights.push(...room(8, 2.65, 1.85));
  const spring = 6,
    r = 3.05;
  const vault = (a: number, from: number) => arch(a, from, 2 * r, spring - from + r, "round", kit.sides(22));
  masonry(kit, F, [[-W, -1], [W, -1], [W, top], [12.2, top], [12.2, top + 0.65], [3.9, top + 0.65], [3.9, top], [-3.9, top], [-3.9, top + 0.65], [-12.2, top + 0.65], [-12.2, top], [-W, top]], brick, lights, dressing, [-8, 8].map((a) => ({ loop: vault(a, 5.35), depth: 0.45, open: true })).concat([{ loop: rect(-11, 1.9, -5, 4.6), depth: 0.7, open: true }]));
  for (const a of [-8, 8]) {
    kit.glazing(F, vault(a, 5.35), kit.far ? 0.02 : -0.42, { glass, frame, columns: 4, rows: 2, frameWidth: 0.12, bar: 0.09 });
    kit.band(F, vault(a, spring - 0.2), 0.05, 0.42, 0, 0.1, stone, { bevel: 0.02 });
    kit.slab(F, rect(a - 3.75, 5.02, a + 3.75, 5.3), 0, 0.12, stone, { bevel: 0.01 });
    if (kit.far) continue;
    kit.slab(F, rect(a - 0.24, 9.0, a + 0.24, 9.65), 0, 0.16, stone, { bevel: 0.02 });
    // A small stone cross in the raised parapet.
    kit.slab(F, rect(a - 0.12, top - 0.5, a + 0.12, top + 0.4), 0, 0.05, stone, { bevel: 0 });
    kit.slab(F, rect(a - 0.4, top - 0.12, a + 0.4, top + 0.12), 0, 0.05, stone, { bevel: 0 });
    kit.slab(F, rect(a - 4, 9.62, a + 4, 9.8), 0, 0.09, stone, { bevel: 0 });
  }
  masonry(kit, F.move(0, 0, -0.7), rect(-11, 1.9, -5, 4.6), brick, [-10, -8, -6].map((a) => ({ at: [a, 1.95, 1.7, 2.6], transom: 0.5, bare: true, door: { leaves: 2, wood: red, lights: 0.5, panels: 1, glass } })), dressing);
  kit.slab(F, rect(-12.3, -1, -3.7, 1.92), 0, 1.6, base, { bevel: 0.02 });
  steps(kit, F.move(0, 0, 1.6), -11.2, -4.8, 1.92, 10, 0.18, 0.31, base);
  for (const a of [-11.7, -4.3]) kit.slab(F, rect(a - 0.45, -1, a + 0.45, 1.3), 1.6, 3.4, brick, { bevel: 0.02 });
  if (!kit.far) for (const a of [-11, -8, -5]) handrail(kit, [F.at(a, 1.92, 1.5), F.at(a, 0.1, 4.6)], 0.95, iron, { every: 1, bars: 0 });
  kit.slab(F, rect(-W, -1, -12.3, 1.9), 0, 0.08, base, { bevel: 0 });
  kit.slab(F, rect(-3.7, -1, W, 1.9), 0, 0.08, base, { bevel: 0 });
  if (kit.far) return;
  for (const [l, q] of [[-W, -12.4], [-3.6, 3.6], [12.4, W]]) for (const y of [5.02, 16.35]) kit.slab(F, rect(l, y, q, y + 0.2), 0, 0.09, stone, { bevel: 0 });
  // Brick piers between the bays rise to the parapet.
  for (const a of [3.9, 12.2, 17.6]) for (const s of [-1, 1]) kit.slab(F, rect(s * a - 0.3, 5.3, s * a + 0.3, top), 0, 0.14, brick, { bevel: 0 });
}

/** The two ends and the back of the tall block. */
function block(kit: Kit) {
  const R = facing(W, 0, 90),
    L = facing(-W, 0, 270),
    B = facing(0, -D, 180);
  const ends = storeys.slice(1).flatMap(([y, h]) => landing(0, y, h * 0.85));
  const mid = (list: Light[], a: number): Light[] => list.map((o) => ({ ...o, at: [o.at[0] + a, o.at[1], o.at[2], o.at[3]] }));
  masonry(kit, R, rect(0, -1, D, top), brick, mid(ends, 9.5), dressing);
  masonry(kit, L, rect(-D, -1, 0, top), brick, mid(ends, -5.4), dressing);
  masonry(kit, B, rect(-W, -1, W, top), brick, storeys.flatMap(([y, h]) => [-22.6, -14.2, -4.7, 4.7, 14.2, 22.6].flatMap((a) => room(a, y, h))), dressing);
  for (const [wall, a0, a1] of [[R, 0, D], [L, -D, 0], [B, -W, W]] as const) {
    kit.slab(wall, rect(a0, -1, a1, 1.9), 0, 0.08, base, { bevel: 0 });
    if (kit.far) continue;
    kit.slab(wall, rect(a0, 16.35, a1, 16.55), 0, 0.09, stone, { bevel: 0 });
  }
  if (!kit.far) kit.slab(R, rect(8, 16.55, 11, 16.8), 0, 0.12, stone, { bevel: 0 });
  parapet(kit, [[W, 0], [W, -D], [-W, -D], [-W, 0]], top - 0.5, top, brick, coping, { h: 0.12, out: 0.08 });
  kit.panel(facing(0, -0.3, 180), rect(-W, top - 0.5, W, top), brick);
  for (const [l, r, y] of [[-W, -12.2, top], [-12.2, -3.9, top + 0.65], [-3.9, 3.9, top], [3.9, 12.2, top + 0.65], [12.2, W, top]]) kit.slab(facing(0, 0), rect(l - 0.05, y, r + 0.05, y + 0.12), -0.3, 0.1, coping, { bevel: 0, back: true });
  kit.face([[-W, top - 0.5, 0], [W, top - 0.5, 0], [W, top - 0.5, -D], [-W, top - 0.5, -D]], roofing);
  for (const u of [-9.5, 9.5]) box(kit, [u, top - 0.6, -D + 0.6], [1.5, 2.8, 1], brick, { top: coping });
  if (kit.far) return;
  for (const u of [-20, -7, 6, 19]) {
    kit.lathe([u, top - 0.5, -9.5], [[0.4, 0], [0.4, 0.7], [0.75, 0.8], [0.7, 1.25], [0, 1.4]], kit.sides(12), ["metal", "#5e6664"]);
    vent(kit, u + 4, top - 0.5, -5, tin, 0.6, 0.18);
    vent(kit, u + 2.5, top - 0.5, -14, tin, 0.6, 0.18);
  }
}

/** The lower building on De Castelnau, with its door under a flat canopy. */
function annex(kit: Kit) {
  const [l, r, f, b, h] = [31.3, 41.08, 1, -23.14, 8.75];
  const S = facing(r, 0, 90),
    N = facing(0, f),
    A = facing(0, b, 180);
  // Pairs of windows share one stone frame.
  const pair = (a: number, y: number, tall: number, w = 2.7): Light[] => [-1, 1].map((s) => ({ at: [a + s * w * 0.29, y, w * 0.36, tall], leaves: 2, rows: 2, bare: true }));
  const spots: [number, number, number, number][] = [[7.5, 5.75, 1.7, 2.7], [13.8, 5.75, 1.7, 2.7], [20, 5.75, 1.7, 2.7], [6.9, 2.7, 1.55, 2.1], [13.8, 2.7, 1.55, 2.1], [20, 2.7, 1.55, 2.4]];
  const entry = 10.6;
  const cellars = (from: number, to: number, skip: (a: number) => boolean = () => false): Light[] => {
    const list: Light[] = [];
    row(from, to, 1.75, (a) => void (skip(a) || list.push({ at: [a, 0.55, 0.95, 0.75], bare: true, glass: grille })));
    return list;
  };
  masonry(kit, S, rect(-f, -1, -b, h), annexBrick, [
    ...spots.flatMap(([a, y, t, w]) => pair(a, y, t, w)),
    { at: [entry, 1.9, 2.1, 2.15], bare: true, door: { leaves: 2, wood: red, lights: 0.6, panels: 1, glass } },
  ], dressing);
  const triple = [-1.45, 0, 1.45];
  masonry(kit, N, rect(l, -1, r, h), annexBrick, [5.75, 2.7].flatMap((y) => triple.map((d): Light => ({ at: [36.6 + d, y, 1.15, 1.65], leaves: 2, rows: 2, bare: true }))), dressing);
  masonry(kit, A, rect(-r, -1, -l, h), annexBrick, [{ at: [-37.6, 5.6, 0.75, 1.7], rows: 2 }, { at: [-34, 1.7, 1.6, 2.2], door: { leaves: 2, wood: red, panels: 2 } }], dressing);
  masonry(kit, facing(l, 0, 270), rect(b, -1, f, h), annexBrick, [-19, -14.6, -3.6].flatMap((a) => [5.75, 2.7].flatMap((y) => pair(a, y, 1.6))), dressing);
  const outline = (wall: typeof S, a: number, y: number, w: number, t: number) => {
    if (!kit.far) kit.slab(wall, rect(a - w / 2 - 0.16, y - 0.16, a + w / 2 + 0.16, y + t + 0.16), 0, 0.07, stone, { holes: [rect(a - w / 2 + 0.02, y, a + w / 2 - 0.02, y + t)], bevel: 0 });
  };
  for (const [a, y, t, w] of spots) outline(S, a, y, w, t);
  for (const y of [5.75, 2.7]) outline(N, 36.6, y, 4.3, 1.65);
  for (const [wall, a0, a1] of [[S, -f, -b], [N, l, r], [A, -r, -l]] as const) {
    kit.slab(wall, rect(a0, -1, a1, 1.6), 0, 0.07, base, { bevel: 0 });
    if (!kit.far) for (const o of cellars(a0 + 1, a1 - 0.6, (a) => wall === S && Math.abs(a - entry) < 2)) kit.panel(wall, rect(o.at[0] - 0.48, 0.55, o.at[0] + 0.48, 1.3), grille, 0.08);
  }
  parapet(kit, [[l, f], [r, f], [r, b], [l, b], [l, f]], h - 0.45, h, annexBrick, coping, { h: 0.12, out: 0.08 });
  kit.face([[l, h - 0.45, f], [r, h - 0.45, f], [r, h - 0.45, b], [l, h - 0.45, b]], roofing);
  kit.slab(S, rect(entry - 1.9, 4.42, entry + 1.9, 4.68), 0, 1.5, tin, { bevel: 0.02 });
  kit.slab(S, rect(entry - 1.7, -1, entry + 1.7, 1.85), 0, 1, base, { bevel: 0.02 });
  steps(kit, S.move(0, 0, 1), entry - 1.6, entry + 1.6, 1.85, 9, 0.2, 0.28, base);
  // The passage between the two buildings.
  kit.panel(facing(0, -8.05), rect(W, -1, l, 7.6), annexBrick);
  kit.panel(facing(0, -11.2, 180), rect(-l, -1, -W, 7.6), annexBrick);
  kit.face([[W, 7.6, -8.05], [l, 7.6, -8.05], [l, 7.6, -11.2], [W, 7.6, -11.2]], roofing);
  // The wing at the other end.
  const wing: P2[] = [[-W, -D], [-37.03, -D], [-37.03, -11.08], [-W, -11.08]];
  wing.slice(1).forEach((q, i) => {
    const p = wing[i],
      long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    masonry(kit, between(p, q), rect(0, -1, long, 8.6), brick, [2.65, 5.9].flatMap((y) => room(long / 2, y, 1.7)), dressing);
  });
  parapet(kit, wing, 8.2, 8.6, brick, coping, { h: 0.12, out: 0.08 });
  kit.face(wing.map(([u, v]): P3 => [u, 8.2, v]), roofing);
  // The covered way in from the yard.
  kit.slab(A, rect(-r + 0.4, 4.35, -W, 4.6), 0, 3, red, { bevel: 0.01 });
  kit.slab(A, rect(-r + 0.4, -1, -W, 1.65), 0, 2.8, base, { bevel: 0.01 });
  if (kit.far) return;
  for (const a of [-r + 0.6, -36.4, -32.2, -W - 0.2]) kit.tube([A.at(a, 1.6, 2.7), A.at(a, 4.4, 2.7)], 0.07, red, 6);
  handrail(kit, [A.at(-r + 0.5, 1.65, 2.7), A.at(-W - 0.1, 1.65, 2.7)], 1, red, { every: 3, bars: 0.16 });
  for (const s of [-1.55, 1.55]) handrail(kit, [S.at(entry + s, 1.85, 0.1), S.at(entry + s, 1.85, 1), S.at(entry + s, 0.1, 3.2)], 0.95, iron, { every: 1, bars: 0 });
  // The after-school sign beside the door.
  const blue: Finish = ["paint", "#3f7290"];
  kit.slab(S, rect(7.9, 4.45, 8.6, 5.55), 0.02, 0.06, blue, { bevel: 0 });
  letters(kit, S, "SERVICE", 8.25, 4.72, 0.09, 0.065, ["paint", "#d6dcdc"]);
  letters(kit, S, "DE GARDE", 8.25, 4.57, 0.09, 0.065, ["paint", "#d6dcdc"]);
}

export const school: Site = {
  name: "École Sainte-Cécile",
  roofs: [327],
  origin: [294.83, 880.47],
  degrees: -157.5,
  radius: 53,
  build(kit) {
    front(kit);
    block(kit);
    annex(kit);
  },
};
