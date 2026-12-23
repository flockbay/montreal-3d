import type { Site } from "./index.ts";
import { between, facing, reach, rect, type Finish, type Frame, type Kit, type P2, type P3 } from "./kit.ts";
import { bed, emblem, floor, shade, swingDoors } from "./metro.ts";
import { letters, row, shrunk, vent } from "./parts.ts";

const buff: Finish = ["yellowbrick", "#988a72"];
const rust: Finish = ["brick", "#7a5a48"];
const ribbed: Finish = ["metal", "#4e4034"];
const rib: Finish = ["metal", "#5f5042"];
const cap: Finish = ["metal", "#474442"];
const dark: Finish = ["metal", "#211d1a"];
const under: Finish = ["paint", "#2f2924"];
const concrete: Finish = ["limestone", "#a29c91"];
const gravel: Finish = ["gravel", "#a5a196"];
const grate: Finish = ["metal", "#53544f"];
const pit: Finish = ["dark", "#1a1a19"];
const steel: Finish = ["metal", "#8d8e8a"];
const lamp: Finish = ["paint", "#b59a57"];
const pavers: Finish = ["brick", "#87716c"];
const slabs: Finish = ["limestone", "#a29e95"];
const panes = ["#2a3335", "#35423f", "#212829", "#3e4b4e"];
const greens = ["#2f4426", "#3a522d", "#2a3c22", "#445c34"];

const low = -1.2;
// The underside and the top of the ribbed metal, and the roof behind it.
const [eave, top, deck] = [2.95, 4.32, 4.05];

const chance = (n: number) => Math.abs((Math.sin(n * 78.2 + 1.9) * 31531.7) % 1);

/** Ribbed metal along the eaves with a grey cap. */
function fascia(kit: Kit, line: P2[], closed: boolean) {
  kit.course(line, eave, [[-0.6, 0], [0, 0], [0, top - eave]], ribbed, { closed });
  kit.course(line, top, [[0, -0.05], [0.05, -0.05], [0.05, 0.06], [-0.25, 0.06], [-0.25, deck - top]], cap, { closed });
  if (!kit.fine) return;
  for (let i = 0; i < line.length - (closed ? 0 : 1); i++) {
    const [p, q] = [line[i], line[(i + 1) % line.length]],
      l = reach(p, q),
      wall = between(p, q);
    row(0, l, 0.115, (a) => kit.slab(wall, rect(a - 0.032, eave, a + 0.032, top - 0.05), 0, 0.035, rib, { bevel: 0 }));
    kit.block(wall, l / 2, l, eave - 0.02, eave + 0.05, 0, 0.045, cap, 0);
  }
}

/** Brick up to the eaves with dark windows over a sill of standing bricks. */
function brickWall(kit: Kit, p: P2, q: P2, windows: { a: number; w: number; n: number }[], { doors = 0, sill = 0.95, seed = 0, f = buff } = {}) {
  const wall = between(p, q),
    l = reach(p, q);
  const holes = windows.map(({ a, w, n }, i) => ({
    loop: rect(a, sill, a + w, eave - 0.05),
    depth: 0.2,
    glass: shade(seed + i, panes),
    frame: dark,
    frameWidth: 0.05,
    columns: n,
    bar: 0.06,
  }));
  kit.wall(wall, rect(0, low, l, eave), f, [...holes, ...(doors ? [{ loop: rect(doors - 0.85, 0.05, doors + 0.85, eave - 0.04), depth: 0.15, open: true }] : [])]);
  if (doors) {
    swingDoors(kit, wall, doors, 0.05, 1.64, 2.42, -0.14, "DE CASTELNAU");
    kit.panel(wall, rect(doors - 0.85, 2.47, doors + 0.85, eave), dark, -0.13);
  }
  if (kit.far) return;
  for (const { a, w } of windows) {
    row(a, a + w, 0.105, (x) => kit.fine && kit.slab(wall, rect(x - 0.046, sill - 0.21, x + 0.046, sill), 0, 0.045, rust, { bevel: 0.01 }));
    if (!kit.fine) kit.block(wall, a + w / 2, w, sill - 0.21, sill, 0, 0.045, rust, 0);
  }
  for (const [a, b] of doors ? [[0, doors - 0.85], [doors + 0.85, l]] : [[0, l]]) kit.slab(wall, rect(a, low, b, 0.14), 0, 0.05, concrete, { bevel: 0.02 });
}

/** Ivy over a wall: overlapping leaves in small tufts, thicker near the foot. */
function ivy(kit: Kit, wall: Frame, a0: number, a1: number, b0: number, b1: number, seed: number, { bare = 0 } = {}) {
  const base: Finish = ["gravel", greens[seed % 4]];
  const edge = Array.from({ length: 13 }, (_, i): P2 => {
    const t = i / 12;
    return [a0 + (a1 - a0) * t, b1 - 0.5 * chance(seed + i) * (b1 - b0) * 0.25];
  }).reverse();
  if (!kit.fine) {
    kit.slab(wall, [[a0, b0], [a1, b0], ...edge], 0, 0.22, base, { bevel: 0 });
    return;
  }
  kit.slab(wall, [[a0 + 0.1, b0], [a1 - 0.1, b0], ...edge], 0, 0.1, ["gravel", bare ? "#5d4f3e" : "#263a1b"], { bevel: 0.03 });
  let n = seed * 7;
  const step = 0.17;
  for (let a = a0; a < a1; a += step)
    for (let b = b0; b < b1 + 0.1; b += step) {
      n++;
      if (chance(n) < bare) continue;
      const [x, y] = [a + chance(n * 1.3) * 0.2, b + chance(n * 2.1) * 0.2],
        r = 0.1 + chance(n * 3.3) * 0.08,
        d = 0.1 + chance(n * 4.7) * 0.15;
      const tip = wall.at(x, y - 0.07, d - 0.01);
      const ring = [0, 1, 2, 3].map((i) => {
        const t = (i / 4) * Math.PI * 2 + chance(n * 5.1) * 2;
        return wall.at(x + r * Math.cos(t), y + r * Math.sin(t), d - 0.08 + chance(n + i) * 0.06);
      });
      const f: Finish = ["gravel", greens[Math.floor(chance(n * 6.3) * 4)]];
      ring.forEach((p, i) => kit.face([p, ring[(i + 1) % 4], tip], f));
    }
}

const outline: P2[] = [
  [-4.5, -2.4], [-6.45, 4.5], [-2.55, 8.9], [3.85, 8.8], [7.3, 5.4], [7.4, -5.9], [5.8, -7.3], [4.4, -7.3], [4.4, -8.4], [3.3, -9.3],
  [0.9, -9.2], [-0.1, -8.2], [-0.3, -6.9], [-3.2, -6.6], [-4, -5.9], [-4.1, -2.4],
];

/** The brick pavilion on its own. */
function pavilion(kit: Kit) {
  const at = (loop: P2[], y: number) => loop.map(([u, v]): P3 => [u, y, v]);
  kit.face(at(shrunk(outline, 0.2), deck), gravel);
  kit.face(at(outline, eave + 0.03).reverse(), under);
  fascia(kit, outline, true);
  // The brick pier where the front steps out reaches up to the roof.
  kit.slab(between([-4.35, -3.15], [-4.7, -2.35]), rect(0, low, 0.85, top + 0.12), -0.6, 0.1, buff, { bevel: 0.01 });
  // Entrance: a window, a pier and the doors, then brick that comes forward to the corner.
  brickWall(kit, [-4.1, -2.4], [-4, 2.75], [{ a: 0.35, w: 2.15, n: 3 }], { doors: 4.25, seed: 3 });
  brickWall(kit, [-4, 2.75], [-6.05, 4.6], [{ a: 0.35, w: 1.15, n: 2 }], { seed: 9 });
  // Tall dark glass towards the garden.
  const [g0, g1]: [P2, P2] = [[-6.05, 4.6], [-2.45, 8.45]];
  const glass = between(g0, g1),
    l = reach(g0, g1);
  kit.panel(glass, rect(0, low, l, eave), dark);
  const n = kit.far ? 1 : 7;
  for (let i = 0; i < n; i++) kit.panel(glass, rect((l * i) / n + 0.05, 0.3, (l * (i + 1)) / n - 0.05, eave - 0.05), shade(20 + i, panes), 0.015);
  if (!kit.far) for (let i = 0; i <= n; i++) kit.block(glass, (l * i) / n, 0.07, 0.2, eave, 0, 0.16, dark, 0.01);
  kit.slab(glass, rect(0, low, l, 0.25), 0, 0.1, concrete, { bevel: 0.02 });
  ivy(kit, between([-6.45, 4.5], [-2.55, 8.9]), 0.15, 2, -0.1, top - 0.05, 1);
  ivy(kit, between([-6.45, 4.5], [-2.55, 8.9]), 4.9, 5.9, -0.1, top, 5);
  // Rear, alley side and the glazed bays towards the crossing.
  brickWall(kit, [3.7, 8.4], [6.9, 5.2], []);
  brickWall(kit, [6.9, 5.2], [7, -5.7], []);
  brickWall(kit, [7, -5.7], [5.7, -6.9], [{ a: 0.3, w: 1.15, n: 1 }], { seed: 13 });
  brickWall(kit, [5.7, -6.9], [4.05, -6.9], []);
  brickWall(kit, [4.05, -6.9], [4.05, -8.2], [{ a: 0.2, w: 0.95, n: 1 }], { seed: 15, sill: 0.75 });
  brickWall(kit, [4.05, -8.2], [3.15, -8.9], [{ a: 0.12, w: 0.9, n: 1 }], { seed: 16, sill: 0.75 });
  brickWall(kit, [3.15, -8.9], [1.05, -8.85], [{ a: 0.12, w: 1.86, n: 2 }], { seed: 17, sill: 0.75 });
  brickWall(kit, [1.05, -8.85], [0.25, -8.05], [{ a: 0.12, w: 0.88, n: 1 }], { seed: 18, sill: 0.75 });
  brickWall(kit, [0.25, -8.05], [0.1, -6.5], [{ a: 0.12, w: 1.2, n: 1 }], { seed: 19, sill: 0.75 });
  brickWall(kit, [0.1, -6.5], [-3.05, -6.2], [{ a: 0.4, w: 2.4, n: 3 }], { seed: 23, sill: 0.75 });
  brickWall(kit, [-3.05, -6.2], [-3.65, -5.7], [{ a: 0.08, w: 0.6, n: 1 }], { seed: 25, sill: 0.75 });
  brickWall(kit, [-3.65, -5.7], [-3.8, -2.8], [{ a: 0.12, w: 2.3, n: 2 }], { seed: 27, sill: 0.75 });
  if (!kit.far) {
    for (const [u, v] of [[-4.9, -1], [-5.2, 0.6], [-5.6, 2.2], [-5.3, 3.4]]) kit.block(facing(u, v, -75), 0, 0.34, eave - 0.2, eave, -0.12, 0.12, lamp, 0.02);
    letters(kit, between([-4.1, -2.4], [-4, 2.75]), "2", 3.05, 1.95, 0.11, 0.01, ["paint", "#eceae4"]);
  }
  for (const [u, v] of [[2.9, -7.1], [5.4, -3.6], [3.4, 4]]) vent(kit, u, deck, v, steel, 0.4, 0.14);
}

/** The air shaft behind, open at the top under a grating, and the overgrown fence. */
function shaft(kit: Kit) {
  const plan: P2[] = [[-3.5, 9.9], [-3.4, 14.1], [-2.2, 15.2], [5.1, 14.9], [4.9, 9.7], [3.85, 8.8], [-2.5, 8.9]];
  plan.forEach((p, i) => {
    const q = plan[(i + 1) % plan.length];
    kit.panel(between(p, q), rect(0, low, reach(p, q), top - 0.2), buff);
  });
  kit.course(plan, top, [[0, -0.75], [0.05, -0.75], [0.05, 0.04], [-0.75, 0.04], [-0.75, -0.6]], cap, { closed: true });
  kit.face([[-2.6, top - 0.5, 9.8], [-2.6, top - 0.5, 14.4], [4.3, top - 0.5, 14.2], [4.2, top - 0.5, 9.8]], pit);
  if (!kit.far) {
    row(-2.5, 4.2, kit.fine ? 0.16 : 0.6, (u) => kit.block(facing(u, 12), 0, 0.03, top - 0.32, top - 0.24, -2.3, 2.3, grate, 0));
    for (const u of [-0.4, 1.6]) kit.block(facing(u, 12), 0, 0.14, top - 0.35, top - 0.2, -2.3, 2.3, steel, 0.01);
  }
  ivy(kit, between([-3.5, 9.9], [-3.4, 14.1]), 0, 4.2, 0, top + 0.05, 8);
  // A tall wire fence full of ivy from the shaft to the pavement.
  const fence = between([-12.6, 15.4], [-3, 15.2]);
  const h = 3.6;
  ivy(kit, fence, 0.9, 9.5, -0.3, h - 0.2, 11, { bare: 0.1 });
  ivy(kit, fence.turn(180).move(-9.6, 0), 0.1, 8.7, -0.3, h - 0.2, 12, { bare: 0.1 });
  if (kit.far) return;
  for (let a = 0; a <= 9.61; a += 2.4) kit.tube([fence.at(a, -0.6, 0.05), fence.at(a, h, 0.05)], 0.04, steel, 8);
  for (const y of [0.1, h / 2, h]) kit.tube([fence.at(0, y, 0.05), fence.at(9.6, y, 0.05)], 0.025, steel, 6);
}

function west(kit: Kit) {
  pavilion(kit);
  shaft(kit);
  const sign = facing(-5.95, 0.15, 15);
  kit.slab(sign, rect(-0.75, 2.95, 0.45, 4.45), -0.13, 0.13, steel, { bevel: 0.02, back: true });
  emblem(kit, sign, -0.15, 2.95, 1.18, 0.132);
  emblem(kit, sign.turn(180), 0.15, 2.95, 1.18, 0.132);
  // Beds with red leaves, evergreens and a low concrete edge.
  bed(kit, [[-6.1, 1.3], [-4.05, 1.1], [-4.05, -2.6], [-3.8, -5.9], [-6.2, -7.4], [-7.4, -4.4], [-7.2, -1]], 0.28, { curb: 0.2, bloom: ["#5a2a26", "#6f3a2c", "#46602f", "#3d5829", "#6f7846", "#46602f"], every: 0.36 });
  bed(kit, [[-6.7, 5.6], [-9.6, 9.6], [-10.6, 14.8], [-3.6, 14.8], [-3.6, 9.8], [-2.8, 9]], 0.26, { curb: 0.2, bloom: greens, every: 0.38 });
  if (kit.far) return;
  floor(kit, [[-8.8, -4.3], [-10.8, 3.4], [-7, 6], [-3.9, 3], [-3.9, 0.5], [-7.2, -1.2]], slabs);
  floor(kit, [[-7.4, -13], [7.7, -12], [7.4, -5], [-3.8, -4.5], [-7, -4.6], [-8.8, -4.3]], pavers);
  floor(kit, [[-10.8, 3.4], [-12.95, 12], [-10.8, 14.8], [-9.4, 9.4], [-7, 6]], slabs);
  if (kit.fine)
    for (let i = 0; i < 7; i++) {
      const [u, v] = [-8.5 + i * 0.12, -6.4 + i * 0.36];
      kit.tube([[u, 0, v], [u, 0.75, v], [u - 0.3, 0.9, v], [u - 0.6, 0.75, v], [u - 0.6, 0, v]], 0.025, steel, 6);
    }
}

const white: Finish = ["metal", "#d9dbda"];
const whiteRib: Finish = ["metal", "#c9cccb"];
const block: Finish = ["ashlar", "#a5a29a"];

/** The corner of the block of flats across the boulevard: doors in grey stone under a white metal canopy. */
function east(kit: Kit) {
  const line: P2[] = [[-7.1, 2.55], [-3.35, 2.55], [0.25, -1.05], [0.25, -5.4]];
  const h = 3.55;
  const doors = [1.42, 3.68];
  line.slice(1).forEach((q, i) => {
    const p = line[i],
      l = reach(p, q),
      wall = between(p, q);
    if (i !== 1) {
      kit.wall(wall, rect(0, low, l, h), block, [{ loop: i ? rect(0.35, 0.1, 1.5, 3) : rect(1.2, 0.1, 2.35, 3), depth: 0.12, glass: shade(i + 60, panes), frame: dark }]);
      return;
    }
    kit.wall(wall, rect(0, low, l, h), block, doors.map((a) => ({ loop: rect(a - 0.85, 0.1, a + 0.85, 2.58), depth: 0.12, open: true })));
    for (const a of doors) {
      swingDoors(kit, wall, a, 0.1, 1.68, 2.46, -0.115, "DE CASTELNAU");
      if (!kit.far) kit.block(wall, a, 1.72, 2.62, h - 0.05, 0, 0.012, concrete, 0);
    }
    if (kit.far) return;
    for (const a of [0.27, (doors[0] + doors[1]) / 2, 4.83]) kit.block(wall, a, 0.52, low, h, 0, 0.07, block, 0.02);
    letters(kit, wall, "7333", (doors[0] + doors[1]) / 2, 2.25, 0.1, 0.075, dark);
    for (const a of [0.5, 1.8, 3.3, 4.6]) kit.block(wall, a, 0.34, h - 0.22, h, 0.3, 0.6, lamp, 0.02);
  });
  // The canopy and its ribs.
  const eaves: P2[] = [[-7.2, 1.4], [-7.2, 3], [-2.5, 3.1], [0.5, 0.1], [0.5, -4.6], [-1, -4.6]];
  kit.course(eaves, h, [[0, 0], [0, 1.45], [0.05, 1.45], [0.05, 1.56], [-0.2, 1.56]], white);
  kit.face(eaves.map(([u, v]): P3 => [u, h + 1.5, v]), white);
  kit.face(eaves.map(([u, v]): P3 => [u, h, v]).reverse(), under);
  if (kit.fine)
    eaves.slice(1).forEach((q, i) => {
      const wall = between(eaves[i], q),
        l = reach(eaves[i], q);
      row(0, l, 0.2, (a) => kit.slab(wall, rect(a - 0.02, h, a + 0.02, h + 1.44), 0, 0.018, whiteRib, { bevel: 0 }));
    });
  const sign = between(eaves[2], eaves[3]).move(1.35, 0, 0.72).turn(-90);
  kit.slab(sign, rect(-0.6, h + 0.05, 0.6, h + 1.55), -0.13, 0.13, steel, { bevel: 0.02, back: true });
  for (const f of [sign, sign.turn(180)]) emblem(kit, f, 0, h + 0.05, 1.18, 0.132);
}

export const castelnau: Site = {
  name: "Métro De Castelnau",
  roofs: [1256],
  origin: [130.0097, 1074.773],
  degrees: 35.1713,
  radius: 20,
  build: west,
};
export const castelnauEast: Site = {
  name: "Métro De Castelnau, east side",
  roofs: [],
  origin: [139, 1030],
  degrees: 33,
  radius: 9,
  build: east,
};
