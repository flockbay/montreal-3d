import { balusters, facade, strip } from "../frontage.ts";
import type { Site } from "../index.ts";
import { arch, facing, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "../kit.ts";
import { box, column, cross, door, flatRoof, plot, row, saddle, shell, tiers } from "../parts.ts";

const brick: Finish = ["brick", "#9b7a52"];
const shade: Finish = ["brick", "#86684a"];
const cream: Finish = ["limestone", "#b9b09b"];
const sheet: Finish = ["metal", "#8b8f8d"];
const verdigris: Finish = ["patina", "#6b9680"];
const gold: Finish = ["gilt", "#b8923f"];
const white: Finish = ["paint", "#c9c7bd"];
const glass: Finish = ["glass", "#4c5a62"];
const oak: Finish = ["boards", "#7e4c22"];
const iron: Finish = ["metal", "#2e2a28"];
const rust: Finish = ["paint", "#463029"];
const red: Finish = ["brick", "#58352e"];
const stone: Finish = ["limestone", "#9d9789"];
const flat: Finish = ["gravel", "#83827c"];

const foot = -0.8;
/** The axis of the church, its floor, the foot of the cornice and the eaves. */
const [axis, floor, cornice, eaves] = [1.5, 2.4, 10.1, 11];

const light = (a: number, y: number, w: number, h: number): Opening => ({ loop: arch(a, y, w, h, "round", 10), glass, frame: white, frameWidth: 0.08, columns: w > 1.4 ? 4 : 2, rows: Math.round(h / 0.75), bar: 0.05, depth: 0.28, sill: { finish: cream, h: 0.14, out: 0.07, wide: 0.08 } });

/** Brick that steps back around a tall window with a round head. */
function hooded(kit: Kit, wall: Frame, o: Opening) {
  if (!kit.far) kit.band(wall, o.loop, 0.1, 0.38, 0, 0.09, shade, { bevel: 0 });
}

/** Bricks set on end like teeth under a projecting edge. */
function teeth(kit: Kit, wall: Frame, a0: number, a1: number, rise = 0, y = cornice) {
  const m = (a0 + a1) / 2,
    h = (a: number) => y + (rise ? rise * (1 - Math.abs(a - m) / ((a1 - a0) / 2)) : 0);
  const course = (l: number, r: number, b: number, t: number, d: number, f: Finish) =>
    kit.slab(wall, [[l, h(l) + b], [r, h(r) + b], [r, h(r) + t], [l, h(l) + t]], 0, d, f, { bevel: 0, back: true });
  for (const [l, r] of rise ? [[a0, m], [m, a1]] : [[a0, a1]]) {
    if (!kit.far) course(l, r, 0, 0.22, 0.1, shade);
    course(l, r, 0.5, 0.75, 0.24, shade);
    course(l, r, 0.75, 0.92, 0.34, cream);
  }
  if (kit.fine) row(a0 + 0.1, a1 - 0.1, 0.36, (a) => strip(kit, wall, a - 0.08, h(a) + 0.22, a + 0.08, h(a) + 0.5, 0.18, shade));
}

/** A wing of the church under a low roof, with a gable at each end asked for. */
function hall(kit: Kit, wall: Frame, half: number, reach: number, windows: Opening[], crown = 12.2, back = 0) {
  const shape: P2[] = [[-half, foot], [half, foot], [half, eaves], [0, crown], [-half, eaves]];
  const face = wall.move(0, 0, reach);
  facade(kit, face, shape, brick, windows);
  for (const o of windows) hooded(kit, face, o);
  strip(kit, face, -half, floor - 0.2, half, floor, 0.07, cream);
  saddle(kit, wall, half, eaves, crown, back, reach, sheet, { over: 0.3, edge: verdigris, thick: 0.18 });
}

/** A green dome that swells over its drum and draws in to a neck, a small bulb and a golden cross. */
function dome(kit: Kit, u: number, v: number, y: number, r: number, drum: number, tall: number, windows: number) {
  const n = kit.sides(r > 2 ? 32 : 20);
  kit.lathe([u, y - 1, v], [[r, 0], [r, drum + 1]], n, brick, { flat: kit.far });
  if (!kit.far) {
    kit.lathe([u, y + drum - 0.42, v], [[r, 0], [r + 0.1, 0.05], [r + 0.1, 0.16], [r + 0.18, 0.2], [r + 0.18, 0.42]], n, shade);
    for (let i = 0; i < windows; i++) {
      const wall = facing(u, v, (360 * i) / windows).move(0, 0, r * Math.cos(0.22) + 0.03);
      const [w, h] = [r * (r > 2 ? 0.24 : 0.44), drum * 0.62];
      const loop = arch(0, y + drum * 0.12, w, h, "round", 8);
      kit.slab(wall, arch(0, y + drum * 0.12 - 0.08, w + 0.3, h + 0.23, "round", 8), -0.2, 0.07, shade, { bevel: 0, holes: [loop] });
      kit.panel(wall, loop, glass, 0.01);
      strip(kit, wall, -0.03, y + drum * 0.12, 0.03, y + drum * 0.12 + h - 0.03, 0.04, white, 0.012);
      for (const t of [0.3, 0.6]) strip(kit, wall, -w / 2, y + drum * (0.12 + 0.62 * t) - 0.025, w / 2, y + drum * (0.12 + 0.62 * t) + 0.025, 0.04, white, 0.012);
    }
  }
  const base = y + drum;
  const swell: P2[] = [[1.02, 0], [1.13, 0.03], [1.15, 0.1], [1.17, 0.22], [1.15, 0.38], [1.07, 0.54], [0.92, 0.69], [0.72, 0.81], [0.5, 0.9], [0.33, 0.96], [0.25, 1.04]];
  const h = r > 2 ? r * 0.98 : r * 1.05;
  const profile = swell.map(([x, t]): P2 => [x * r, t * h]);
  // The neck, then the small bulb.
  const s = r > 2 ? r * 0.17 : r * 0.25,
    neck = 1.04 * h;
  const bulb = tall - neck;
  profile.push([s, neck + bulb * 0.34], [s * 1.5, neck + bulb * 0.36], [s * 1.5, neck + bulb * 0.42], [s * 1.05, neck + bulb * 0.45], [s * 1.75, neck + bulb * 0.56], [s * 1.8, neck + bulb * 0.63], [s * 1.35, neck + bulb * 0.74], [s * 0.6, neck + bulb * 0.85], [s * 0.22, tall], [0, tall + 0.02]);
  kit.lathe([u, base, v], kit.far ? [profile[0], profile[3], profile[6], profile[10], profile[11], profile[16], profile[20]] : profile, n, verdigris);
  if (kit.fine) for (let i = 0; i < n; i += 2) {
    // Standing seams run up the copper.
    const t = (2 * Math.PI * i) / n;
    kit.tube(swell.slice(1).map(([x, k]): P3 => [u + Math.cos(t) * (x * r + 0.008), base + k * h, v + Math.sin(t) * (x * r + 0.008)]), 0.018, verdigris, 3);
  }
  const top = base + tall;
  kit.lathe([u, top - 0.05, v], [[0.04, 0], [0.13, 0.08], [0.13, 0.18], [0.04, 0.28]], kit.sides(10), gold);
  cross(kit, facing(u, v, 0, top + 0.2), r > 2 ? 1.75 : 1.35, gold, { t: 0.05, span: r > 2 ? 0.95 : 0.75, at: 0.62, flare: 0.5 });
}

/** The portico: four cream columns under a low pediment, over a terrace reached from both sides. */
function portico(kit: Kit) {
  const [l, r, wall, edge] = [axis - 5.2, axis + 5.2, 9.6, 12.5];
  const front = facing(axis, wall);
  const great: Opening = { ...light(0, floor + 2.55, 1.9, 3), rows: 4 };
  const sides = [-4, 4].map((a) => light(a, floor + 0.7, 1, 5.2));
  hall(kit, facing(axis, -1.8), 7.4, wall + 1.8, [great, ...sides], 12.35, 8.2);
  door(kit, front, 0, floor, 1.9, 2.45, 0.02, { leaves: 2, wood: oak, panels: 4, lights: 0.25, frame: cream });
  if (!kit.far) {
    // A white glazed door leads to the basement beside the stair.
    const y = kit.ground(axis - 6.3, 11);
    kit.panel(front, rect(-6.8, y + 0.05, -5.75, y + 2.05), glass, 0.02);
    for (const a of [-6.8, -6.45, -6.1, -5.75]) strip(kit, front, a - 0.04, y + 0.05, a + 0.04, y + 2.05, 0.07, white);
    for (const t of [0, 0.5, 1, 1.5, 2]) strip(kit, front, -6.84, y + t, -5.71, y + t + 0.07, 0.07, white);
  }
  // Beam, teeth and pediment.
  const beam = facing(axis, edge);
  box(kit, [axis, 9.35, (wall + edge) / 2], [r - l, 0.75, edge - wall], cream, { under: true });
  const gable: P2[] = [[-5.2, 10.1], [5.2, 10.1], [5.2, 10.35], [0, 12.35], [-5.2, 10.35]];
  kit.panel(beam, gable, cream);
  teeth(kit, beam, -5.2, 5.2, 0, 9.95);
  teeth(kit, beam, -5.4, 5.4, 1.55, 10.2);
  for (const turn of [90, 270]) {
    const side = facing(axis, 0, turn).move(0, 0, 5.2);
    const [a0, a1] = turn === 90 ? [-edge, -wall] : [wall, edge];
    kit.panel(side, rect(a0, 10.1, a1, 10.95), cream);
    teeth(kit, side, a0, a1, 0, 9.95);
  }
  saddle(kit, facing(axis, wall), 5.2, 10.95, 12.95, -0.2, edge - wall, sheet, { over: 0.35, edge: verdigris, thick: 0.12 });
  for (const a of [-4.75, -2.35, 2.35, 4.75]) {
    box(kit, [axis + a, floor, 12], [0.86, 0.22, 0.86], cream);
    column(kit, [axis + a, floor + 0.22, 12], 6.73, 0.31, cream);
    if (kit.fine) for (const s of [-1, 1]) kit.tube([[axis + a + s * 0.36, 9.02, 11.72], [axis + a + s * 0.36, 9.02, 12.28]], 0.13, cream, 10);
  }
  // The terrace and its brick wall with sunk panels.
  const street = kit.ground(axis, 15) + 0.02,
    [near, far] = [12.5, 14.6],
    half = 3.5;
  box(kit, [axis, foot, (wall + near) / 2], [10.4, floor - foot, near - wall], brick, { top: stone });
  box(kit, [axis, foot, (near + far) / 2], [half * 2, floor - foot, far - near], brick, { top: stone });
  const face = facing(axis, far);
  const count = Math.round((floor - street) / 0.175),
    tread = 0.29;
  for (const s of [-1, 1]) {
    // Each step is a block that reaches the ground.
    if (kit.far) {
      const end = half + count * tread;
      const p: P3[] = [face.at(s * half, floor, 0), face.at(s * end, street, 0), face.at(s * end, street, near - far), face.at(s * half, floor, near - far)];
      kit.face(s > 0 ? p : p.reverse(), stone);
      const w: P2[] = [[s * half, foot], [s * end, foot], [s * end, street], [s * half, floor]];
      kit.panel(face, s > 0 ? w : w.reverse(), brick);
      continue;
    }
    for (let i = 0; i < count - 1; i++) {
      const y = floor - ((i + 1) * (floor - street)) / count;
      box(kit, [axis + s * (half + (i + 0.5) * tread), foot, (near + far) / 2], [tread, y - foot, far - near], brick, { top: stone });
      kit.slab(face, rect(Math.min(s * (half + i * tread), s * (half + (i + 1) * tread)) - 0.03, y - 0.09, Math.max(s * (half + i * tread), s * (half + (i + 1) * tread)) + 0.03, y + 0.01), 0, 0.05, stone, { bevel: 0 });
    }
    const end = half + (count - 1) * tread;
    balusters(kit, [[axis + s * half, floor, far - 0.08], [axis + s * end, street + 0.15, far - 0.08]], 0.95, iron, { every: 0.3, w: 0.022, post: 0.05 });
    balusters(kit, [[axis + s * half, floor, near + 0.1], [axis + s * end, street + 0.15, near + 0.1]], 0.95, iron, { every: 0.3, w: 0.022, post: 0.05 });
    balusters(kit, [[axis + s * half, floor, near + 0.1], [axis + s * 5.1, floor, near - 0.1], [axis + s * 5.1, floor, wall + 0.2]], 0.95, iron, { every: 0.3, w: 0.022, post: 0.05 });
  }
  balusters(kit, [[axis - half, floor, far - 0.08], [axis + half, floor, far - 0.08]], 0.95, iron, { every: 0.3, w: 0.022, post: 0.05 });
  if (kit.far) return;
  strip(kit, face, -half - 0.03, floor - 0.12, half + 0.03, floor + 0.02, 0.07, stone);
  strip(kit, face, -half - 2.2, foot, half + 2.2, street + 0.25, 0.05, stone);
  for (const a of [-2.3, 0, 2.3]) kit.band(face, rect(a - 0.85, street + 0.55, a + 0.85, floor - 0.35), 0, 0.09, 0, 0.05, shade, { bevel: 0 });
}

/** The arms, the ends and the narrower parts between them. */
function body(kit: Kit) {
  const triple = [light(-2.1, 5.4, 1, 3), light(0, 5.4, 1.9, 3.9), light(2.1, 5.4, 1, 3)];
  const low = [-2.6, 0, 2.6].map((a): Opening => ({ loop: rect(a - 0.5, 0.5, a + 0.5, 1.6), glass, frame: white, frameWidth: 0.07, columns: 2, bar: 0.05, depth: 0.2 }));
  for (const turn of [90, 270]) {
    const arm = facing(axis, -1.8, turn);
    hall(kit, arm, 4.3, 7.4, [...triple, ...(turn === 90 ? low : [])]);
    teeth(kit, arm.move(0, 0, 7.4), -4.3, 4.3, 1.15, 10.02);
    // Walls between the arms, and the sides of the two ends.
    const wall = facing(axis, 0, turn),
      s = turn === 90 ? -1 : 1;
    const flank = (v0: number, v1: number, d: number, windows: Opening[]) => {
      const [a0, a1] = [Math.min(s * v0, s * v1), Math.max(s * v0, s * v1)];
      const side = wall.move(0, 0, d);
      facade(kit, side, rect(a0, foot, a1, eaves), brick, windows);
      for (const o of windows) hooded(kit, side, o);
      strip(kit, side, a0, floor - 0.2, a1, floor, 0.07, cream);
      teeth(kit, side, a0, a1, 0, 10.05);
    };
    flank(2.5, 6.2, 5, [light(s * 4.35, floor + 0.7, 1, 5.4)]);
    flank(-9.4, -6.1, 5, [light(s * -7.75, floor + 0.7, 1, 5.4)]);
    flank(6.2, 9.6, 7.4, [light(s * 7.9, floor + 0.7, 1, 5.4)]);
    flank(-14.4, -9.4, 7.4, [light(s * -11.9, floor + 0.7, 1, 5.4)]);
    for (const [v, face] of [[2.5, 0], [-6.1, 180], [6.2, 180], [-9.4, 0]] as const) {
      const [x, y] = [axis + (turn === 90 ? 5 : -5), axis + (turn === 90 ? 7.4 : -7.4)];
      const k = face ? -1 : 1;
      kit.panel(facing(0, v, face), rect(Math.min(k * x, k * y), foot, Math.max(k * x, k * y), eaves), brick);
    }
  }
  // Roofs of the narrow parts and of the end over the altar.
  saddle(kit, facing(axis, 0), 5, eaves, 12.2, -9.6, 6.4, sheet, { over: 0.25, edge: verdigris, thick: 0.18 });
  hall(kit, facing(axis, -1.8, 180), 7.4, 12.6, [], 12.2, 7.6);
  for (const [v, face] of [[6.2, 180], [-9.4, 0]] as const) {
    kit.panel(facing(axis, v, face), [[-7.4, eaves - 0.2], [7.4, eaves - 0.2], [7.4, eaves], [0, 12.25], [-7.4, eaves]], brick);
  }
}

/** The low rooms at the side and the rear. */
function annexes(kit: Kit) {
  const small = (a: number, y: number, w: number, h: number): Opening => ({ loop: rect(a - w / 2, y, a + w / 2, y + h), glass, frame: white, frameWidth: 0.07, columns: 1, rows: 2, bar: 0.05, depth: 0.2, sill: { finish: cream, h: 0.12, out: 0.05, wide: 0.05 } });
  const rear = plot(axis - 7.7, -20.3, axis + 6.3, -14.3);
  shell(kit, rear, foot, 5.4, brick, (i) => (i === 2 ? [2, 5.2, 8.4, 11.6].map((a) => small(a, 2.4, 1.1, 1.7)) : i === 0 ? [] : [small(3, 2.4, 1.1, 1.7)]));
  flatRoof(kit, rear, 5.4, flat, sheet, { parapet: 0.25 });
  // Old red brick at the side, under a roof that hardly rises.
  const [u0, u1, v0, v1] = [-16, axis - 7.3, -9.6, 7.3];
  const out = facing(u0, 0, 270);
  const shape: P2[] = [[v0, foot], [v1, foot], [v1, 2.9], [-1, 3.6], [v0, 2.9]];
  facade(kit, out, shape, red, [small(-7.5, 1.2, 0.6, 0.9), small(-4.3, 1.2, 0.6, 1), small(3.4, 1, 0.6, 1.2)]);
  strip(kit, out, v0, foot, v1, 0.3, 0.06, stone);
  door(kit, out, -1.6, 0.25, 1.05, 2.2, 0.03, { leaves: 1, wood: ["paint", "#7a3f33"], panels: 2 });
  kit.panel(facing(0, v0, 180), rect(-u1, foot, -u0, 2.9), red);
  for (const [a, b] of [[v0, -1], [-1, v1]]) {
    const y = (v: number) => (v === -1 ? 3.6 : 2.9) + 0.02;
    kit.face([[u0 - 0.15, y(b), b], [u1, y(b), b], [u1, y(a), a], [u0 - 0.15, y(a), a]], flat);
  }
  kit.slab(out, [[v0 - 0.1, 2.72], [-1, 3.42], [v1 + 0.1, 2.72], [v1 + 0.1, 2.96], [-1, 3.66], [v0 - 0.1, 2.96]], 0, 0.16, iron, { bevel: 0, back: true });
  // Its street front: white stone, then brick with a glazed door.
  const front = facing(0, v1);
  kit.panel(front, rect(u0, foot, u1, 3.3), brick);
  kit.slab(front, rect(u0, foot, -10.4, 3.5), -0.4, 0.14, white, { bevel: 0.02 });
  strip(kit, front, -10.4, 3.2, u1, 3.42, 0.12, cream);
  kit.face([[u0, 3.3, v1 - 0.4], [u1, 3.3, v1 - 0.4], [u1, 3.3, v1], [u0, 3.3, v1]].reverse() as P3[], stone);
  kit.panel(facing(0, v1 - 0.4, 180), rect(-u1, 2.5, -u0, 3.3), red);
  if (!kit.far) {
    door(kit, front, -7.75, 0.2, 1.5, 2.1, 0.03, { leaves: 2, wood: oak, frame: white, panels: 4, lights: 0.4 });
    for (const a of [-9, -6.5]) kit.panel(front, rect(a - 0.25, 0.3, a + 0.25, 2.8), glass, 0.03);
    kit.panel(front, rect(-10.2, 1.2, -9.5, 2.1), white, 0.04);
  }
}

/** White posts with urns and an iron fence along the boulevard. */
function fence(kit: Kit) {
  const v = 21.9;
  const posts = [-15.5, -11.6, -7.7, -3.8, 0.1, 4, 7.6, 9.4];
  posts.forEach((u, i) => {
    const y = kit.ground(u, v);
    box(kit, [u, y - 0.4, v], [0.42, 1.65, 0.42], white, { bevel: 0.03 });
    if (!kit.far) {
      box(kit, [u, y + 1.25, v], [0.56, 0.1, 0.56], white, { bevel: 0.03 });
      kit.lathe([u, y + 1.35, v], [[0.1, 0], [0.07, 0.08], [0.2, 0.2], [0.23, 0.32], [0.15, 0.36], [0, 0.4]], kit.sides(12), white);
    }
    const next = posts[i + 1];
    if (next && next !== 9.4) balusters(kit, [[u + 0.21, y + 0.05, v], [next - 0.21, kit.ground(next, v) + 0.05, v]], 0.95, rust, { every: 0.17, w: 0.025, post: 0.03 });
  });
}

export const protectrice: Site = {
  name: "Église Sainte-Marie-la-Protectrice",
  roofs: [679],
  origin: [779, -567],
  degrees: 124.4,
  radius: 28,
  build(kit) {
    portico(kit);
    body(kit);
    dome(kit, axis, -1.8, 11.9, 3.35, 2.7, 6.3, 12);
    for (const u of [axis - 4.7, axis + 4.7]) for (const v of [7.9, -11.9]) {
      const plan = plot(u - 1.65, v - 1.6, u + 1.65, v + 1.6);
      shell(kit, plan, eaves - 0.6, 11.9, brick);
      tiers(kit, [{ y: 11.9, plan }, { y: 12.15, plan: plot(u - 1.35, v - 1.35, u + 1.35, v + 1.35) }], verdigris);
      dome(kit, u, v, 12, 1.32, 2.75, 3.7, 6);
    }
    annexes(kit);
    fence(kit);
  },
};
