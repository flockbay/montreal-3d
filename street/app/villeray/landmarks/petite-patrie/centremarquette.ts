import { facade, strip } from "../frontage.ts";
import type { Site } from "../index.ts";
import { between, facing, reach, rect, type Finish, type Frame, type Kit, type Opening, type P2 } from "../kit.ts";
import { box, door, flatRoof, plot, row, shell, shrunk } from "../parts.ts";

const brick: Finish = ["brick", "#a69372"];
const plinth: Finish = ["limestone", "#a19c8f"];
const bronze: Finish = ["paint", "#75664f"];
const rib: Finish = ["paint", "#312a25"];
const joint: Finish = ["paint", "#47362f"];
const slate: Finish = ["paint", "#47484c"];
const ink: Finish = ["paint", "#313236"];
const glass: Finish = ["glass", "#3d484e"];
const frame: Finish = ["paint", "#4a4743"];
const rust: Finish = ["paint", "#7d4436"];
const teal: Finish = ["paint", "#7397a0"];
const grey: Finish = ["gravel", "#85837d"];
const white: Finish = ["gravel", "#b4b4ae"];
const plant: Finish = ["paint", "#aaaba7"];

const foot = -2;

/** A plain brick volume with a flat roof. */
function volume(kit: Kit, plan: P2[], top: number, roof: Finish, edge: Finish, openings: Record<number, Opening[]> = {}) {
  shell(kit, plan, foot, top, brick, (i) => openings[i] ?? []);
  flatRoof(kit, plan, top, roof, edge, { parapet: 0.3, thick: 0.35, h: 0.22 });
}

const pane = (a0: number, y0: number, a1: number, y1: number, columns: number, rows = 1): Opening => ({ loop: rect(a0, y0, a1, y1), glass, frame, frameWidth: 0.07, columns, rows, bar: 0.07, depth: 0.22 });

/** The gymnasium: blind brick under a tall band of bronze sheet that leans outwards. */
function gymnasium(kit: Kit) {
  const [u0, v0, u1, v1, low, top] = [-36.7, -50.4, 24.2, -25.3, 6.5, 8.75];
  const bay = (l: number, r: number): P2[] => [[l, v0], [l, v0 - 1.8], [r, v0 - 1.8], [r, v0]];
  // Three piers step forward on the street, each with a slot of glass at its side.
  const loop: P2[] = [[u0, v1], [u1, v1], [u1, v0], ...bay(10.7, 6.9), ...bay(-4.3, -8.1), ...bay(-19.2, -23.1), [u0, v0]];
  const crown = shrunk(loop, -0.35);
  loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length],
      wall = between(p, q),
      l = reach(p, q),
      ground = kit.ground(...(([u, , v]) => [u, v] as P2)(wall.at(l / 2, 0, 1)));
    kit.panel(wall, rect(0, foot, l, low), brick);
    if (!kit.far) {
      strip(kit, wall, 0, foot, l, ground + 0.45, 0.04, plinth);
      if (l > 8) for (const a of [1.6, ...(l > 20 ? [l / 2 - 1, l - 2] : [l - 1.6])]) strip(kit, wall, a - 0.09, ground + 0.3, a + 0.09, low, 0.03, joint);
    }
    // Sheets of bronze between dark ribs.
    const m = (i + 1) % loop.length;
    const [a, b] = [crown[i], crown[m]];
    kit.face([[p[0], low, p[1]], [q[0], low, q[1]], [b[0], top, b[1]], [a[0], top, a[1]]], bronze);
    if (kit.far) return;
    const lean = between(a, b),
      long = reach(a, b);
    row(0.08, long - 0.08, 1.1, (x) => {
      const t = x / long,
        at = (y: number, k: number, d: number) => {
          const base: P2 = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
          const o = lean.at(x, 0, d),
            f = wall.at(t * l, 0, d);
          return k ? ([o[0], y, o[2]] as const) : ([base[0] + f[0] - wall.at(t * l, 0)[0], y, base[1] + f[2] - wall.at(t * l, 0)[2]] as const);
        };
      const [g, h] = [at(low - 0.05, 0, 0.09), at(top, 1, 0.09)];
      kit.tube([[...g], [...h]], 0.055, rib, 4);
    });
    strip(kit, wall, 0, low - 0.16, l, low, 0.07, rib);
  });
  flatRoof(kit, crown, top, grey, plant, { parapet: 0.25, thick: 0.5, h: 0.16 });
  const front = facing(0, v0, 180);
  if (!kit.far) for (const u of [11.3, -3.7, -18.6]) kit.panel(front, rect(-u - 0.45, 1, -u + 0.45, low), glass, 0.03);
  for (const [u, v] of [[-28, -44], [-28, -32], [2, -44], [2, -32], [16, -32]]) box(kit, [u, 8.4, v], [1.3, 1.1, 1.3], plant, { bevel: 0.05 });
}

/** The pool: brick below, with a corner of slate-coloured panels that hangs over a strip of windows. */
function pool(kit: Kit) {
  const [u0, v0, v1, top] = [-49, -8.2, 15.7, 7.75];
  const hall: P2[] = [[-40.2, 27.1], [21, 27.1], [21, -2.3], [-40.2, -2.3]];
  volume(kit, hall, top, white, plant);
  const head: P2[] = [[u0, v1], [-40.2, v1], [-40.2, -5.2], [u0, -5.2]];
  const wall = facing(u0, 0, 270);
  const windows = [pane(-1.8, 2.9, 12.2, 4.3, 9)];
  facade(kit, wall, rect(-5.2, foot, v1, top), brick, windows);
  kit.panel(facing(0, v1), rect(u0, foot, -40.2, top), brick);
  kit.panel(facing(0, -5.2, 180), rect(40.2, foot, -u0, 4.4), brick);
  flatRoof(kit, head, top, white, slate, { parapet: 0.3, h: 0.22 });
  kit.panel(wall, rect(-4.6, foot, -2.9, 4.4), slate, 0.03);
  // The hanging corner, laid in long panels of two greys.
  const [d, right] = [0.35, 4.4];
  const [cu0, cu1, y0, y1] = [u0 - d, -39.6, 4.4, 7.95];
  box(kit, [(cu0 + cu1) / 2, y0, (v0 + right) / 2], [cu1 - cu0, y1 - y0, right - v0], slate, { bevel: 0.02, under: true, top: white });
  if (kit.fine) {
    const out = facing(cu0, 0, 270);
    const south = facing(0, v0, 180);
    const rows = 7,
      h = (y1 - y0) / rows;
    for (let j = 0; j < rows; j++) {
      const shift = (j * 5) % 3;
      for (const [w, l, r] of [[out, v0, right], [south, -cu1, -cu0]] as [Frame, number, number][]) {
        const third = (r - l) / 3;
        if (j % 2) kit.panel(w, rect(l + third * shift, y0 + j * h, l + third * (shift + 1), y0 + (j + 1) * h), ink, 0.012);
        strip(kit, w, l, y0 + j * h - 0.015, r, y0 + j * h + 0.015, 0.02, ink);
      }
    }
  }
  // Dark sheets lie across the white roof.
  for (const u of [-34, -19, -4.5, 10.6]) box(kit, [u, top - 0.3, 12.5], [6, 0.12, 25], ["paint", "#77797a"], { bevel: 0 });
}

function links(kit: Kit) {
  const back = facing(-35, 0, 270);
  volume(kit, plot(-35, -25.6, 22.4, -2.2), 4.15, grey, bronze, { 3: [pane(3.4, 0.4, 5.2, 3.1, 1, 1)] });
  if (!kit.far) {
    strip(kit, back, -23, 2.95, -19.4, 3.2, 1.1, teal);
    door(kit, back, -21.1, kit.ground(-36, -21) + 0.1, 1.8, 2.3, 0.03, { leaves: 2, wood: teal, frame: teal, panels: 1, lights: 0.7 });
  }
  box(kit, [-8.6, 4, -19.8], [7.4, 4.5, 11.4], brick, { top: grey });
  box(kit, [14, 4, -5], [3.4, 2.4, 2.6], plant, { bevel: 0.05 });
  // The way in from the park.
  const wall = facing(26.4, 0, 90),
    ground = kit.ground(27.5, -17);
  volume(kit, plot(22, -19, 26.4, -15), 4.3, grey, bronze);
  if (!kit.far) door(kit, wall, 17, ground + 0.1, 2.6, 2.6, 0.03, { leaves: 2, wood: frame, frame: rust, panels: 1, lights: 0.8 });
  kit.slab(wall, rect(14.6, ground + 2.95, 19.4, ground + 3.2), 0, 1.4, rust, { bevel: 0.02, back: true });
  volume(kit, plot(20.5, -8.7, 34.4, 20.5), 4.5, grey, bronze, { 1: [pane(5, 1, 9, 2.6, 4), pane(13, 1, 19, 2.6, 6)] });
  volume(kit, plot(34.2, -3.3, 43.7, 17.5), 4.1, grey, bronze, { 1: [pane(2.5, 0.8, 8, 2.6, 5), pane(12, 0.8, 18, 2.6, 5)], 2: [pane(2, 0.8, 7, 2.6, 4)] });
}

/** The lower hall behind the pool and the wing on the side street. */
function wings(kit: Kit) {
  const strips = [pane(3, 3.6, 13, 4.9, 8), pane(15.6, 3.6, 25.6, 4.9, 8)];
  volume(kit, plot(-22.3, 27, 18.7, 53), 6.75, grey, plant, { 3: strips });
  volume(kit, plot(-22.3, 52.8, 4.3, 56.9), 6.75, grey, plant, { 0: [pane(3, 3.6, 11, 4.9, 7), pane(14, 3.6, 24, 4.9, 8)] });
  const [u0, u1, v1] = [18.5, 46.1, 65.9];
  const street = kit.ground(30, 68);
  volume(kit, plot(u0, 20.2, u1, v1), 7.5, white, plant, {
    0: [pane(1.2, street + 0.1, 6.2, 5.6, 4, 4), pane(12, 1.4, 15.4, 4.9, 2, 2), pane(20, 1.4, 23.4, 4.9, 2, 2)],
  });
  const front = facing(0, v1);
  if (!kit.far) {
    for (const [a, w] of [[u0 + 1, 0.3], [u0 + 6.1, 0.3]]) strip(kit, front, a, foot, a + w, 6.1, 0.35, rust);
    strip(kit, front, u0 + 0.8, 5.7, u0 + 6.6, 6.1, 0.5, rust);
    door(kit, front, u0 + 3.7, street + 0.1, 2, 2.4, -0.1, { leaves: 2, wood: rust, frame: rust, panels: 1, lights: 0.8 });
    for (const a of [u0 + 11.6, u0 + 19.6]) strip(kit, front, a, 2.5, a + 4.2, 2.75, 0.12, ["boards", "#80593a"]);
  }
  // A low glazed aisle under a sloping roof faces the park.
  const park = facing(48.8, 0, 90);
  const [s0, s1] = [23.5, 50.2];
  facade(kit, park, rect(-s1, foot, -s0, 4.6), brick, [pane(-s1 + 0.6, 1, -s0 - 0.6, 4.3, 18, 2)]);
  kit.face([park.at(-s1, 4.6, 0.1), park.at(-s0, 4.6, 0.1), [u1, 6.3, s0], [u1, 6.3, s1]], glass);
  if (!kit.far) row(s0 + 0.1, s1 - 0.1, 1.45, (v) => kit.tube([[48.9, 4.62, v], [u1, 6.33, v]], 0.05, frame, 4));
  for (const [v, turn] of [[s1, 0], [s0, 180]] as const) {
    const side = facing(0, v, turn),
      k = turn ? -1 : 1;
    const p: P2[] = [[k * u1, foot], [k * 48.8, foot], [k * 48.8, 4.6], [k * u1, 6.3]];
    kit.panel(side, turn ? p.reverse() : p, brick);
  }
  for (const [u, v] of [[-14, 50], [-14, 34], [0, 42], [28, 34], [36, 56]]) box(kit, [u, 6.2, v], [1.4, 1.5, 1.4], plant, { bevel: 0.05 });
  box(kit, [40, 7, 40], [4, 1.3, 2.4], plant, { bevel: 0.05 });
}

export const centremarquette: Site = {
  name: "Centre Père-Marquette",
  roofs: [12],
  origin: [240, -225],
  degrees: 123.3,
  radius: 82,
  build(kit) {
    gymnasium(kit);
    pool(kit);
    links(kit);
    wings(kit);
  },
};
