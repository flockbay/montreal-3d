import type { Site } from "./index.ts";
import {
  arch,
  between,
  circle,
  facing,
  reach,
  rect,
  type Finish,
  type Frame,
  type Kit,
  type Opening,
  type P2,
  type P3,
} from "./kit.ts";
import {
  balcony,
  box,
  corbels,
  door,
  flight,
  handrail,
  letters,
  parapet,
  row,
  steps,
  vent,
} from "./parts.ts";

const brick: Finish = ["brick", "#744138"];
const stone: Finish = ["limestone", "#a29b8c"];
const worn: Finish = ["limestone", "#8f897c"];
const stained: Finish = ["limestone", "#6d6a62"];
const lead: Finish = ["paint", "#4c4d50"];
const patina: Finish = ["copper", "#76998a"];
const bronze: Finish = ["paint", "#263c36"];
const frame: Finish = ["paint", "#2e2d2e"];
const pane: Finish = ["glass", "#2b363e"];
const blind: Finish = ["glass", "#77848c"];
const felt: Finish = ["gravel", "#84877f"];
const grey: Finish = ["gravel", "#75746f"];
const white: Finish = ["paint", "#c9c9c4"];
const iron: Finish = ["metal", "#2a2a2c"];
const steel: Finish = ["metal", "#8d9092"];

const base = 1.95,
  belt = 4.7,
  shelf = 5.8,
  roof = 10.45,
  top = 11.85;
// The outer faces of the brick walls, left to right as seen from outside.
const left: P2 = [-10.3, -0.75],
  right: P2 = [10.2, -0.75],
  rear: P2 = [6.85, -25.2],
  lane: P2 = [-13.9, -22.6],
  turn: P2 = [-11.25, -6.5];
const jog = 0.2,
  bay: P2 = [-2.35, 1.6];

const sash = (a: number, y: number, w: number, h: number, glass = pane): Opening => ({
  loop: arch(a, y, w, h, "flat"),
  depth: 0.32,
  reveal: brick,
  frame,
  glass,
  columns: w > 1 ? 2 : 1,
  frameWidth: 0.09,
  bar: 0.09,
});

/** The stone around a window upstairs: blocks at the corners, a key and a sill on two brackets. */
function dressing(kit: Kit, wall: Frame, a: number, w: number) {
  const flare = 0.1;
  for (const s of [-1, 1]) {
    const x = a + s * (w / 2 + 0.1);
    kit.slab(wall, [[x - 0.17, 8.62], [x + 0.17, 8.62], [x + 0.17 + (s > 0 ? flare : 0), 9.38], [x - 0.17 - (s < 0 ? flare : 0), 9.38]], 0, 0.13, stone);
  }
  if (kit.far) return;
  kit.slab(wall, [[a - 0.15, 8.8], [a + 0.15, 8.8], [a + 0.25, 9.55], [a - 0.25, 9.55]], 0, 0.17, stone);
  kit.slab(wall, rect(a - w / 2 - 0.25, 6.16, a + w / 2 + 0.25, 6.4), -0.2, 0.16, stone);
  for (const s of [-1, 1]) kit.block(wall, a + s * (w / 2 - 0.02), 0.2, 6.02, 6.16, 0, 0.12, stone);
  // The bar across one of the two sashes.
  if (kit.fine) {
    const x = w > 1 ? a + w / 4 : a;
    kit.block(wall, x, w > 1 ? w / 2 : w, 7.5, 7.57, -0.32, -0.25, frame, 0);
  }
}
function lamp(kit: Kit, wall: Frame, a: number, y = 6.95) {
  if (kit.far) return;
  kit.block(wall, a, 0.1, y - 0.05, y + 0.05, 0, 0.14, iron, 0);
  kit.lathe(wall.at(a, y - 0.22, 0.24), [[0, 0], [0.11, 0], [0.11, 0.46], [0, 0.46]], kit.sides(12), ["metal", "#3b3b3d"]);
}

/** The rusticated foot of the walls between two breaks. */
function plinth(kit: Kit, line: P2[]) {
  const shape: P2[] = [[0.16, -2.5]];
  for (const y of [0.02, 0.42, 0.82]) shape.push([0.16, y - 0.025], [0.12, y], [0.16, y + 0.025]);
  shape.push([0.16, 1.12], [0.07, 1.18], [0.07, 1.26], [0.2, 1.36], [0.2, 1.72], [0.12, 1.78], [0.12, base - 0.02], [0, base]);
  kit.course(line, 0, kit.far ? [[0.16, -2.5], [0.16, 1.2], [0.2, 1.36], [0.2, 1.75], [0, base]] : shape, worn);
}

function garage(kit: Kit, wall: Frame, a: number, w: number, y: number, h: number, d: number) {
  const skin: Finish = ["paint", "#33291f"];
  kit.panel(wall, rect(a - w / 2, y, a + w / 2, y + h), skin, d);
  if (kit.far) return;
  const rows = 9;
  if (kit.fine)
    for (let i = 1; i < rows; i++) kit.block(wall, a, w, y + (h * i) / rows - 0.012, y + (h * i) / rows + 0.012, d, d + 0.015, ["paint", "#1c1712"], 0);
  for (const i of [3, 4, 5])
    row(a - w / 2 + 0.15, a + w / 2 - 0.15, 0.94, (x) => {
      const b = y + (h * (i + 0.5)) / rows;
      const light = rect(x - 0.34, b - 0.13, x + 0.34, b + 0.13);
      kit.panel(wall, light, ["glass", "#2c343a"], d + 0.02);
      if (kit.fine) kit.band(wall, light, 0, 0.04, d, d + 0.04, ["paint", "#241d16"], { closed: true, bevel: 0 });
    });
}

function front(kit: Kit) {
  const F = facing(0, left[1]);
  const upstairs: [number, number, Finish][] = [
    [-8.15, 1.5, blind], [-4.7, 1.5, blind], [3.85, 1.5, pane], [7.65, 1.5, blind],
  ];
  const high = upstairs.map(([a, w, g]) => sash(a, 6.4, w, 2.4, g));
  kit.wall(F, rect(left[0], -2.5, bay[0], top), brick, [
    ...high.slice(0, 2),
    { ...sash(-8.15, base, 1.55, 2.72), sill: undefined },
    { ...sash(-4.75, base, 2.75, 2.72, pane), columns: 1 },
  ]);
  for (const s of [-1, 1]) kit.block(F, -4.75 + s * 0.78, 0.16, base, 4.67, -0.32, -0.2, frame, 0.01);
  if (kit.fine) {
    kit.block(F, -7.76, 0.72, 3.25, 3.32, -0.32, -0.25, frame, 0);
    // A drawn blind behind the middle pane.
    kit.panel(F, rect(-5.42, 2.6, -4.06, 4.6), ["glass", "#8c9293"], -0.3);
  }
  const gate: P2 = [2.35, 8.8];
  kit.wall(F, rect(bay[1], -2.5, right[0], top), brick, [
    ...high.slice(2),
    { loop: rect(gate[0], 0.02, gate[1], 4.1), depth: 1.05, reveal: ["paint", "#7c8488"], open: true },
  ]);
  garage(kit, F, (gate[0] + gate[1]) / 2, gate[1] - gate[0], 0.02, 4.08, -1.05);
  kit.face([F.at(gate[0], 0.03, 0.1), F.at(gate[1], 0.03, 0.1), F.at(gate[1], 0.03, -1.05), F.at(gate[0], 0.03, -1.05)], worn);
  // The great lintel over the engine door.
  for (const [a, b] of [[2.05, 5.55], [5.85, 9.45]]) kit.slab(F, rect(a, 4.1, b, belt), -0.1, 0.1, stone);
  for (const [a, w] of upstairs) dressing(kit, F, a, w);
  for (const a of [-9.7, -6.45, -3, 2.2, 5.75, 9.75]) lamp(kit, F, a);

  const B = F.move(0, 0, jog);
  const middle = (bay[0] + bay[1]) / 2;
  const slim = [middle - 0.74, middle + 0.74];
  kit.wall(B, rect(bay[0], belt, bay[1], 11.2), brick, slim.map((a) => sash(a, 6.4, 0.76, 2.4, blind)));
  for (const a of slim) dressing(kit, B, a, 0.76);
  lamp(kit, B, middle);
  for (const [a, turned] of [[bay[0], -90], [bay[1], 90]])
    kit.panel(facing(a, left[1], turned).move(0, 0, 0), rect(turned > 0 ? -jog : 0, -2.5, turned > 0 ? 0 : jog, top), brick);
  portal(kit, B, middle);
  gable(kit, B, middle);
  if (!kit.far) {
    // The sign, the plate of the building beside and a flag.
    kit.slab(F, rect(1.68, 2.1, 2.24, 3.6), 0, 0.08, ["paint", "#3a4150"]);
    letters(kit, F, "CASERNE 37", 1.96, 3.35, 0.065, 0.08, white, { weight: 0.13 });
    letters(kit, F, "SERVICE", 1.92, 3.0, 0.075, 0.08, white, { weight: 0.13 });
    letters(kit, F, "DE SÉCURITÉ", 1.96, 2.86, 0.06, 0.08, white, { weight: 0.13 });
    letters(kit, F, "INCENDIE", 1.94, 2.72, 0.07, 0.08, white, { weight: 0.13 });
    kit.panel(F, circle(1.96, 2.38, 0.13, 20), white, 0.085);
    kit.slab(F, rect(9.28, 2.2, 9.7, 2.8), 0, 0.05, ["paint", "#23302a"]);
    const foot = B.at(1.45, 3.9, 0),
      tip = B.at(1.0, 5.6, 1.25);
    kit.tube([foot, tip], 0.022, iron);
    const cloth: P3[] = [tip, B.at(1.08, 5.3, 1.03), B.at(1.2, 4.35, 0.98), B.at(1.12, 4.05, 1.12), B.at(1.04, 4.5, 1.22)];
    kit.face(cloth, ["paint", "#a32026"]);
    kit.face([...cloth].reverse(), ["paint", "#a32026"]);
    for (const [a, w] of [[-8.1, 1.5], [-4.7, 1.55]]) {
      kit.panel(F, rect(a - w / 2, 0.4, a + w / 2, 0.68), ["dark", "#171716"], 0.166);
      kit.slab(F, rect(a - w / 2 - 0.02, 0.68, a + w / 2 + 0.02, 0.72), 0.1, 0.19, worn);
    }
  }
}

function portal(kit: Kit, B: Frame, a: number) {
  const opening = rect(a - 0.8, 0.3, a + 0.8, 3.65);
  const [l, r] = bay;
  kit.wall(B, rect(l, -2.5, r, belt), stone, [{ loop: opening, depth: 0.6, open: true, reveal: worn }]);
  const path: P2[] = [[a - 0.8, 0.1], [a - 0.8, 3.65], [a + 0.8, 3.65], [a + 0.8, 0.1]];
  kit.band(B, path, 0.02, 0.17, -0.2, 0.08, stone);
  kit.band(B, path, 0.21, 0.36, 0, 0.16, stone);
  kit.band(B, path, 0.4, 0.5, 0, 0.24, stone);
  if (!kit.far) kit.slab(B, rect(a - 1.4, 4.1, a + 1.4, 4.24), 0, 0.3, stone);
  door(kit, B, a, 0.3, 1.6, 2.35, -0.55, { leaves: 2, wood: ["paint", "#2c2420"], lights: 0.86, panels: 0, glass: pane });
  kit.glazing(B, rect(a - 0.8, 2.65, a + 0.8, 3.65), -0.55, { frame: ["paint", "#2c2420"], glass: pane, frameWidth: 0.1 });
  kit.block(B, a, 2, -1, 0.3, -0.6, 0.34, stone);
  if (kit.far) return;
  for (const s of [-1, 1]) {
    kit.block(B, a + s * 1.62, 0.5, -1, 0.62, 0, 0.14, worn);
    kit.slab(B, rect(a + s * 1.55 - 0.12, 2.35, a + s * 1.55 + 0.12, 2.47), 0, 0.02, white);
  }
}

/** The rounded top of the middle bay, with a carved shield. */
function gable(kit: Kit, B: Frame, a: number) {
  const half = (bay[1] - bay[0]) / 2,
    shoulder = 12.12,
    r = half - 0.36,
    rise = 0.78;
  const R = (r * r + rise * rise) / (2 * rise),
    t0 = Math.asin(r / R),
    n = kit.sides(22);
  const curve = Array.from({ length: n + 1 }, (_, i): P2 => {
    const t = -t0 + (2 * t0 * i) / n;
    return [a + R * Math.sin(t), shoulder + rise - R + R * Math.cos(t)];
  });
  const crown: P2[] = [[a - half, shoulder], ...curve, [a + half, shoulder]];
  kit.slab(B, [[a - half, 10.9], [a + half, 10.9], ...[...crown].reverse()], -0.5, 0, brick, { back: true, bevel: 0 });
  kit.band(B, crown, 0, 0.15, -0.56, 0.09, patina, { bevel: 0.015 });
  if (kit.far) {
    kit.slab(B, rect(a - 0.75, 11.45, a + 0.75, 12.3), 0, 0.08, stone);
    return;
  }
  kit.slab(B, rect(a - half + 0.05, 11.12, a + half - 0.05, 11.3), 0, 0.05, stone);
  kit.slab(B, rect(a - 1, 11.3, a + 1, 11.5), 0, 0.16, stone);
  kit.tube([B.at(a - 1.25, 11.34, 0.42), B.at(a + 1.25, 11.34, 0.42)], 0.045, iron);
  const m = kit.sides(28);
  const oval = (w: number, h: number) =>
    Array.from({ length: m }, (_, i): P2 => {
      const t = (2 * Math.PI * i) / m;
      return [a + w * Math.cos(t), 11.98 + h * Math.sin(t)];
    });
  kit.slab(B, oval(0.34, 0.43), 0, 0.12, worn, { bevel: 0.06 });
  kit.band(B, oval(0.34, 0.43), 0, 0.1, 0, 0.18, stone, { closed: true, bevel: 0.03 });
  for (const s of [-1, 1]) {
    // Scrolls roll out from the shield to both sides.
    kit.slab(B, ([[0.3, 11.5], [0.98, 11.5], [1, 11.66], [0.7, 11.8], [0.5, 12.05], [0.38, 12.1]] as P2[]).map(([x, y]) => [a + s * x, y]), 0, 0.09, stone, { bevel: 0.03 });
    for (const [x, y, q] of [[0.86, 11.65, 0.13], [0.62, 11.72, 0.08], [0.5, 12.1, 0.07], [0.16, 12.44, 0.07]])
      kit.lathe(B.at(a + s * x, y, 0.05), [[q, -q], [q * 1.05, 0], [q * 0.6, q * 0.8], [0, q]], 10, stone);
  }
}

function side(kit: Kit) {
  const wall = between(right, rear),
    l = reach(right, rear);
  const high = [2.3, 5.6, 9.7, 13.75, 17.9, 22];
  const low = [5.6, 9.7, 13.7, 17.8];
  const gate = 21.95;
  kit.wall(wall, rect(0, -2.5, l, top), brick, [
    ...high.map((a, i) => sash(a, 6.4, 1.45, 2.4, i % 3 ? blind : pane)),
    ...low.map((a) => ({ ...sash(a, base, 1.7, 2.72), frame: ["paint", "#1f1f21"] as Finish })),
    { loop: rect(gate - 0.83, -0.35, gate + 0.83, belt - 0.02), depth: 0.9, open: true, reveal: ["paint", "#1c1c1d"] },
  ]);
  for (const a of high) dressing(kit, wall, a, 1.45);
  for (const a of [0.6, 3.95, 7.6, 11.7, 15.8, 19.95, 23.6]) lamp(kit, wall, a);
  const black: Finish = ["paint", "#1b1b1d"];
  kit.panel(wall, rect(gate - 0.83, -0.35, gate + 0.83, belt), black, -0.9);
  kit.face([wall.at(gate - 0.83, -0.35, 0.1), wall.at(gate + 0.83, -0.35, 0.1), wall.at(gate + 0.83, -0.35, -0.9), wall.at(gate - 0.83, -0.35, -0.9)], worn);
  if (!kit.far) {
    kit.glazing(wall, rect(gate - 0.75, 2.2, gate + 0.35, 2.75), -0.86, { frame: black, glass: pane, frameWidth: 0.05 });
    kit.glazing(wall, rect(gate - 0.75, 2.9, gate + 0.35, 4), -0.86, { frame: black, glass: pane, frameWidth: 0.05 });
    kit.tube([wall.at(gate - 0.45, -0.1, -0.8), wall.at(gate - 0.45, 1.9, -0.8)], 0.025, steel);
    kit.block(wall, gate, 1.6, 1.95, 2.08, -0.9, -0.8, iron, 0);
    // A stone tablet where a window could have been.
    const a = 2.35;
    kit.slab(wall, [[a - 0.55, 2.6], [a - 0.32, 2.6], [a - 0.32, 2.4], [a - 0.14, 2.4], [a - 0.14, 2.25], [a + 0.14, 2.25], [a + 0.14, 2.4], [a + 0.32, 2.4], [a + 0.32, 2.6], [a + 0.55, 2.6], [a + 0.55, 3.95], [a + 0.32, 3.95], [a + 0.32, 4.15], [a - 0.32, 4.15], [a - 0.32, 3.95], [a - 0.55, 3.95]], 0, 0.06, stone);
    for (const s of [-1, 1]) for (const b of [1.98, 4.42]) kit.block(wall, a + s * 0.8, 0.2, b, b + 0.2, 0, 0.05, stone, 0.01);
  }
  // Brick courses stand out below the stone band.
  return gate;
}

function laneSide(kit: Kit) {
  const near = between(turn, left),
    l = reach(turn, left);
  const a = l - 3.6;
  kit.wall(near, rect(0, -2.5, l, top), brick, [
    sash(a, 6.4, 1.3, 2.4, blind),
    { ...sash(a, base, 1.25, 2.72), columns: 2 },
  ]);
  dressing(kit, near, a, 1.3);
  lamp(kit, near, l - 1.2);
  lamp(kit, near, 0.7);
  const end: P2 = [-14.85, -28];
  const far = between(end, turn),
    w = reach(end, turn);
  const rough = [2.2, 5.6, 8.7, 12.1, 16.9, 21.1].map((x) => x - 0.4);
  const arched = (x: number, y: number, h: number): Opening => ({
    loop: arch(x, y, 1.2, h, "segment", kit.sides(8)),
    depth: 0.25,
    reveal: brick,
    frame,
    glass: pane,
    rows: 2,
    sill: { finish: worn, wide: 0.2, h: 0.2 },
  });
  kit.wall(far, rect(0, -2.5, w, 10.75), brick, [
    ...rough.map((x) => arched(x, 6.2, 2.5)),
    ...rough.slice(2).map((x) => arched(x, 1.9, 2.7)),
    { loop: rect(1, 1.5, 6, 3.7), depth: 0.25, frame, glass: pane, columns: 4, rows: 2, reveal: brick },
  ]);
  kit.slab(far, rect(0, -2.5, w, 0.75), 0, 0.09, ["limestone", "#85837d"]);
  if (!kit.far) {
    for (const x of rough.slice(2)) kit.panel(far, rect(x - 0.5, 0.1, x + 0.5, 0.55), ["dark", "#1c1b1a"], 0.095);
    kit.block(far, rough[5], 0.7, 8.05, 8.45, -0.2, 0.35, white);
    kit.tube([far.at(w - 0.6, -0.5, 0.08), far.at(w - 0.6, 10.6, 0.08)], 0.05, ["metal", "#4a4744"]);
  }
  return { end, w };
}

function trim(kit: Kit) {
  const jogged: P2[] = [
    turn, left,
    [bay[0], left[1]], [bay[0], left[1] + jog], [bay[1], left[1] + jog], [bay[1], left[1]],
    right, rear,
  ];
  // Stone belt between the two floors, under a sloped lead cover.
  kit.course(jogged, belt, [[0, 0], [0.1, 0], [0.1, 0.42], [0.16, 0.46], [0.16, 0.52], [0.24, 0.6], [0.36, 0.72], [0.36, 0.84], [0.3, 0.88]], stone);
  kit.course(jogged, belt, [[0.3, 0.88], [0, shelf - belt]], lead);
  kit.course(jogged, 8.88, [[0, 0], [0.09, 0], [0.09, 0.4], [0, 0.4]], stone);
  if (!kit.far) {
    const F = facing(0, left[1]);
    // Rain has blackened the frieze where letters once held on.
    for (const [a, w] of [[-9.3, 0.7], [-7.6, 1.5], [-5.4, 1.3], [-3.6, 0.8], [3.1, 0.8], [4.4, 0.9], [5.9, 0.9], [7.9, 0.95]])
      kit.panel(F, rect(a - w / 2, belt + 0.06, a + w / 2, belt + 0.38), stained, 0.104);
  }
  const eave = 10.02;
  kit.course(jogged, eave, [[0, 0], [0.08, 0], [0.08, 0.14], [0.16, 0.2], [0.16, 0.48], [0.62, 0.5], [0.62, 0.68], [0.7, 0.72], [0.86, 0.94]], bronze);
  kit.course(jogged, eave, [[0.86, 0.94], [0.88, 0.95], [0.88, 1], [0, 1.16]], patina);
  for (let i = 0; i + 1 < jogged.length; i++) {
    const l = reach(jogged[i], jogged[i + 1]);
    if (l < 1) continue;
    corbels(kit, between(jogged[i], jogged[i + 1]), 0, l, eave + 0.5, 0.56, [0.26, 0.28, 0.54], ["paint", "#35564b"]);
  }
  parapet(kit, [turn, left, [bay[0], left[1]]], roof, top, brick, patina, { h: 0.16, out: 0.1 });
  parapet(kit, [[bay[1], left[1]], right, rear], roof, top, brick, patina, { h: 0.16, out: 0.1 });
}

function tower(kit: Kit) {
  const M = facing(-2, -22, 7.6);
  const half = 1.98;
  const wash: Finish = ["limestone", "#9a9384"];
  for (const t of [0, 90, 180, 270]) {
    const wall = M.turn(t).move(0, 0, half);
    kit.wall(wall, rect(-half, 9, half, 19.05), brick, [
      { loop: arch(0, 15.6, 0.7, 1.7, "flat"), depth: 0.3, frame, glass: ["dark", "#1a1a1b"], reveal: brick },
    ]);
    if (!kit.far) for (const s of [-1, 1]) kit.block(wall, s * 1.15, 0.22, 18.05, 18.27, 0, 0.03, wash, 0.01);
    // The lookout: brick panels between fluted stone corners.
    const upper = wall.move(0, 0, -0.14);
    const h2 = half - 0.14,
      cut = 0.24,
      flat = h2 - cut;
    kit.wall(upper, rect(-flat, 19.3, flat, 23.75), brick, [
      { loop: arch(0, 20.75, 0.8, 1.95, "flat"), depth: 0.35, frame, glass: ["glass", "#39454c"], reveal: brick, rows: 2, frameWidth: 0.08 },
    ]);
    for (const [b0, b1] of [[20.3, 20.7], [23.0, 23.22], [23.6, 24.02]]) kit.slab(upper, rect(-flat, b0, flat, b1), 0, 0.07, wash);
    for (const s of [-1, 1]) {
      const a = s * (flat - 0.18);
      kit.slab(upper, rect(a - 0.2, 19.35, a + 0.2, 24.02), 0, 0.09, wash);
      if (kit.fine) for (const x of [-0.1, 0, 0.1]) kit.block(upper, a + x, 0.045, 20.9, 23, 0.06, 0.12, wash, 0.015);
    }
    // Each corner is cut off at an angle up to a sloped block of stone.
    const p = upper.at(flat, 0),
      q = M.turn(t + 90).move(0, 0, half - 0.14).at(-flat, 0);
    const corner = between([p[0], p[2]], [q[0], q[2]]);
    const cw = reach([p[0], p[2]], [q[0], q[2]]);
    kit.panel(corner, rect(0, 19.2, cw, 24.02), wash, 0.05);
    // A low brick gable on every side, with a dark coping that follows it.
    const line: P2[] = [[-h2 + 0.05, 24.45], [-1.15, 24.45], [-1.15, 24.62], [0, 25.15], [1.15, 24.62], [1.15, 24.45], [h2 - 0.05, 24.45]];
    const g = upper.move(0, 0, -0.05);
    kit.slab(g, [[-h2 + 0.05, 23.9], [h2 - 0.05, 23.9], ...[...line].reverse()], -0.25, 0, brick, { bevel: 0, back: true });
    kit.band(g, kit.far ? [line[0], line[3], line[6]] : line, 0, 0.17, -0.3, 0.1, ["paint", "#55504d"], { bevel: 0.01 });
    if (!kit.far) kit.block(g, 0, 0.24, 24.42, 24.7, 0, 0.03, wash, 0.01);
  }
  const ring = [0, 90, 180, 270].map((t): P2 => {
    const p = M.turn(t).at(-half, 0, half);
    return [p[0], p[2]];
  });
  kit.course(ring, 18.8, [[0, 0], [0.06, 0.04], [0.06, 0.26], [0.2, 0.34], [0.2, 0.42]], wash, { closed: true });
  kit.course(ring, 18.8, [[0.2, 0.42], [-0.16, 0.7]], lead, { closed: true });
  kit.face(ring.map(([u, v]): P3 => [-2 + (u + 2) * 0.92, 24.2, -22 + (v + 22) * 0.92]), felt);
}

function hallRoof(kit: Kit) {
  kit.face([left, right, rear, lane, turn].map(([u, v]): P3 => [u, roof, v]), felt);
  // The low end walls towards the lane and the annex.
  parapet(kit, [rear, lane, turn], roof - 0.05, 10.75, brick, lead, { h: 0.1, out: 0.05 });
  kit.panel(between(rear, lane), rect(0, 9.6, reach(rear, lane), 10.75), brick);
  box(kit, [-10.88, 9.5, -7.6], [0.95, 4.65, 1.55], brick, { turn: 9 });
  box(kit, [-10.88, 14.1, -7.6], [1.15, 0.18, 1.75], stone, { turn: 9 });
  box(kit, [1.1, 9.7, -26.3], [6, 2.1, 2.4], ["brick", "#75382c"], { turn: 7.6, top: felt });
  box(kit, [-11, roof, -23.4], [2, 1.9, 1.4], ["metal", "#a5a6a2"], { turn: 7.6 });
  if (kit.far) return;
  kit.tube([[-2, roof + 0.02, -19.5], [0.1, roof + 0.02, -1.3]], 0.12, ["paint", "#a3b3a8"], 4);
  for (const [u, v] of [[-5, -19.3], [-4.4, -16], [-3.3, -12.8], [-0.7, -17], [0.4, -13.6], [2.3, -10.2]])
    box(kit, [u, roof, v], [1.15, 0.35, 1.35], ["metal", "#6d716f"], { turn: 7.6, top: ["glass", "#39444a"], bevel: 0.08 });
  for (const [u, v] of [[-10.2, -13.2], [-9.4, -8.5], [-7.5, -9], [-3.3, -9], [-1.6, -3], [0.7, -2], [6, -2.4], [3.2, -4], [4.2, -8], [8, -9.5], [5, -18.8], [5.4, -21.2], [-9.4, -18.8]])
    vent(kit, u, roof, v, steel, 0.65, 0.17);
}

/** Narrow windows with white sashes in a wall, each from its left end, sill, width and height. */
const lights = (list: number[][], more: Partial<Opening>): Opening[] =>
  list.map(([a, y, w, h]) => ({ loop: rect(a, y, a + w, y + h), depth: 0.12, frame: white, glass: blind, frameWidth: 0.06, bar: 0.05, ...more }));

/** The apartments at 8126 share the roof level behind the hall. */
function annex(kit: Kit, end: P2) {
  const brown: Finish = ["brick", "#5f4136"];
  const front: P2 = [6.98, -25.2],
    back: P2 = [5.85, -32.5];
  const wall = between(front, back),
    l = reach(front, back),
    m = l / 2;
  const g = -0.6;
  const at = (y: number) => y + g;
  const tan: Finish = ["limestone", "#a4967f"];
  const three = [[m - 2.86, 1.22], [m - 0.99, 1.98], [m + 1.64, 1.26]];
  const holes: Opening[] = [
    ...lights([5.2, 8.01].flatMap((y) => three.map(([a, w]) => [a, at(y), w, 1.22])), { columns: 2 }),
    ...lights(three.slice(1).map(([a, w]) => [a, at(2.31), w, 1.24]), { columns: 2 }),
    ...lights([[m - 0.64, at(0.24), 0.87, 0.84], [m + 1.58, at(0.24), 0.92, 0.84]], { frame, glass: pane }),
    { loop: rect(m - 2.98, at(0.35), m - 1.31, at(3.52)), depth: 1.2, open: true, reveal: ["paint", "#242426"] },
  ];
  kit.wall(wall, rect(0, -2.6, l, 10.05), brown, holes);
  // Rough stone faces the ground floor beside the door.
  const rubble: Finish = ["rockface", "#7f7a6e"];
  const below = [rect(m - 0.64, at(0.24), m + 0.23, at(1.08)), rect(m + 1.58, at(0.24), m + 2.5, at(1.08))];
  kit.slab(wall, rect(m - 1.31, -2, l, at(2.15)), 0, 0.07, rubble, { holes: below, bevel: 0 });
  kit.glazing(wall, rect(m - 2.98, at(0.41), m - 1.31, at(3.52)), -1.15, { frame: ["metal", "#1d1d20"], glass: pane, columns: 2, rows: 1 });
  if (!kit.far) {
    letters(kit, wall, "8126", m - 2.15, at(2.95), 0.2, -1.05, steel);
    for (const y of [5.05, 7.86]) kit.slab(wall, rect(0.1, at(y), l - 0.1, at(y) + 0.12), 0, 0.05, tan);
    kit.slab(wall, rect(m - 1.1, at(2.15), l, at(2.31)), 0, 0.09, tan);
  }
  kit.block(wall, m - 2.15, 1.7, -2, at(0.38), -1.2, 0.35, ["limestone", "#8b877d"]);
  const rim: P2[] = [front, back, [-4.6, -31.1], [-4.8, -29.4], end, lane];
  kit.panel(between(rim[2], rim[3]), rect(0, -2.5, reach(rim[2], rim[3]), 10.05), brown);
  const yard = between(rim[3], rim[4]);
  kit.wall(yard, rect(0, -2.5, reach(rim[3], rim[4]), 10.05), brick, lights([[1.2, 6.2, 1, 1.7], [4.4, 6.2, 1, 1.7], [7.4, 6.2, 1, 1.7], [4.4, 2.3, 1, 1.7], [7.4, 2.3, 1, 1.7]], { frame, glass: pane }));
  kit.face(rim.map(([u, v]): P3 => [u, 9.78, v]), grey);
  parapet(kit, rim.slice(0, 5), 9.75, 10.05, brown, white, { h: 0.1 });
  box(kit, [-11.4, -1.6, -29.4], [6.4, 2.9, 1.8], ["limestone", "#807d76"], { turn: 7.6 });
  for (const [u, v] of [[-9, -26], [-6.4, -26.6], [-3.5, -26.8], [2.5, -29.5], [4, -28], [-0.5, -30]]) vent(kit, u, 9.78, v, steel, 0.5, 0.14);
}

/** The grey stuccoed walk-up with a dry cleaner downstairs. */
function cleaner(kit: Kit) {
  const stucco: Finish = ["limestone", "#6b6e6f"],
    dark: Finish = ["limestone", "#4b4d50"];
  const p: P2[] = [[5.85, -32.5], [4.6, -40.5], [-12.3, -38], [-11.5, -32.9], [-8.3, -33.3], [-8, -30.9]];
  const wall = between(p[0], p[1]),
    l = reach(p[0], p[1]);
  const s = l / 8;
  const g = -0.8;
  const tops = 10.2;
  kit.wall(wall, rect(0, -2.8, l, tops), stucco, [
    ...[4.1, 7.55].flatMap((y) => [
      ...lights([[1.35 * s, y, 1, 1.85], [5.75 * s, y, 1.05, 1.85]], { columns: 2 }),
      ...lights([[3.75 * s, y - 0.6, 0.85, 2.5]], { rows: 3, glass: pane }),
    ]),
    { loop: rect(0.35, 0.45, 5 * s - 0.35, 2.25), depth: 0.12, frame: steel, glass: ["glass", "#33434a"], columns: 2, frameWidth: 0.07 },
    { loop: rect(5 * s - 0.05, g + 0.3, 6.2 * s, 2.25), depth: 0.8, frame: iron, glass: pane, reveal: dark, frameWidth: 0.1 },
    { loop: rect(6.75 * s, g + 0.35, 7.72 * s, 2.55), depth: 0.12, open: true, reveal: white },
  ]);
  const sill = [1.35 * s + 0.5, 5.75 * s + 0.52, 3.75 * s + 0.42];
  if (!kit.far) {
    for (const y of [4.1, 7.55])
      sill.forEach((a, i) => {
        kit.slab(wall, [[a - 0.62, y + 1.87], [a + 0.62, y + 1.87], [a + 0.72, y + 2.17], [a + 0.18, y + 2.17], [a + 0.16, y + 2.24], [a - 0.16, y + 2.24], [a - 0.18, y + 2.17], [a - 0.72, y + 2.17]], 0, 0.06, dark);
        if (i < 2) kit.slab(wall, rect(a - 0.65, y - 0.14, a + 0.65, y), 0, 0.1, dark);
      });
    kit.slab(wall, rect(0, 2.9, l, 3.05), 0, 0.14, stucco);
  }
  door(kit, wall, 7.23 * s, g + 0.35, 0.97 * s, 2.05, -0.1, { leaves: 1, wood: white, lights: 0.24, panels: 1, round: true });
  kit.glazing(wall, rect(6.75 * s, g + 2.4, 7.72 * s, 2.55), -0.1, { frame: white, glass: pane });
  // The long red and white sign.
  kit.block(wall, 2.85, 5.9, 2.32, 2.92, 0, 0.2, white);
  letters(kit, wall, "NETTOYEUR", 2.9, 2.42, 0.36, 0.2, ["paint", "#a3202c"], { weight: 0.24, spacing: 0.16, width: 1.25 });
  if (!kit.far) {
    kit.slab(wall, rect(0.05, 2.42, 0.42, 2.8), 0.19, 0.21, ["paint", "#27365c"]);
    kit.slab(wall, rect(0, -2, 5 * s - 0.2, g + 0.3), 0, 0.06, dark);
  }
  kit.block(wall, 5.6 * s, 1.3, -2, g + 0.28, -0.8, 0.35, ["limestone", "#7f7c74"]);
  kit.block(wall, 7.23 * s, 1.1, -2, g + 0.33, -0.12, 0.3, ["limestone", "#7f7c74"]);
  for (const [y, cloth] of [[3.55, ["paint", "#4e4f52"]], [7, undefined]] as [number, Finish | undefined][])
    balcony(kit, wall, 3.35 * s, y, 3.9, 1.15, ["paint", "#b4b5b2"], cloth ? iron : white, { cloth, h: 0.95, thick: 0.28 });
  for (let i = 1; i < p.length - 1; i++) {
    const q = between(p[i], p[i + 1]),
      w = reach(p[i], p[i + 1]);
    const back = i === 2 ? lights([[0.8, 4.4, 0.9, 1.6], [3.4, 4.4, 0.9, 1.6], [0.8, 7.6, 0.9, 1.6], [3.4, 7.6, 0.9, 1.6]], { glass: pane }) : [];
    kit.wall(q, rect(0, -2.6, w, tops), i === 1 ? ["limestone", "#7b7b76"] : ["brick", "#6e4a3a"], back);
  }
  kit.face(p.map(([u, v]): P3 => [u, 9.75, v]), grey);
  parapet(kit, p, 9.7, tops, stucco, white, { closed: true, h: 0.1 });
  kit.slab(wall, rect(0, tops - 0.35, l, tops), 0, 0.22, dark);
  box(kit, [-14.3, -2.4, -36.1], [4.9, 5.4, 2.9], ["boards", "#8a857a"], { turn: 7.6, top: grey });
  box(kit, [-11.6, 9.75, -36], [0.5, 1.1, 0.7], ["brick", "#6e4a3a"], { turn: 7.6 });
  for (const [u, v] of [[-9.4, -37], [-6.7, -34.5], [0.8, -37.6], [0.7, -33.6]]) vent(kit, u, 9.75, v, steel, 0.5, 0.14);
}

/** Two homes one above the other in dark brick, with a curtained balcony. */
function duplex(kit: Kit) {
  const dark: Finish = ["brick", "#38302b"];
  const p: P2[] = [[0.2, -39.9], [-0.78, -47.3], [-12.7, -45.6], [-11.9, -41], [-7.9, -41.6], [-7.6, -38.7]];
  const wall = between(p[0], p[1]),
    l = reach(p[0], p[1]),
    s = l / 6.4;
  const g = -0.95,
    tops = 6.3;
  kit.wall(wall, rect(0, -2.8, l, tops), dark, [
    ...[0.35, 3.45].flatMap((y) => lights([[1.05 * s, y, 0.8, 1.7], [4.65 * s, y, 0.8, 1.7]], { rows: 2, frame: iron })),
    { loop: rect(2.88 * s, g + 0.45, 3.62 * s, 2.1), depth: 0.12, open: true, reveal: iron },
    { loop: rect(2.88 * s, 2.95, 3.62 * s, 5.3), depth: 0.12, open: true, reveal: iron },
  ]);
  door(kit, wall, 3.25 * s, g + 0.45, 0.74 * s, 2.55, -0.1, { leaves: 1, wood: iron, lights: 0.75, panels: 0 });
  door(kit, wall, 3.25 * s, 2.95, 0.74 * s, 2.3, -0.1, { leaves: 1, wood: iron, lights: 0.75, panels: 0 });
  const grit: Finish = ["paint", "#8b8b85"];
  balcony(kit, wall, 3.35 * s, 2.9, 3.4, 1.7, iron, iron, { cloth: grit, thick: 0.3 });
  balcony(kit, wall, 3.2 * s, g + 0.42, 3.4, 1.6, ["boards", "#4a4038"], iron, { gap: [2.9 * s, 3.7 * s], h: 0.85 });
  steps(kit, wall.move(0, 0, 1.6), 2.8 * s, 3.8 * s, g + 0.42, 3, 0.16, 0.28, ["boards", "#4a4038"]);
  flight(kit, wall.at(6.1 * s, g, 3.3), wall.at(5.3 * s, 2.9, 1.0), 0.8, iron);
  p.forEach((a, i) => {
    if (!i) return;
    const b = p[(i + 1) % p.length];
    kit.wall(between(a, b), rect(0, -2.6, reach(a, b), tops), ["brick", "#74402f"], i === 2 ? lights([[0.9, 3.6, 0.9, 1.5], [3, 3.6, 0.9, 1.5]], { frame, glass: pane }) : []);
  });
  kit.face(p.map(([u, v]): P3 => [u, 6.05, v]), grey);
  parapet(kit, p, 6, tops, dark, ["paint", "#46423f"], { closed: true, h: 0.1 });
  box(kit, [-4.7, 6.05, -45], [0.9, 0.5, 0.9], ["metal", "#a5a6a2"], { turn: 7.6 });
}

/** Three new storeys in red brick with white windows and a galvanized stair. */
function triplex(kit: Kit) {
  const red: Finish = ["brick", "#83503f"];
  const p: P2[] = [[-0.76, -47.3], [-1.75, -54.75], [-14, -53.1], [-12.75, -45.55]];
  const wall = between(p[0], p[1]),
    l = reach(p[0], p[1]),
    s = l / 7.2;
  const g = -1.05,
    tops = 9.95;
  const tall = (y: number, h: number) => [
    ...lights([[0.5 * s, y, 1.35, h]], { columns: 2, rows: 2 }),
    ...lights([[5.95 * s, y, 0.78, h]], { rows: 2 }),
  ];
  kit.wall(wall, rect(0, -2.8, l, tops), red, [
    ...tall(0.35, 1.9),
    ...tall(3.55, 2),
    ...tall(6.95, 2.05),
    ...lights([[3.15 * s, 6.95, 0.78, 2.05], [4.2 * s, 6.95, 0.78, 2.05]], { rows: 2 }),
    { loop: rect(3.05 * s, 3.1, 5.1 * s, 5.55), depth: 0.12, open: true, reveal: white },
    { loop: rect(3.05 * s, -0.25, 5.1 * s, 2.3), depth: 0.12, open: true, reveal: white },
  ]);
  for (const y of [-0.25, 3.1]) {
    door(kit, wall, 3.55 * s, y, 1 * s, 2.5, -0.1, { leaves: 1, wood: white, lights: 0.86, panels: 0 });
    door(kit, wall, 4.57 * s, y, 1 * s, 2.5, -0.1, { leaves: 1, wood: white, lights: 0.86, panels: 0 });
  }
  const zinc: Finish = ["metal", "#9ea1a3"];
  balcony(kit, wall, 4.55 * s, 3.05, 2.6, 1.6, zinc, zinc, { thick: 0.22 });
  balcony(kit, wall, 4.55 * s, -0.3, 2.6, 1.5, zinc, zinc, { thick: 0.18, gap: [3.6 * s, 5.4 * s] });
  steps(kit, wall.move(0, 0, 1.5), 3.6 * s, 5.4 * s, -0.3, 4, 0.18, 0.28, zinc);
  kit.block(wall, 4.55 * s, 2.7, 6.2, 6.4, 0, 1.7, white);
  if (!kit.far) {
    for (const a of [3.35, 5.75]) kit.tube([wall.at(a * s, g, 1.5), wall.at(a * s, 6.2, 1.5)], 0.05, zinc);
    kit.tube([wall.at(l - 0.5, g, 0.06), wall.at(l - 0.5, 1.2, 0.06)], 0.06, zinc);
  }
  const rest = wall.at(0.55 * s, 1.35, 1.9);
  flight(kit, wall.at(0.55 * s, g, 4), rest, 0.95, zinc);
  flight(kit, rest, wall.at(3.2 * s, 3.05, 1.2), 0.95, zinc);
  for (let i = 1; i < 4; i++) {
    const a = p[i],
      b = p[(i + 1) % 4],
      w = reach(a, b);
    const some = i === 1 ? [2.5, 6.5, 10] : i === 2 ? [1, 3.4, 5.6] : [];
    kit.wall(between(a, b), rect(0, -2.8, w, tops), red, lights([0.4, 3.6, 6.95].flatMap((y) => some.map((x) => [x, y, 0.95, 1.6])), { columns: 1, rows: 2 }));
  }
  kit.face(p.map(([u, v]): P3 => [u, 9.6, v]), ["gravel", "#a09f99"]);
  parapet(kit, p, 9.55, tops, red, ["paint", "#8f8f8c"], { closed: true, h: 0.1 });
  box(kit, [-6, 9.6, -50], [1.1, 0.9, 1.1], ["metal", "#a5a6a2"], { turn: 7.6 });
  for (const [u, v] of [[-10, -49], [-3.4, -51]]) vent(kit, u, 9.6, v, steel, 0.5, 0.14);
}

function build(kit: Kit) {
  front(kit);
  const gate = side(kit);
  const { end } = laneSide(kit);
  const wall = between(right, rear);
  const at = (a: number): P2 => {
    const p = wall.at(a, 0);
    return [p[0], p[2]];
  };
  plinth(kit, [turn, left, [bay[0], left[1]]]);
  plinth(kit, [[bay[1], left[1]], [2.35, left[1]]]);
  plinth(kit, [[8.8, left[1]], right, at(gate - 0.83)]);
  plinth(kit, [at(gate + 0.83), rear]);
  trim(kit);
  tower(kit);
  hallRoof(kit);
  annex(kit, end);
  cleaner(kit);
  duplex(kit);
  triplex(kit);
  if (kit.fine) {
    // A bench beside the engine door.
    const seat = kit.ground(7.6, 0.6);
    for (const [y, d] of [[0.42, 0.2], [0.42, 0.36], [0.42, 0.52], [0.62, 0.05], [0.78, 0.02]])
      box(kit, [7.6, seat + y, -0.35 + d + 0.6], [1.9, 0.05, 0.1], ["boards", "#6e6358"], { under: true });
    for (const u of [6.9, 8.3]) box(kit, [u, seat, 0.5], [0.06, 0.8, 0.5], iron);
    handrail(kit, [[2.05, kit.ground(2, 0.4), 0.3], [2.05, kit.ground(2, 0.4), 0.32]], 0.9, ["paint", "#b38a1e"], { r: 0.06 });
  }
}

export const caserne: Site = {
  name: "Caserne 37",
  roofs: [459],
  origin: [-386.76, -163.15],
  degrees: -57.7,
  radius: 57,
  build,
};
