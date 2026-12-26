import type { Site } from "./index.ts";
import { between, circle, facing, inset, reach, rect, type Finish, type Kit, type P2, type P3 } from "./kit.ts";
import { bed, floor, leaning, lobby, signpost, swingDoors } from "./metro.ts";
import { shrunk, vent } from "./parts.ts";

const frame: Finish = ["metal", "#33291f"];
const fascia: Finish = ["metal", "#3d3633"];
const soffit: Finish = ["limestone", "#b5a690"];
const under: Finish = ["paint", "#8f8577"];
const concrete: Finish = ["limestone", "#a19989"];
const joint: Finish = ["limestone", "#6f685c"];
const membrane: Finish = ["gravel", "#b9bbb5"];
const cap: Finish = ["metal", "#2c2725"];
const pavers: Finish = ["brick", "#8c827e"];
const seat: Finish = ["limestone", "#b3ab9c"];
const inside: Finish = ["paint", "#2b2925"];
const steel: Finish = ["metal", "#6d6d69"];
const panes = ["#3d4a50", "#4b5a62", "#33403f", "#2a3436", "#56666c"];
const cold = ["#8ba1ae", "#93a9b5", "#7f97a6"];

// Heights of the glass, of the beam across it, of the roof and of the low service rooms.
const [sill, beam, over, head] = [0.72, 2.62, 2.92, 4.02];
const [deck, edge] = [4.5, 4.72];
const [lowDeck, lowTop] = [3.1, 3.42];

/** A bay of a glass wall from a, w metres wide, with panes or with doors. */
type Bay = { a: number; w: number; panes?: number; doors?: boolean };

function glassWall(kit: Kit, p: P2, q: P2, bays: Bay[], seed = 0) {
  const wall = between(p, q),
    l = reach(p, q);
  const openings = bays.flatMap(({ a, w, panes: count = 1, doors }, k) => {
    const n = kit.far ? 1 : count,
      each = w / n;
    return Array.from({ length: n }, (_, i) => {
      const [x0, x1] = [a + i * each + 0.035, a + (i + 1) * each - 0.035];
      const pane = (y0: number, y1: number, s: number) => ({ loop: rect(x0, y0, x1, y1), depth: 0.09, glass: lobby(seed + k * 13 + i * 3 + s, panes), frame: frame, frameWidth: 0.025 });
      return doors ? [pane(over, head - 0.06, 1)] : [pane(sill + 0.1, beam, 0), pane(over, head - 0.06, 1)];
    }).flat();
  });
  const ways = bays.filter((b) => b.doors).map((b) => rect(b.a, 0.1, b.a + b.w, beam + 0.05));
  kit.wall(wall, rect(0, sill, l, head + 0.35), frame, [
    ...openings,
    ...ways.map((loop) => ({ loop: loop.map(([x, y]): P2 => [x, Math.max(y, sill)]), depth: 0.12, open: true })),
  ]);
  // The concrete foot stops at the doors.
  let from = 0;
  for (const [a, b] of [...bays.filter((b) => b.doors).map((b): P2 => [b.a, b.a + b.w]), [l, l] as P2]) {
    if (a > from) kit.slab(wall, rect(from, -1.2, a, sill), -0.3, 0.06, concrete, { bevel: 0.02 });
    from = b;
  }
  for (const b of bays) {
    if (b.doors) {
      swingDoors(kit, wall, b.a + b.w / 2, 0.1, b.w - 0.04, beam - 0.07, -0.12, "FABRE");
      kit.block(wall, b.a + b.w / 2, b.w, -0.6, 0.1, -0.6, 0.06, concrete);
    }
    // Steel posts between the bays.
    if (!kit.far) for (const x of [b.a - 0.08, b.a + b.w + 0.08]) if (x > 0 && x < l) kit.block(wall, x, 0.13, b.doors ? 0.1 : sill, head, 0, 0.05, frame, 0.01);
  }
  if (!kit.far) kit.block(wall, l / 2, l, beam + 0.07, over - 0.07, 0, 0.035, frame, 0.01);
}

/** The glass that leans out like a greenhouse, with a glazed cheek at both ends. Points go left to right. */
function slope(kit: Kit, top: [P2, P2], foot: [P2, P2], count: number, seed: number) {
  const y1 = 4.3,
    y0 = sill;
  const left: P3 = [foot[0][0], y0, foot[0][1]],
    right: P3 = [foot[1][0], y0, foot[1][1]];
  const f = leaning(left, right, [top[0][0], y1, top[0][1]]);
  const local = (p: P3): P2 => {
    const d = [0, 1, 2].map((i) => p[i] - f.o[i]);
    return [d[0] * f.r[0] + d[1] * f.r[1] + d[2] * f.r[2], d[0] * f.up[0] + d[1] * f.up[1] + d[2] * f.up[2]];
  };
  const [a, b, c, d] = [[0, 0] as P2, local(right), local([top[1][0], y1, top[1][1]]), local([top[0][0], y1, top[0][1]])];
  kit.panel(f, [a, b, c, d], frame, 0);
  const at = (s: number, t: number): P2 => {
    const [x0, x1, h] = [a[0] + (d[0] - a[0]) * t, b[0] + (c[0] - b[0]) * t, d[1] * t];
    return [x0 + (x1 - x0) * s, h];
  };
  const mid = (beam - y0) / (y1 - y0) - 0.01,
    high = (over - y0) / (y1 - y0) - 0.02;
  const n = kit.far ? 1 : count;
  for (let i = 0; i < n; i++)
    for (const [t0, t1, k] of [[0.035, mid, 0], [high, 0.965, 1]]) {
      const gap = 0.035 / b[0];
      const loop = [at(i / n + gap, t0), at((i + 1) / n - gap, t0), at((i + 1) / n - gap, t1), at(i / n + gap, t1)];
      kit.panel(f, loop, lobby(seed + i * 5 + k, cold), 0.012);
    }
  if (!kit.far)
    for (let i = 0; i <= n; i++) {
      const [s, w] = [i / n, (i % n ? 0.035 : 0.09) / b[0]];
      kit.slab(f, [at(s - w, 0), at(s + w, 0), at(s + w, 1), at(s - w, 1)], 0, 0.06, frame, { bevel: 0.01 });
    }
  kit.slab(f, rect(-0.1, -0.12, b[0] + 0.1, 0.04), -0.1, 0.1, frame, { bevel: 0.02 });
  for (const [t, g, side] of [[top[0], foot[0], 0], [top[1], foot[1], 1]] as const) {
    const [p, q] = side ? [g, t] : [t, g];
    const wall = between(p, q),
      l = reach(p, q);
    const shape: P2[] = side ? [[0, sill], [l, sill], [l, y1]] : [[0, sill], [l, sill], [0, y1]];
    kit.panel(wall, shape, frame);
    kit.panel(wall, inset(shape, 0.1), lobby(seed + side + 40, panes), 0.012);
    if (!kit.far) {
      const m = (beam + over) / 2,
        reachAt = l * (1 - (m - sill) / (y1 - sill));
      kit.panel(wall, side ? rect(l - reachAt, beam, l, over) : rect(0, beam, reachAt, over), frame, 0.02);
    }
    kit.slab(wall, rect(0, -1.2, l + (side ? 0 : 0.05), sill), -0.3, 0.04, concrete, { bevel: 0.02 });
  }
  const base = between(foot[0], foot[1]);
  kit.panel(base, rect(0, -1.2, reach(foot[0], foot[1]), sill), concrete);
}

/** The flat roof with its rounded metal edge over the curved soffit. */
function roof(kit: Kit, plan: P2[], eaves: P2[][]) {
  const at = (loop: P2[], y: number) => loop.map(([u, v]): P3 => [u, y, v]);
  kit.face(at(shrunk(plan, 0.3), deck), membrane);
  kit.course(plan, edge, [[-0.06, -0.5], [0, -0.4], [0.03, -0.24], [0, -0.1], [-0.08, 0], [-0.3, 0.02], [-0.3, -0.24]], fascia, { closed: true, soft: true });
  if (!kit.far) kit.course(plan, edge - 0.01, [[-0.16, 0], [-0.14, 0.06], [-0.32, 0.06]], cap, { closed: true });
  for (const line of eaves)
    kit.course(line, edge - 0.5, [[-0.95, -0.24], [-0.62, -0.25], [-0.34, -0.2], [-0.13, -0.08], [-0.05, 0.03]], soffit, { soft: true });
  kit.face(at(shrunk(plan, 0.9), edge - 0.74).reverse(), under);
}

/** Black lamps that hang under the eaves. */
function lamps(kit: Kit, spots: P2[]) {
  if (kit.far) return;
  for (const [u, v] of spots) kit.lathe([u, 3.5, v], [[0, 0], [0.1, 0], [0.11, 0.05], [0.11, 0.28], [0.03, 0.31], [0.03, 0.5]], kit.sides(12), cap);
}

function lowRoom(kit: Kit, plan: P2[], shown: number) {
  for (let i = 0; i < shown; i++) {
    const wall = between(plan[i], plan[i + 1]),
      l = reach(plan[i], plan[i + 1]);
    kit.panel(wall, rect(0, -1.2, l, lowTop - 0.1), concrete);
    if (!kit.far) kit.block(wall, l / 2, l, 2.62, 2.65, 0, 0.004, joint, 0);
  }
  kit.course(plan, lowTop, [[0, -0.12], [0.06, -0.1], [0.06, 0], [-0.3, 0], [-0.3, -0.35]], concrete, { closed: true });
  kit.face(shrunk(plan, 0.28).map(([u, v]): P3 => [u, lowDeck, v]), membrane);
}

/** A long seat of concrete that stands out from a bed. */
function bench(kit: Kit, p: P2, q: P2) {
  const wall = between(p, q),
    l = reach(p, q),
    y = kit.ground(...p);
  kit.slab(wall, rect(0, y + 0.36, l, y + 0.48), -0.3, 0.28, seat, { bevel: 0.03, back: true });
  if (!kit.far) kit.panel(wall, rect(0.1, y - 0.3, l - 0.1, y + 0.36), concrete, -0.05);
}

const blues: Finish = ["metal", "#1f719f"];
const blueJoint: Finish = ["paint", "#15567c"];

/** Blue sheet metal with round concrete eyes along the foot of the vent. */
function puzzle(kit: Kit, p: P2, q: P2) {
  const wall = between(p, q),
    l = reach(p, q),
    [y0, y1] = [0.52, 2.35];
  const s = l / 5.6;
  const gap = 0.012;
  kit.slab(wall, rect(0, 0.05, 1.05 * s, y1), 0, 0.05, blues, { bevel: 0.01 });
  kit.slab(wall, rect(1.75 * s, y0, l - 0.02, y1), 0, 0.05, blues, { bevel: 0.01 });
  if (kit.far) return;
  const m = 1.5;
  // Concrete reaches into the blue like a piece of a puzzle, and one eye sits on its own.
  kit.panel(wall, circle(1.95 * s, m, 0.42, kit.sides(24)), concrete, 0.054);
  kit.panel(wall, rect(1.74 * s, m - 0.2, 1.95 * s, m + 0.2), concrete, 0.054);
  for (const x of [1.12 * s, 4.35 * s]) {
    kit.panel(wall, circle(x, m, 0.37, kit.sides(24)), blueJoint, 0.056);
    kit.panel(wall, circle(x, m, 0.34, kit.sides(24)), seat, 0.06);
  }
  if (kit.fine)
    for (const x of [0.35, 0.7, 2.6, 2.95, 3.3, 3.65, 5.0, 5.3]) {
      kit.panel(wall, rect(x * s - gap, 0.6, x * s + gap, y1), blueJoint, 0.052);
    }
}

/** The six-sided concrete air shaft, cut off at a slant that falls towards the front. */
function shaft(kit: Kit) {
  const [cu, cv, R] = [1.5, 4.5, 3.46];
  const hexagon = (r: number) => Array.from({ length: 6 }, (_, i): P2 => {
    const t = ((90 - 60 * i) * Math.PI) / 180;
    return [cu + r * Math.cos(t), cv + r * Math.sin(t)];
  });
  const height = ([u, v]: P2) => 7 - ((u - cu) * 0.5 + (v - cv) * 0.866) * 0.533;
  const [outer, inner] = [hexagon(R).reverse(), hexagon(R - 0.36).reverse()];
  const up = (p: P2, y = height(p)): P3 => [p[0], y, p[1]];
  outer.forEach((p, i) => {
    const j = (i + 1) % 6,
      q = outer[j],
      wall = between(p, q),
      l = reach(p, q);
    kit.panel(wall, [[0, -1.2], [l, -1.2], [l, height(q)], [0, height(p)]], concrete);
    kit.face([up(p), up(q), up(inner[j]), up(inner[i])], seat);
    kit.face([up(inner[i]), up(inner[j]), up(inner[j], 3.4), up(inner[i], 3.4)], concrete);
    if (!kit.far) for (const y of [2.55, 4.6]) kit.panel(wall, rect(0, y, l, y + 0.035), joint, 0.004);
  });
  kit.face(inner.map((p) => up(p, 4.2)), inside);
  if (!kit.far)
    for (const v of [3.1, 4.5, 5.9]) {
      const y = height([cu, v + 0.6]) - 0.75;
      kit.block(facing(cu, v + 0.09), 0, 2 * (R - 0.5) * (v === 4.5 ? 0.86 : 0.86), y - 0.25, y, -0.18, 0, concrete, 0);
    }
}

function build(kit: Kit) {
  const plan: P2[] = [[-6, -1.2], [-1.4, 1.2], [1.5, 0.5], [4.9, 2.4], [4.9, 4.8], [6.5, 5.7], [11, 3.1], [10.95, -11.2], [-1.6, -18.4], [-5.95, -15.8]];
  const slopeTop: [P2, P2] = [[11, 1.05], [11, -5.95]];
  roof(kit, plan, [[[4.9, 4.4], [4.9, 4.8], [6.5, 5.7], [11, 3.1], slopeTop[0]], [slopeTop[1], [10.95, -11.2], [-1.6, -18.4], [-5.95, -15.8], [-5.97, -6.6]]]);
  // Front, with the doors next to the blue panels.
  glassWall(kit, [5.55, 4.17], slopeTop[0], [{ a: 0.12, w: 0.95 }, { a: 1.3, w: 1.55, doors: true }, { a: 3.1, w: 3.05, panes: 3 }], 3);
  slope(kit, slopeTop, [[12.4, 0.25], [12.4, -5.15]], 6, 11);
  // Along Jean-Talon.
  glassWall(kit, slopeTop[1], [10.1, -6.5], [], 1);
  glassWall(kit, [10.1, -6.5], [10.1, -9.9], [{ a: 0.12, w: 3.1, panes: 3 }], 21);
  const turn: P2 = [7.45, -11.43],
    out: P2 = [7.98, -12.35];
  glassWall(kit, [10.1, -9.9], turn, [{ a: 0.14, w: 0.62 }, { a: 0.95, w: 1.5, doors: true }], 31);
  glassWall(kit, turn, out, [{ a: 0.1, w: 0.85 }], 37);
  glassWall(kit, out, [0.5, -16.7], [{ a: 0.14, w: 8.35, panes: 9 }], 41);
  // Towards Papineau, with the second doors.
  glassWall(kit, [0.5, -16.7], [-5.4, -13.26], [{ a: 0.14, w: 3.25, panes: 3 }, { a: 3.72, w: 1.55, doors: true }, { a: 5.55, w: 1.1, panes: 1 }], 53);
  glassWall(kit, [-5.4, -13.26], [-5.4, -6.2], [{ a: 0.14, w: 6.8, panes: 8 }], 61);
  lowRoom(kit, [[-9.7, 6.8], [-3.35, 6.8], [-3.3, 7.15], [-1.5, 7.15], [-1.5, 1], [-6, -1.2], [-5.9, -6.4], [-9.7, -3.9]], 3);
  for (const [p, q] of [[[-5.9, -6.4], [-9.7, -3.9]], [[-9.7, -3.9], [-9.7, 6.8]]] as [P2, P2][]) kit.panel(between(p, q), rect(0, -1.2, reach(p, q), lowTop - 0.1), concrete);
  shaft(kit);
  // The wall under the shaft that carries the blue panels up to the glass.
  const [k0, k1]: [P2, P2] = [[1.5, 7.98], [5.95, 5.4]];
  kit.slab(between(k0, k1), rect(0, -1.2, reach(k0, k1), 3.95), -0.4, 0.02, concrete, { bevel: 0.02 });
  kit.panel(between(k1, [5.55, 4.17]), rect(0, -1.2, reach(k1, [5.55, 4.17]), 3.95), concrete);
  if (!kit.far) kit.block(between(k0, k1), 2.57, 5.14, 2.55, 2.585, 0.02, 0.024, joint, 0);
  const lift = between(k0, k1).at(0, 0, 0.03);
  const far = between(k0, k1).at(reach(k0, k1), 0, 0.03);
  puzzle(kit, [lift[0], lift[2]], [far[0], far[2]]);
  lamps(kit, [[6.6, 4.7], [8.4, 3.6], [10, 2.5], [9.6, -11.2], [8.6, -11.9], [0.2, -17.4], [-2.2, -16], [-4.2, -14.8]]);
  for (const [u, y, v] of [[-7.6, lowDeck, -0.8], [-4.8, lowDeck, 1.6], [-4.9, lowDeck, 4]] as P3[]) vent(kit, u, y, v, steel, 0.7, 0.22);
  if (!kit.far)
    kit.tube([[-7.3, lowDeck + 0.5, -1.3], [-4.9, lowDeck + 0.5, 1.3]], 0.12, steel, 10);
  // Beds along the glass.
  bed(kit, [[8.7, 3.0], [9.6, 4.9], [12.7, 4.6], [14, 2.2], [14, -6.6], [12.6, -9.6], [10.3, -9.6], [10.3, -6.6], [12.2, -5.4], [12.2, 0.5]], 0.52);
  bed(kit, [[7.2, -13], [7.7, -15.2], [2.6, -18.2], [-0.8, -18.6], [-1.2, -16.4], [0.4, -16.9]], 0.55);
  bench(kit, [9.3, 5.2], [11.6, 4.95]);
  bench(kit, [13.2, -8.7], [12.2, -9.9]);
  bench(kit, [2.2, -18.5], [-0.6, -18.85]);
  signpost(kit, 13, -16, 120);
  if (!kit.far) {
    floor(kit, [[10.9, 11], [17.6, 11], [17.4, -16.5], [16.2, -18.9], [12.9, -20.8], [10.9, -20.8]], pavers);
    // The ground bulges a little at the corner.
    floor(kit, [[9, -20], [13.4, -20], [16, -18.2], [16, -13], [9, -13]], pavers, { lift: 0.13 });
    floor(kit, [[10.9, -20.8], [-6.2, -20.8], [-6.2, -12.5], [10.9, -9]], pavers);
    floor(kit, [[10.9, 2], [10.9, 11], [1.4, 11], [1.4, 7.4], [4.8, 4]], pavers);
  }
}

export const fabre: Site = {
  name: "Métro Fabre",
  roofs: [887],
  origin: [1101.667, -329.843],
  degrees: 33.05,
  radius: 26,
  build,
};
