import { facade, strip } from "../frontage.ts";
import type { Site } from "../index.ts";
import { arch, between, facing, reach, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "../kit.ts";
import { box, door, flatRoof, handrail, letters, plot, row, steps, vent } from "../parts.ts";

const brick: Finish = ["brick", "#604d39"];
const stone: Finish = ["limestone", "#a39c8d"];
const coping: Finish = ["metal", "#a9aaa6"];
const membrane: Finish = ["gravel", "#a9a69d"];
const seamed: Finish = ["metal", "#a7a9a6"];
const milky: Finish[] = ["#a3bab5", "#abc0bb", "#9bb4af"].map((c) => ["glass", c]);
const apron: Finish = ["glass", "#6f8a88"];
const pale: Finish = ["paint", "#b9bcc2"];
const clear: Finish[] = ["#3f4d4a", "#4a5854", "#364341"].map((c) => ["glass", c]);
const green: Finish[] = ["#71867f", "#627770", "#7b9088"].map((c) => ["glass", c]);
const mullion: Finish = ["metal", "#5b6361"];
const white: Finish = ["paint", "#c4c5c1"];
const dark: Finish = ["metal", "#2e3334"];
const plate: Finish = ["metal", "#85827d"];
const patterned: Finish = ["paint", "#aeada6"];
const facets: Finish[] = ["#bfbeb7", "#9c9b95", "#b5b4ad", "#8f8f8a"].map((c) => ["paint", c]);
const hood: Finish = ["metal", "#3c3d3b"];
const concrete: Finish = ["limestone", "#8f8c85"];
const slate: Finish = ["metal", "#3f4448"];
const red: Finish = ["paint", "#b3202a"];

const chance = (n: number) => Math.abs((Math.sin(n * 57.3 + 2.1) * 13758.5) % 1);
const one = <A,>(list: A[], n: number) => list[Math.floor(chance(n) * list.length)];
const from = -1.8;

/** Panes between lines at the places and heights given, in thin frames. */
function curtain(kit: Kit, wall: Frame, across: number[], up: number[], pane: (i: number, k: number) => Finish, { bar = 0.06, frame = mullion, d = 0 } = {}) {
  const [a0, a1, b0, b1] = [across[0], across[across.length - 1], up[0], up[up.length - 1]];
  if (kit.far) {
    for (let k = 0; k + 1 < up.length; k++) kit.panel(wall, rect(a0, up[k], a1, up[k + 1]), pane(0, k), d);
    return;
  }
  for (let i = 0; i + 1 < across.length; i++) for (let k = 0; k + 1 < up.length; k++) kit.panel(wall, rect(across[i], up[k], across[i + 1], up[k + 1]), pane(i, k), d);
  for (const a of across) strip(kit, wall, a - bar / 2, b0, a + bar / 2, b1, d + 0.05, frame, d);
  for (const b of up) strip(kit, wall, a0, b - bar / 2, a1, b + bar / 2, d + 0.045, frame, d);
}
const evenly = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
const level = (kit: Kit, plan: P2[], y: number, f: Finish) => kit.face(plan.map(([u, v]): P3 => [u, y, v]), f);
const ceiling = (kit: Kit, plan: P2[], y: number, f: Finish) => kit.face([...plan].reverse().map(([u, v]): P3 => [u, y, v]), f);

/** The brick wing of three storeys along the boulevard, with its four stone doorways. */
function wing(kit: Kit) {
  const [u0, u1, v0, v1, top] = [-42.8, 10.7, -0.55, 11.8, 11.7];
  const pane: Omit<Opening, "loop"> = { glass: ["glass", "#59666a"], frame: ["paint", "#b9bab4"], frameWidth: 0.06, rows: 2, depth: 0.16, sill: { finish: stone, h: 0.12, out: 0.05, wide: 0.04 } };
  const storeys: [number, number][] = [[0.95, 1.8], [4.35, 1.95], [7.95, 2]];
  const doors = [-38.4, -23.6, -8.9, 5.4];
  const middles = [-40.6, -37.6, -34.7, -31.8, -28.9, -26.1, -23.2, -20.4, -17.3, -14.7, -11.7, -8.85, -6, -3.2, -0.3, 2.5, 5.4, 8.4];
  const lights = (list: number[], s: number[], w = 1): Opening[] => s.flatMap((k) => list.map((a) => ({ loop: arch(a, storeys[k][0], w, storeys[k][1], "flat"), ...pane })));
  const front = facing(0, v1),
    rear = facing(0, v0, 180),
    left = facing(u0, 0, 270),
    right = facing(u1, 0, 90);
  const plain = middles.filter((a) => doors.every((d) => Math.abs(a - d) > 1.4));
  facade(kit, front, rect(u0, from, u1, top), brick, [...lights(middles, [2]), ...lights(plain, [0, 1])]);
  facade(kit, rear, rect(-u1, from, -u0, top), brick, [...lights(middles.filter((a) => a < -11).map((a) => -a), [0, 1, 2]), ...lights([-8, -5, -2, 1, 4, 7].map((a) => a), [2])]);
  facade(kit, left, rect(v0, from, v1, top), brick, lights([2.6, 8.6], [0, 1, 2]));
  facade(kit, right, rect(-v1, from, -v0, top), brick, lights([-9.6], [1, 2], 0.9));
  // Bands of stone tie the windows together.
  if (!kit.far)
    for (const [wall, a0, a1] of [[front, u0, u1], [rear, -u1, -u0], [left, v0, v1], [right, -v1, -v0]] as const)
      for (const [b, h] of [[0.68, 0.15], [4.08, 0.15], [6.5, 0.16], [7.68, 0.15], [10.1, 0.16]]) strip(kit, wall, a0 - 0.03, b, a1 + 0.03, b + h, 0.035, stone);
  strip(kit, front, u0, from, u1, 0.15, 0.08, stone);
  for (const a of doors) {
    // The stone frame of the door, and over it a fluted panel around the window of the stair.
    const w = 3.5;
    const own: Opening[] = [{ loop: rect(a - 0.75, 0.25, a + 0.75, 3), open: true, depth: 0.5 }];
    if (kit.far) kit.panel(front, rect(a - w / 2, from, a + w / 2, 3.7), stone, 0.14);
    else {
      kit.slab(front, rect(a - w / 2, from, a + w / 2, 3.65), 0, 0.3, stone, { bevel: 0.03, holes: own.map((o) => o.loop) });
      kit.panel(front, own[0].loop, ["dark", "#201c1a"], 0.03);
      door(kit, front, a, 0.25, 1.5, 2.75, 0.06, { leaves: 2, wood: ["boards", "#5b2c22"], panels: 3, lights: 0.4 });
      kit.slab(front, rect(a - w / 2 - 0.15, 3.65, a + w / 2 + 0.15, 3.85), 0, 0.75, dark, { bevel: 0 });
      ceiling(kit, plot(a - w / 2 - 0.15, v1, a + w / 2 + 0.15, v1 + 0.75), 3.65, stone);
      level(kit, plot(a - w / 2 - 0.15, v1, a + w / 2 + 0.15, v1 + 0.75), 3.85, dark);
    }
    strip(kit, front, a - 1, 3.85, a + 1, 7.68, 0.16, stone);
    kit.panel(front, rect(a - 0.42, 4.6, a + 0.42, 6.3), ["glass", "#59666a"], 0.18);
    if (kit.fine) {
      for (const x of [-0.8, -0.62, 0.62, 0.8]) kit.block(front, a + x, 0.1, 3.9, 7.4, 0.16, 0.24, stone, 0.02);
      kit.tube([front.at(a - 0.42, 5.4, 0.19), front.at(a + 0.42, 5.4, 0.19)], 0.03, white, 4);
    }
    steps(kit, facing(0, v1 + 0.3), a - 0.95, a + 0.95, 0.25, 6, 0.18, 0.3, concrete);
    if (!kit.far)
      for (const s of [-1, 1]) {
        box(kit, [a + s * 1.35, from, v1 + 1.2], [0.7, 0.6 - from, 1.8], stone);
        handrail(kit, [[a + s * 0.98, 0.3, v1 + 0.4], [a + s * 0.98, -0.75, v1 + 2.1]], 0.9, dark, { every: 1.7 });
      }
  }
  flatRoof(kit, plot(u0, v0, u1, v1), top, membrane, coping, { parapet: 0.4, out: 0.1, h: 0.16 });
  // The house of the fans.
  box(kit, [-1, top - 0.45, 3.6], [15, 2.5, 5.4], plate, { top: seamed });
  for (const u of [-34, -22, -13]) vent(kit, u, top - 0.4, 5, coping, 0.9, 0.3);
}

const [gl, gr, gb, gf] = [13.4, 31.2, -0.2, 11.6];
const floor = 0.15,
  soffit = 3.1,
  brim = 9.9;
/** The lantern: a box of milky glass that hangs over the square and its steps. */
function lantern(kit: Kit) {
  const front = facing(0, gf);
  const xs = evenly(gl, gr, 12);
  const line = (u: number) => 8.3 + (Math.max(0, u - gl - 3) / (gr - gl - 3)) * 1.2;
  curtain(kit, front, xs, [soffit, 4.5, 7.05, 8.3], (i, k) => (k ? one(milky, i * 3.7 + k) : apron));
  // The last row ends at the slope of the roof, under a clear strip.
  for (let i = 0; i < (kit.far ? 1 : 12); i++) {
    const [a, b] = kit.far ? [gl, gr] : [xs[i], xs[i + 1]];
    const [ya, yb] = [line(a), line(b)];
    if (yb > 8.31) kit.panel(front, [[a, 8.3], [b, 8.3], [b, yb], [a, ya]], milky[0]);
    kit.panel(front, [[a, ya], [b, yb], [b, brim], [a, brim]], pale);
    if (kit.far) continue;
    kit.slab(front, [[a, ya - 0.07], [b, yb - 0.07], [b, yb + 0.07], [a, ya + 0.07]], 0, 0.08, white, { bevel: 0 });
  }
  if (!kit.far) for (const a of xs) strip(kit, front, a - 0.03, 8.3, a + 0.03, brim, 0.05, mullion);
  const side = facing(gr, 0, 90);
  curtain(kit, side, [-gf, -9.6, -7.6, -5.6, -3.6, -1.9], [soffit, 4.5, 7.05, 9.45], (i, k) => (k ? one(milky, i * 5.1 + k) : apron));
  curtain(kit, side, [-1.9, -gb], [floor - 0.6, soffit, 5.6, 9.45], (i, k) => clear[k]);
  kit.panel(side, rect(-gf, 9.45, -gb, brim), pale);
  const left = facing(gl, 0, 270);
  curtain(kit, left, evenly(7.5, gf, 2), [soffit, 4.5, 7.05, brim], (i, k) => (k ? one(milky, i + k * 2.3) : apron));
  for (const [wall, a0, a1] of [[front, gl, gr], [side, -gf, -gb], [left, 7.5, gf]] as const) {
    strip(kit, wall, a0 - 0.08, soffit - 0.16, a1 + 0.08, soffit + 0.06, 0.1, white);
    strip(kit, wall, a0 - 0.08, brim - 0.05, a1 + 0.08, brim + 0.07, 0.1, white, -0.15);
  }
  ceiling(kit, plot(gl, 5.4, gr, gf), soffit - 0.02, white);
  ceiling(kit, plot(29.2, gb, gr, 5.4), soffit - 0.02, white);
  // The roof falls away from the corner behind the glass.
  kit.face([[gl, 8.25, gf - 0.1], [gr - 0.1, 9.4, gf - 0.1], [gr - 0.1, 8.75, gb]], seamed);
  kit.face([[gl, 8.25, gf - 0.1], [gr - 0.1, 8.75, gb], [gl, 8.25, gb]], seamed);
  const inner = facing(0, gf - 0.1, 180);
  kit.panel(inner, [[-gr, 9.4], [-gl, 8.25], [-gl, brim], [-gr, brim]], pale);
  kit.panel(facing(gr - 0.1, 0, 270), [[gb, 8.75], [gf - 0.1, 9.4], [gf - 0.1, brim], [gb, brim]], pale);
  kit.panel(facing(gr - 0.05, gb, 180), rect(-0.05, 8.7, 0.05, brim), white);
}

/** The glass hall below the lantern, its doors, the pierced drum with the figure of Sol, and the steps. */
function square(kit: Kit) {
  const hall = facing(0, 5.4);
  curtain(kit, hall, [gl - 2.7, 13.4, 15, 16.6, 18, 19.3], [floor - 0.6, 1.05, soffit], (i, k) => (k ? one(clear, i * 2.3) : apron), { frame: dark });
  curtain(kit, hall, [22.4, 23.6, 25, 26.4, 27.8, 29.2], [floor - 0.6, 1.05, soffit], (i, k) => (k ? one(clear, i * 4.3 + 1) : clear[0]), { frame: dark });
  curtain(kit, hall, [19.3, 20.1, 20.85, 21.6, 22.4], [floor - 0.6, 2.45, soffit], (i, k) => (k ? clear[2] : one(clear, i + 0.4)), { frame: white, bar: 0.12 });
  curtain(kit, facing(29.2, 0, 90), evenly(-5.4, -gb, 3), [floor - 0.6, soffit], (i) => one(green, i * 1.7), { frame: dark });
  letters(kit, hall, "BIBLIOTHÈQUE", 15.7, 2.32, 0.27, 0.06, white, { weight: 0.15 });
  letters(kit, hall, "MARC-FAVREAU", 15.7, 1.88, 0.27, 0.06, white, { weight: 0.15 });
  // The link of dark glass between the brick wing and the lantern.
  curtain(kit, facing(0, 7.5), [10.7, 12, 13.4], [soffit, 5.4, 7.6, 8.4], (i, k) => clear[(i + k) % 3], { frame: dark });
  level(kit, plot(10.7, gb, gl, 7.5), 8.25, seamed);
  ceiling(kit, plot(10.7, 5.4, gl, 7.5), soffit, white);

  // The drum: a white sheet whose holes draw a man in a hat with his arms crossed.
  const [cu, cv, r] = [24.4, 9.6, 1.02];
  const n = kit.sides(40);
  kit.lathe([cu, floor, cv], [[r, 0.05], [r, soffit - floor]], n, white);
  if (kit.fine) {
    const columns = 44,
      rows = 62,
      h = soffit - floor - 0.25;
    const ink = (x: number, y: number) => {
      // x runs from -1 to 1 across the figure, y from 0 at the foot to 1.
      const head = Math.hypot(x / 0.3, (y - 0.76) / 0.1) < 1,
        hat = y > 0.8 && y < 0.97 && Math.abs(x + (y - 0.8) * 0.7) < 0.34 - (y - 0.8) * 1.5;
      const coat = y < 0.68 && Math.abs(x) < 0.5 + (0.68 - y) * 0.55 && Math.abs(x) < 0.82;
      const arm = Math.abs(y - 0.45 - x * 0.16) < 0.045 || Math.abs(y - 0.36 + x * 0.2) < 0.045;
      if (hat) return 0.9;
      if (head) return Math.abs(y - 0.77) < 0.012 || (Math.abs(x) < 0.05 && y < 0.76) ? 0.8 : 0.35;
      if (coat) return arm && Math.abs(x) < 0.6 ? 0.25 : Math.abs(x) < 0.16 && y > 0.05 ? 0.5 : 0.95;
      return 0;
    };
    const grey: Finish = ["paint", "#62625f"];
    for (let i = 0; i < columns; i++)
      for (let k = 0; k < rows; k++) {
        const x = ((i + 0.5 + (k % 2) * 0.5) / columns) * 2 - 1,
          size = ink(x, (k + 0.5) / rows);
        if (size < 0.1) continue;
        const t = x * 58 - 12,
          half = 0.0245 * Math.sqrt(size);
        const spot = facing(cu + r * Math.sin((t * Math.PI) / 180), cv + r * Math.cos((t * Math.PI) / 180), t, floor + 0.12 + ((k + 0.5) / rows) * h);
        kit.panel(spot, [[-half, 0], [0, -half], [half, 0], [0, half]], grey, 0.006);
      }
  }

  // The square before the doors and the long steps down to the boulevard.
  const [s0, s1, edge] = [10.8, 33.4, 14.2];
  level(kit, plot(s0, 5.4, 29.2, edge), floor, concrete);
  level(kit, plot(29.2, gb - 1, s1, edge), floor, concrete);
  const street = kit.ground(22, edge + 3);
  const count = Math.max(5, Math.round((floor - street) / 0.16));
  steps(kit, facing(0, edge), s0, s1, floor, count, (floor - street) / count, 0.36, concrete);
  kit.panel(facing(s1, 0, 90), rect(-edge, -2.2, 1.2 - gb, floor), concrete);
  kit.panel(facing(0, gb - 1, 180), rect(-s1, -2.2, -gr, floor), concrete);
  kit.panel(facing(s0, 0, 270), rect(gf, -2.2, edge, floor), concrete);
  if (kit.far) return;
  handrail(kit, [[s1 - 0.15, floor, edge], [s1 - 0.15, floor, gb - 0.8]], 1.05, dark, { every: 1.5, bars: 0.13 });
  handrail(kit, [[s0 + 0.15, floor, gf + 0.2], [s0 + 0.15, floor, edge]], 1.05, dark, { every: 1.4, bars: 0.13 });
  for (const u of [18.9, 22.8]) handrail(kit, [[u, floor, edge - 0.3], [u, floor, edge], [u, street + 0.1, edge + count * 0.36]], 0.95, dark, { every: 1.5 });
  // The slope for wheels, in two runs along the side between concrete walls.
  const low = kit.ground(38, 10);
  for (const [u, y0, y1] of [[34.4, floor, (floor + low) / 2], [36.4, low + 0.05, (floor + low) / 2]]) {
    kit.face([[u - 0.9, y1, 0], [u - 0.9, y0, 13.6], [u + 0.9, y0, 13.6], [u + 0.9, y1, 0]], concrete);
    kit.slab(facing(u + 0.9, 0, 90), [[-13.6, -2.4], [0, -2.4], [0, y1 + 0.25], [-13.6, y0 + 0.25]], 0, 0.2, concrete, { bevel: 0, back: true });
    kit.face([[u + 0.9, y0 + 0.25, 13.6], [u + 1.1, y0 + 0.25, 13.6], [u + 1.1, y1 + 0.25, 0], [u + 0.9, y1 + 0.25, 0]], concrete);
    handrail(kit, [[u + 1, y0 + 0.25, 13.5], [u + 1, y1 + 0.25, 0.1]], 0.85, dark, { every: 1.7, bars: 0.4 });
  }
  const turn = (floor + low) / 2;
  level(kit, plot(33.5, -1.9, 37.5, 0), turn, concrete);
  kit.panel(facing(37.5, 0, 90), rect(0, -2.4, 1.9, turn), concrete);
  kit.panel(facing(0, -1.9, 180), rect(-37.5, -2.4, -33.5, turn), concrete);
  kit.panel(facing(0, 13.6), rect(33.5, -2.4, 35.4, floor), concrete);
  // The sign of the place, grey with a red edge.
  const post = facing(36.3, 17.4, 38, kit.ground(36.3, 17.4));
  kit.slab(post, rect(-0.42, 0, 0.62, 3), -0.13, 0.13, slate, { bevel: 0.01, back: true });
  kit.slab(post, rect(-0.62, 0, -0.42, 3), -0.13, 0.13, red, { bevel: 0.01, back: true });
  kit.face([post.at(-0.62, 3, 0.13), post.at(0.62, 3, 0.13), post.at(0.62, 3, -0.13), post.at(-0.62, 3, -0.13)], slate);
  for (const [text, a, y, h] of [["500", -0.13, 2.65, 0.17], ["BIBLIOTHÈQUE", 0.1, 2.3, 0.07], ["MARC-FAVREAU", 0.1, 2.15, 0.07]] as const) letters(kit, post, text, a, y, h, 0.13, white);
}

const roof = 8.9;
// The chest: a long box along the plaza that bends in the middle.
const chest: P2[] = [[33.2, gb], [33.1, -16.5], [37.9, -38.8], [27.3, -38.8], [26, -33.8]];
function coffer(kit: Kit) {
  const base = floor - 0.05;
  const rows = [base - 0.7, 3, 4.75, 7.45, roof];
  let seed = 0;
  /** A strip of white triangles that meet in stars, as they are printed on the panels. */
  const printed = (wall: Frame, a0: number, a1: number, b0: number, b1: number) => {
    if (!kit.fine) return;
    const m = (a0 + a1) / 2,
      n = Math.max(1, Math.round((b1 - b0) / 0.86)),
      h = (b1 - b0) / n;
    for (let i = 0; i < n; i++) {
      const [low, high] = [b0 + i * h + 0.02, b0 + (i + 1) * h - 0.02];
      const c: P2 = [m + (chance(++seed) - 0.5) * 0.12, (low + high) / 2 + (chance(seed + 0.3) - 0.5) * 0.14];
      const [l, r] = [a0 + 0.04, a1 - 0.04];
      const corners: P2[] = [[l, low], [m, low], [r, low], [r, (low + high) / 2], [r, high], [m, high], [l, high], [l, (low + high) / 2]];
      corners.forEach((p, k) => {
        if ((k + i) % 2) return;
        kit.panel(wall, [c, p, corners[(k + 1) % 8]], facets[(k / 2 + i) % 4 | 0], 0.006);
      });
    }
  };
  const bays = (p: P2, q: P2, open: number, hoods: (i: number, n: number) => number | undefined) => {
    const wall = between(p, q),
      l = reach(p, q),
      n = Math.round(l / 1.5),
      w = l / n;
    kit.panel(wall, rect(0, from, l, rows[0]), concrete);
    if (kit.far) {
      kit.panel(wall, rect(0, rows[0], l, roof), patterned);
      for (let i = 0; i < n; i++) kit.panel(wall, rect((i + 0.5) * w, base, (i + 0.98) * w, roof - 0.1), one(green, i), 0.03);
      return;
    }
    for (let i = 0; i < n; i++) {
      const [a, m, b] = [i * w, (i + 0.52) * w, (i + 1) * w];
      const shown = i >= n - open;
      rows.slice(1).forEach((top, k) => {
        const low = rows[k];
        if (!k && shown) {
          kit.panel(wall, rect(a, low, b, top), one(clear, i));
          for (const x of [a, m]) strip(kit, wall, x - 0.03, low, x + 0.03, top, 0.05, mullion);
          return;
        }
        kit.panel(wall, rect(a, low, m, top), patterned);
        printed(wall, a, m, low, top);
        kit.panel(wall, rect(m, low, b, top), k === 1 ? apron : one(k ? green : clear, i * 3 + k));
        if (kit.fine && !k) printed(wall, m + 0.05, b - 0.05, low + 0.9, low + 0.95);
      });
      for (const x of [a, m]) if (kit.fine) kit.panel(wall, rect(x - 0.02, rows[0], x + 0.02, roof), mullion, 0.012);
      // A folded hood shades the glass.
      const y = shown ? undefined : hoods(i, n);
      if (y !== undefined) {
        const tip = wall.at((m + b) / 2 + 0.25, y - 0.1, 0.85),
          [s, t, u] = [wall.at(m, y, 0.01), wall.at(b, y, 0.01), wall.at(b, y - 0.75, 0.01)];
        kit.face([s, tip, t], hood);
        kit.face([t, tip, u], hood);
        kit.face([s, u, tip], hood);
      }
    }
    for (const y of rows.slice(1, -1)) strip(kit, wall, 0, y - 0.03, l, y + 0.03, 0.02, mullion);
  };
  const steel = (wall: Frame, l: number, n: number, low: number) => {
    kit.panel(wall, rect(0, low, l, roof), plate);
    if (kit.far) return;
    for (let i = 1; i < n; i++) kit.panel(wall, rect((l * i) / n - 0.015, low, (l * i) / n + 0.015, roof), dark, 0.012);
    for (const y of [4.75, 7.45]) kit.panel(wall, rect(0, y - 0.015, l, y + 0.015), dark, 0.016);
  };
  bays([33.1, -16.5], [37.9, -38.8], 4, (i) => (i < 8 ? 7.35 : undefined));
  bays([33.2, gb], [33.1, -16.5], 0, () => 2.95);
  // The end towards the park: steel above, glass below.
  const end = between([37.9, -38.8], [27.3, -38.8]);
  steel(end, 9.3, 8, 3);
  curtain(kit, end, [9.3, 9.95, 10.6], [3, 4.75, 7.45, roof], (i, k) => (k ? clear[i] : apron));
  curtain(kit, end, evenly(0, 10.6, 10), [base, 3], (i) => one(clear, i * 1.9));
  kit.panel(end, rect(0, from, 10.6, base), concrete);
  const inner = between([27.3, -38.8], [26, -33.8]);
  curtain(kit, inner, evenly(0, reach(chest[3], chest[4]), 3), [base, 3, 4.75, 7.45, roof], (i, k) => (k === 1 ? apron : one(clear, i + k * 1.3)));
  // The narrow end of the chest beside the lantern.
  const near = facing(0, gb);
  kit.panel(near, rect(gr, from, 33.2, roof), plate);
  if (!kit.far) for (const y of [3, 4.75, 7.45]) kit.panel(near, rect(gr, y - 0.015, 33.2, y + 0.015), dark, 0.012);
}

/** The crystal: a glass hall for readers, crossed by a lattice of tall triangles. */
function crystal(kit: Kit) {
  const base = floor - 0.05;
  const ys = [base, 2.35, 4.45, 6.65, roof];
  const lattice = (p: P2, q: P2, n: number) => {
    const wall = between(p, q),
      l = reach(p, q),
      w = l / n;
    kit.panel(wall, rect(0, from, l, base), concrete);
    if (kit.far) {
      ys.slice(1).forEach((top, k) => kit.panel(wall, rect(0, ys[k], l, top), k === 1 ? green[0] : clear[1]));
      for (let i = 0; i < n; i++) for (const k of [0, 2]) kit.panel(wall, [[i * w, ys[k]], [(i + 0.16) * w, ys[k]], [(i + 0.56) * w, ys[k + 2]], [(i + 0.44) * w, ys[k + 2]]], white, 0.03);
      return;
    }
    const bar = (a: P2, b: P2, t: number, d0: number, d1: number, f: Finish) => {
      const r = reach(a, b),
        x = ((b[1] - a[1]) / r) * (t / 2),
        y = ((b[0] - a[0]) / r) * (t / 2);
      const loop: P2[] = [[a[0] - x, a[1] + y], [a[0] + x, a[1] - y], [b[0] + x, b[1] - y], [b[0] - x, b[1] + y]];
      if (kit.fine) kit.slab(wall, loop, d0, d1, f, { bevel: 0 });
      else kit.panel(wall, loop, f, d1);
    };
    ys.slice(1).forEach((top, k) => {
      const low = ys[k];
      for (let i = 0; i < n; i++) {
        const [a, m, b] = [i * w, (i + 0.5) * w, (i + 1) * w];
        kit.panel(wall, [[a, low], [b, low], [m, top]], k === 1 ? one(green, i + k) : one(clear, i * 2.1 + k));
        kit.panel(wall, [[a, low], [m, top], [a, top]], one(green, i * 1.3 + k * 3));
        kit.panel(wall, [[b, low], [b, top], [m, top]], one(green, i * 1.3 + k * 3 + 1));
        // White struts behind the glass show beside the dark joints before it.
        for (const x of [a, b]) {
          bar([x, low], [m, top], 0.24, 0, 0.01, white);
          bar([x, low], [m, top], 0.07, 0.01, 0.06, mullion);
        }
      }
      strip(kit, wall, 0, top - 0.045, l, top + 0.045, 0.07, mullion);
    });
    for (const x of [0, l]) strip(kit, wall, Math.max(0, x - 0.05), base, Math.min(l, x + 0.05), roof, 0.08, mullion);
  };
  const c: P2[] = [[22.8, -36.9], [11.4, -38.4], [10.1, -29.6], [13, -29.2], [13.1, -9.7]];
  lattice([26, -33.8], [22.9, -33.8], 2);
  lattice([22.9, -33.8], c[0], 2);
  lattice(c[0], c[1], 6);
  lattice(c[1], c[2], 5);
  lattice(c[2], c[3], 2);
  lattice(c[3], c[4], 11);
}

/** The low wing behind the brick one, with its doors to the park. */
function annex(kit: Kit) {
  const base = floor - 0.05;
  const rows = [3, 4.4, 7.3, 8.3];
  const banded = (p: P2, q: P2) => {
    const wall = between(p, q),
      l = reach(p, q),
      n = Math.max(1, Math.round(l / 1.9)),
      w = l / n;
    kit.panel(wall, rect(0, from, l, base), concrete);
    if (l < 1) return kit.panel(wall, rect(0, base, l, 8.4), plate);
    kit.panel(wall, rect(0, 3, l, 8.4), ["paint", "#a4a5a1"]);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) kit.panel(wall, rect((i + 0.56) * w, rows[k], (i + 0.98) * w, rows[k + 1]), k ? one(clear, i + k) : apron, 0.03);
      if (kit.far) continue;
      const [a, b] = [(i + 0.56) * w, (i + 0.98) * w];
      if (l > 5) {
        const tip = wall.at(b + 0.1, 6.95, 0.6);
        kit.face([wall.at(a, 7.3, 0.04), tip, wall.at(b, 7.3, 0.04)], hood);
        kit.face([wall.at(a, 7.3, 0.04), wall.at(b, 6.6, 0.04), tip], hood);
      }
      if (kit.fine) kit.panel(wall, rect(i * w + 0.05, 4.4 - 0.015, a, 4.4 + 0.015), dark, 0.012);
    }
    curtain(kit, wall, evenly(0, l, n), [base, 3], (i) => (i % 5 === 1 ? clear[2] : one(green, i * 2.9)), { frame: white, bar: 0.09 });
  };
  const line: P2[] = [[13.1, -9.7], [-8.2, -9.7], [-8.2, -5.6], [-10.3, -5.6], [-10.3, -0.55]];
  line.slice(1).forEach((q, i) => banded(line[i], q));
  const plan: P2[] = [[-10.3, -0.55], [13.1, -0.55], [13.1, -9.7], [-8.2, -9.7], [-8.2, -5.6], [-10.3, -5.6]];
  level(kit, plan, 8.35, membrane);
  kit.course(line, 8.4, [[0, -0.05], [0.06, 0], [0.06, 0.12], [-0.3, 0.12], [-0.3, -0.06]], coping);
  if (kit.far) return;
  // The coolers stand in two rows of fans.
  box(kit, [1.2, 8.3, -5], [9, 1.5, 3.8], plate);
  if (kit.fine)
    for (const v of [-6, -4]) row(-3.1, 5.5, 1.45, (u) => kit.lathe([u, 9.8, v], [[0.62, 0.005], [0.62, 0.25], [0.52, 0.25], [0.52, 0.06], [0, 0.08]], 14, dark));
}

function libraryRoof(kit: Kit) {
  const plan: P2[] = [[gl, gb], [33.2, gb], [33.1, -16.5], [37.9, -38.8], [27.3, -38.8], [26, -33.8], [22.9, -33.8], [22.8, -36.9], [11.4, -38.4], [10.1, -29.6], [13, -29.2], [13.1, gb]];
  level(kit, plan, roof - 0.12, seamed);
  const edge = plan.slice(1);
  kit.course(edge, roof, [[0, -0.02], [0.1, 0], [0.1, 0.12], [-0.25, 0.12], [-0.25, -0.12]], white);
  if (!kit.fine) return;
  // Seams run along the chest and across the crystal.
  for (const x of evenly(0.6, 6.2, 9)) kit.tube([[26.6 + x, roof - 0.1, gb], [26.6 + x, roof - 0.1, -16.5], [26.6 + x + 4.6 * (x / 6.4) + 0.2, roof - 0.1, -38.4]], 0.03, seamed, 4);
  for (const v of evenly(-28.5, -10.5, 24)) kit.tube([[13.4, roof - 0.1, v], [26.6, roof - 0.1, v]], 0.03, seamed, 4);
  vent(kit, 17, roof - 0.12, -34, coping, 0.7, 0.2);
  box(kit, [19, roof - 0.15, -12], [3, 0.9, 3], plate);
}

export const favreau: Site = {
  name: "Bibliothèque Marc-Favreau et édifice Fleurimont",
  roofs: [276],
  origin: [58, 770],
  degrees: 123.1,
  radius: 56,
  build(kit) {
    wing(kit);
    lantern(kit);
    square(kit);
    coffer(kit);
    crystal(kit);
    annex(kit);
    libraryRoof(kit);
  },
};
