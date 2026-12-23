import type { Site } from "./index.ts";
import {
  arch,
  between,
  circle,
  facing,
  rect,
  type Finish,
  type Frame,
  type Kit,
  type Opening,
  type P2,
  type P3,
} from "./kit.ts";
import { box, chamfered, cross, door, handrail, pave, plot, row, steps, tiers, vent } from "./parts.ts";

const stone: Finish = ["rockface", "#cbc6b9"];
const cement: Finish = ["limestone", "#a9a69e"];
const pale: Finish = ["limestone", "#bcb9b1"];
const granite: Finish = ["limestone", "#b7b5b0"];
const brick: Finish = ["yellowbrick", "#9c8464"];
const metal: Finish = ["metal", "#a3aab0"];
const patina: Finish = ["copper", "#92c2b0"];
const weathered: Finish = ["copper", "#79a99b"];
const oak: Finish = ["boards", "#9a6b43"];
const brown: Finish = ["paint", "#4a4039"];
const night: Finish = ["glass", "#232a31"];
const teal: Finish = ["glass", "#7b9b9e"];
const white: Finish = ["paint", "#cfcdc4"];
const iron: Finish = ["metal", "#222325"];

const mid = 5.05;
const front = 9.1;
const back = -21.9;
const landing = 2.42;
const ridge = 15.75;
const pitch = 0.885;
const base = 2.3;
const top = (u: number) => ridge - Math.abs(u - mid) * pitch;

// Where the front arch springs, and how far its arcs are struck from the middle.
const spring = 8.2;
const offset = 0.96;
/** A pointed arch whose two arcs share their centres with the rings inside and outside it. */
function ring(half: number, low: number, sides: number): P2[] {
  const r = half + offset,
    rise = Math.acos(offset / r),
    n = Math.max(3, Math.round(sides / 2));
  const right = Array.from({ length: n + 1 }, (_, i): P2 => {
    const t = (rise * i) / n;
    return [r * Math.cos(t) - offset, spring + r * Math.sin(t)];
  });
  return [[-half, low], ...right.map(([a, b]): P2 => [-a, b]), ...right.slice(0, -1).reverse(), [half, low]];
}

const window = (a: number, w: number, y0: number, y1: number, more: Partial<Opening> = {}): Opening => ({
  loop: rect(a - w / 2, y0, a + w / 2, y1),
  depth: 0.2,
  glass: teal,
  frame: brown,
  frameWidth: 0.06,
  rows: 2,
  bar: 0.06,
  reveal: cement,
  sill: { finish: cement, out: 0.12 },
  ...more,
});

/** Tall pointed lights in smooth surrounds. */
const lancet = (kit: Kit, wall: Frame, a: number, w: number, y0: number, y1: number): Opening => {
  const loop = arch(a, y0, w, y1 - y0, "pointed", kit.sides(20));
  if (!kit.far) {
    kit.band(wall, loop, 0, 0.17, 0, 0.07, cement, { bevel: 0.01 });
    kit.slab(wall, rect(a - w / 2 - 0.2, y0 - 0.2, a + w / 2 + 0.2, y0), 0, 0.12, cement);
  }
  return { loop, depth: 0.22, glass: teal, frame: white, frameWidth: 0.06, reveal: cement };
};
const bars = (kit: Kit, wall: Frame, a: number, w: number, y0: number, y1: number) => {
  if (!kit.fine) return;
  const shoulder = y1 - w * 0.866;
  for (const y of [y0 + 0.75, y0 + 1.05, shoulder, shoulder + 0.25]) if (y < y1 - 0.5) kit.slab(wall, rect(a - w / 2, y, a + w / 2, y + 0.05), -0.21, -0.14, brown, { bevel: 0 });
  if (w > 1.2) for (const s of [-1, 1]) kit.block(wall, a + s * w * 0.27, 0.05, y0, shoulder + 0.4, -0.21, -0.15, brown, 0);
};

function facade(kit: Kit) {
  const F = facing(mid, front);
  const sides = kit.sides(44);
  const orders = [3.45, 3.15, 2.85, 2.525].map((half) => ring(half, landing - 0.1, sides));
  const [l, r] = [-5.05, 7.6];
  const shoulder = (d: number) => 14.4 - (d - 1.85) * pitch;
  const outline: P2[] = [
    [l, -1], [r, -1], [r, shoulder(r)], [1.85, 14.4], [1.85, 14.88], [1.28, 14.88], [1.28, 15.05], [0, 15.95],
    [-1.28, 15.05], [-1.28, 14.88], [-1.85, 14.88], [-1.85, 14.4], [l, shoulder(-l)],
  ];
  kit.wall(F, outline, stone, [
    { loop: orders[0], open: true, depth: 0.32, reveal: pale },
    { loop: circle(0, 14.2, 0.24, kit.sides(20)), depth: 0.25, glass: ["dark", "#2a2c2c"], frame: cement, reveal: cement },
    window(5.42, 0.55, 5.25, 6.85),
  ]);
  if (!kit.far) kit.band(F, circle(0, 14.2, 0.24, kit.sides(20)), 0, 0.1, 0, 0.05, cement, { closed: true });
  // Metal along the stepped top.
  kit.band(F, outline.slice(2).reverse(), 0, 0.09, -0.55, 0.08, ["paint", "#5b615f"], { bevel: 0 });
  const B = facing(mid, front - 0.45, 180);
  kit.panel(B, outline.map(([a, b]): P2 => [-a, b < 8 ? 8 : b]).reverse(), stone);
  // The porch steps back in three rings to a screen of tall lights over the doors.
  for (let i = 1; i < 4; i++) {
    const d = -0.32 * i;
    kit.panel(F, orders[i - 1], pale, d, [orders[i].map(([a, b]): P2 => [a, Math.max(b, landing - 0.08)])]);
    kit.rim(F, orders[i], d - 0.32, d, pale, { inward: true });
  }
  const deep = -1.28;
  const w = 5.05;
  const head = (a: number) => spring + Math.sqrt(Math.max(0, (w / 2 + offset) ** 2 - (offset + Math.abs(a)) ** 2));
  const sill = 6.5;
  const lights = [-2, -1, 0, 1, 2].map((i) => {
    const a = i * 1.03,
      h = 0.25;
    return [[a - h, sill + 0.1], [a + h, sill + 0.1], [a + h, head(a + h) - 0.14], ...(i ? [] : [[a, head(a) - 0.12]]), [a - h, head(a - h) - 0.14]] as P2[];
  });
  kit.panel(F, orders[3], pale, deep, lights);
  for (const light of lights) {
    const [x0, x1] = [light[0][0], light[1][0]];
    kit.rim(F, light, deep - 0.2, deep, pale, { inward: true });
    kit.panel(F, light, teal, deep - 0.18);
    kit.panel(F, rect(x0, sill + 0.1, x1, sill + 0.95), night, deep - 0.17);
    if (!kit.far) for (let y = sill + 0.95; y < Math.min(light[2][1], light[light.length - 1][1]); y += 1) kit.slab(F, rect(x0, y, x1, y + 0.06), deep - 0.18, deep - 0.1, white, { bevel: 0 });
  }
  if (!kit.far) for (const a of [-1.55, -0.515, 0.515, 1.55]) kit.block(F, a, 0.3, sill, head(a) - 0.05, deep, deep + 0.14, pale);
  kit.slab(F, rect(-w / 2, sill - 0.06, w / 2, sill + 0.06), deep, deep + 0.2, pale, { bevel: 0.02 });
  for (const [a, wide, leaves] of [[-2.03, 0.92, 1], [0, 2.04, 2], [2.03, 0.92, 1]] as P3[]) {
    door(kit, F, a, landing, wide, 2.55, deep + 0.02, { leaves, wood: oak, panels: 4, lights: 0 });
  }
  for (const a of [-1.27, 1.27]) {
    kit.block(F, a, 0.36, landing, 5.05, deep, deep + 0.1, pale);
    if (!kit.far) lantern(kit, F.at(a, 5.45, deep + 0.32), 0.42);
  }
  kit.face([F.at(-3.45, landing, 0.02), F.at(3.45, landing, 0.02), F.at(3.45, landing, deep), F.at(-3.45, landing, deep)], granite);
  cross(kit, facing(mid, front - 0.25, 0, 15.95), 1.25, patina, { t: 0.06, span: 0.85, at: 0.62, flare: 0.5 });
  stairs(kit);
}

function lantern(kit: Kit, [u, y, v]: P3, h: number) {
  const r = h * 0.3;
  kit.lathe([u, y, v], [[0.02, -h * 0.35], [r * 0.4, 0], [r, h * 0.75], [r * 1.25, h * 0.78], [r * 0.3, h * 1.1], [0, h * 1.25]], 6, iron, { soft: false });
  if (kit.fine)
    for (let i = 0; i < 6; i++) {
      const at = (k: number, t: number): P3 => {
        const q = ((k + 0.5) * Math.PI) / 3;
        const s = r * (0.4 + 0.6 * t) * 1.02;
        return [u + s * Math.cos(q), y + h * 0.75 * t, v + s * Math.sin(q)];
      };
      kit.face([at(i + 0.85, 0.12), at(i + 0.15, 0.12), at(i + 0.15, 0.9), at(i + 0.85, 0.9)], ["glass", "#cfc6a6"]);
    }
}

function stairs(kit: Kit) {
  const F = facing(mid, front);
  const middle = 0.97;
  const foot = kit.ground(mid, 14.2) + 0.03;
  kit.slab(F, rect(-3.5, -1, 3.5, landing), 0, 0.8, granite, { bevel: 0.02 });
  kit.face([F.at(-3.5, landing, 0.8), F.at(3.5, landing, 0.8), F.at(3.5, landing, 0), F.at(-3.5, landing, 0)], granite);
  steps(kit, F.move(0, 0, 0.8), -3.35, 3.35, landing, 8, (landing - middle) / 9, 0.3, granite);
  const D = F.move(0, 0, 3.2);
  kit.slab(F, rect(-5.1, -1, 5.1, middle), 0.1, 3.55, granite, { bevel: 0.02 });
  kit.face([F.at(-5.1, middle, 3.55), F.at(5.1, middle, 3.55), F.at(5.1, middle, 3), F.at(-5.1, middle, 3)], granite);
  steps(kit, D.move(0, 0, 0.35), -5.1, 5.1, middle, 5, (middle - foot) / 6, 0.32, granite, 0.22);
  for (const s of [-1, 1]) {
    // Broad cheeks slope from the wall to a level top that carries a lamp.
    const [a0, a1] = s < 0 ? [-5.1, -3.35] : [3.35, 5.1];
    const profile: P2[] = [[0, 3.3], [1.35, 1.78], [3.3, 1.78]];
    for (const [a, k] of [[a0, -1], [a1, 1]] as P2[]) {
      const side: P3[] = [F.at(a, -1, 0), F.at(a, -1, 3.3), ...profile.slice().reverse().map(([d, y]) => F.at(a, y, d))];
      kit.face(k < 0 ? side : side.reverse(), pale);
    }
    for (let i = 0; i < 2; i++) {
      const [[d, y], [e, z]] = [profile[i], profile[i + 1]];
      kit.face([F.at(a0 - 0.05, z + 0.06, e + (i ? 0.06 : 0)), F.at(a1 + 0.05, z + 0.06, e + (i ? 0.06 : 0)), F.at(a1 + 0.05, y + 0.06, d), F.at(a0 - 0.05, y + 0.06, d)], granite);
    }
    kit.slab(F.move(0, 0, 3.3), rect(a0, middle - 0.1, a1, 1.74), -0.1, 0, pale, { bevel: 0 });
    kit.slab(F.move(0, 0, 3.3), rect(a0 - 0.05, 1.74, a1 + 0.05, 1.84), -0.1, 0.06, granite, { bevel: 0.01 });
    const lamp = F.at(s * 4.15, 1.84, 2.7);
    kit.lathe(lamp, [[0.16, 0], [0.16, 0.12], [0.1, 0.2], [0.09, 0.8], [0.05, 0.95], [0.045, 3], [0.09, 3.05], [0.03, 3.2]], kit.sides(12), iron, { soft: false });
    if (!kit.far) lantern(kit, [lamp[0], lamp[1] + 3.35, lamp[2]], 0.6);
    // Black rails, one pair on each flight.
    const a = s * 1.22;
    handrail(kit, [F.at(a, landing, 0.65), F.at(a, middle, 3.15)], 0.92, iron, { every: 1.2, bars: 0.14, r: 0.026 });
    handrail(kit, [F.at(a + 0.02, middle, 3.5), F.at(a + 0.02, foot, 5.25)], 0.92, iron, { every: 1, bars: 0.14, r: 0.026 });
    if (!kit.far) kit.tube([F.at(s * 3.42, landing + 0.85, 0.5), F.at(s * 3.42, 1.78 + 0.7, 1.7), F.at(s * 3.42, 1.8, 1.72)], 0.02, white, 5);
  }
}

function nave(kit: Kit) {
  const [l, r] = [-2.4, 12.45];
  const wing = { front: -15.5, left: -4.9, right: 14.95, eave: 6.75 };
  const bay = [-13.4, -9.5, -5.65, -1.7, 1.9];
  const tall = (kit: Kit, W: Frame, a: number) => {
    bars(kit, W, a, 1.3, 3.95, 7.95);
    return lancet(kit, W, a, 1.3, 3.95, 7.95);
  };
  const cellar = (a: number) => window(a, 1.25, 0.45, 1.85, { glass: night, columns: 2, frameWidth: 0.08, depth: 0.25, sill: undefined });
  const flank = (W: Frame, at: (v: number) => number, length: number, middles: number[]) => {
    const low = middles.map(at).filter((a) => a > 0.7 && a < length - 0.7);
    kit.wall(W, rect(0, base, length, 8.75), stone, low.map((a) => tall(kit, W, a)));
    kit.wall(W, rect(0, -1, length, base), cement, low.map(cellar));
    if (!kit.far) {
      kit.slab(W, rect(0, base - 0.06, length, base + 0.04), 0, 0.05, cement, { bevel: 0.01 });
      for (const a of low.slice(1).map((a, i) => (a + low[i]) / 2)) kit.block(W, a, 0.34, 0, 8.4, 0, 0.06, cement, 0.01);
    }
    kit.slab(W, rect(0, 8.4, length, 8.72), 0, 0.42, brown, { bevel: 0.01 });
  };
  flank(between([l, wing.front], [l, 4]), (v) => v - wing.front, 4 - wing.front, bay);
  flank(between([r, front], [r, wing.front]), (v) => front - v, front - wing.front, [...bay, 5.8]);
  // The wider bays at the back.
  const depth = wing.front - back;
  for (const s of [-1, 1]) {
    const u = s < 0 ? wing.left : wing.right;
    const W = s < 0 ? between([u, back], [u, wing.front]) : between([u, wing.front], [u, back]);
    const spots = s < 0 ? [2.55, 5.05] : [1.5, 4];
    kit.wall(W, rect(0, base, depth, wing.eave), stone, spots.map((a) => {
      bars(kit, W, a, 0.98, 4.15, 6.35);
      return lancet(kit, W, a, 0.98, 4.15, 6.35);
    }));
    kit.wall(W, rect(0, -1, depth, base), cement, [cellar(spots[0]), ...(s > 0 ? [cellar(spots[1])] : [])]);
    kit.slab(W, rect(0, wing.eave - 0.3, depth, wing.eave), 0, 0.4, brown, { bevel: 0.01 });
    const edge: [P2, P2] = s < 0 ? [[wing.left, wing.front], [l, wing.front]] : [[r, wing.front], [wing.right, wing.front]];
    const N = between(...edge);
    const reach = 2.5;
    const roofline = (a: number) => top(edge[0][0] + a) - 0.05;
    kit.wall(N, [[0, -1], [reach, -1], [reach, roofline(reach)], [0, roofline(0)]], stone, s > 0 ? [{ loop: rect(0.75, 1.05, 1.75, 3.15), depth: 0.2, glass: oak, frame: brown, reveal: cement }] : []);
    if (s > 0) {
      steps(kit, N.move(1.25, 0, 0.9), -0.65, 0.65, 1.02, 5, 0.17, 0.28, cement);
      kit.slab(N, rect(0.55, -1, 1.95, 1.02), 0, 0.92, cement);
      for (const a of [0.6, 1.9]) handrail(kit, [N.at(a, 1.02, 0.1), N.at(a, 1.02, 0.95), N.at(a, 0.1, 2.3)], 0.9, iron, { every: 1.2 });
    }
  }
  // The plain brick gable at the back and its chimney.
  const E = between([wing.right, back], [wing.left, back]);
  const span = wing.right - wing.left,
    apex = wing.right - mid;
  kit.wall(E, [[0, -1], [span, -1], [span, top(wing.left)], [apex, ridge + 0.12], [0, top(wing.right)]], brick);
  kit.band(E, [[0, top(wing.right)], [apex, ridge + 0.12], [span, top(wing.left)]], 0, 0.1, -0.35, 0.08, patina, { bevel: 0 });
  box(kit, [9.8, 9, back + 0.55], [1.35, 6.75, 1.1], brick);
  box(kit, [9.8, 15.7, back + 0.55], [1.5, 0.16, 1.25], cement);
  // Seamed metal roofs.
  const over = 0.12;
  for (const s of [-1, 1]) {
    const p = (d: number, v: number, k = 0): P3 => [mid + s * d, ridge - d * pitch + k, v];
    const flip = (list: P3[]) => (s > 0 ? list : list.reverse());
    const end = back + 0.3,
      near = front - 0.45;
    const [narrow, wide] = [s > 0 ? 7.95 : 7.9, 10.25];
    const join = wing.front + 0.35;
    kit.face(flip([p(narrow, near), p(narrow, join), p(0, join), p(0, near)]), metal);
    kit.face(flip([p(wide, join), p(wide, end), p(0, end), p(0, join)]), metal);
    for (const [d, a, b] of [[narrow, near, join], [wide, join, end]] as P3[])
      kit.face(flip([p(d, a, -over), p(d, b, -over), p(d, b), p(d, a)]), ["paint", "#4b4a47"]);
    const cut = [p(narrow, join, -0.25), p(wide, join, -0.25), p(wide, join), p(narrow, join)];
    kit.face(s > 0 ? cut : cut.reverse(), brown);
    if (kit.fine)
      row(end, near, 0.55, (v) => kit.tube([p(v < join ? wide : narrow, v, 0.02), p(0, v, 0.02)], 0.022, metal, 4));
    else if (!kit.far) row(end, near, 1.1, (v) => kit.tube([p(v < join ? wide : narrow, v, 0.02), p(0, v, 0.02)], 0.035, metal, 3));
  }
  if (!kit.far) kit.tube([[mid, ridge + 0.03, back + 0.3], [mid, ridge + 0.03, front - 0.5]], 0.08, metal, 6);
  vent(kit, -1.9, 9.55, -18.4, metal, 0.7, 0.12);
}

/** The wide copper lantern across the ridge. */
function drum(kit: Kit) {
  const [u, v] = [mid, -7.6];
  const ring = (r: number) => chamfered(u, v, 2 * r, 2 * r, r * 0.5858);
  const walls = ring(4.02);
  for (let i = 0; i < 8; i++) {
    const [p, q] = [walls[i], walls[(i + 1) % 8]],
      l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const W = between(p, q);
    const pair = [l * 0.29, l * 0.71].map((a) => window(a, 0.62, 14.45, 15.7, { frame: ["paint", "#5d7d73"], reveal: weathered, sill: undefined, depth: 0.12 }));
    kit.wall(W, rect(0, 11, l, 16.15), weathered, pair);
    if (!kit.far) {
      for (const a of [0, l / 2, l]) kit.block(W, a, 0.12, 11, 16.1, 0, 0.05, weathered, 0);
      for (const y of [13.9, 12.9]) kit.slab(W, rect(0, y, l, y + 0.04), 0, 0.03, weathered, { bevel: 0 });
    }
  }
  kit.course(ring(4.05), 15.85, [[0, 0], [0.12, 0.1], [0.38, 0.3], [0.42, 0.42]], patina, { closed: true });
  tiers(kit, [{ y: 16.26, plan: ring(4.47) }, { y: 18.68, plan: ring(0.12) }], patina);
  if (!kit.far) ring(4.47).forEach(([a, b]) => kit.tube([[a, 16.28, b], [u, 18.72, v]], 0.05, patina, 5));
  kit.lathe([u, 18.6, v], [[0.22, 0], [0.24, 0.12], [0.1, 0.3], [0, 0.42]], kit.sides(12), patina);
}

/** A square tower with a slanted pier on every corner, a belfry and a tall copper spire. */
function tower(kit: Kit) {
  const [u, v] = [-2.45, 7.15];
  const plan = (h: number, cut: number, out: number): P2[] => {
    const one: P2[] = [[h - cut, h], [h - cut * 0.62, h + out], [h + out, h - cut * 0.62], [h, h - cut]];
    // The front right corner first, then on around to the right.
    const turn = ([a, b]: P2, i: number): P2 => (i === 0 ? [a, b] : i === 1 ? [b, -a] : i === 2 ? [-a, -b] : [-b, a]);
    return [3, 0, 1, 2].flatMap((i) => one.map((p) => turn(p, i))).map(([a, b]): P2 => [u + a, v + b]);
  };
  const h = 2.42;
  const walls = plan(h, 1.02, 0.42);
  const foot = plan(h + 0.06, 1.02, 0.42);
  walls.forEach((p, i) => {
    const q = walls[(i + 1) % walls.length],
      l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const W = between(p, q);
    // Every fourth wall is one of the broad faces.
    const face = i % 4 === 3 ? Math.floor(i / 4) : -1;
    const spots = face === 0 || face === 3 ? [6.45, 10.05, 13.85] : face === 1 ? [13.85] : [13.85, 10.05];
    kit.wall(W, rect(0, base + 0.4, l, 16.15), stone, face < 0 ? [] : spots.map((y) => window(l / 2, 0.58, y, y + 1.7, { glass: y < 7 ? night : teal })));
    const [s, t] = [foot[i], foot[(i + 1) % foot.length]];
    const F = between(s, t),
      wide = Math.hypot(t[0] - s[0], t[1] - s[1]);
    kit.panel(F, rect(0, -1, wide, base + 0.4), cement);
    if (face === 0) kit.glazing(F.move(l / 2, 0, 0), rect(-0.35, 0.15, 0.35, 1.05), 0.01, { glass: night, frame: brown, columns: 2 });
    if (face === 3) {
      door(kit, F, l / 2, 0.12, 1.05, 2.15, 0.02, { leaves: 1, wood: oak, panels: 4, lights: 0 });
      kit.slab(F, rect(l / 2 - 1, 2.42, l / 2 + 1, 2.62), 0, 0.75, patina, { bevel: 0.02, back: true });
      if (!kit.far) for (const k of [-1, 1]) lantern(kit, F.at(l / 2 + k * 0.8, 2.05, 0.18), 0.26);
      kit.slab(F, rect(l / 2 - 0.8, -1, l / 2 + 0.8, 0.1), 0, 0.8, cement);
    }
  });
  const ledge: P2[] = [[0, -0.05], [0.1, 0], [0.12, 0.3], [0.2, 0.42], [0.2, 0.58], [-0.45, 0.78]];
  kit.course(walls, 16.1, ledge, patina, { closed: true });
  const belfry = plan(1.9, 0.72, 0.28);
  belfry.forEach((p, i) => {
    const q = belfry[(i + 1) % belfry.length],
      l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const W = between(p, q);
    if (i % 4 !== 3) {
      kit.wall(W, rect(0, 16.6, l, 19.5), stone);
      return;
    }
    const gap = rect(l / 2 - 0.62, 16.95, l / 2 + 0.62, 19.1);
    kit.wall(W, rect(0, 16.6, l, 19.5), stone, [{ loop: gap, open: true, depth: 0.35, reveal: brown }]);
    kit.panel(W, gap, ["dark", "#2a2422"], -0.33);
    if (!kit.far) for (let y = 17.05; y < 19; y += kit.fine ? 0.2 : 0.4) kit.slab(W, rect(l / 2 - 0.62, y, l / 2 + 0.62, y + 0.11), -0.32, -0.1, ["paint", "#5b4038"], { bevel: 0 });
  });
  kit.course(belfry, 19.3, [[0, 0], [0.1, 0.05], [0.12, 0.35], [0.22, 0.45], [0.2, 0.6], [-0.6, 0.72]], patina, { closed: true });
  kit.face(plot(u - 1.6, v - 1.6, u + 1.6, v + 1.6).map(([a, b]): P3 => [a, 19.9, b]), patina);
  const ring = (r: number) => chamfered(u, v, 2 * r, 2 * r, r * 0.5858);
  const profile: P2[] = [[2.02, 19.85], [1.86, 20.1], [1.7, 20.6], [0.05, 27.8]];
  tiers(kit, profile.map(([r, y]) => ({ y, plan: ring(r) })), weathered);
  if (!kit.far) {
    for (let i = 0; i < 8; i++) kit.tube(profile.map(([r, y]): P3 => [ring(r)[i][0], y, ring(r)[i][1]]), 0.045, weathered, 5);
    if (kit.fine)
      for (let y = 21.6; y < 27; y += 1.05) {
        const r = 1.7 - ((y - 20.6) * 1.65) / 7.2;
        kit.course(ring(r), y, [[0, 0], [0.025, 0.01], [0.025, 0.04], [0, 0.06]], weathered, { closed: true });
      }
  }
  kit.lathe([u, 27.6, v], [[0.1, 0], [0.16, 0.15], [0.05, 0.3]], kit.sides(10), iron);
  cross(kit, facing(u, v, 0, 27.8), 1.75, iron, { t: 0.05, span: 1, at: 0.66 });
  // The low link between the tower and the nave.
  const L = between([-4.85, 2.9], [-4.85, 4.9]);
  kit.wall(L, rect(0, -1, 2, 8.75), stone);
  kit.slab(L, rect(0, -1, 2, base), 0, 0.03, cement, { bevel: 0 });
  kit.wall(between([-2.3, 2.9], [-4.85, 2.9]), rect(0, -1, 2.55, 8.75), stone);
  kit.face(plot(-4.9, 2.85, -1, 6).map(([a, b]): P3 => [a, 8.75, b]), metal);
  kit.course([[-2.3, 2.9], [-4.85, 2.9], [-4.85, 4.9]], 8.7, [[0, 0], [0.08, 0], [0.08, 0.14], [0, 0.16]], brown);
}

/** The iron fence around the lawns, with its gate and a path to the tower door. */
function fence(kit: Kit) {
  pave(kit, [-10.4, 6.4, -5.7, 7.9], cement, [1.55, 1.5]);
  if (kit.far) return;
  for (const line of [
    [[-10.5, -20.5], [-10.5, 6.2]],
    [[-10.5, 8.1], [-10.5, 13.2], [-1.3, 13.2]],
    [[11.6, 13.2], [20.4, 13.2], [20.4, -20]],
  ] as P2[][])
    for (let i = 0; i + 1 < line.length; i++) {
      const [p, q] = [line[i], line[i + 1]];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const at = (s: number, y: number): P3 => {
        const [a, b] = [p[0] + ((q[0] - p[0]) * s) / l, p[1] + ((q[1] - p[1]) * s) / l];
        return [a, kit.ground(a, b) + y, b];
      };
      row(0, l, 2.4, (s) => kit.tube([at(s, 0), at(s, 1.3)], 0.035, iron, 5), true);
      const n = Math.round(l / 2.4);
      for (let k = 0; k < n; k++) for (const y of [0.15, 1.02]) kit.tube([at((l * k) / n, y), at((l * (k + 1)) / n, y)], 0.018, iron, 4);
      if (kit.fine) row(0, l, 0.15, (s) => kit.tube([at(s, 0.1), at(s, 1.18)], 0.009, iron, 3));
    }
}

export const nicholas: Site = {
  name: "St. Nicholas Antiochian Orthodox Church",
  roofs: [745],
  origin: [213.4545, 967.992],
  degrees: 32.599,
  radius: 30,
  build(kit) {
    facade(kit);
    nave(kit);
    drum(kit);
    tower(kit);
    fence(kit);
  },
};
