import type { Site } from "./index.ts";
import { between, facing, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "./kit.ts";
import {
  box,
  column,
  corbels,
  flight,
  handrail,
  hedge,
  lean,
  masonry,
  parapet,
  quoins,
  row,
  steps,
  vent,
  type Dressing,
  type Light,
} from "./parts.ts";

const brick: Finish = ["brick", "#846a5c"];
const inner: Finish = ["brick", "#776055"];
const common: Finish = ["brick", "#6b4a40"];
const stone: Finish = ["limestone", "#c2b99f"];
const foot: Finish = ["limestone", "#ada48c"];
const olive: Finish = ["paint", "#5d5f48"];
const cream: Finish = ["paint", "#cbc8b8"];
const white: Finish = ["paint", "#cfcfc8"];
const cap: Finish = ["paint", "#352f2b"];
const roofing: Finish = ["metal", "#4a382f"];
const felt: Finish = ["gravel", "#6f706c"];
const iron: Finish = ["metal", "#2c2c2a"];
const glass: Finish = ["glass", "#3a4649"];
const oak: Finish = ["boards", "#7f5633"];
const leaves: Finish = ["gravel", "#47543a"];

const W = 9.18,
  D = 12.87,
  roof = 10.95;
const dressing: Dressing = { depth: 0.18, frame: olive, glass, reveal: olive, sill: stone, lintel: stone, lintelSize: [0.26, 0.14, 0.03] };
/** Two sashes, one above the other. */
const sash = (a: number, y: number, w: number, h: number, more: Partial<Light> = {}): Light => ({ at: [a, y, w, h], rows: 2, ...more });

/** An opening whose upper corners are rounded. */
function eased(l: number, r: number, y0: number, y1: number, q: number, n: number): P2[] {
  const curve = (x: number, from: number) =>
    Array.from({ length: n + 1 }, (_, i): P2 => {
      const t = from - (Math.PI / 2) * (i / n);
      return [x + q * Math.cos(t), y1 - q + q * Math.sin(t)];
    });
  return [[l, y0], ...curve(l + q, Math.PI), ...curve(r - q, Math.PI / 2), [r, y0]];
}

const bays: P2[] = [[-5.25, -4.25], [-3.85, -1.6], [-1.2, 1.1], [1.5, 3.75], [4.15, 5.25]];
const deep = 1.85;

/** The front on Saint-Dominique: two storeys of galleries between two brick pavilions. */
function galleries(kit: Kit) {
  const F = facing(0, 0);
  const crest: P2[] = [
    [W, 11.8], [5.5, 11.8], [4.35, 11.8], [4.35, 12.02], [1.45, 12.02], [1.45, 12.28], [-1.5, 12.28], [-1.5, 12.02], [-4.4, 12.02], [-4.4, 11.8], [-W, 11.8],
  ];
  const open = (loop: P2[]): Opening => ({ loop, depth: 0.36, open: true });
  masonry(
    kit,
    F,
    [[-W, -1], [W, -1], ...crest],
    brick,
    [
      ...[-7.3, 7.3].flatMap((a) => [sash(a, 8.4, 1.12, 1.88, { bare: true }), sash(a, 5.2, 1.12, 1.86)]),
      sash(-7.3, 1.9, 1.12, 1.92),
      sash(-2.72, 2, 0.74, 1.66),
      sash(2.72, 2, 0.74, 1.66),
      ...[-7.3, -2.72, 2.72, 7.3].map((a): Light => ({ at: [a, 0.42, 0.9, 0.34], bare: true })),
    ],
    dressing,
    [
      ...bays.flatMap(([l, r]) => [open(eased(l, r, 7.62, 10.28, 0.36, kit.sides(6))), open(rect(l, 4.55, r, 7.32))]),
      open(rect(-1.1, 0.05, 1.05, 4.3)),
    ],
  );
  // The blind window on the right, sills under the upper windows, the white edges of the floors.
  kit.slab(F, rect(6.55, 3.72, 8.05, 3.98), 0, 0.03, stone);
  kit.slab(F, rect(6.6, 1.6, 8, 1.72), 0, 0.07, stone);
  for (const [l, r] of bays) for (const y of [4.3, 7.32]) kit.slab(F, rect(l - 0.02, y, r + 0.02, y + 0.26), -0.1, 0.05, white, { bevel: 0.01 });
  trims(kit, F, crest);

  const back = F.move(0, 0, -deep);
  const door = (a: number, y: number): Light => ({ at: [a, y, 0.9, 2.35], transom: 0.35, bare: true, door: { leaves: 1, wood: olive, lights: 0.6, panels: 1, glass } });
  for (const y of [4.55, 7.62]) {
    masonry(kit, back, rect(-5.25, y, 5.25, y + 2.77), inner, [door(-3.3, y), sash(-2.1, y + 0.75, 0.9, 1.6), door(-0.55, y), sash(2.4, y + 0.75, 0.9, 1.6), door(3.6, y), door(4.7, y)], { ...dressing, depth: 0.1 });
    for (const s of [-1, 1]) kit.panel(facing(s * 5.25, 0, -s * 90), s < 0 ? rect(0, y, deep, y + 2.77) : rect(-deep, y, 0, y + 2.77), inner);
    const g = (a: number, b: number, d: number) => F.at(a, b, d);
    for (const [b, up] of [[y, true], [y + 2.77, false]] as const) {
      const plate: P3[] = [g(-5.25, b, 0), g(5.25, b, 0), g(5.25, b, -deep), g(-5.25, b, -deep)];
      kit.face(up ? plate : plate.reverse(), up ? ["boards", "#7d776b"] : cream);
    }
    for (const [l, r] of bays) handrail(kit, [F.at(l, y, -0.12), F.at(r, y, -0.12)], 1.02, iron, { every: 3, bars: 0.13, r: 0.02 });
  }
  // The way in below, with its stair.
  kit.panel(facing(-1.1, 0, 90), rect(0, 0, deep + 1.2, 4.3), inner);
  kit.panel(facing(1.05, 0, -90), rect(-deep - 1.2, 0, 0, 4.3), inner);
  const end = F.move(0, 0, -deep - 1.2);
  masonry(kit, end, rect(-1.1, 0, 1.05, 4.3), inner, [{ at: [-0.55, 0.05, 0.9, 2.1], bare: true, door: { leaves: 1, wood: olive, lights: 0.5, panels: 1 } }], dressing);
  kit.face([F.at(-1.1, 0.06, 0.1), F.at(1.05, 0.06, 0.1), F.at(1.05, 0.06, -deep - 1.2), F.at(-1.1, 0.06, -deep - 1.2)], foot);
  flight(kit, F.at(0.62, 0.05, -0.2), F.at(0.62, 4.5, -deep - 1.1), 0.8, iron);
  flight(kit, F.at(1, 4.55, -0.85), F.at(-1, 7.6, -0.85), 0.8, iron, { h: 0.9 });
}

/** Stone courses, quoins, plaques and dark copings over the front. */
function trims(kit: Kit, F: Frame, crest: P2[]) {
  kit.slab(F, rect(-W, 10.28, W, 10.62), 0, 0.05, stone);
  for (const [a, s] of [[-W, 1], [W, -1]]) quoins(kit, F, a, s, 1.1, 12, stone, { long: 0.42, short: 0.27, h: 0.31, d: 0.04 });
  for (const a of [-5.42, 5.42]) {
    quoins(kit, F, a - 0.17, 1, 1.1, 12, stone, { long: 0.4, short: 0.3, h: 0.31, d: 0.05 });
    kit.block(F, a, 0.8, 12, 12.14, -0.4, 0.16, cap, 0.01);
  }
  for (const s of [-1, 1]) kit.block(F, s * (W - 0.18), 0.7, 12, 12.14, -0.4, 0.16, cap, 0.01);
  for (let i = 0; i + 1 < crest.length; i++) {
    const [p, q] = [crest[i], crest[i + 1]];
    if (p[1] === q[1]) kit.slab(F, rect(q[0] - 0.06, p[1], p[0] + 0.06, p[1] + 0.09), -0.36, 0.1, cap, { bevel: 0.01 });
  }
  for (const a of [-7.3, 7.3]) kit.slab(F, rect(a - 0.62, 11, a + 0.62, 11.28), 0, 0.03, stone);
  garland(kit, F, 0, 11.32);
  if (kit.far) return;
  for (const [a, y] of [[-4.85, 11], [-2.68, 11.35], [2.68, 11.35], [4.85, 11]]) kit.slab(F, rect(a - 0.18, y, a + 0.18, y + 0.34), 0, 0.03, stone);
  for (const s of [-1, 1]) for (const [a, y] of [[1.5, 11.98], [4.38, 11.72]]) kit.slab(F, rect(s * a - 0.17, y - 0.12, s * a + 0.17, y + 0.12), 0, 0.03, stone);
}

/** A stone panel carved with a hanging garland. */
function garland(kit: Kit, F: Frame, a: number, y: number) {
  kit.slab(F, rect(a - 0.66, y, a + 0.66, y + 0.56), 0, 0.04, stone);
  if (!kit.fine) return;
  kit.tube(Array.from({ length: 9 }, (_, i): P3 => {
    const t = (i - 4) / 4;
    return F.at(a + t * 0.46, y + 0.16 + 0.26 * t * t, 0.05);
  }), 0.05, stone, 6);
  for (const s of [-1, 1]) kit.tube([F.at(a + s * 0.48, y + 0.44, 0.05), F.at(a + s * 0.5, y + 0.12, 0.05)], 0.035, stone, 5);
}

/** The side on Jean-Talon, with a brick bay and a veranda on the ground floor. */
function veranda(kit: Kit) {
  const R = facing(W, 0, 90);
  const top: P2[] = [[D, 11.92], [7.75, 11.92], [7.55, 12.2], [7.35, 12.42], [5.75, 12.42], [5.55, 12.2], [5.2, 11.92], [0, 11.92]];
  masonry(kit, R, [[0, -1], [D, -1], ...top], brick, [
    ...[2.85, 6.5, 9.95].flatMap((a) => [sash(a, 8.4, 0.95, 2, { bare: true }), sash(a, 5.2, 0.95, 1.9)]),
    { at: [6.2, 1.05, 1.85, 2.5], transom: 0.35, bare: true, door: { leaves: 1, wood: oak, frame: oak, lights: 0.62, panels: 1, glass } },
    sash(9.3, 1.6, 1, 2.1),
  ], dressing);
  for (const y of [8.28, 5.08]) if (y > 6) for (const a of [2.85, 6.5, 9.95]) kit.slab(R, rect(a - 0.6, y, a + 0.6, y + 0.13), -0.1, 0.07, stone);
  kit.slab(R, rect(0, 10.45, D, 10.76), 0, 0.05, stone);
  for (const [a, s] of [[0, 1], [D, -1]]) quoins(kit, R, a, s, 1.1, 12, stone, { long: 0.42, short: 0.27, h: 0.31, d: 0.04 });
  for (let i = 0; i + 1 < top.length; i++) {
    const [p, q] = [top[i + 1], top[i]];
    kit.slab(R, [p, q, [q[0], q[1] + 0.1], [p[0], p[1] + 0.1]], -0.34, 0.1, cap, { bevel: 0 });
  }
  garland(kit, R, 6.55, 11.42);
  for (const a of [3.1, 10]) kit.slab(R, rect(a - 0.62, 11.18, a + 0.62, 11.46), 0, 0.03, stone);
  if (!kit.far)
    for (const y of [9.45, 6.2])
      for (const a of [1.15, 4.7, 8.2, 11.6]) kit.slab(R, [[a, y - 0.29], [a + 0.29, y], [a, y + 0.29], [a - 0.29, y]], 0, 0.03, stone);

  // The bay towards the corner.
  const [b0, b1, out] = [0.35, 4.3, 1.95];
  const P = (b: number, d: number): P2 => {
    const p = R.at(b, 0, d);
    return [p[0], p[2]];
  };
  const shape = [P(b0, 0), P(b0, out), P(b1, out), P(b1, 0)];
  const views: Light[][] = [[sash(1, 1.8, 0.7, 1.75)], [{ at: [1.98, 1.75, 0.95, 1.85], transom: 0.5 }, sash(1.16, 1.75, 0.55, 1.85, { bare: true }), sash(2.8, 1.75, 0.55, 1.85, { bare: true })], []];
  for (let i = 0; i < 3; i++) {
    const wall = between(shape[i], shape[i + 1]),
      l = i === 1 ? b1 - b0 : out;
    masonry(kit, wall, rect(0, -1, l, 4.45), brick, views[i], dressing);
    kit.slab(wall, rect(0, -1, l, 0.95), 0, 0.06, foot);
    if (i === 1) {
      kit.slab(wall, rect(0.75, 3.6, 3.2, 3.86), 0, 0.04, stone);
      for (const [a, s] of [[0, 1], [l, -1]]) quoins(kit, wall, a, s, 0.95, 4.2, stone, { long: 0.36, short: 0.22, h: 0.31, d: 0.03 });
    }
  }
  const eave = 4.48;
  lean(kit, R, b0 - 0.35, b1 + 0.1, 5.02, eave, out + 0.4, roofing, cream, { hips: [0.9, 0], fascia: 0.16, seams: 0.5 });
  // The veranda.
  const [p0, p1, d] = [b1 + 0.1, 11.75, 2.15];
  lean(kit, R, p0, p1 + 0.3, 5.02, eave - 0.12, d + 0.3, roofing, cream, { hips: [0, 0.9], fascia: 0.24, seams: 0.5 });
  const deck = 1.05;
  kit.slab(R, rect(p0 + 0.6, deck - 0.22, p1, deck), 0, d, white, { bevel: 0.01 });
  kit.slab(R, rect(7.35, -0.4, p1 - 0.05, deck - 0.22), d - 0.4, d - 0.12, ["paint", "#9d9a8c"], { bevel: 0 });
  const stand = [p0 + 0.72, 7.2, p1 - 0.18];
  for (const b of stand) {
    const at = R.at(b, 0, d - 0.18);
    box(kit, [at[0], -0.5, at[2]], [0.42, 2.45, 0.42], cream);
    box(kit, [at[0], 1.95, at[2]], [0.5, 0.08, 0.5], cream);
    column(kit, [at[0], 2.03, at[2]], 2.1, 0.14, cream, { plain: true });
  }
  const at = (b: number, y: number, c: number) => R.at(b, y, c);
  steps(kit, R.move(0, 0, d - 0.35), stand[0] + 0.25, stand[1] - 0.25, deck, 5, 0.21, 0.29, cream);
  for (const b of [stand[0], stand[1]]) {
    const post = at(b, 0, d + 1.05);
    box(kit, [post[0], -0.5, post[2]], [0.4, 1.35, 0.4], cream);
    if (!kit.far) {
      const p = (c: number, y: number): P3 => at(b, y, c);
      kit.tube([p(d, 1.85), p(d + 0.9, 0.8)], 0.06, cream, 6);
      kit.tube([p(d, 1.25), p(d + 0.9, 0.35)], 0.04, cream, 6);
      row(d + 0.05, d + 0.85, 0.16, (c) => kit.tube([p(c, 1.22 - (c - d)), p(c, 1.82 - (c - d) * 1.16)], 0.025, cream, 5));
    }
  }
  balusters(kit, at(stand[1] + 0.2, deck, d - 0.18), at(stand[2] - 0.2, deck, d - 0.18), cream);
  balusters(kit, at(stand[2], deck, d - 0.4), at(stand[2], deck, 0.05), cream);
  hedge(kit, [[W + out + 0.9, -b0 - 0.2], [W + out + 0.9, -p0 - 0.1]], 0.8, 1.1, leaves);
}

/** Turned balusters between two rails. */
function balusters(kit: Kit, p: P3, q: P3, f: Finish) {
  const l = Math.hypot(q[0] - p[0], q[2] - p[2]);
  const mix = (t: number, y: number): P3 => [p[0] + (q[0] - p[0]) * t, p[1] + y, p[2] + (q[2] - p[2]) * t];
  for (const [y, r] of [[0.14, 0.045], [0.86, 0.06]]) kit.tube([mix(0, y), mix(1, y)], r, f, 6);
  if (kit.fine)
    row(0, 1, 0.17 / l, (t) => kit.lathe(mix(t, 0.16), [[0.03, 0], [0.03, 0.1], [0.055, 0.24], [0.022, 0.46], [0.035, 0.62], [0.035, 0.68]], 6, f));
}

/** The plain walls towards the lane and the neighbours. */
function rear(kit: Kit) {
  const plan: P2[] = [[W, -D], [4.05, -D], [4.05, -14.1], [-3.95, -14.1], [-3.95, -D], [-W, -D], [-W, 0]];
  const lights: Record<number, Light[]> = {
    0: [1.4, 5.1, 8.3].flatMap((y) => [sash(2.6, y, 0.95, 1.8)]),
    2: [1.4, 5.1, 8.3].flatMap((y) => [1.4, 6.6].map((a) => sash(a, y, 0.95, 1.8)).concat([{ at: [3.2, y - 0.6, 0.9, 2.3], bare: true, door: { leaves: 1, wood: white } }])),
    4: [1.4, 5.1, 8.3].flatMap((y) => [sash(2.6, y, 0.95, 1.8)]),
    5: [1.4, 5.1, 8.3].flatMap((y) => [3, 9.5].map((a) => sash(a, y, 0.9, 1.8))),
  };
  for (let i = 0; i + 1 < plan.length; i++) {
    const wall = between(plan[i], plan[i + 1]),
      l = Math.hypot(plan[i + 1][0] - plan[i][0], plan[i + 1][1] - plan[i][1]);
    masonry(kit, wall, rect(0, -1, l, 11.6), common, lights[i] ?? [], { ...dressing, lintel: undefined });
  }
  parapet(kit, plan, roof, 11.6, common, cap, { h: 0.1, out: 0.05 });
  kit.face([[-W, roof, 0], [W, roof, 0], [W, roof, -D], [4.05, roof, -D], [4.05, roof, -14.1], [-3.95, roof, -14.1], [-3.95, roof, -D], [-W, roof, -D]], felt);
  // The backs of the tall walls on the streets.
  kit.panel(facing(0, -0.35, 180), [[-W, roof], [W, roof], [W, 11.8], [1.5, 11.8], [1.5, 12.28], [-1.5, 12.28], [-1.5, 11.8], [-W, 11.8]], common);
  kit.panel(facing(W - 0.35, 0, -90), rect(-D, roof, 0, 11.92), common);
  if (kit.far) return;
  for (const [u, v] of [[-6, -4], [5.5, -4.5], [0, -10]]) vent(kit, u, roof, v, ["metal", "#a3a5a3"], 0.7, 0.18);
  box(kit, [1.5, roof, -7], [1.1, 0.5, 1.1], ["metal", "#8d8f8d"], { top: ["glass", "#57646a"] });
}

export const loggia: Site = {
  name: "Galleries of Saint-Dominique at Jean-Talon",
  roofs: [1262],
  origin: [319.495, 1054.115],
  degrees: 32.73,
  radius: 19.5,
  build(kit) {
    galleries(kit);
    veranda(kit);
    rear(kit);
    kit.course([[-W, -D], [-W, 0], [W, 0], [W, -D]], -1, [[0.06, 0], [0.06, 2.1], [0, 2.14]], foot);
    corbels(kit, facing(W, 0, 90), 4.8, 11.9, 4.36, 0.9, [0.07, 0.1, 0.2], cream);
  },
};
