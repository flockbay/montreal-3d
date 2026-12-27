import { facade, strip } from "../frontage.ts";
import type { Site } from "../index.ts";
import { around, facing, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "../kit.ts";
import { box, door, flatRoof, handrail, plot, row, steps, tiers } from "../parts.ts";

const concrete: Finish = ["limestone", "#857d6f"];
const ribs: Finish = ["limestone", "#a69d8b"];
const smooth: Finish = ["limestone", "#8b8676"];
const steel: Finish = ["paint", "#35353a"];
const seam: Finish = ["paint", "#17171a"];
const glass: Finish = ["glass", "#46545c"];
const mullion: Finish = ["paint", "#8b8b86"];
const dark: Finish = ["dark", "#25282a"];
const flat: Finish = ["gravel", "#8b8f8d"];
const plant: Finish = ["paint", "#b4b5b1"];
const zinc: Finish = ["metal", "#8d9092"];

const foot = -2;
/** The middle of the square and half the width of its concrete walls. */
const [cu, cv, half] = [-1.8, -2.4, 42.4];
/** The floor of the way in, the concrete walls, the strip of windows and the band of steel above. */
const [floor, low, high, soffit, top] = [3.9, 2.9, 10, 11.3, 13.8];

/** Dark steel with standing seams. */
function cladding(kit: Kit, wall: Frame, [a0, y0, a1, y1]: number[], depth: number, d = 0) {
  kit.slab(wall, rect(a0, y0, a1, y1), d, d + depth, steel, { bevel: 0, back: true });
  const under = (y: number, up: boolean) => {
    const p = [wall.at(a0, y, d), wall.at(a1, y, d), wall.at(a1, y, d + depth), wall.at(a0, y, d + depth)];
    kit.face(up ? p.reverse() : p, steel);
  };
  under(y0, false);
  under(y1, true);
  if (!kit.far) row(a0 + 0.02, a1 - 0.02, 0.85, (a) => strip(kit, wall, a - 0.04, y0, a + 0.04, y1, d + depth + 0.07, seam, d + depth));
}

/** Glass in a grid of thin bars. */
function panes(kit: Kit, wall: Frame, [a0, y0, a1, y1]: number[], columns: number, rows: number, d: number) {
  kit.panel(wall, rect(a0, y0, a1, y1), glass, d);
  if (kit.far) return;
  for (let i = 0; i <= columns; i++) {
    const a = a0 + ((a1 - a0) * i) / columns;
    strip(kit, wall, a - 0.07, y0, a + 0.07, y1, d + 0.09, mullion, d);
  }
  for (let j = 0; j <= rows; j++) {
    const y = y0 + ((y1 - y0) * j) / rows;
    strip(kit, wall, a0, y - 0.05, a1, y + 0.05, d + 0.08, mullion, d);
  }
}

/** `at` is the thin blade beside the door; the stair tower stands on the side of `turn`. */
interface Way {
  at: number;
  turn: 1 | -1;
}
const span = (a: number, b: number) => [Math.min(a, b), Math.max(a, b)];

/** One side of the school: ribbed concrete on a low glazed base, narrow lights in groups. */
function side(kit: Kit, wall: Frame, { at, turn }: Way, slits: number[], gap?: number[]) {
  const [d0, d1] = span(at - turn * 0.2, at - turn * 5.2);
  const lights: Opening[] = slits.map((a) => ({ loop: rect(a - 0.19, 4.2, a + 0.19, 7.8), glass: dark, depth: 0.3 }));
  const way: Opening = { loop: rect(d0, floor, d1, 6.7), open: true, glass: concrete, depth: 2.4 };
  const holes = [...lights, way, ...(gap ? [{ loop: rect(gap[0], 4.8, gap[1], 6.4), glass, frame: mullion, frameWidth: 0.08, columns: 8, rows: 1, bar: 0.08, depth: 0.3 }] : [])];
  facade(kit, wall, rect(-half, low, half, high), concrete, holes);
  kit.panel(wall, rect(d0, floor, d1, 6.7), concrete, -2.38);
  // Ribs are cast in an uneven rhythm between the lights.
  if (!kit.far) {
    const rhythm = [0.62, 0.95, 0.62, 0.62, 1.25];
    for (let a = -half + 0.25, i = 0; a < half - 0.1; a += rhythm[i++ % 5]) {
      if (slits.some((s) => Math.abs(s - a) < 0.33) || (a > d0 - 0.2 && a < d1 + 0.2) || (gap && a > gap[0] - 0.2 && a < gap[1] + 0.2)) continue;
      strip(kit, wall, a - 0.15, low, a + 0.15, high, 0.2, ribs);
    }
  }
  // The base stands back in the shade.
  kit.panel(wall, rect(-half + 0.6, foot, half - 0.6, low), smooth, -0.6);
  kit.face([wall.at(-half, low, -0.6), wall.at(half, low, -0.6), wall.at(half, low, 0), wall.at(-half, low, 0)].reverse(), concrete);
  for (let a = -half + 1.5, i = 0; a + 4 < half; a += 4.4, i++)
    if (i % 4 === 3) kit.panel(wall, rect(a, 1.5, a + 4, 2.7), ["dark", "#4a4440"], -0.57);
    else panes(kit, wall, [a, 1.5, a + 4, 2.7], 3, 1, -0.57);
  // Windows run round the whole top floor.
  panes(kit, wall, [-half + 0.2, high, half - 0.2, soffit], Math.round((2 * half) / 1.15), 1, -0.22);
  kit.face([wall.at(-half, high, 0), wall.at(half, high, 0), wall.at(half, high, -0.25), wall.at(-half, high, -0.25)], concrete);
  kit.face([wall.at(-half - 0.9, soffit, 0.9), wall.at(half + 0.9, soffit, 0.9), wall.at(half - 0.3, soffit, -0.3), wall.at(-half + 0.3, soffit, -0.3)].reverse(), seam);
  kit.panel(wall, rect(-half - 0.9, soffit, half + 0.9, top), steel, 0.9);
  if (!kit.far) {
    row(-half - 0.88, half + 0.88, 0.86, (a) => strip(kit, wall, a - 0.04, soffit, a + 0.04, top, 0.97, seam, 0.9));
    strip(kit, wall, -half - 0.95, top - 0.12, half + 0.95, top + 0.03, 1, seam, 0.9);
  }
  // The stair tower, a tall strip of glass, and the blade of concrete.
  const [b0, b1] = span(at + turn * 2.6, at + turn * 6.2);
  const post = (l: number, r: number, h: number) => {
    const [x, , z] = wall.at((l + r) / 2, 0, 2);
    box(kit, [x, foot, z], [r - l, h - foot, 4], smooth, { turn: angle(wall), top: seam });
    if (!kit.far) for (const y of [5.6, 10]) strip(kit, wall, l, y - 0.02, r, y + 0.02, 4.012, ["paint", "#5f5a50"], 3.99);
  };
  post(b0, b1, 14.1);
  post(at - 0.2, at + 0.2, 14.1);
  const [g0, g1] = span(at + turn * 0.2, at + turn * 2.6);
  panes(kit, wall, [g0, 1.8, g1, 10], 3, 5, 3.1);
  kit.panel(wall, rect(g0, foot, g1, 1.8), smooth, 3.1);
  kit.face([wall.at(g0, 10.3, 3.1), wall.at(g1, 10.3, 3.1), wall.at(g1, 10.5, 0), wall.at(g0, 10.5, 0)], smooth);
  const hood: P2[] = [[g0 - 0.35, 9.9], [g1 + 0.35, 9.9], [g1 + 0.35, 10.35], [g0 - 0.35, 10.35]];
  kit.slab(wall, hood, 4.02, 5, smooth, { bevel: 0.03, back: true });
  kit.face([wall.at(g0 - 0.35, 10.35, 5), wall.at(g1 + 0.35, 10.35, 5), wall.at(g1 + 0.35, 10.35, 4), wall.at(g0 - 0.35, 10.35, 4)], smooth);
  kit.face([wall.at(g1 + 0.35, 9.9, 5), wall.at(g0 - 0.35, 9.9, 5), wall.at(g0 - 0.35, 9.9, 4), wall.at(g1 + 0.35, 9.9, 4)], smooth);
  kit.slab(wall, rect(g0, 9.9, g1, 10.35), 3, 4.05, smooth, { bevel: 0, back: true });
  // A steel box hangs over the doors.
  const [h0, h1] = span(at - turn * 0.2, at - turn * 5.9);
  cladding(kit, wall, [h0, 6.6, h1, 9.4], 1.6);
  if (!kit.far) row(d0 + 1.4, d1 - 1.4, 2.2, (a) => door(kit, wall.move(0, 0, -2.36), a, floor, 1.9, 2.3, 0.03, { leaves: 2, wood: mullion, frame: mullion, panels: 1, lights: 0.8 }));
}

const angle = (wall: Frame) => {
  const [p, q] = [wall.at(0, 0), wall.at(1, 0)];
  return (Math.atan2(q[2] - p[2], q[0] - p[0]) * 180) / Math.PI;
};

/** Steps between two cheeks of concrete that slope with them; `lead` is the level way before the first step. */
function approach(kit: Kit, wall: Frame, a0: number, a1: number, lead: number, end: number) {
  const ground = end + 0.05,
    count = Math.round((floor - ground) / 0.17),
    run = count * 0.3;
  kit.face([wall.at(a0, floor, lead), wall.at(a1, floor, lead), wall.at(a1, floor, -0.02), wall.at(a0, floor, -0.02)], smooth);
  steps(kit, wall.move(0, 0, lead), a0, a1, floor, count, (floor - ground) / count, 0.3, smooth, 0);
  const cheek: P2[] = [[0, floor - 0.5], [lead, floor - 0.5], [lead + run + 0.3, ground - 0.6], [lead + run + 0.3, ground + 0.5], [lead, floor + 0.95], [0, floor + 0.95]];
  for (const [a, s] of [[a0, -1], [a1, 1]]) {
    const across = (d: number, y: number, o: number): P3 => wall.at(a + s * o, y, d);
    for (const [o, flip] of [[0.3, s > 0], [0, s < 0]] as const) {
      const p = cheek.map(([d, y]) => across(d, y, o));
      kit.face(flip ? p.reverse() : p, concrete);
    }
    cheek.forEach((p, i) => {
      const q = cheek[(i + 1) % cheek.length];
      const f = [across(...p, 0), across(...q, 0), across(...q, 0.3), across(...p, 0.3)];
      kit.face(s > 0 ? f : f.reverse(), concrete);
    });
  }
  // The underside of the way.
  kit.face([wall.at(a1, floor - 0.5, lead), wall.at(a0, floor - 0.5, lead), wall.at(a0, floor - 0.5, 0), wall.at(a1, floor - 0.5, 0)], smooth);
  kit.panel(wall, rect(a0, end - 1.5, a1, floor - 0.5), smooth, lead + 0.02);
  if (!kit.far) handrail(kit, [wall.at((a0 + a1) / 2, floor, lead), wall.at((a0 + a1) / 2, ground, lead + run)], 0.95, steel, { every: 1.6, r: 0.03 });
}

function roof(kit: Kit) {
  const edge = half + 0.9;
  const square = plot(cu - edge, cv - edge, cu + edge, cv + edge);
  flatRoof(kit, square, top, flat, steel, { parapet: 0.7, thick: 0.3, out: 0 });
  // Seams divide the roofing in large fields.
  tiers(kit, [{ y: 13, plan: plot(-26, -14.6, 0, 18.6) }, { y: 17.7, plan: plot(-24.6, -13.2, -1.4, 17.2) }], steel);
  if (kit.far) {
    box(kit, [4, 13.1, -4.5], [6, 5.3, 8], plant);
    return;
  }
  box(kit, [4, 14.2, -4.5], [6, 4.2, 8], plant, { bevel: 0.05 });
  for (const v of [-8, -1]) box(kit, [4, 13.1, v], [6, 1.1, 0.3], zinc);
  row(-7.4, -1.6, 0.72, (v) => box(kit, [7.02, 15, v], [0.05, 2.4, 0.4], zinc), true);
  box(kit, [-11, 17.7, -8], [2.6, 1.6, 2.6], plant, { bevel: 0.05 });
  for (const [u, v, h] of [[-9, -6, 4.4], [31, -38, 4.6], [27, -40, 3.2]]) kit.lathe([u, 13.1 + (u < 0 ? 4.6 : 0), v], [[0.45, 0], [0.45, h - 0.8], [0.7, h - 0.7], [0.5, h], [0.3, h]], kit.sides(14), zinc);
  box(kit, [27, 13.1, -36], [6, 2.4, 3.6], plant, { bevel: 0.05 });
  for (const [u, v] of [[-34, 26], [18, 28], [32, 14], [-32, -28], [14, -30], [-6, -36]]) box(kit, [u, 13.1, v], [1.5, 0.9, 1.5], plant, { bevel: 0.04 });
}

/** The low walls that hold back the ground around the sunken yard, open where the stairs come down. */
function yard(kit: Kit) {
  const wall = (u0: number, v0: number, u1: number, v1: number) => {
    const along = Math.abs(u1 - u0) > Math.abs(v1 - v0);
    box(kit, [(u0 + u1) / 2, foot, (v0 + v1) / 2], along ? [Math.abs(u1 - u0), 2.6 - foot, 0.35] : [0.35, 2.6 - foot, Math.abs(v1 - v0)], concrete, { bevel: 0.02 });
  };
  wall(52.6, 42.5, 52.6, 0.9);
  wall(52.6, -5.4, 52.6, -52.6);
  wall(52.6, -52.6, -9.8, -52.6);
  wall(-15.9, -52.6, -46, -52.6);
  wall(41, 42.5, 52.6, 42.5);
}

export const marquette: Site = {
  name: "École Père-Marquette",
  roofs: [16],
  origin: [340, -160],
  degrees: 123.3,
  radius: 76,
  build(kit) {
    const [front, right, rear, left] = around(cu, cv, half * 2, half * 2).map((s) => s.wall);
    side(kit, front, { at: -8.2, turn: 1 }, [-40.6, -35.5, -28, -27, -19, -18.3, 17.3, 18.2, 19.1, 21.9, 23.3, 24.5, 25.7, 26.8, 29.3, 30.7, 32.2, 34.3, 36.8, 38.6], [0.6, 10.4]);
    side(kit, right, { at: -2.8, turn: -1 }, [-40, -37, -34.5, -31, -28, -27, -24, -16, 8, 9.2, 11.8, 12.7, 13.6, 14.8, 17.6, 21, 22.6, 25, 26.2, 29, 32, 33.2, 36, 38.5]);
    side(kit, rear, { at: 8.1, turn: -1 }, [-39, -37.8, -33, -29.5, -28.4, -27.3, -21, -17, -15.8, -10, 20, 21.2, 25, 28.5, 29.7, 34, 38]);
    side(kit, left, { at: 1.4, turn: 1 }, [-39, -37.8, -32, -27, -25.8, -20, -14, 13, 14.2, 18, 21, 22.2, 27, 31, 32.2, 38]);
    // Air handling for the gymnasium stands on legs over the yard.
    box(kit, [43.4, 6.6, 9.5], [3, 2.4, 5], plant, { bevel: 0.05, under: true });
    for (const [u, v] of [[42.4, 7.4], [44.6, 7.4], [42.4, 11.6], [44.6, 11.6]]) box(kit, [u, foot, v], [0.18, 8.7, 0.18], zinc);
    // Two steel balconies on the street side, the lower one farther out.
    cladding(kit, front, [-2, 6.5, 12.9, 8.9], 1.9);
    cladding(kit, front, [-2, 2.8, 13.7, 4.8], 3);
    box(kit, [8, foot, 41.4], [5, 2.8 - foot, 2.2], smooth);
    approach(kit, front, -13.4, -8.5, 2.4, kit.ground(-12, 48));
    approach(kit, right, -2.5, 2.3, 9.5, kit.ground(56, -2));
    approach(kit, rear, 8.4, 13.2, 5, kit.ground(-12, -56));
    // On the garden side the steps come down along the wall.
    const [u, v0, v1] = [-44.2, -8.4, -1.4];
    box(kit, [u - 1.55, foot, (v0 + v1) / 2], [3.1, floor - foot, v1 - v0], smooth);
    const street = kit.ground(-46, -14) + 0.05,
      count = Math.round((floor - street) / 0.17);
    steps(kit, facing(0, v0, 180), -u, -u + 3.1, floor, count, (floor - street) / count, 0.3, smooth, 0);
    handrail(kit, [[u - 3, floor, v1], [u - 3, floor, v0], [u - 3, street, v0 - count * 0.3]], 1, steel, { every: 1.5, r: 0.03, bars: 0.15 });
    roof(kit);
    yard(kit);
    // A concrete wall and two steles mark the corner.
    box(kit, [-41, foot, 44.4], [7.6, 4.2 - foot, 0.4], smooth, { bevel: 0.03 });
    [-48.6, -46].forEach((x, i) => {
      box(kit, [x, foot, 45.4 - i * 0.7], [2.1, 6.4 - foot, 0.35], ["limestone", "#6d6b67"], { bevel: 0.03 });
      if (!kit.far) kit.band(facing(x, 45.4 - i * 0.7 + 0.18), rect(-0.55, 4.4, 0.55, 5.5), 0, 0.08, 0, 0.03, mullion);
    });
  },
};
