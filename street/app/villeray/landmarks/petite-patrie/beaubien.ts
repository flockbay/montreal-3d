import type { Site } from "../index.ts";
import { between, facing, Frame, rect, type Finish, type Kit, type P2, type P3 } from "../kit.ts";
import { box, hedge, letters, plot, row, tiers } from "../parts.ts";
import { strip } from "../frontage.ts";
import { bed, emblem, leaning, swingDoors } from "../metro.ts";

const cast: Finish = ["limestone", "#8a857b"];
const ribbed: Finish = ["limestone", "#7b7469"];
const groove: Finish = ["limestone", "#544e46"];
const smooth: Finish = ["limestone", "#a19e96"];
const pale: Finish = ["paint", "#b4b2ab"];
const flashing: Finish = ["metal", "#8d9091"];
const copper: Finish = ["copper", "#7da08f"];
const seam: Finish = ["patina", "#6f9382"];
const slot: Finish = ["glass", "#2c3436"];
const glass: Finish = ["glass", "#4c626c"];
const hall: Finish = ["hall", "#3b464b"];
const louvre: Finish = ["paint", "#6c6f71"];
const slat: Finish = ["paint", "#4a4d50"];
const bar: Finish = ["metal", "#a9abab"];
const rim: Finish = ["paint", "#54433b"];
const felt: Finish = ["gravel", "#737674"];
const lamp: Finish = ["paint", "#cbb98a"];
const leaves: Finish = ["leaves", "#3c4f2c"];
const steel: Finish = ["metal", "#b3b2ad"];

const eave = 3.05;
/** Walls of the low hall: the one towards the lane, the one under the shelter, the rear. */
const [left, right, back] = [-11.6, -0.9, -18.4];
/** The block beside the doors stands nearer the street. */
const [nook, nose] = [-7.45, 2.35];

/** A concrete wall cast with upright ribs. */
function ribs(kit: Kit, wall: Frame, a0: number, a1: number, y1: number) {
  kit.panel(wall, rect(a0, -0.6, a1, y1), kit.far ? ribbed : groove);
  if (kit.far) return;
  const every = kit.fine ? 0.155 : 0.45,
    w = every * 0.32;
  row(a0 + every / 2, a1 - every / 2, every, (a) => {
    if (!kit.fine) return kit.panel(wall, rect(a - w, -0.6, a + w, y1), ribbed, 0.02);
    const at = (x: number, y: number, d: number) => wall.at(a + x, y, d);
    kit.face([at(-w, -0.6, 0.06), at(w, -0.6, 0.06), at(w, y1, 0.06), at(-w, y1, 0.06)], ribbed);
    for (const s of [-1, 1]) {
      const side = [at(s * (w + 0.015), -0.6, 0), at(s * w, -0.6, 0.06), at(s * w, y1, 0.06), at(s * (w + 0.015), y1, 0)];
      kit.face(s < 0 ? side : side.reverse(), ribbed);
    }
  });
}

/** The low hall with the doors to the street and to the buses. */
function low(kit: Kit) {
  const top = eave - 0.3;
  const front = between([nook, 0], [right, 0]),
    long = right - nook;
  // A door with a pane on either side, set back a little.
  const [d0, d1] = [0.2, 5.15];
  kit.panel(front, [[0, -0.6], [d0, -0.6], [d0, 2.48], [d1, 2.48], [d1, -0.6], [long, -0.6], [long, top], [0, top]], cast);
  const inner = front.move(0, 0, -0.22);
  kit.rim(front, rect(d0, -0.6, d1, 2.48), -0.22, 0, cast, { inward: true });
  kit.panel(inner, rect(d0, -0.6, d1, 2.48), cast);
  kit.face([front.at(d0, 0.02), front.at(d1, 0.02), front.at(d1, 0.02, -0.22), front.at(d0, 0.02, -0.22)], smooth);
  const middle = (d0 + d1) / 2;
  for (const s of [-1, 1]) {
    swingDoors(kit, inner, middle + s * 0.83, 0.03, 1.64, 2.4, 0.03, "", { leaves: 2 });
    const pane = rect(middle + s * 2.06 - 0.35, 0.55, middle + s * 2.06 + 0.35, 2.4);
    kit.slab(inner, pane, 0, 0.05, bar, { bevel: 0 });
    kit.panel(inner, rect(pane[0][0] + 0.06, 0.61, pane[1][0] - 0.06, 2.34), hall, 0.055);
  }
  kit.panel(inner, rect(middle - 0.6, 2.215, middle + 0.6, 2.4), ["paint", "#17181a"], 0.092);
  letters(kit, inner, "BEAUBIEN", middle, 2.26, 0.11, 0.095, pale, { weight: 0.16, spacing: 0.3 });

  // The block with ribs, and its smooth cheek beside the doors.
  ribs(kit, between([left, nose], [nook, nose]), 0, nook - left, top);
  kit.panel(between([nook, nose], [nook, 0]), rect(0, -0.6, nose, top), smooth);
  ribs(kit, between([left, back], [left, nose]), 0, nose - back, top);

  // Two more doors under the shelter, then ribs as far as the high hall.
  const side = between([right, 0], [right, back]);
  const doors: P2[] = [[1, 3.2], [4, 6.2]];
  const outline: P2[] = [[0, -0.6]];
  for (const [a, b] of doors) outline.push([a, -0.6], [a, 2.5], [b, 2.5], [b, -0.6]);
  outline.push([7.2, -0.6], [7.2, top], [0, top]);
  kit.panel(side, outline, cast);
  for (const [a, b] of doors) {
    const deep = side.move(0, 0, -0.55);
    kit.rim(side, rect(a, -0.6, b, 2.5), -0.55, 0, cast, { inward: true });
    kit.panel(deep, rect(a, -0.6, b, 2.5), slat);
    kit.face([side.at(a, 0.02), side.at(b, 0.02), side.at(b, 0.02, -0.55), side.at(a, 0.02, -0.55)], smooth);
    swingDoors(kit, deep, (a + b) / 2 + 0.1, 0.03, 1.7, 2.42, 0.03, "BEAUBIEN", { leaves: 2 });
  }
  ribs(kit, side, 7.2, -back, top);

  const plan: P2[] = [[left, nose], [nook, nose], [nook, 0], [right, 0], [right, back], [left, back]];
  kit.course(plan, top, [[0, 0], [0.1, 0], [0.1, 0.2], [0.13, 0.2], [0.13, 0.33], [-0.3, 0.33], [-0.3, 0.12]], pale, { closed: true });
  kit.face(plan.map(([u, v]): P3 => [u, eave - 0.14, v]), felt);
  box(kit, [-3.2, eave - 0.15, -9], [1, 0.55, 1.4], flashing, { bevel: 0 });
}

/** The high hall: a copper roof that falls to the garden, open to the light on the side of the street. */
function high(kit: Kit) {
  const [l, r] = [-11.95, -0.75],
    [tip, foot, rear] = [-17.9, -19.3, -32.7];
  const [top, end] = [8.7, 1.9];
  const slope = (top - end) / (tip - rear);
  // Side walls lean out to the front.
  const profile: P2[] = [[-0.6, rear], [end, rear], [top, tip], [eave - 0.15, foot], [-0.6, foot]].map(([y, v]) => [v, y]);
  for (const s of [-1, 1]) {
    const u = s < 0 ? l : r;
    // The wall seen from outside runs from the rear on the left, and towards it on the right.
    const wall = s < 0 ? between([u, 0], [u, 1]) : between([u, 0], [u, -1]);
    const shape = profile.map(([v, y]): P2 => [s < 0 ? v : -v, y]);
    kit.panel(wall, shape, cast);
    if (kit.far) continue;
    kit.panel(wall.turn(180), shape.map(([a, y]): P2 => [-a, y]), smooth, -0.3);
    // The pale frame along the leaning edge.
    const edge = facing(u - s * 0.15, 0);
    kit.face([edge.at(-0.15, eave - 0.15, foot), edge.at(0.15, eave - 0.15, foot), edge.at(0.15, top, tip), edge.at(-0.15, top, tip)], pale);
  }
  const roof = leaning([l, end, rear], [r, end, rear], [l, top, tip]);
  // Seen from above the roof the garden lies at its foot, so its frame is read from the garden.
  const long = Math.hypot(top - end, tip - rear),
    wide = r - l;
  const over = new Frame([r + 0.08, end, rear], [-1, 0, 0], [0, 1 / Math.hypot(1, slope), -slope / Math.hypot(1, slope)], roof.up);
  const span = wide + 0.16;
  kit.slab(over, rect(0, -0.1, span, long + 0.05), 0, 0.12, copper, { bevel: 0 });
  if (!kit.far) {
    row(0.35, span - 0.35, kit.fine ? 0.62 : 1.24, (a) => kit.slab(over, rect(a - 0.02, -0.1, a + 0.02, long + 0.05), 0.12, 0.165, seam, { bevel: 0 }));
  }
  for (let i = 0; i < 8; i++) kit.panel(over, rect(1.05 + i * 1.24, 0.5, 1.45 + i * 1.24, 5), slot, 0.13);
  // Pale soffit and edge over the windows.
  const lip = facing(0, tip);
  kit.panel(lip, rect(l, top - 0.12, r, top + 0.16), pale, 0.02);
  const face = -19.25;
  const drop = (v: number) => top - 0.05 + (v - tip) * slope;
  kit.face([[l, drop(face), face], [r, drop(face), face], [r, top - 0.05, tip], [l, top - 0.05, tip]], pale);
  const wall = facing(0, face);
  kit.panel(wall, rect(l + 0.28, eave - 0.2, r - 0.28, drop(face)), pale);
  const [a0, a1] = [l + 0.7, r - 0.7],
    m = (a1 - a0) / 4;
  kit.panel(wall, rect(a0, 3.5, a1, 5.25), louvre, 0.02);
  kit.panel(wall, rect(a0, 5.35, a1, 7.1), glass, 0.02);
  if (kit.far) return;
  if (kit.fine) row(3.55, 5.25, 0.14, (y) => kit.panel(wall, rect(a0, y, a1, y + 0.06), slat, 0.03));
  for (let i = 0; i <= 4; i++) strip(kit, wall, a0 + i * m - 0.04, 3.5, a0 + i * m + 0.04, 7.1, 0.08, bar);
  for (let i = 0; i < 4; i++) strip(kit, wall, a0 + (i + 0.5) * m - 0.025, 5.35, a0 + (i + 0.5) * m + 0.025, 7.1, 0.07, bar);
  for (const y of [3.45, 5.25, 7.05]) strip(kit, wall, a0 - 0.04, y, a1 + 0.04, y + 0.1, 0.085, bar);
  kit.panel(facing(0, rear, 180), rect(-r, -0.6, -l, end), cast);
}

/** The long bus shelter: a folded concrete slab on ten tapered piers. */
function shelter(kit: Kit) {
  const [l, r, v0, v1] = [-0.62, 3.3, -57, 7];
  const [soffit, edge, top] = [2.85, 3.22, 3.75];
  const outer = plot(l, v0, r, v1),
    inner = plot(0.55, v0 + 1.7, 2.35, v1 - 1.7);
  const middle = 1.45;
  outer.forEach((p, i) => {
    const q = outer[(i + 1) % 4],
      [a, b] = [inner[i], inner[(i + 1) % 4]];
    kit.face([[a[0], soffit, a[1]], [b[0], soffit, b[1]], [q[0], edge, q[1]], [p[0], edge, p[1]]], smooth);
    const wall = between(p, q),
      long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    kit.panel(wall, rect(0, edge, long, top - 0.24), pale);
  });
  kit.course(outer, top - 0.24, [[0, 0], [0.05, 0], [0.05, 0.24], [-0.2, 0.24], [-0.2, 0.14]], flashing, { closed: true });
  kit.face(inner.map(([u, v]): P3 => [u, soffit, v]).reverse(), smooth);
  kit.face(outer.map(([u, v]): P3 => [u, top - 0.1, v]), felt);
  for (let i = 0; i < 10; i++) {
    const v = 3.6 - i * 6.36,
      y = kit.ground(middle, v);
    const ring = (h: number, w: number, d: number) => ({ y: h, plan: plot(middle - w / 2, v - d / 2, middle + w / 2, v + d / 2) });
    tiers(kit, kit.far ? [ring(y - 0.4, 0.8, 0.75), ring(soffit + 0.05, 1.35, 1.2)] : [ring(y - 0.4, 1.02, 0.98), ring(y + 0.12, 1.02, 0.98), ring(y + 0.45, 0.8, 0.75), ring(soffit + 0.05, 1.35, 1.2)], smooth, { lid: false });
    if (kit.fine) for (const s of [-1, 1]) box(kit, [middle, soffit - 0.24, v + s * 0.66], [0.36, 0.13, 0.26], lamp, { under: true });
  }
  for (const [v, turn] of [[v1 - 0.45, 0], [v0 + 0.45, 180]]) {
    const w = 1.2,
      board = facing(1.9, v, turn, top + 0.12);
    kit.slab(board, rect(-w / 2, 0, w / 2, 1.5), -0.13, 0.13, steel, { bevel: 0, back: true });
    for (const side of [board, board.turn(180)]) emblem(kit, side, 0, 0, w * 0.98, 0.132);
    if (!kit.far) for (const a of [-0.35, 0.35]) kit.block(board, a, 0.08, -0.25, 0.02, -0.04, 0.04, steel, 0);
  }
}

/** The light well of the platforms: a slanted pane on concrete walls that lean out of the ground. */
function well(kit: Kit) {
  const g = kit.ground(-6, -53);
  // Corners from left to right as seen from outside, first the one towards the garden and the shelter.
  const foot: P3[] = [[-2.95, g - 0.6, -49.95], [-3.35, g - 0.6, -54.6], [-7.4, g - 0.6, -54.6], [-8.5, g - 0.6, -50.05]];
  const head: P3[] = [[-2.35, g + 5.45, -49.1], [-2.9, g + 2.75, -56], [-10.7, g + 1.054, -57.1], [-9.55, g + 4.25, -49.15]];
  const n = 4;
  const mix = (p: P3, q: P3, t: number): P3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  const raised = (p: P3, y: number): P3 => [p[0], p[1] + y, p[2]];
  // Each wall is twisted a little, so it is drawn as two triangles.
  const sheet = (a: P3, b: P3, c: P3, d: P3, f: Finish) => {
    kit.face([a, b, c], f);
    kit.face([a, c, d], f);
  };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    sheet(foot[i], foot[j], head[j], head[i], cast);
    sheet(head[i], head[j], raised(head[j], 0.16), raised(head[i], 0.16), pale);
    sheet(raised(head[i], 0.16), raised(head[j], 0.16), raised(head[j], 0.34), raised(head[i], 0.34), rim);
  }
  // From above the corners run the other way round.
  const [high, near, far, garden] = head.map((p) => raised(p, 0.34));
  sheet(high, near, far, garden, bar);
  const lift = 0.015;
  const at = (s: number, t: number, y = lift) => raised(mix(mix(high, garden, s), mix(near, far, s), t), y);
  const panes = kit.far ? 1 : 5;
  for (let i = 0; i < panes; i++) {
    const [s0, s1] = [0.035 + (i * 0.93) / panes + (i ? 0.007 : 0), 0.035 + ((i + 1) * 0.93) / panes - 0.007];
    const rows = kit.fine ? 3 : 1;
    for (let k = 0; k < rows; k++) {
      const [t0, t1] = [0.04 + (k * 0.92) / rows, 0.04 + ((k + 1) * 0.92) / rows - 0.008];
      sheet(at(s0, t0), at(s0, t1), at(s1, t1), at(s1, t0), glass);
    }
  }
  if (kit.fine)
    for (let i = 1; i < panes; i++) {
      const s = 0.035 + (i * 0.93) / panes;
      kit.tube([at(s, 0.03, 0.03), at(s, 0.97, 0.03)], 0.035, bar, 6);
    }
}

/** Métro Beaubien, by Roger D'Astous, opened in 1966: a low hall, a slanted copper roof, a long bus shelter and a light well. */
export const beaubien: Site = {
  name: "Métro Beaubien",
  roofs: [2924, 1113, 1386],
  origin: [-521.8, 376],
  degrees: 212.9,
  radius: 60,
  build(kit) {
    low(kit);
    high(kit);
    shelter(kit);
    well(kit);
    bed(kit, plot(-10.6, -47.2, -1.2, -34.2), 0.55, { curb: 0.25, bloom: [] });
    for (const [line, w, h] of [[[[-9.6, -36.5], [-8.4, -41], [-9.4, -45.6]], 1.3, 1.5], [[[-6.6, -46.2], [-2.4, -46], [-2.3, -41.5]], 1.1, 1.25], [[[-6.2, -35.4], [-3.4, -36.2]], 1.4, 1.35]] as [P2[], number, number][]) hedge(kit, line, w, h, leaves);
  },
};
