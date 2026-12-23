import type { Site } from "./index.ts";
import { arch, between, circle, facing, reach, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "./kit.ts";
import { box, door, letters, parapet, row, vent } from "./parts.ts";

const brick: Finish = ["brick", "#6d5a51"];
const stone: Finish = ["limestone", "#b9b2a4"];
const footing: Finish = ["ashlar", "#aba69a"];
const cap: Finish = ["limestone", "#8d8a83"];
const white: Finish = ["paint", "#dcdcd8"];
const steel: Finish = ["metal", "#5b615f"];
const pane: Finish = ["glass", "#6f8494"];
const blind: Finish = ["paint", "#c3c3bc"];
const dim: Finish = ["glass", "#2a343a"];
const lamp: Finish = ["paint", "#f3e2b4"];
const felt: Finish = ["gravel", "#7f7e7a"];
const membrane: Finish = ["gravel", "#c4c3bd"];
const plaster: Finish = ["limestone", "#b7b5ac"];
const grey: Finish = ["paint", "#5b5f60"];
const pink: Finish = ["paint", "#a4625c"];
const zinc: Finish = ["metal", "#b7b4ac"];
const rust: Finish = ["metal", "#4a3029"];
const terracotta: Finish = ["limestone", "#b0826c"];
const siding: Finish = ["metal", "#4b3b38"];

// Heights of the walls and roofs, and of the window sills of the three upper storeys.
const [low, deck, terrace, roof] = [-2.2, 16.7, 14.75, 19.3];
const [lowTop, terraceTop, top] = [16.95, 15.58, 20.12];
const sills = [5.72, 10.2, 14.68];

/** Glass that differs from window to window: sky, a drawn blind or a dark room. */
const chance = (n: number) => Math.abs((Math.sin(n * 127.1 + 3.7) * 43758.5) % 1);
const lit = (n: number): Finish => (chance(n) < 0.42 ? pane : chance(n) < 0.75 ? blind : dim);

/** White stones that stand on edge over an opening, straight or in an arch. */
function voussoirs(kit: Kit, wall: Frame, x: number, crown: number, w: number, count: number, curved: boolean) {
  if (kit.far) {
    kit.panel(wall, rect(x - w / 2 - 0.3, crown + (curved ? -0.12 : 0.06), x + w / 2 + 0.3, crown + 0.4), stone, 0.03);
    return;
  }
  const r = w / 2,
    rise = curved ? w * 0.16 : 0.0001,
    R = curved ? (r * r + rise * rise) / (2 * rise) : w * 1.6,
    t0 = Math.asin(r / R);
  const foot = curved ? crown - R : crown + 0.04 - R * Math.cos(t0);
  for (let i = 0; i < count; i++) {
    const t = curved ? -t0 + (2 * t0 * (i + 0.75)) / (count + 0.5) : -t0 + (2 * t0 * i) / (count - 1),
      half = 0.1;
    const edge = (s: number, up: number): P2 => {
      const q = curved ? R + up : (crown + 0.04 + up - foot) / Math.cos(t);
      return [x + q * Math.sin(t) + s * half * Math.cos(t), curved ? foot + q * Math.cos(t) - s * half * Math.sin(t) : crown + 0.04 + up];
    };
    const tall = i % 2 ? 0.36 : 0.44;
    kit.slab(wall, [edge(-1, 0.02), edge(1, 0.02), edge(1, tall), edge(-1, tall)], 0, 0.045, stone, { bevel: 0.01 });
  }
  if (curved)
    for (const s of [-1, 1]) kit.block(wall, x + s * (r + 0.22), 0.46, crown - rise - 0.26, crown - rise + 0.06, 0, 0.045, stone, 0.01);
}

/** Single stones up a corner, on the side given. */
function ties(kit: Kit, wall: Frame, a: number, side: number, y0: number, y1: number) {
  if (kit.far) return;
  row(y0, y1, 0.9, (y, i) => {
    const w = i % 2 ? 0.34 : 0.46;
    kit.block(wall, a + (side * w) / 2, w, y - 0.15, y + 0.15, 0, 0.035, stone, 0.01);
  });
}

/** White stone along the foot of a wall with gaps for its doors. */
function foot(kit: Kit, wall: Frame, a0: number, a1: number, y: number, gaps: P2[] = []) {
  let from = a0;
  for (const [a, b] of [...gaps, [a1, a1]]) {
    if (a > from) kit.slab(wall, rect(from, low, a, y), 0, 0.05, footing, { bevel: 0.03 });
    from = b;
  }
}

/** The groups of windows of one wall: the middles of their windows. */
type Groups = number[][];
const upper = (groups: Groups, w: number, seed: number, front: boolean): Opening[] =>
  sills.flatMap((y, k) =>
    groups.flatMap((group, g) =>
      group.map((x, i): Opening => ({
        loop: arch(x, y, w, 2.82, "flat"),
        depth: 0.24,
        glass: lit(seed + k * 31 + g * 7 + i),
        frame: white,
        frameWidth: 0.09,
        columns: front ? 2 : 1,
        rows: front ? 5 : 2,
        bar: front ? 0.05 : 0.09,
        sill: { finish: stone, out: 0.1, h: 0.12 },
      })),
    ),
  );

/** The stones over the windows and the band below the parapet, l metres long. */
function trim(kit: Kit, wall: Frame, l: number, groups: Groups, w: number, wide: number[] = []) {
  if (!kit.far)
    for (const y of sills)
      for (const x of groups.flat()) kit.slab(wall, [[x - 0.09, y + 2.86], [x + 0.09, y + 2.86], [x + 0.13, y + 3.28], [x - 0.13, y + 3.28]], 0, 0.045, stone, { bevel: 0.01 });
  for (const x of wide) for (const y of sills) voussoirs(kit, wall, x, y + 2.82, 2, 7, false);
  const y = sills[2] + 2.92;
  const stop = [...groups.map((g): P2 => [g[0] - w / 2 - 0.1, g[g.length - 1] + w / 2 + 0.1]), ...wide.map((x): P2 => [x - 1.25, x + 1.25])].sort((a, b) => a[0] - b[0]);
  let from = 0;
  for (const [a, b] of [...stop, [l, l]]) {
    kit.slab(wall, rect(from, y, a, y + 0.42), 0, 0.045, stone, { bevel: 0.01 });
    from = b;
  }
  if (!kit.far)
    for (const g of groups)
      for (let i = 0; i + 1 < g.length; i++) kit.block(wall, (g[i] + g[i + 1]) / 2, 0.36, y, y + 0.36, 0, 0.045, stone, 0.01);
}

/** A little curved gable over the parapet with a carved figure. */
function crest(kit: Kit, wall: Frame, a: number) {
  const shape: P2[] = [[a - 1.05, top - 0.1], [a + 1.05, top - 0.1], [a + 0.85, top + 0.26]];
  for (let i = 0; i <= 10; i++) {
    const t = (Math.PI * i) / 10;
    shape.push([a + 0.62 * Math.cos(t), top + 0.28 + 0.6 * Math.sin(t)]);
  }
  shape.push([a - 0.85, top + 0.26]);
  kit.slab(wall, shape, -0.4, 0.06, cap, { back: true });
  if (kit.far) return;
  const field = shape.slice(3, 14).map(([x, y]): P2 => [a + (x - a) * 0.74, y - 0.12]);
  kit.panel(wall, [[a - 0.46, top - 0.55], [a + 0.46, top - 0.55], ...field], brick, 0.065);
  kit.block(wall, a, 0.62, top - 0.85, top - 0.7, 0, 0.16, stone);
  kit.lathe(wall.at(a, top - 0.7, 0.1), [[0.22, 0], [0.17, 0.25], [0.2, 0.55], [0.1, 0.75], [0.14, 0.9], [0.1, 1.05], [0, 1.1]], kit.sides(10), stone);
}

const sideGroups: Groups = [[2.1, 4.1, 6.1, 8.1], [11.1, 13.1, 15.1, 17.1], [20.1, 22.1, 24.1, 26.1], [29.1, 31.1, 33.1, 35.1]];
const sideArches = [3.15, 7.2, 12.1, 16.1, 21.1, 25.1, 30, 34.05];

/** Both long walls along the side streets. */
function flank(kit: Kit, wall: Frame, l: number, seed: number) {
  kit.wall(wall, rect(0, low, l, top), brick, [
    ...upper(sideGroups, 1.25, seed, false),
    ...sideArches.map((x, i): Opening => ({
      loop: arch(x, 1.06, 2.1, 2.72, "segment", kit.sides(10)),
      depth: 0.28,
      glass: chance(seed + i * 3) < 0.4 ? ["glass", "#8fb0a8"] : dim,
      frame: ["metal", "#a9aca6"],
      frameWidth: 0.06,
      columns: 4,
      rows: 3,
      bar: 0.05,
    })),
  ]);
  trim(kit, wall, l, sideGroups, 1.25);
  for (const x of sideArches) voussoirs(kit, wall, x, 3.78, 2.1, 7, true);
  foot(kit, wall, 0, l, 1.04);
  ties(kit, wall, 0, 1, 1.6, 17.4);
  ties(kit, wall, l, -1, 1.6, 17.4);
  for (const a of [9.6, 18.6, 27.6]) crest(kit, wall, a);
}

/** A stair wing's short wall with its narrow windows at the landings. */
function landing(kit: Kit, wall: Frame, l: number) {
  const heights = [3.95, 8.4, 12.85];
  kit.wall(wall, rect(0, low, l, lowTop), brick, heights.map((y): Opening => ({
    loop: arch(l / 2, y, 1.1, 2.4, "segment", kit.sides(8)), depth: 0.24, glass: pane, frame: white, frameWidth: 0.08, columns: 2, rows: 4, bar: 0.05,
    sill: { finish: stone, out: 0.1, h: 0.12 },
  })));
  foot(kit, wall, 0, l, 1.04);
}

/** A round plaque high on the blank walls, and the name in white letters. */
function blank(kit: Kit, wall: Frame, l: number, name = 0) {
  kit.wall(wall, rect(0, low, l, lowTop), brick);
  foot(kit, wall, 0, l, 1.04);
  if (kit.far) return;
  kit.slab(wall, circle(l / 2, 14.2, 0.36, kit.sides(22)), 0, 0.05, terracotta);
  kit.slab(wall, circle(l / 2, 14.2, 0.26, kit.sides(18)), 0.05, 0.08, brick);
  if (!name) return;
  const shift = name * 0.6;
  letters(kit, wall, "CENTRE", l / 2 + shift, 4.95, 0.2, 0.05, white, { weight: 0.2, spacing: 0.2 });
  letters(kit, wall, "JEAN-MARIE-GAUVREAU", l / 2 + shift, 4.55, 0.2, 0.05, white, { weight: 0.2, spacing: 0.2 });
}

/** The brick porch around the end doors, with its pink coping that rises in the middle. */
function porch(kit: Kit, s: number) {
  const [a, b] = s < 0 ? [-17.25, -13.55] : [13.55, 17.25];
  const wall = facing(0, 31.9);
  const m = s * 15.35,
    h = 4.05;
  const swell: P2[] = [[a, h], [m - 1.45, h], [m - 1.15, h + 0.42], [m + 1.15, h + 0.42], [m + 1.45, h], [b, h]];
  kit.wall(wall, [[a, low], [b, low], ...swell.slice().reverse()], brick, [{ loop: arch(m, 0.02, 1.95, 3.2, "round", kit.sides(14)), depth: 0.5, open: true }]);
  const depth = 2.3;
  for (const [u, turn] of [[a, -90], [b, 90]]) kit.wall(facing(u, 31.9 - depth / 2, turn), rect(-depth / 2, low, depth / 2, h), brick);
  for (let i = 0; i + 1 < swell.length; i++) {
    const [p, q] = [swell[i], swell[i + 1]];
    kit.slab(wall, [p, q, [q[0], q[1] + 0.13], [p[0], p[1] + 0.13]], -0.4, 0.1, pink, { bevel: 0.02, back: true });
  }
  kit.face([[a, h - 0.05, 31.6], [b, h - 0.05, 31.6], [b, h - 0.05, 29.6], [a, h - 0.05, 29.6]], felt);
  kit.panel(wall, arch(m, 0.02, 1.95, 3.2, "round", kit.sides(14)), dim, -0.48);
  door(kit, wall, m, 0.02, 1.85, 2.25, -0.46, { wood: grey, lights: 0.62, panels: 1, glass: pane });
  if (kit.far) return;
  for (let i = 0; i < 7; i++) {
    const t = (-78 + 26 * i) * (Math.PI / 180);
    const at = (r: number, d: number): P2 => [m + r * Math.sin(t + d), 2.25 + r * Math.cos(t + d)];
    kit.slab(wall, [at(1.0, 0.1), at(1.42, 0.075), at(1.42, -0.075), at(1.0, -0.1)], 0, 0.05, stone, { bevel: 0.01 });
  }
  for (const [x, y, w] of [[-1.42, 2.35, 0.8], [1.42, 2.35, 0.8], [-1.25, 1.35, 0.4], [1.25, 1.35, 0.4], [-1.25, 0.5, 0.4], [1.25, 0.5, 0.4]])
    kit.block(wall, m + x, w, y - 0.15, y + 0.15, 0, 0.05, stone, 0.01);
}

function front(kit: Kit) {
  const wall = between([-17.25, 29.6], [17.25, 29.6]),
    l = 34.5;
  const groups: Groups = [[5.05, 7.1, 9.1, 11.2], [14.25, 16.3, 18.35, 20.4], [23.4, 25.45, 27.5, 29.55]];
  const wide = [1.95, 32.55];
  const arches = [6.1, 10.25, 15.5, 19.7, 25.1, 29.25];
  const doors = [6.1, 29.25];
  kit.wall(wall, rect(0, low, l, top), brick, [
    ...upper(groups, 1.3, 500, true),
    ...wide.flatMap((x) => sills.map((y, k): Opening => ({
      loop: arch(x, y, 2, 2.82, "flat"), depth: 0.24, glass: k ? pane : blind, frame: white, frameWidth: 0.1, columns: 2, rows: 5, bar: 0.07,
      sill: { finish: stone, out: 0.1, h: 0.12 },
    }))),
    ...arches.map((x): Opening => ({
      loop: arch(x, 0.06, 2.2, 3.5, "segment", kit.sides(10)), depth: 0.3, glass: x < 11 ? lamp : dim, frame: steel, frameWidth: 0.09,
      columns: doors.includes(x) ? 2 : 3, rows: 3, bar: 0.07,
    })),
  ]);
  trim(kit, wall, l, groups, 1.3, wide);
  for (const x of arches) voussoirs(kit, wall, x, 3.56, 2.2, 7, true);
  foot(kit, wall, 3.7, 30.8, 0.72, arches.map((x): P2 => [x - 1.1, x + 1.1]));
  for (const x of doors) if (!kit.far) door(kit, wall, x, 0.06, 2, 2.35, -0.27, { wood: steel, lights: 0.94, panels: 0, glass: x < 11 ? lamp : pane });
  for (const [a, s] of [[0, 1], [l, -1], [3.9, 0.7], [l - 3.9, -0.7]]) ties(kit, wall, a, s, 4.8, 17.4);
  for (const a of [12.65, 21.9]) crest(kit, wall, a);
  // Bars of light between the windows, and the plaque by the door.
  for (const [a, y0, y1] of [[22.25, 13.7, 17.4], [21.55, 9.9, 13.5], [22.25, 5.5, 13.4], [21.55, 2.3, 6.2]]) kit.block(wall, a, 0.07, y0, y1, 0.02, 0.1, ["paint", "#f4f3ec"], 0);
  if (!kit.far) {
    kit.block(wall, 8.17, 0.95, 0.95, 2.6, 0.02, 0.1, ["paint", "#26282b"]);
    kit.block(wall, 7.74, 0.1, 0.95, 2.6, 0.1, 0.12, ["paint", "#b3323a"], 0);
    letters(kit, wall, "911", 8.05, 2.25, 0.18, 0.1, white, { weight: 0.2 });
    kit.block(wall, 21.1, 0.45, 1.2, 1.9, 0.02, 0.07, rust);
  }
}

/** The folded metal roof on thin posts in front of the doors. */
function canopy(kit: Kit) {
  const rim: P3[] = [[-14.7, 5.0, 30], [-14.6, 5.7, 41], [-5, 4.95, 29.75]];
  const mid = [0, 1, 2].map((k) => rim.reduce((s, p) => s + p[k], 0) / 3);
  const under = rim.map((p, i): P3 => {
    const t = [0.2, 0.34, 0.3][i];
    return [p[0] + (mid[0] - p[0]) * t, 4.62, p[2] + (mid[2] - p[2]) * t];
  });
  const above = rim.map((p): P3 => [p[0], p[1] + 0.07, p[2]]);
  kit.face(above, zinc);
  rim.forEach((p, i) => {
    const j = (i + 1) % 3;
    kit.face([p, rim[j], above[j], above[i]], zinc);
    kit.face([rim[j], p, under[i], under[j]], zinc);
  });
  kit.face(under.slice().reverse(), lamp);
  if (kit.far) return;
  const post = (a: P3, b: P3, r = 0.07) => kit.tube([a, b], r, zinc, 10);
  const g = (u: number, v: number): P3 => [u, kit.ground(u, v) - 0.1, v];
  post(g(-13.6, 37.6), [-13.6, 4.8, 37.6]);
  post(g(-13.5, 37.9), [-14.3, 5.3, 39.6]);
  post(g(-10.4, 34.4), [-10.4, 4.8, 34.4]);
  post(g(-7.4, 31.2), [-10.4, 4.75, 34.2]);
  post(g(-7.2, 31), [-7.2, 4.9, 31]);
  post(g(-14.2, 32.3), [-14.2, 4.75, 32.3]);
  for (const i of [0, 1, 2])
    kit.tube([under[i], [0, 1, 2].map((k) => under.reduce((s, p) => s + p[k], 0) / 3 - (k === 1 ? 0.02 : 0)) as P3], 0.025, zinc, 5);
}

/** The folded steel wedge with its striped tip, and the small stepped pyramid it is tied to. */
function garden(kit: Kit) {
  const g = kit.ground(-19, 44) - 0.05;
  const mast: P3[] = [[-19.6, g, 48.1], [-19.45, g + 3.6, 47.0]];
  const [l, r]: P3[][] = [
    [[-19.1, g, 41.1], [-19.0, g + 1.35, 41.1]],
    [[-17.7, g, 41.3], [-17.8, g + 1.35, 41.3]],
  ];
  const both = (points: P3[], f: Finish) => {
    kit.face(points, f);
    kit.face(points.slice().reverse(), f);
  };
  both([mast[0], l[0], l[1], mast[1]], rust);
  both([mast[0], r[0], r[1], mast[1]], rust);
  both([l[0], r[0], r[1], l[1]], rust);
  both([mast[1], l[1], r[1]], rust);
  const tip: P3 = [-19.4, g + 5.7, 46.7];
  kit.tube([mast[0], tip], 0.09, rust, 6);
  const n = kit.far ? 4 : 13;
  const at = (t: number, s: number): P3 => {
    const wide = (1 - t) * 1.25 * s;
    return [mast[1][0] + (tip[0] - mast[1][0]) * t + wide * 0.42, g + 3.4 + 2.3 * t, 47.0 - 0.3 * t - wide * 0.9];
  };
  for (let i = 0; i < n; i++) both([at(i / n, 0), at(i / n, 1), at((i + 1) / n, 1), at((i + 1) / n, 0)].slice(0, i === n - 1 ? 3 : 4), ["paint", i % 2 ? "#24221f" : "#c9ab25"]);
  both([mast[1], at(0, 1), [-17.6, g + 3.35, 44.2]], rust);
  if (kit.fine)
    for (let i = 1; i < 6; i++) box(kit, [-19.6 + 0.09 * i, g, 48.1 - 1.15 * i], [0.3, 0.22, 0.06], rust, { bevel: 0 });

  const p: P2 = [-7.4, 49.4];
  let y = kit.ground(...p) - 0.3;
  const block: Finish = ["limestone", "#9b978b"];
  for (const [w, h] of [[3.5, 0.75], [2.6, 0.45], [1.7, 0.4]]) {
    box(kit, [p[0], y, p[1]], [w, h, w], block, { bevel: 0.03 });
    y += h;
  }
  const a = 0.72,
    peak: P3 = [p[0], y + 1.15, p[1]];
  const ring: P3[] = [[p[0] - a, y, p[1] + a], [p[0] + a, y, p[1] + a], [p[0] + a, y, p[1] - a], [p[0] - a, y, p[1] - a]];
  ring.forEach((c, i) => kit.face([c, ring[(i + 1) % 4], peak], block));
  if (kit.fine) kit.tube([at(0, 1), [-13.5, 2.5, 47.6], peak], 0.012, rust, 4);
}

/** The pale forecourt and the red brick path that crosses the garden to it. */
function ground(kit: Kit) {
  if (kit.far) return;
  const pale: Finish = ["ashlar", "#b3afa5"];
  const red: Finish = ["brick", "#7d5d51"];
  const path = (v: number) => 4 - ((v - 30.5) * 25) / 28;
  const n = 18,
    [v0, v1] = [29.7, 57];
  const quad = (v: number, w: number, a: number, b: number, c: number, d: number, f: Finish, lift: number) => {
    const at = (u: number, z: number): P3 => [u, kit.ground(u, z) + lift, z];
    kit.face([at(a, w), at(b, w), at(d, v)], f);
    kit.face([at(a, w), at(d, v), at(c, v)], f);
  };
  for (let i = 0; i < n; i++) {
    const [v, w] = [v0 + ((v1 - v0) * i) / n, v0 + ((v1 - v0) * (i + 1)) / n];
    const left = (z: number) => -17.3 - ((z - v0) * 4) / 27;
    for (const [a, b] of [[0, 0.25], [0.25, 0.5], [0.5, 0.75], [0.75, 1]]) {
      const mix = (z: number, t: number) => left(z) + (Math.max(left(z), path(z)) - left(z)) * t;
      quad(v, w, mix(w, a), mix(w, b), mix(v, a), mix(v, b), pale, 0.05);
    }
    quad(v, w, path(w), path(w) + 2.5, path(v), path(v) + 2.5, red, 0.055);
    if (i % 3) quad(v, w, path(w) + 1.9, path(w) + 2, path(v) + 1.9, path(v) + 2, white, 0.065);
  }
}

function rear(kit: Kit) {
  const l = 26.2;
  const wall = between([13.1, -15.05], [-13.1, -15.05]);
  const xs = Array.from({ length: 12 }, (_, i) => l / 2 + (i - 5.5) * 2.265);
  const slim = sills.slice(0, 2).flatMap((y, k) =>
    xs.map((x, i): Opening => ({ loop: arch(x, y, 1.25, 2.82, "flat"), depth: 0.3, glass: lit(900 + k * 17 + i), frame: white, frameWidth: 0.08, columns: 3, rows: 4, bar: 0.05, sill: { finish: stone, out: 0.08, h: 0.12 } })),
  );
  const arches = [20.4, 24.5];
  kit.wall(wall, rect(0, low, l, terraceTop), brick, [
    ...slim,
    ...arches.map((x): Opening => ({ loop: arch(x, 0.95, 2.1, 2.8, "segment", kit.sides(10)), depth: 0.28, glass: dim, frame: ["paint", "#4d7268"], columns: 4, rows: 3, bar: 0.05 })),
    { loop: arch(1.2, -0.2, 1.9, 3.9, "segment", kit.sides(10)), depth: 0.25, open: true },
  ]);
  kit.panel(wall, arch(1.2, -0.2, 1.9, 3.9, "segment", kit.sides(10)), grey, -0.22);
  for (const x of [1.2, ...arches]) voussoirs(kit, wall, x, x < 2 ? 3.7 : 3.75, 2.1, 7, true);
  foot(kit, wall, 2.3, l, 0.93);
  // Plaster and doors left from a low wing that stood here.
  kit.slab(wall, rect(4.8, -0.9, 19, 3.85), 0, 0.09, plaster, { bevel: 0.02 });
  kit.slab(wall, rect(4.7, 3.85, 19.1, 4.15), 0, 0.2, cap);
  kit.slab(wall, rect(4.7, 5.05, 17.3, 5.4), 0, 0.04, cap, { bevel: 0 });
  door(kit, wall, 12.4, -0.5, 3.3, 2.9, 0.1, { wood: grey, lights: 0, panels: 0 });
  for (const x of [10, 16.7]) kit.block(wall, x, 1.05, 0.9, 2.7, 0.09, 0.14, ["metal", "#2d3032"], 0);
  if (kit.fine) for (const x of [10, 16.7]) row(0.95, 2.65, 0.14, (y) => kit.block(wall, x, 1.0, y - 0.025, y + 0.025, 0.14, 0.18, grey, 0));

  for (const s of [-1, 1]) {
    // Towers that stand above the terrace at either end.
    const tower = facing(s * 15.05, -15, 180);
    const head = arch(0, sills[2], 1.85, 2.25, "segment", kit.sides(10));
    kit.wall(tower, rect(-1.95, low, 1.95, top), brick, [
      ...sills.slice(0, 2).map((y): Opening => ({ loop: arch(0, y, 1.85, 2.82, "flat"), depth: 0.24, glass: pane, frame: white, columns: 2, rows: 5, bar: 0.06, sill: { finish: stone, out: 0.1, h: 0.12 } })),
      { loop: head, depth: 0.24, glass: pane, frame: white, columns: 2, rows: 3, bar: 0.07, sill: { finish: stone, out: 0.1, h: 0.12 } },
      { loop: arch(0, 0.0, 1.5, 3.3, "round", kit.sides(12)), depth: 0.6, open: true },
    ]);
    kit.panel(tower, arch(0, 0, 1.5, 3.3, "round", kit.sides(12)), dim, -0.55);
    door(kit, tower, 0, 0, 1.4, 2.4, -0.53, { wood: ["paint", "#51322a"], leaves: 1, lights: 0.3 });
    for (const y of sills.slice(0, 2)) voussoirs(kit, tower, 0, y + 2.82, 1.85, 7, false);
    voussoirs(kit, tower, 0, sills[2] + 2.25, 1.85, 7, true);
    voussoirs(kit, tower, 0, 3.4, 1.5, 7, true);
    kit.slab(tower, rect(-1.95, 17.75, 1.95, 18.1), 0, 0.06, stone);
    foot(kit, tower, -1.95, 1.95, 0.93, [[-0.75, 0.75]]);
    ties(kit, tower, s > 0 ? -1.95 : 1.95, s > 0 ? 1 : -1, 1.4, 17.2);
    for (const x of [-1.6, 1.6]) kit.block(tower, x, 0.7, top - 1.2, top + 0.22, -0.3, 0.12, brick, 0.03);
  }
}

/** The light well in the middle, over the roof of the hall. */
function well(kit: Kit) {
  const [w, v0, v1, hall] = [8.1, -1.7, 17, 6.55];
  const walls: [P2, P2, number][] = [
    [[w, v1], [-w, v1], top], [[-w, v1], [-w, v0], top], [[-w, v0], [w, v0], terraceTop], [[w, v0], [w, v1], top],
  ];
  for (const [p, q, y1] of walls) {
    const l = reach(p, q);
    const count = Math.round(l / 2.3);
    const holes = [0, 1, 2].flatMap((k) =>
      y1 < top && k === 2 ? [] : Array.from({ length: count }, (_, i): Opening => ({ loop: arch((l * (i + 0.5)) / count, [7.3, 11.6, 16][k], 1.4, 2.4, "flat"), depth: 0.2, glass: lit(i + k * 9), frame: white, columns: 1, rows: 2 })),
    );
    kit.wall(between(p, q), rect(0, hall, l, y1), brick, holes);
  }
  kit.face([[-w, hall, v1], [w, hall, v1], [w, hall, v0], [-w, hall, v0]], membrane);
  if (!kit.far) box(kit, [-4.2, hall, 1.5], [3.4, 0.9, 2.2], zinc);
}

function roofs(kit: Kit) {
  const lid = (u0: number, v0: number, u1: number, v1: number, y: number, f: Finish) => kit.face([[u0, y, v1], [u1, y, v1], [u1, y, v0], [u0, y, v0]], f);
  const e = 25.55;
  lid(-17.25, 25.9, 17.25, 29.6, roof, felt);
  lid(-e, 17, e, 25.9, roof, felt);
  for (const s of [-1, 1]) {
    const span = (a: number, b: number) => [Math.min(s * a, s * b), Math.max(s * a, s * b)];
    for (const [a, b, v0, v1, y] of [[8.1, e, -1.7, 17, roof], [8.1, e, -6.7, -1.7, roof], [13.1, e, -11.3, -6.7, roof], [13.1, 17, -15, -11.3, roof], [17.25, 22.2, 25.9, 29.6, deck], [17, 22.2, -15, -11.3, deck]]) {
      const [l, r] = span(a, b);
      lid(l, v0, r, v1, y, felt);
    }
  }
  lid(-13.1, -15, 13.1, -6.7, terrace, membrane);
  lid(-8.1, -6.7, 8.1, -1.7, terrace, membrane);
  // Brown sheets hide the machines on the terrace.
  for (const [p, q] of [[[4.6, -11.6], [-4.9, -11.6]], [[-4.9, -11.6], [-4.9, -5.5]], [[4.6, -5.5], [4.6, -11.6]]] as [P2, P2][]) {
    const l = reach(p, q);
    kit.slab(between(p, q), rect(0, terrace + 0.3, l, 18.2), -0.08, 0, siding, { back: true, bevel: 0 });
    if (kit.fine) row(0, l, 0.6, (a) => kit.block(between(p, q), a, 0.04, terrace + 0.3, 18.2, 0, 0.04, rust, 0));
  }
  box(kit, [-0.2, terrace + 0.3, -8.4], [6.6, 2.2, 2.4], zinc, { bevel: 0.05 });
  if (!kit.far) row(-3.2, 2.8, 1.2, (u) => kit.lathe([u, terrace + 2.5, -8.4], [[0.48, 0], [0.48, 0.22], [0.4, 0.22], [0.4, 0.06], [0, 0.06]], kit.sides(16), ["metal", "#53575a"], { soft: false }));
  // Brick chimney stacks and fans on the main roof.
  for (const [u, v, w, d] of [[17.6, -9, 4.4, 0.9], [19.1, 10.8, 4, 0.9], [18.9, 18.8, 4.2, 0.9], [11.5, 19.7, 0.9, 4.4], [2.8, 19.7, 0.9, 4.4], [-7.6, 19.7, 0.9, 4.4], [-15.4, 12, 3.6, 0.9], [-15.7, 0.5, 3.4, 0.9], [-15.2, -8, 3, 0.9]]) {
    box(kit, [u, roof, v], [w, 1.15, d], brick, { top: cap });
  }
  for (const [u, v, w, d] of [[19.8, 0.8, 1.9, 2.2], [18.4, 4.4, 2.6, 2.6], [24, 18.8, 2.4, 2.2], [-11.4, -1, 1.2, 2.6], [-11.6, 9, 2.2, 1.6], [-17, 18.5, 2.2, 1.6], [-15.2, -12.6, 1.4, 1.4]]) {
    box(kit, [u, roof, v], [w, 1.3, d], ["metal", "#8f9292"], { bevel: 0.04 });
  }
  for (const [u, v] of [[20.6, 8.2], [21, 14.2], [6, 21.4], [-3, 22], [-12, 22.4], [-20, 4], [-20.6, 13], [21, -4]]) vent(kit, u, roof, v, zinc, 0.8, 0.2);
}

function build(kit: Kit) {
  front(kit);
  const e = 25.55;
  for (const s of [-1, 1]) {
    // One half is given; the other has its walls in reverse.
    const half = (p: P2, q: P2): [P2, P2] => (s > 0 ? [p, q] : [[-q[0], q[1]], [-p[0], p[1]]]);
    const wall = (p: P2, q: P2) => between(...half(p, q));
    const plain = (p: P2, q: P2, y0: number, y1: number) => kit.wall(wall(p, q), rect(0, y0, reach(p, q), y1), brick);
    flank(kit, wall([e, 25.9], [e, -11.3]), 37.2, s > 0 ? 40 : 240);
    blank(kit, wall([17.25, 29.6], [22.2, 29.6]), 4.95, s > 0 ? 1 : 0);
    blank(kit, wall([22.2, -15], [17, -15]), 5.2);
    landing(kit, wall([22.2, 29.6], [22.2, 25.9]), 3.7);
    landing(kit, wall([22.2, -11.3], [22.2, -15]), 3.7);
    for (const [p, q] of [[[22.2, 25.9], [e, 25.9]], [[e, -11.3], [22.2, -11.3]]] as [P2, P2][]) {
      plain(p, q, low, top);
      foot(kit, wall(p, q), 0, 3.35, 1.04);
      const right = p[1] > 0 === s > 0;
      ties(kit, wall(p, q), right ? 3.35 : 0, right ? -1 : 1, 1.6, 17.4);
    }
    plain([17.25, 29.6], [17.25, 25.9], deck, top);
    plain([17.25, 25.9], [22.2, 25.9], deck, top);
    plain([22.2, -11.3], [17, -11.3], deck, top);
    plain([17, -11.3], [17, -15], deck, top);
    plain([13.1, -15], [13.1, -6.7], terrace, top);
    plain([13.1, -6.7], [8.1, -6.7], terrace, top);
    plain([8.1, -6.7], [8.1, -1.7], terrace, top);
    const edge = (line: P2[], floor: number, y: number) => parapet(kit, s > 0 ? line : line.map(([u, v]): P2 => [-u, v]).reverse(), floor, y, brick, cap, { h: 0.12, out: 0.09 });
    edge([[17.25, 29.6], [17.25, 25.9], [e, 25.9], [e, -11.3], [17, -11.3], [17, -15], [13.1, -15], [13.1, -6.7], [8.1, -6.7], [8.1, -1.7]], roof, top);
    edge([[17.25, 29.6], [22.2, 29.6], [22.2, 25.9]], deck, lowTop);
    edge([[22.2, -11.3], [22.2, -15], [17, -15]], deck, lowTop);
    porch(kit, s);
  }
  parapet(kit, [[-17.25, 29.6], [17.25, 29.6]], roof, top, brick, cap, { h: 0.12, out: 0.09 });
  parapet(kit, [[13.1, -15.05], [-13.1, -15.05]], terrace, terraceTop, brick, cap, { h: 0.1 });
  parapet(kit, [[8.1, 17], [-8.1, 17]], roof, top, brick, cap, { h: 0.12 });
  rear(kit);
  well(kit);
  roofs(kit);
  canopy(kit);
  garden(kit);
  ground(kit);
}

export const culture: Site = {
  name: "Maison de la culture Claude-Léveillée",
  roofs: [126],
  origin: [635.869, 353.538],
  degrees: -57.796,
  radius: 62,
  build,
};
