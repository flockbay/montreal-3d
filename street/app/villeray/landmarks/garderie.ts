import type { Site } from "./index.ts";
import { Frame, arch, between, facing, reach, rect, type Finish, type Kit, type P2, type P3 } from "./kit.ts";
import {
  box,
  handrail,
  hedge,
  hipped,
  lean,
  letters,
  louvres,
  masonry,
  pickets,
  quoins,
  row,
  shell,
  steps,
  tiers,
  way,
  type Dressing,
  type Light,
} from "./parts.ts";

const brick: Finish = ["brick", "#726a61"];
const soldier: Finish = ["brick", "#5f5851"];
const block: Finish = ["ashlar", "#8f8a80"];
const cast: Finish = ["limestone", "#8c857a"];
const shingle: Finish = ["shingle", "#5f5d59"];
const white: Finish = ["paint", "#d3d2cc"];
const soffit: Finish = ["paint", "#aeaca5"];
const green: Finish = ["paint", "#454d49"];
const tin: Finish = ["paint", "#5d5a57"];
const rail: Finish = ["metal", "#b7bab6"];
const iron: Finish = ["metal", "#26282a"];
const pane: Finish = ["glass", "#39454c"];
const wood: Finish = ["boards", "#6a6057"];
const leaves: Finish = ["gravel", "#47543a"];

const deck = 1.62,
  eave = 8.12,
  slope = 0.63;
// The outer faces of the brick walls under the big roof.
const W = 5.7,
  front = -2.4,
  back = -15.5;

const dressing: Dressing = { depth: 0.16, frame: white, glass: pane, reveal: brick, sill: cast };
const casement = (a: number, y: number, w: number, h: number, more: Partial<Light> = {}): Light => ({
  at: [a, y, w, h],
  leaves: w > 0.9 ? 2 : 1,
  transom: h > 1.2 ? 0.5 : 0,
  ...more,
});

/** Walls between the points of a plan, each with its own windows. */
function walls(kit: Kit, plan: P2[], y0: number, y1: number, windows: Record<number, Light[]>) {
  for (let i = 0; i + 1 < plan.length; i++) {
    const wall = between(plan[i], plan[i + 1]);
    masonry(kit, wall, rect(0, y0, reach(plan[i], plan[i + 1]), y1), brick, windows[i] ?? [], dressing);
  }
}

/** The street front behind the porch: two canted bays below, one of them carried up to the roof. */
function street(kit: Kit) {
  const side = Math.SQRT2 / 2;
  const sashes = (y: number): Light[][] => [
    [casement(side, y, 0.6, 1.75)],
    [casement(0.95, y, 1.3, 1.75)],
    [casement(side, y, 0.6, 1.75)],
  ];
  const ground = sashes(2.5);
  walls(
    kit,
    [[-W, front], [-5.05, front], [-4.05, front + 1], [-2.15, front + 1], [-1.15, front], [1.3, front], [2.3, front + 1], [4.2, front + 1], [5.2, front], [W, front]],
    -1,
    4.7,
    {
      1: ground[0],
      2: ground[1],
      3: ground[2],
      4: [{ at: [1.2, deck, 1.6, 2.6], transom: 0.42, door: { wood: white, panels: 1, lights: 0.42, round: true, glass: pane } }],
      5: ground[0],
      6: ground[1],
      7: ground[2],
    },
  );
  const upper: P2[] = [[-W, front], [1.3, front], [2.3, front + 1], [4.2, front + 1], [5.2, front], [W, front]];
  const high = sashes(5.85);
  walls(kit, upper, 4.6, eave, {
    0: [casement(2.6, 5.45, 2.35, 2.05, { leaves: 4, bare: true })],
    1: high[0],
    2: high[1],
    3: high[2],
  });
  const F = facing(0, front);
  kit.slab(F, [[-0.05, 6.45], [0.25, 6.78], [-0.05, 7.11], [-0.35, 6.78]], 0, 0.03, cast);
  if (kit.fine) kit.course(upper, 7.62, [[0, 0], [0.018, 0], [0.018, 0.22], [0, 0.22]], soldier);
  // The roof reaches out over the upper bay.
  const plan = (d: number): P2[] => [[1.3 - d * 1.6, front + 0.1], [2.3 - d * 0.42, front + 1 + d], [4.2 + d * 0.42, front + 1 + d], [W + 0.65, front + 0.65]];
  const lip = plan(0.62);
  const apex: P2[] = [[2.6, -4.3], [3.25, -4.3], [3.25, -4.3], [3.9, -4.3]];
  tiers(kit, [{ y: eave, plan: lip }, { y: eave + (-4.3 + 1.75) * -slope + 0.04, plan: apex }], shingle, { lid: false });
  kit.course(lip, eave - 0.2, [[0, 0], [0, 0.2]], white);
  kit.face(lip.map(([u, v]): P3 => [u, eave - 0.2, v]).reverse(), soffit);
}

/** The three other walls of the main house. */
function flanks(kit: Kit) {
  const R = between([W, front], [W, back]);
  masonry(kit, R, rect(0, -1, front - back, eave), brick, [
    casement(3.4, 4.75, 1.6, 0.55, { leaves: 1 }),
    ...[3.2, 7.1, 9.8].map((a) => casement(a, 6.05, 1.05, 1.55)),
  ], dressing);
  // A square bay of one storey with a long row of windows.
  const bay: P2[] = [[W, -8], [W + 0.55, -8], [W + 0.55, -13.8], [W, -13.8]];
  walls(kit, bay, -1, 6.2, { 1: [-1.65, -0.55, 0.55, 1.65].map((a) => casement(2.9 + a, 3.05, 1.02, 2.15, { transom: 0.42 })) });
  kit.course(bay, 6.2, [[0, 0], [0.16, 0.05], [0.16, 0.2], [0, 0.3]], cast);
  kit.face([[W, 6.5, -13.8], [W, 6.5, -8], [W + 0.55, 6.5, -8], [W + 0.55, 6.5, -13.8]].reverse() as P3[], tin);
  const B = between(bay[1], bay[2]);
  for (const [a, s] of [[0, 1], [5.8, -1]]) quoins(kit, B, a, s, 1.75, 6.2, cast, { long: 0.42, short: 0.24, h: 0.3, d: 0.03 });
  quoins(kit, R, 0, 1, 1.75, eave - 0.2, cast, { long: 0.42, short: 0.24, h: 0.3, d: 0.03 });
  box(kit, [W + 0.38, -1, -14.65], [1.2, 13.4, 0.75], brick, { turn: 90 });
  box(kit, [W + 0.38, 12.35, -14.65], [1.4, 0.22, 0.95], cast, { turn: 90 });

  const L = between([-W, back], [-W, front]);
  masonry(kit, L, rect(0, -1, front - back, eave), brick, [
    casement(5.6, 6.05, 0.9, 1.95),
    casement(9.9, 6.05, 0.9, 1.95),
    casement(5, 2.5, 0.5, 1.95),
    casement(7.4, 4.05, 0.95, 0.55, { leaves: 1 }),
  ], dressing);
  quoins(kit, L, front - back, -1, 1.75, eave - 0.2, cast, { long: 0.42, short: 0.24, h: 0.3, d: 0.03 });
  if (!kit.far) {
    kit.block(L, 9.3, 0.85, 5.55, 6.15, 0.1, 0.42, white);
    kit.tube([L.at(8.75, 0.2, 0.08), L.at(8.75, 5.5, 0.08)], 0.05, white, 6);
  }
  kit.panel(between([W, back], [-W, back]), rect(0, -1, 2 * W, eave), brick);
}

/** The gabled wing at the back left, the lower rooms behind and their covered terrace. */
function rear(kit: Kit) {
  const wing: P2[] = [[-7.6, -12.4], [-W, -12.4], [-W, -17.5], [-7.6, -17.5]];
  const windows: Light[][] = [
    [casement(0.72, 6.05, 0.42, 1.6), casement(1.24, 6.05, 0.42, 1.6), casement(0.5, 2.6, 0.42, 1.5), casement(0.98, 2.6, 0.42, 1.5), casement(1.46, 2.6, 0.42, 1.5)],
    [],
    [],
    [casement(1.4, 6.05, 0.9, 1.6), casement(3.6, 6.05, 0.9, 1.6), casement(2.5, 2.6, 1.3, 1.6)],
  ];
  wing.forEach((p, i) => {
    const q = wing[(i + 1) % 4],
      l = reach(p, q);
    const top: P2[] = i === 3 ? [[l, eave], [l / 2, eave + (l / 2) * slope], [0, eave]] : [[l, eave], [0, eave]];
    masonry(kit, between(p, q), [[0, -1], [l, -1], ...top], brick, windows[i], dressing);
  });
  quoins(kit, between(wing[0], wing[1]), 0, 1, 1.75, eave - 0.2, cast, { long: 0.42, short: 0.24, h: 0.3, d: 0.03 });
  hipped(kit, [-7.6, -17.5, 0, -12.4], eave, slope, shingle, white, { over: 0.45, gable: ["left"] });

  const [l, r, end] = [-4.3, 3.2, -19.4];
  const rooms: P2[] = [[l, back], [r, back], [r, end], [l, end]];
  shell(kit, rooms, -1, 7.5, brick, () => [], [0, 1, 2]);
  masonry(kit, between(rooms[1], rooms[2]), rect(0, -1, back - end, 7.5), brick, [casement(2.4, 5.55, 1.3, 1.6), casement(2.4, 2.5, 1.3, 1.6)], dressing);
  masonry(kit, between(rooms[2], rooms[3]), rect(0, -1, r - l, 7.5), brick, [
    ...[-1.35, -0.45, 0.45, 1.35].map((a) => casement(2.4 + a, 5.55, 0.82, 1.6)),
    { at: [2.2, deck, 1, 2.1], door: { leaves: 1, wood: white, panels: 2 } },
    casement(5, 2.5, 1.5, 1.6),
  ], dressing);
  hipped(kit, [l, end, r, back + 2], 7.5, 0.4, shingle, white, { over: 0.45 });
  const T = between([r + 0.45, end], [l - 0.4, end]);
  const deep = 24.1 + end,
    wide = r - l + 0.85;
  lean(kit, T, 0, wide, 5.3, 4.95, deep, tin, white, { fascia: 0.32, seams: 0.6 });
  kit.slab(T, rect(0, deck - 0.3, wide, deck), 0, deep, green, { bevel: 0 });
  row(0.15, wide - 0.15, 2.6, (a) => kit.block(T, a, 0.14, -1, 4.7, deep - 0.3, deep - 0.16, green, 0.01), true);
  if (kit.far) return;
  const [a0, a1, d] = [0.12, wide - 0.12, deep - 0.23];
  handrail(kit, [T.at(a0, deck, 0.1), T.at(a0, deck, d), T.at(a1, deck, d)], 1, iron, { bars: 0.16, every: 2 });
  const S = facing(r + 0.45, -20.4, 90);
  steps(kit, S, -0.6, 0.6, deck, 8, deck / 8, 0.26, green);
  for (const s of [-0.6, 0.6]) handrail(kit, [S.at(s, deck, 0), S.at(s, 0, 2.08)], 0.95, rail, { every: 2, bars: 0 });
}

/** A low dormer with a louvred front under its own small hipped roof. */
function dormer(kit: Kit, frame: Frame, w: number, y: number) {
  const h = 0.98;
  louvres(kit, frame, 0, y + 0.08, w - 0.24, h - 0.2, "flat", 0.02, ["paint", "#5c5852"], 0.14);
  kit.slab(frame, rect(-w / 2, y - 0.6, w / 2, y + h), -2.2, 0, wood, { bevel: 0, holes: kit.far ? [] : [rect(-w / 2 + 0.12, y + 0.08, w / 2 - 0.12, y + h - 0.12)] });
  const o = 0.42,
    top = y + h;
  const p = (a: number, b: number, d: number) => frame.at(a, b, d);
  const [l, r] = [-w / 2 - o, w / 2 + o];
  kit.slab(frame, rect(l, top - 0.03, r, top + 0.12), -2.4, o, white, { bevel: 0 });
  kit.face([p(l, top + 0.12, o), p(r, top + 0.12, o), p(r * 0.28, top + 0.5, -1), p(l * 0.28, top + 0.5, -1)], shingle);
  kit.face([p(r, top + 0.12, o), p(r, top + 0.12, -2.4), p(r * 0.28, top + 0.5, -2.4), p(r * 0.28, top + 0.5, -1)], shingle);
  kit.face([p(l, top + 0.12, -2.4), p(l, top + 0.12, o), p(l * 0.28, top + 0.5, -1), p(l * 0.28, top + 0.5, -2.4)], shingle);
  kit.face([p(l * 0.28, top + 0.5, -1), p(r * 0.28, top + 0.5, -1), p(r * 0.28, top + 0.5, -2.4), p(l * 0.28, top + 0.5, -2.4)], shingle);
}

/** Crossed laths under the floor of a porch. */
function lattice(kit: Kit, wall: Frame, a0: number, a1: number, y0: number, y1: number, d: number) {
  kit.panel(wall, rect(a0, y0, a1, y1), ["dark", "#161a18"], d - 0.05);
  if (!kit.fine) return;
  const h = y1 - y0;
  row(a0, a1 - h, 0.13, (a) => {
    for (const s of [0, 1])
      kit.panel(wall, s ? [[a, y0], [a + 0.04, y0], [a + h + 0.04, y1], [a + h, y1]] : [[a + h, y0], [a + h + 0.04, y0], [a + 0.04, y1], [a, y1]], green, d + s * 0.008);
  });
}

/** The brick piers, the deck and the metal roof of the porch, with the balcony on its left end. */
function porch(kit: Kit) {
  const F = facing(0, front);
  const deep = -front - 0.3;
  const piers = [-5.72, -1.47, 1.42, 5.72];
  for (const a of piers) {
    const wall = F.move(a, 0, deep - 0.28);
    const at = wall.o;
    box(kit, [at[0], -1, at[2]], [0.56, 5.7, 0.56], brick);
    box(kit, [at[0], -1, at[2]], [0.66, 2.55, 0.66], cast);
    if (!kit.far)
      for (const s of [-1, 1]) {
        if (a * s > 5) continue;
        // A curved bracket on either side of the pier.
        kit.slab(wall, ([[0.28, 4.05], [0.36, 4.05], [0.42, 4.32], [0.62, 4.5], [0.62, 4.64], [0.28, 4.64]] as P2[]).map(([x, y]) => [x * s, y]), -0.05, 0.05, white, { back: true, bevel: 0.01 });
      }
  }
  const stair: P2 = [-1.16, 1.1];
  for (const [a, b] of [[-5.9, stair[0]], [stair[1], 5.9]]) {
    kit.slab(F, rect(a, deck - 0.34, b, deck), 0, deep - 0.04, green, { bevel: 0.01 });
    lattice(kit, F, a + 0.15, b - 0.1, -0.2, deck - 0.34, deep - 0.3);
  }
  kit.slab(F, rect(stair[0], deck - 0.34, stair[1], deck), 0, 0.85, green, { bevel: 0.01 });
  for (const s of [-1, 1]) {
    const end = F.move(s * 5.75, 0, 0).turn(s * 90);
    lattice(kit, end, s > 0 ? -deep + 0.6 : 0.1, s > 0 ? -0.1 : deep - 0.6, -0.2, deck - 0.34, 0);
  }
  const step = F.move(0, 0, 0.85);
  steps(kit, step, stair[0], stair[1], deck, 8, deck / 8, 0.235, green);
  lean(kit, F, -6.38, 6.38, 5.5, 4.88, -front, tin, white, { hips: [0.7, 0.7], fascia: 0.2, seams: 0.55 });
  // The balcony sits in the slope of the porch roof.
  const [l, r] = [-5.95, -1.2];
  kit.slab(F, rect(l, 4.95, r, 5.42), 0, deep, green, { bevel: 0.01 });
  for (const a of [piers[0], piers[1]]) {
    const at = F.at(a, 0, deep - 0.28);
    box(kit, [at[0], 4.9, at[2]], [0.56, 1.45, 0.56], brick);
    box(kit, [at[0], 6.2, at[2]], [0.68, 0.14, 0.68], cast);
    box(kit, [at[0], 6.34, at[2]], [0.46, 0.14, 0.46], cast);
  }
  if (kit.far) return;
  const y = 5.42,
    d = deep - 0.28;
  const bars = { every: 2, bars: 0.13, r: 0.022 };
  handrail(kit, [F.at(l + 0.23, y, 0), F.at(l + 0.23, y, d - 0.28)], 1.02, rail, bars);
  handrail(kit, [F.at(-5.44, y, d + 0.18), F.at(-1.75, y, d + 0.18)], 1.02, rail, bars);
  handrail(kit, [F.at(r - 0.07, y, d), F.at(r - 0.07, y, 0)], 1.02, rail, bars);
  handrail(kit, [F.at(-5.44, deck, d), F.at(-1.75, deck, d)], 1.04, rail, bars);
  handrail(kit, [F.at(1.7, deck, d), F.at(5.44, deck, d)], 1.04, rail, bars);
  for (const s of [-1, 1]) handrail(kit, [F.at(s * 5.72, deck, 0), F.at(s * 5.72, deck, d - 0.28)], 1.04, rail, bars);
  for (const a of [stair[0] + 0.05, stair[1] - 0.05]) {
    handrail(kit, [step.at(a, deck - 0.1, 0), step.at(a, 0, 1.88)], 1, rail, { every: 2, bars: 0.16 });
    kit.tube([F.at(a, deck, 0.1), F.at(a, deck + 0.01, 0.85)], 0.02, rail, 4);
  }
  kit.tube([F.at(-1.75, 4.7, d + 0.3), F.at(-1.52, 4.4, d + 0.32), F.at(-1.52, 0.1, d + 0.32)], 0.05, white, 6);
}

/** The sign on the pier and the banner on the railing. */
function signs(kit: Kit) {
  if (kit.far) return;
  const P = facing(-5.72, -0.3);
  const ink: Finish = ["paint", "#2b2f33"];
  kit.slab(P, rect(-0.2, 2.45, 0.2, 4), 0, 0.03, white, { bevel: 0.005 });
  kit.slab(P, rect(-0.2, 3.42, 0.2, 3.66), 0, 0.034, ink, { bevel: 0 });
  letters(kit, P, "185", 0, 3.76, 0.13, 0.03, ink);
  letters(kit, P, "CPE", 0, 3.5, 0.09, 0.034, white);
  letters(kit, P, "CHEZ NOUS", 0, 3.24, 0.05, 0.03, ink);
  letters(kit, P, "CHEZ VOUS", 0, 3.14, 0.05, 0.03, ink);
  [["#d9a23a", 2.95], ["#5a8f6a", 2.8], ["#4d7ea8", 2.65]].forEach(([c, y], i) =>
    kit.panel(P, arch((i - 1) * 0.1, (y as number) - 0.02, 0.11, 0.13, "round", 8), ["paint", c as string], 0.034),
  );
  const cloth = facing(-3.4, -0.5);
  kit.slab(cloth, rect(-1.0, 1.95, 1.0, 2.52), 0, 0.012, ["paint", "#d6d4ca"], { bevel: 0, back: true });
  kit.panel(cloth, [[-1, 2.36], [-0.3, 2.44], [0.4, 2.33], [1, 2.42], [1, 2.52], [-1, 2.52]], ["paint", "#c99a35"], 0.016);
}

/** The hedges behind their iron fence, and the play yard on the avenue. */
function grounds(kit: Kit) {
  const line = 0.62;
  hedge(kit, [[-6.3, 0.1], [-1.75, 0.1]], 0.75, 1, leaves);
  hedge(kit, [[1.75, 0.1], [7.2, 0.1], [7.2, -15.2]], 0.75, 1, leaves);
  pickets(kit, [[-6.8, -0.4], [-6.8, line], [-1.4, line]], 0.85, iron);
  pickets(kit, [[1.4, line], [7.75, line], [7.75, -28.8], [-11, -28.8]], 1.05, iron);
  way(kit, [[5.4, -17.2], [5.4, -28.4]], 4.2, ["paint", "#3d6a92"], { lift: 0.07 });
  if (kit.far) return;
  // A play house, a slide and a sand box.
  const g = kit.ground(5.6, -21);
  box(kit, [5.6, g + 0.07, -22.6], [1.3, 1.05, 1.1], ["paint", "#8fae3b"], { bevel: 0.05 });
  tiers(kit, [{ y: g + 1.12, plan: [[4.85, -21.95], [6.35, -21.95], [6.35, -23.25], [4.85, -23.25]] }, { y: g + 1.75, plan: [[4.95, -22.6], [6.25, -22.6], [6.25, -22.6], [4.95, -22.6]] }], ["paint", "#5f8a3a"], { lid: false });
  kit.panel(facing(5.6, -22.04), rect(-0.28, g + 0.1, 0.28, g + 0.85), ["dark", "#20261d"], 0.01);
  box(kit, [4.6, g + 0.07, -25.6], [1.7, 0.22, 1.5], ["paint", "#c79a2e"], { bevel: 0.03, top: ["gravel", "#b9a47c"] });
}

function roof(kit: Kit) {
  hipped(kit, [-W, back, W, -2.4], eave, slope, shingle, white, { over: 0.65 });
  const under = eave + 1.4 * slope;
  dormer(kit, facing(-0.1, front + 0.65 - 1.4), 2.05, under);
  dormer(kit, facing(-W - 0.65 + 1.4, -9, 270), 2.2, under);
}

export const garderie: Site = {
  name: "CPE Chez nous chez vous",
  roofs: [1119],
  origin: [236.33, 855.145],
  degrees: -67.7,
  radius: 32,
  spruces: [[8.6, -0.6, 15, 2.9, "blue"], [-8.7, 0.1, 12.5, 2.5, "blue"]],
  build(kit) {
    street(kit);
    flanks(kit);
    rear(kit);
    roof(kit);
    porch(kit);
    signs(kit);
    grounds(kit);
    // Grey blocks stand a little proud below the brick.
    kit.course([[-W, back], [-W, front], [W, front], [W, back]], -1, [[0.05, 0], [0.05, 2.7], [0, 2.75]], block);
  },
};
