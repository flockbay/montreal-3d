import type { Site } from "../index.ts";
import { arch, between, circle, facing, inset, reach, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "../kit.ts";
import { box, cross, door, figure, flatRoof, foils, hedge, pickets, row, shell, steps, vent } from "../parts.ts";

const brick: Finish = ["brick", "#7d3f2e"];
const raised: Finish = ["brick", "#8a4a37"];
const buff: Finish = ["yellowbrick", "#a08a5a"];
const stone: Finish = ["limestone", "#8c887a"];
const marble: Finish = ["limestone", "#c9c5b9"];
const petal: Finish = ["limestone", "#a4957a"];
const sill: Finish = ["limestone", "#a9a598"];
const cream: Finish = ["paint", "#b7b1a0"];
const pane: Finish = ["leaded", "#4a5254"];
const copper: Finish = ["copper", "#6f9482"];
const lead: Finish = ["patina", "#7d8a80"];
const steel: Finish = ["metal", "#93a0a8"];
const dark: Finish = ["metal", "#3d4447"];
const bronze: Finish = ["patina", "#3f5a50"];
const oak: Finish = ["boards", "#33261f"];
const iron: Finish = ["metal", "#1a1b1c"];
const globe: Finish = ["paint", "#d6d5cd"];
const tan: Finish = ["yellowbrick", "#77684f"];
const felt: Finish = ["gravel", "#5f6660"];
const green: Finish = ["leaves", "#3b4a2c"];

// The church is a Greek cross with its middle at the origin. Its arms are wide and tall, and at
// the foot of three of them a lower porch as wide as the arm holds a gallery.
const low = 8.3;
const high = 7.9;
const porch = 18.5;
const gable = 15.5;
const eave = 20.3;
const ridge = 24.7;
const over = 8.25;
const fall = (ridge - eave) / over;
/** Where the straight part of the rear arm ends and its half round begins. */
const round = -17;

/** Bands of brick that stand out of a wall and leave room for what is in it. */
function bands(kit: Kit, wall: Frame, a0: number, a1: number, b0: number, b1: number, holes: P2[][] = [], reachAt: (b: number) => P2 = () => [a0, a1]) {
  if (kit.far) return;
  const pitch = 0.92,
    h = 0.44;
  for (let y = b0 + 0.3; y + h < b1; y += pitch) {
    const [l, r] = reachAt(y + h);
    let parts: P2[] = [[Math.max(a0, l), Math.min(a1, r)]];
    for (const hole of holes) {
      const xs = hole.map((p) => p[0]),
        ys = hole.map((p) => p[1]);
      const [x0, x1] = [Math.min(...xs) - 0.12, Math.max(...xs) + 0.12];
      if (Math.min(...ys) - 0.2 > y + h || Math.max(...ys) + 0.12 < y) continue;
      parts = parts.flatMap(([p, q]): P2[] => (x1 < p || x0 > q ? [[p, q]] : [[p, x0], [x1, q]])).filter(([p, q]) => q - p > 0.12);
    }
    for (const [p, q] of parts)
      if (kit.fine) kit.slab(wall, rect(p, y, q, y + h), 0, 0.045, raised, { bevel: 0 });
      else kit.panel(wall, rect(p, y, q, y + h), raised, 0.045);
  }
}

/** A flat stone pier with upright ribs on a plain foot. */
function pier(kit: Kit, wall: Frame, a: number, w: number, b0: number, b1: number, out = 0.2, ribs = Math.round(w / 0.17)) {
  kit.slab(wall, rect(a - w / 2, b0, a + w / 2, b1), 0, out, stone, { bevel: 0.015 });
  if (!kit.fine) return;
  const foot = b0 + (b1 - b0 > 9 ? 1.9 : 0.6);
  for (let y = foot, i = 0; y < b1 - 0.3; y += 2.9, i++) {
    const top = Math.min(b1 - 0.1, y + 2.82);
    row(a - w / 2 + 0.05, a + w / 2 - 0.05, (w - 0.1) / ribs, (at) => kit.slab(wall, rect(at - 0.042, y, at + 0.042, top), out, out + 0.05, stone, { bevel: 0 }));
  }
}

const lancet = (kit: Kit, a: number, y: number, h: number, w = 0.56) => arch(a, y, w, h, "round", kit.sides(12));
const light = (kit: Kit, loop: P2[], rows = 3): Opening => ({ loop, depth: 0.26, frame: cream, glass: pane, frameWidth: 0.07, columns: 2, rows, bar: 0.035, sill: undefined });

/** Brick rings over round-headed openings. */
function rings(kit: Kit, wall: Frame, loops: P2[][], f = raised, wide = 0.2) {
  if (kit.far) return;
  for (const loop of loops) kit.band(wall, loop.slice(1, -1), 0.02, wide, 0, 0.07, f, { bevel: 0 });
}
/** The stone shelf under windows from l to r. */
const shelf = (kit: Kit, wall: Frame, l: number, r: number, y: number) =>
  kit.far || kit.slab(wall, rect(l, y - 0.2, r, y), 0, 0.14, sill, { bevel: kit.fine ? 0.02 : 0 });

/** Windows side by side under a chain of buff arches, with a small round light between every two. */
function gallery(kit: Kit, wall: Frame, at: number[], y: number, h: number) {
  const loops = at.map((a) => lancet(kit, a, y, h));
  const eyes = at.slice(1).map((a, i): P2 => [(a + at[i]) / 2, y + h + 0.42]);
  rings(kit, wall, loops);
  shelf(kit, wall, at[0] - 0.5, at[at.length - 1] + 0.5, y);
  const half = (at[1] - at[0]) / 2;
  for (const [a, b] of eyes) {
    kit.panel(wall, circle(a, b, 0.2, kit.sides(14)), pane, 0.02);
    if (kit.far) continue;
    kit.band(wall, circle(a, b, 0.2, kit.sides(14)), 0, 0.1, 0, 0.08, brick, { closed: true, bevel: 0 });
    // Each arch of the chain springs between two rounds.
    const ring = arch(a, b - 0.12, half * 1.62, half * 0.81 + 0.17, "round", kit.sides(12));
    kit.band(wall, ring, 0, 0.13, 0, 0.13, buff, { bevel: 0 });
  }
  if (!kit.far)
    for (const i of [0, at.length - 1]) {
      const a = at[i] + (i ? 1 : -1) * (half * 0.6);
      kit.slab(wall, rect(a - half * 0.62, y + h + 0.24, a + half * 0.62, y + h + 0.36), 0, 0.13, buff, { bevel: 0 });
    }
  return loops;
}

/** A band of stretched six-sided links in buff brick, from l to r, under the height given for each. */
function links(kit: Kit, wall: Frame, l: number, r: number, y: number, top: (a: number) => number) {
  if (kit.far) return;
  row(l, r, 0.52, (a) => {
    const h = top(a) - y;
    if (h < 0.35) return;
    const w = 0.29,
      p = Math.min(0.32, h * 0.3);
    const ring = (d: number): P2[] => [
      [a, y + d * 1.5],
      [a + w - d, y + p + d * 0.4],
      [a + w - d, y + h - p - d * 0.4],
      [a, y + h - d * 1.5],
      [a - w + d, y + h - p - d * 0.4],
      [a - w + d, y + p + d * 0.4],
    ];
    kit.panel(wall, ring(0), buff, 0.05, [ring(0.085)]);
  });
}

/** The lamp of five white globes on a granite block. */
function lamp(kit: Kit, u: number, v: number) {
  const y = kit.ground(u, v);
  box(kit, [u, y - 0.4, v], [0.85, 1.2, 0.85], stone);
  if (kit.far) return;
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) kit.tube([[u + a * 0.2, y + 0.8, v + b * 0.2], [u + a * 0.1, y + 1.1, v + b * 0.1], [u + a * 0.1, y + 2.55, v + b * 0.1]], 0.03, iron, 5);
  kit.lathe([u, y + 2.5, v], [[0.2, 0], [0.2, 0.06], [0.1, 0.12], [0.06, 0.3], [0.13, 0.36]], kit.sides(12), iron);
  const ball = (r: number): P2[] => Array.from({ length: 7 }, (_, i): P2 => [r * Math.sin((Math.PI * i) / 6), r - r * Math.cos((Math.PI * i) / 6)]);
  kit.lathe([u, y + 2.84, v], ball(0.24), kit.sides(16), globe);
  for (let i = 0; i < 4; i++) {
    const [s, c] = [Math.sin((i * Math.PI) / 2), Math.cos((i * Math.PI) / 2)];
    kit.tube([[u, y + 2.45, v], [u + s * 0.3, y + 2.36, v + c * 0.3], [u + s * 0.48, y + 2.5, v + c * 0.48]], 0.025, iron, 5);
    kit.lathe([u + s * 0.48, y + 2.5, v + c * 0.48], ball(0.11), kit.sides(10), globe);
  }
}

const doorway = (kit: Kit) => arch(0, 0.45, 2.5, 4.85, "round", kit.sides(24));
/** The door in its stepped stone frame under a steep gable. */
function portal(kit: Kit, F: Frame) {
  const foot = 0.45;
  const outer: P2[] = [[-2.3, -1], [2.3, -1], [2.3, 5.15], [0, 6.75], [-2.3, 5.15]];
  const opening = doorway(kit);
  if (kit.far) {
    kit.slab(F, outer, 0, 0.8, stone);
    kit.panel(F, opening, oak, 0.82);
    kit.panel(F, arch(0, 3.7, 1.75, 1.15, "round", 8), marble, 0.84);
  } else {
    // The frame steps back towards the door.
    const lintel = (w: number, rise: number): P2[] => [[-w, -1], [w, -1], [w, rise], [0, rise + w * 0.7], [-w, rise]];
    kit.slab(F, outer, 0, 0.55, stone, { holes: [opening] });
    for (const [w, rise, d] of [[1.95, 4.98, 0.72], [1.62, 4.72, 0]] as const) {
      if (!d) continue;
      const hole = lintel(w, rise);
      hole[0][1] = hole[1][1] = -0.95;
      kit.slab(F, outer, 0.55, d, stone, { holes: [hole], bevel: 0.02 });
    }
    // Deep eaves on two stone jambs.
    for (const s of [-1, 1]) {
      kit.slab(F, rect(s * 2.12 - 0.17, -1, s * 2.12 + 0.17, 5.1), 0.72, 1.05, stone);
      const run: P2[] = [[s * 2.62, 4.95], [s * 2.62, 5.28], [0, 7.1], [0, 6.62]];
      kit.slab(F, run, 0, 1.2, stone, { bevel: 0.03 });
      const p = (a: number, b: number, d: number) => F.at(s * a, b, d);
      const slope = [p(2.72, 5.27, 1.28), p(2.72, 5.27, 0), p(0, 7.16, 0), p(0, 7.16, 1.28)];
      kit.face(s < 0 ? slope.reverse() : slope, copper);
      const edge = [p(2.72, 5.17, 1.28), p(2.72, 5.27, 1.28), p(0, 7.16, 1.28), p(0, 7.06, 1.28)];
      kit.face(s > 0 ? edge : edge.reverse(), copper);
    }
    // White marble in the gable, with teeth that step up to a carved figure.
    const field: P2[] = [[-1.95, 4], ...arch(0, 4, 2.6, 1.4, "round", kit.sides(20)), [1.95, 4], [1.95, 5], [0, 6.36], [-1.95, 5]];
    kit.panel(F, field, marble, 0.57);
    for (const s of [-1, 1]) for (const [a, b] of [[1.62, 4.95], [1.22, 5.2], [0.82, 5.45]]) kit.slab(F, [[s * a - 0.15, b - 0.05], [s * a, b - 0.26], [s * a + 0.15, b - 0.05], [s * a + 0.15, b + 0.18], [s * a - 0.15, b + 0.18]], 0.57, 0.66, petal, { bevel: 0.01 });
    kit.slab(F, arch(0, 5.42, 0.52, 0.72, "round", 10), 0.57, 0.68, marble);
    if (kit.fine) cross(kit, F.move(0, 5.5, 0.68), 0.5, petal, { t: 0.045, span: 0.34 });
    // Two orders of round brick about the door.
    kit.band(F, opening.slice(1, -1), 0, 0.26, 0.5, 0.64, raised);
    kit.rim(F, opening, -0.35, 0.55, brick, { inward: true });
    const inner = arch(0, foot, 2.05, 4.5, "round", kit.sides(22));
    kit.slab(F, opening, -0.35, -0.1, brick, { holes: [inner], bevel: 0 });
    kit.panel(F, arch(0, 3.72, 2.05, 1.23, "round", kit.sides(20)), marble, -0.33);
    if (kit.fine) {
      figure(kit, F.move(0, 3.78, -0.3), 0.85, marble);
      for (const s of [-1, 1]) figure(kit, F.move(s * 0.45, 3.78, -0.3), 0.6, marble);
    }
    kit.slab(F, rect(-1.02, 3.5, 1.02, 3.74), -0.4, -0.18, oak);
    door(kit, F, 0, foot, 2.05, 3.06, -0.4, { wood: oak, panels: 5, lights: 0 });
  }
  steps(kit, F, -1.9, 1.9, foot, 3, 0.15, 0.85, stone, 0.3);
}

/** A rose of twelve round lights in white marble, on a square of brick rays. */
function rose(kit: Kit, F: Frame, statue: boolean) {
  const y = 15.75,
    r = 2.6,
    side = 3.1;
  kit.panel(F, rect(-side, 12.9, side, y + side), buff, 0.03);
  if (!kit.far) {
    for (let i = 0; i < 12; i++)
      for (const k of [-1, 0, 1]) {
        const t = (Math.PI / 6) * i + k * 0.105;
        const edge = (at: number): P2 => {
          const far = side / Math.max(Math.abs(Math.cos(at)), Math.abs(Math.sin(at)));
          return [far * Math.cos(at), Math.max(12.9, y + far * Math.sin(at))];
        };
        const near = (at: number): P2 => [2.2 * Math.cos(at), y + 2.2 * Math.sin(at)];
        if (y + (side / Math.max(Math.abs(Math.cos(t)), Math.abs(Math.sin(t)))) * Math.sin(t) < 13) continue;
        kit.panel(F, [near(t - 0.026), edge(t - 0.026), edge(t + 0.026), near(t + 0.026)], raised, 0.05);
      }
    for (const s of [-1, 1]) kit.slab(F, rect(s * 3.28 - 0.17, 12.9, s * 3.28 + 0.17, y + side + 0.1), 0, 0.14, brick);
    kit.slab(F, rect(-side - 0.12, y + side, side + 0.12, y + side + 0.2), 0, 0.16, brick);
  }
  const outline = foils(0, y, r, 12, kit.fine ? 9 : kit.far ? 2 : 4, Math.PI / 12 + Math.PI / 12);
  const eyes = Array.from({ length: 12 }, (_, i): P2 => [2.03 * Math.cos((Math.PI / 6) * i), y + 2.03 * Math.sin((Math.PI / 6) * i)]);
  const holes = kit.far ? [] : eyes.map(([a, b]) => circle(a, b, 0.36, kit.sides(18)));
  kit.slab(F, outline, 0.03, 0.2, marble, { holes, bevel: 0.03 });
  if (kit.far) for (const [a, b] of eyes) kit.panel(F, circle(a, b, 0.36, 5), pane, 0.22);
  else {
    kit.band(F, outline, 0, 0.12, 0.03, 0.14, buff, { closed: true, bevel: 0 });
    for (const [a, b] of eyes) {
      kit.panel(F, circle(a, b, 0.37, kit.sides(18)), pane, 0.06);
      // A star of six petals in every light.
      if (kit.fine)
        for (let k = 0; k < 6; k++) {
          const t = (Math.PI / 3) * k + Math.PI / 6,
            p = (q: number, w: number): P2 => [a + q * Math.cos(t) - w * Math.sin(t), b + q * Math.sin(t) + w * Math.cos(t)];
          kit.panel(F, [p(0.02, 0), p(0.18, -0.09), p(0.35, 0), p(0.18, 0.09)], cream, 0.1, [[p(0.07, 0), p(0.18, -0.055), p(0.3, 0), p(0.18, 0.055)]]);
        }
    }
    kit.band(F, circle(0, y, 1.32, kit.sides(40)), 0, 0.12, 0.2, 0.225, petal, { closed: true, bevel: 0 });
  }
  if (statue) {
    kit.block(F, 0, 0.72, y - 1.5, y - 0.86, 0.2, 0.78, bronze, 0.04);
    figure(kit, F.move(0, y - 0.86, 0.5), 1.85, bronze, { child: true });
    if (kit.fine) for (const s of [-1, 1]) kit.tube([F.at(s * 0.12, y + 0.8, 0.6), F.at(s * 0.75, y + 4.6, 0.12)], 0.018, cream, 4);
  } else
    for (let i = 0; i < 12; i++) {
      if (kit.far) break;
      const t = (Math.PI / 6) * (i + 0.5),
        p = (q: number, w: number): P2 => [q * Math.cos(t) - w * Math.sin(t), y + q * Math.sin(t) + w * Math.cos(t)];
      kit.panel(F, [p(0.24, -0.03), p(1.0, -0.21), p(1.16, -0.13), p(1.22, 0), p(1.16, 0.13), p(1.0, 0.21), p(0.24, 0.03)], petal, 0.225);
    }
  if (!statue && !kit.far) kit.band(F, circle(0, y, 0.11, 12), 0, 0.09, 0.2, 0.26, petal, { closed: true, bevel: 0 });
}

// The rake of a gable runs level over its corner piers, then up to the point.
const knee = 6.5;
const rakeAt = (a: number) => eave + 0.15 + Math.max(0, knee - Math.abs(a)) * 0.67;
function rake(from: number, to: number, w: number): P2[] {
  const line = [-w, -knee, 0, knee, w];
  return [...line.map((a): P2 => [a, rakeAt(a) - from]), ...line.reverse().map((a): P2 => [a, rakeAt(a) - to])];
}

/** The tall gable wall behind a porch, with its rose and the hanging arches under its cornice. */
function crest(kit: Kit, F: Frame, statue: boolean) {
  const slits = [-5.1, 5.1].map((a) => lancet(kit, a, 13.75, 1.75, 0.6));
  const w = high;
  kit.wall(F, [[-w, 12.6], [w, 12.6], [w, rakeAt(w)], [knee, rakeAt(knee)], [0, rakeAt(0)], [-knee, rakeAt(knee)], [-w, rakeAt(w)]], brick, kit.far ? [] : slits.map((l) => light(kit, l, 4)));
  if (kit.far) slits.forEach((l) => kit.panel(F, l, pane, 0.02));
  else {
    rings(kit, F, slits);
    for (const a of [-5.1, 5.1]) shelf(kit, F, a - 0.45, a + 0.45, 13.75);
    bands(kit, F, -6.9, 6.9, 12.9, 24, [...slits, rect(-3.5, 12.5, 3.5, 18.85)], (b) => {
      const a = b < rakeAt(knee) - 1.75 ? 9 : knee - (b - rakeAt(knee) + 1.75) / 0.67;
      return [-Math.max(0, a), Math.max(0, a)];
    });
    for (const s of [-1, 1]) kit.slab(F, rect(s * 3.45 - 0.14, 18.95, s * 3.45 + 0.14, rakeAt(3.45) - 1.2), 0, 0.12, brick, { bevel: 0 });
  }
  rose(kit, F, statue);
  for (const s of [-1, 1]) pier(kit, F, s * 7.38, 1.04, 12.9, 19.1, 0.12);
  kit.slab(F, rake(0.3, 0.68, w + 0.05), 0, 0.34, buff, { bevel: 0.03 });
  kit.slab(F, rake(0.68, 1.05, w), 0, 0.16, buff, { bevel: 0 });
  // The metal cap stands above the roof behind.
  kit.slab(F, rake(-0.4, 0.3, w + 0.35), -0.42, 0.5, dark, { bevel: 0.03, back: true });
  if (!kit.far) {
    row(-w + 0.15, w - 0.15, 0.27, (a) => kit.fine && kit.slab(F, rect(a - 0.07, rakeAt(a) - 0.92, a + 0.07, rakeAt(a) - 0.68), 0.16, 0.3, buff, { bevel: 0 }));
    row(-6.86, 6.86, 0.56, (a) => {
      const top = rakeAt(a) - 1.0,
        [l, r, foot] = [a - 0.28, a + 0.28, top - 0.92];
      const up = (x: number) => rakeAt(x) - 1.0;
      const notch = arch(a, foot, 0.34, 0.74, "round", kit.sides(10)).reverse();
      const tooth: P2[] = [[l, foot], ...notch.reverse(), [r, foot], [r, up(r)], [l, up(l)]];
      if (kit.fine) kit.slab(F, tooth, 0, 0.15, buff, { bevel: 0 });
      else kit.panel(F, tooth, buff, 0.15);
    });
  }
  cross(kit, F.move(0, rakeAt(0) + 0.35, -0.1), 1.5, bronze, { t: 0.07, span: 0.8 });
}

/** One arm of the cross with its porch, seen from its own street. */
function arm(kit: Kit, turn: number) {
  const centre = facing(0, 0, turn),
    F = centre.move(0, 0, porch);
  const upper = Array.from({ length: 14 }, (_, i) => (i - 6.5) * 0.985);
  const lower = [-5.35, -4.25, -3.15, 3.15, 4.25, 5.35].map((a) => lancet(kit, a, 1.8, 1.75));
  const tall = upper.map((a) => lancet(kit, a, 6.8, 2.6));
  kit.wall(F, rect(-low, -1.2, low, 11), brick, kit.far ? [] : [...lower.map((l) => light(kit, l)), ...tall.map((l) => light(kit, l, 4)), { loop: doorway(kit), depth: 0.02, open: true }]);
  if (kit.far) for (const l of [...lower, ...tall]) kit.panel(F, l, pane, 0.02);
  else rings(kit, F, lower);
  gallery(kit, F, upper, 6.8, 2.6);
  bands(kit, F, -7, 7, 0.5, 6.4, [...lower, rect(-2.75, -1, 2.75, 7.4)]);
  for (const s of [-1, 1]) {
    shelf(kit, F, s * 4.25 - 1.6, s * 4.25 + 1.6, 1.8);
    pier(kit, F, s * 7.65, 1.34, -1.2, 10.85);
  }
  kit.slab(F, rect(-low, -1.2, low, 0.42), 0, 0.1, sill);
  portal(kit, F);

  // The copper roof of the porch leans on the gable between two raised ends.
  const p = (a: number, b: number, d: number) => F.at(a, b, d);
  const [foot, head, back] = [10.98, 12.75, gable - porch];
  kit.face([p(-low, foot, 0.5), p(low, foot, 0.5), p(low, head, back), p(-low, head, back)], copper);
  kit.slab(F, rect(-low, foot - 0.32, low, foot - 0.01), 0, 0.5, copper, { bevel: 0.03 });
  if (kit.fine) row(-low + 0.5, low - 0.5, 0.62, (a) => kit.tube([p(a, foot + 0.02, 0.5), p(a, head + 0.02, back)], 0.02, copper, 4));

  crest(kit, centre.move(0, 0, gable), turn === 0);

  for (const s of [-1, 1]) {
    const side = centre.move(s * low, 0, 0).turn(s * 90),
      wall = centre.move(s * high, 0, 0).turn(s * 90),
      at = (v: number) => -s * v;
    const span = (v0: number, v1: number): P2 => [Math.min(at(v0), at(v1)), Math.max(at(v0), at(v1))];
    const [l, r] = span(low, porch);
    const slits = [1.8, 6.85].map((y) => lancet(kit, at(16.75), y, y > 5 ? 2.1 : 1.75, 0.6));
    // The wall ends in a band of links that climbs with the roof of the porch.
    const top = (v: number) => (v > gable ? 13.0 - ((v - gable) / (porch - gable)) * 1.75 : 13.0);
    const outline: P2[] = [[at(porch), -1.2], [at(porch), top(porch)], [at(gable), top(gable)], [at(low), top(low)], [at(low), -1.2]];
    kit.wall(side, outline, brick, kit.far ? [] : slits.map((l) => light(kit, l)));
    if (kit.far) slits.forEach((l) => kit.panel(side, l, pane, 0.02));
    else {
      rings(kit, side, slits);
      for (const y of [1.8, 6.85]) shelf(kit, side, at(16.75) - 0.45, at(16.75) + 0.45, y);
    }
    bands(kit, side, l + 0.1, r - 0.1, 0.5, 10.4, [...slits, ...[porch - 0.55, gable - 0.5, low + 0.42].map((v) => rect(at(v) - 0.42, -1, at(v) + 0.42, 12))]);
    pier(kit, side, at(porch - 0.55), 1.1, -1.2, 10.75);
    pier(kit, side, at(gable - 0.5), 1, -1.2, 10.75);
    pier(kit, side, at(low + 0.42), 0.84, -1.2, 10.75);
    kit.slab(side, rect(l, 10.45, r, 10.75), 0, 0.12, buff, { bevel: 0 });
    kit.slab(side, rect(l, 10.75, r, 11.1), 0, 0.3, lead, { bevel: 0.05 });
    links(kit, side, l + 0.1, r - 0.1, 11.18, (a) => top(at(a)) - 0.12);
    // A thick cap covers the step back to the tall wall.
    const cap = (d: number, y: number) => ([porch, gable, low] as const).map((v) => side.at(at(v), top(v) + y, d));
    const [outer, crown, inner] = [cap(0.26, 0), cap(0.26, 0.16), cap(low - high > 0 ? high - low - 0.02 : 0, 0.24)];
    for (let i = 0; i < 2; i++) {
      const strip = (a: P3[], b: P3[]) => {
        const f = [a[i], a[i + 1], b[i + 1], b[i]];
        kit.face(s > 0 ? f : f.reverse(), lead);
      };
      strip(outer, crown);
      strip(crown, inner);
      strip(cap(0, -0.08), outer);
    }
    const end = [side.at(at(porch), top(porch) - 0.1, -0.5), side.at(at(porch), top(porch) - 0.1, 0.26), side.at(at(porch), top(porch) + 0.16, 0.26), side.at(at(porch), top(porch) + 0.24, -0.5)];
    kit.face(s > 0 ? end : end.reverse(), lead);
    // The end wall behind the raised cap, towards the roof of the porch.
    const inside = [side.at(at(porch), 10.9, -0.42), side.at(at(gable), 12.6, -0.42), side.at(at(gable), 13.24, -0.42), side.at(at(porch), top(porch) + 0.24, -0.42)];
    kit.face(s > 0 ? inside.reverse() : inside, lead);

    flank(kit, wall, ...span(high, gable), [at(gable - 0.5), at(high + 0.42)]);
  }
}

/** A tall side wall with its buff cornice. */
function flank(kit: Kit, wall: Frame, l: number, r: number, piers: number[]) {
  kit.panel(wall, rect(l, 9.5, r, eave), brick);
  bands(kit, wall, l + 0.1, r - 0.1, 13.2, 19.1, piers.map((a) => rect(a - 0.4, 12, a + 0.4, 20)));
  for (const a of piers) pier(kit, wall, a, 0.92, 13.05, 19.1, 0.12);
  kit.slab(wall, rect(l, 19.1, r, 19.75), 0, 0.12, buff, { bevel: 0 });
  kit.slab(wall, rect(l, 19.75, r, 20.1), 0, 0.28, buff, { bevel: 0.03 });
  if (kit.fine) row(l + 0.1, r - 0.1, 0.27, (a) => kit.slab(wall, rect(a - 0.07, 19.5, a + 0.07, 19.75), 0.12, 0.24, buff, { bevel: 0 }));
}

/** The arm behind the altar, that ends in a half round. */
function apse(kit: Kit) {
  for (const s of [-1, 1]) {
    const wall = facing(s * high, 0, s * 90),
      [a, b] = [-s * -high, -s * round];
    flank(kit, wall, Math.min(a, b), Math.max(a, b), [-s * (-high - 0.42)]);
  }
  const n = kit.sides(40);
  const drum = (profile: P2[], f: Finish) => kit.lathe([0, 0, round], profile, n, f, { from: 90, to: 270, soft: false });
  drum([[high, 9.5], [high, 19.1]], brick);
  drum([[high + 0.12, 19.1], [high + 0.12, 19.75], [high + 0.28, 19.75], [high + 0.28, 20.1], [over + 0.02, 20.2]], buff);
  if (!kit.far) for (let y = 11; y < 18.8; y += 0.92) drum([[high, y], [high + 0.05, y], [high + 0.05, y + 0.44], [high, y + 0.44]], raised);
}

/** Four slopes meet over the crossing in a pointed cap whose corners run down the valleys. */
function roofs(kit: Kit) {
  const peak = 28.5,
    start = peak - ridge,
    ends: [number, number][] = [[0, gable - 0.35], [90, gable - 0.35], [180, -round], [270, gable - 0.35]];
  for (const [turn, end] of ends) {
    const F = facing(0, 0, turn),
      p = (a: number, b: number, d: number) => F.at(a, b, d);
    for (const s of [-1, 1]) {
      const slope = [p(0, ridge, end), p(0, ridge, start), p(s * over, eave, over), p(s * over, eave, end)];
      kit.face(s > 0 ? slope.reverse() : slope, steel);
      const gutter = [p(s * over, eave, over), p(s * over, eave - 0.22, over), p(s * over, eave - 0.22, end), p(s * over, eave, end)];
      kit.face(s > 0 ? gutter.reverse() : gutter, dark);
      if (kit.fine)
        row(start, end, 0.55, (d) => {
          const a = d < over ? ((d - start) / (over - start)) * over : over;
          kit.tube([p(0, ridge + 0.015, d), p(s * a, ridge - a * fall + 0.015, d)], 0.022, steel, 4);
        });
    }
    kit.face([p(-0.9, peak - 0.9, 0.9), p(-over, eave, over), p(0, ridge, start), p(over, eave, over), p(0.9, peak - 0.9, 0.9)], steel);
    if (!kit.far) {
      kit.tube([p(0, ridge + 0.02, start), p(0, ridge + 0.02, end)], 0.07, steel, 6);
      kit.tube([p(0.9, peak - 0.9, 0.9), p(over, eave + 0.03, over)], 0.06, steel, 6);
    }
  }
  kit.lathe([0, 0, round], [[over, eave - 0.22], [over, eave]], kit.sides(40), dark, { from: 90, to: 270 });
  kit.lathe([0, 0, round], [[over, eave], [0, ridge]], kit.sides(40), steel, { from: 90, to: 270, soft: false });
  if (kit.fine)
    for (let i = 1; i < 28; i++) {
      const t = Math.PI / 2 + (Math.PI * i) / 28;
      kit.tube([[0, ridge + 0.015, round], [over * Math.sin(t), eave + 0.015, round + over * Math.cos(t)]], 0.022, steel, 4);
    }
  // A white box with a railing carries the tall cross.
  box(kit, [0, 27.2, 0], [1.7, 1.1, 1.7], globe);
  if (kit.far) return;
  const y = 28.3;
  for (const turn of [0, 90, 180, 270]) {
    const F = facing(0, 0, turn, y);
    for (const b of [0.12, 0.8]) kit.tube([F.at(-1, b, 1), F.at(1, b, 1)], 0.03, globe, 5);
    kit.tube([F.at(1, -0.1, 1), F.at(1, 0.9, 1)], 0.04, globe, 5);
    if (kit.fine) row(-1, 1, 0.18, (a) => kit.tube([F.at(a, 0.12, 1), F.at(a, 0.8, 1)], 0.012, globe, 4));
  }
  kit.tube([[0, y, 0], [0, y + 3.7, 0]], 0.055, globe, 8);
  kit.tube([[-0.75, y + 2.75, 0], [0.75, y + 2.75, 0]], 0.055, globe, 8);
  for (const [a, b] of [[-0.75, 2.75], [0.75, 2.75], [0, 3.7]]) for (const [i, j] of [[0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]]) kit.tube([[a + i, y + b + j, -0.06], [a + i, y + b + j, 0.06]], 0.085, globe, 8);
}

/** The sacristy on avenue Henri-Julien: three bays between stone piers. */
function sacristy(kit: Kit) {
  const [out, front, back] = [-15.4, -7.9, -22.6];
  const plan: P2[] = [[out, front], [-high, front], [-high, back], [out, back]];
  // The street wall runs from its rear corner to the church.
  const F = between([out, back], [out, front]);
  const upper = [[1.7, 2.78, 3.86, 4.94], [7.34, 8.42], [10.8, 11.86, 12.9, 13.94]];
  const small = (a: number, y: number, h: number) => lancet(kit, a, y, h, 0.6);
  const ground = [1.8, 4.95, 7.95, 10.85, 13.9].map((a) => small(a, 0.45, 1.55));
  const middle = [1.8, 4.9, 7.9, 10.87, 13.88].map((a) => small(a, 3.85, 1.6));
  const wide = arch(12.4, 0.45, 1.06, 2.05, "round", kit.sides(14));
  const entry = arch(3.35, -0.2, 1.05, 2.65, "round", kit.sides(14));
  const eyes = [3.35, 12.35].map((a) => circle(a, 5.15, 0.27, kit.sides(14)));
  const tall = upper.flat().map((a) => small(a, 6.8, 2.5));
  const all = [...ground, ...middle, ...tall, ...eyes, wide];
  kit.wall(F, rect(0, -1.2, 14.7, 13), brick, kit.far ? [] : [...all.map((l) => light(kit, l)), { loop: entry, depth: 0.3, open: true }]);
  if (kit.far) for (const l of all) kit.panel(F, l, pane, 0.02);
  else {
    door(kit, F, 3.35, -0.2, 1.05, 2.1, -0.3, { leaves: 1, panels: 4, lights: 0 });
    kit.panel(F, arch(3.35, 1.88, 1.05, 0.57, "round", kit.sides(14)), pane, -0.28);
    rings(kit, F, [...ground, ...middle, wide, entry], raised, 0.16);
    for (const [list, y] of [[[1.8, 4.95, 7.95, 10.85, 12.4, 13.9], 0.45], [[1.8, 4.9, 7.9, 10.87, 13.88], 3.85]] as const) for (const a of list) shelf(kit, F, a - 0.42, a + 0.42, y);
    bands(kit, F, 0.2, 14.5, 0.5, 6.4, [...all, entry, ...[0.5, 6.05, 9.65, 14.3].map((a) => rect(a - 0.5, 0, a + 0.5, 12))]);
  }
  for (const at of upper) gallery(kit, F, at, 6.8, 2.5);
  for (const a of [0.5, 6.05, 9.65, 14.2]) pier(kit, F, a, 1, -1.2, 10.75, 0.16);
  const rear = between([-high, back], [out, back]),
    deep = high - out - 2 * high;
  kit.wall(rear, rect(0, -1.2, deep, 13), brick);
  for (const [wall, l] of [[F, 14.7], [rear, deep]] as const) {
    kit.slab(wall, rect(0, -1.2, l, 0.05), 0, 0.1, sill);
    kit.slab(wall, rect(0, 10.35, l, 10.75), 0, 0.12, buff, { bevel: 0 });
    kit.slab(wall, rect(0, 10.75, l, 11.1), 0, 0.3, lead, { bevel: 0.05 });
    links(kit, wall, 0.1, l - 0.1, 11.18, () => 12.85);
  }
  flatRoof(kit, plan, 13, felt, lead, { parapet: 0.35, out: 0.24, h: 0.2 });
  for (const [u, v, w, top] of [[-9.4, -14.4, 1.45, 27.8], [-7, -24, 1.2, 24.2]]) {
    box(kit, [u, 9, v], [w, top - 9, w], brick, { top: dark });
    box(kit, [u, top - 0.45, v], [w + 0.2, 0.3, w + 0.2], raised, { under: true });
  }
}

/** The lower wing on rue Alma, with a row of windows on each of two floors. */
function wing(kit: Kit) {
  const [out, front, back, top] = [17.3, -8.2, -22.7, 10.3];
  const F = between([out, front], [out, back]),
    l = front - back;
  const groups = [[1.6, 2.6], [4.6, 5.6, 6.6], [8.6, 9.6, 10.6], [12.4, 13.4]];
  const lower = groups.flat().map((a) => lancet(kit, a, 1.8, 1.75)),
    upper = groups.flat().map((a) => lancet(kit, a, 6.1, 2));
  kit.wall(F, rect(0, -1.2, l, top), brick, kit.far ? [] : [...lower, ...upper].map((o) => light(kit, o)));
  if (kit.far) for (const o of [...lower, ...upper]) kit.panel(F, o, pane, 0.02);
  rings(kit, F, [...lower, ...upper]);
  bands(kit, F, 0.1, l - 0.6, 0.5, 9.3, [...lower, ...upper]);
  for (const g of groups) for (const y of [1.8, 6.1]) shelf(kit, F, g[0] - 0.5, g[g.length - 1] + 0.5, y);
  kit.slab(F, rect(0, -1.2, l, 0.42), 0, 0.1, sill);
  kit.slab(F, rect(0, 9.4, l, 9.9), 0, 0.12, buff, { bevel: 0 });
  if (kit.fine) row(0.2, l - 0.2, 0.55, (a) => kit.slab(F, arch(a, 9.1, 0.24, 0.3, "flat"), 0, 0.12, buff, { bevel: 0 }));
  kit.panel(between([out, back], [high, back]), rect(0, -1.2, out - high, top), brick);
  flatRoof(kit, [[high, front], [out, front], [out, back], [high, back]], top, felt, lead, { parapet: 0.4, out: 0.16 });
}

/** The three plain storeys of the parish hall behind the church. */
function hall(kit: Kit) {
  const plan: P2[] = [[-15.6, -22.65], [14.9, -22.75], [14.9, -26.4], [17, -26.5], [16.8, -40.7], [15.7, -40.7], [15.7, -41.9], [-18, -41.8], [-17.9, -22.65]];
  const top = 9.8;
  plan.forEach((p, i) => {
    const q = plan[(i + 1) % plan.length],
      l = reach(p, q),
      F = between(p, q);
    if (l < 1) return kit.panel(F, rect(0, -1.2, l, top), tan);
    const holes: P2[][] = [];
    if (l > 6 && i) for (const y of [0.9, 4, 7.1]) row(0.9, l - 0.9, 2.9, (a) => holes.push(rect(a - 0.8, y, a + 0.8, y + 1.55)));
    const glazed = { depth: 0.18, frame: cream, glass: ["glass", "#38444a"] as Finish, columns: 2, frameWidth: 0.06 };
    kit.wall(F, rect(0, -1.2, l, top), tan, kit.far ? [] : holes.map((loop) => ({ loop, ...glazed, sill: { finish: sill, h: 0.14 } })));
    if (kit.far) for (const h of holes) kit.panel(F, h, pane, 0.02);
    kit.slab(F, rect(0, -1.2, l, 0.55), 0, 0.08, sill, { bevel: 0 });
  });
  flatRoof(kit, plan, top, felt, lead, { parapet: 0.35, out: 0.08 });
  for (const [u, v] of [[-10, -29], [4, -31], [9, -36], [-4, -37], [11, -29]]) vent(kit, u, top - 0.35, v, steel, 0.8, 0.18);
}

/** What stands in the two gardens at the corners of rue Dante. */
function gardens(kit: Kit) {
  // A Calvary in white stone faces avenue Henri-Julien.
  const calvary = facing(-14.6, 15.4, -45, kit.ground(-14.6, 15.4));
  kit.block(calvary, 0, 1.1, -0.4, 0.35, -0.55, 0.55, marble);
  cross(kit, calvary.move(0, 0.3, 0), 4.1, marble, { t: 0.2, span: 2.1, at: 0.76 });
  if (!kit.far) {
    const at = (a: number, b: number) => calvary.at(a, b, 0.3);
    kit.tube([at(0, 1.35), at(0.05, 2.1), at(0, 2.75), at(0, 3.25)], 0.12, marble, 8);
    kit.lathe(at(0.03, 3.28), [[0.05, 0], [0.12, 0.1], [0.1, 0.24], [0, 0.3]], 8, marble);
    for (const s of [-1, 1]) kit.tube([at(0, 3.12), at(s * 0.45, 3.3), at(s * 0.88, 3.45)], 0.05, marble, 6);
  }
  for (const s of [-1, 1]) figure(kit, calvary.move(s * 1.7, 0.1, 0.35).turn(-s * 25), 1.65, marble);

  // The soldier of the war memorial faces the corner of rue Alma.
  const base = kit.ground(15.2, 15.4),
    memorial = facing(15.2, 15.4, 45, base);
  kit.block(memorial, 0, 2, -0.4, 0.4, -1, 1, sill);
  const block = (w0: number, w1: number, y0: number, y1: number) => {
    for (const turn of [0, 90, 180, 270]) {
      const f = memorial.turn(turn);
      kit.face([f.at(-w0, y0, w0), f.at(w0, y0, w0), f.at(w1, y1, w1), f.at(-w1, y1, w1)], marble);
    }
    kit.face([[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, d]) => memorial.at(a * w1, y1, d * w1)), marble);
  };
  block(0.82, 0.76, 0.4, 2);
  block(0.62, 0.5, 2, 3.35);
  kit.block(memorial, 0, 0.8, 3.35, 3.5, -0.4, 0.4, bronze);
  soldier(kit, memorial.move(0, 3.5, 0));

  for (const turn of [0, 90, 270]) {
    const p = facing(0, 0, turn);
    for (const a of [-2.5, 2.5]) {
      const [u, , v] = p.at(a, 0, porch + 3.3);
      lamp(kit, u, v);
    }
  }
  for (const s of [-1, 1]) {
    const edge = s > 0 ? 20.7 : -22.4;
    const line: P2[] = [[s * 4.2, 22.6], [edge, 22.6], [edge, 4.2]];
    hedge(kit, line, 0.75, 1, green);
    pickets(kit, line.map(([u, v]): P2 => [u + (Math.abs(u) > 10 ? s * 0.6 : 0), v > 10 ? v + 0.6 : v]), 1.1, iron, 0.16);
  }
}

/** A standing soldier with his helmet and rifle. */
function soldier(kit: Kit, F: Frame) {
  if (kit.far) return kit.slab(F, rect(-0.25, 0, 0.25, 1.9), -0.15, 0.15, bronze, { back: true });
  for (const s of [-1, 1]) {
    kit.tube([F.at(s * 0.14, 0, s * 0.06), F.at(s * 0.13, 0.5, s * 0.05), F.at(s * 0.09, 0.95, 0)], 0.095, bronze, 8);
    kit.tube([F.at(s * 0.24, 1.5, 0), F.at(s * 0.33, 1.2, 0.06), F.at(s * 0.2, 1.0, 0.24)], 0.065, bronze, 8);
  }
  const [u, y, v] = F.o;
  kit.lathe([u, y, v], [[0.24, 0.78], [0.22, 1], [0.24, 1.35], [0.2, 1.52], [0.07, 1.58], [0.07, 1.64], [0.11, 1.7], [0.11, 1.8], [0.19, 1.81], [0.13, 1.93], [0, 1.97]], kit.sides(14), bronze);
  kit.tube([F.at(0.24, 0.02, 0.28), F.at(0.18, 1.5, 0.22)], 0.028, bronze, 6);
}

export const defense: Site = {
  name: "Église Notre-Dame-de-la-Défense",
  roofs: [272],
  // Its front turns to rue Dante, and the arms beside it to Alma and Henri-Julien.
  origin: [-1054.9, 446.5],
  degrees: 124,
  radius: 47,
  build(kit) {
    for (const turn of [0, 90, 270]) arm(kit, turn);
    apse(kit);
    roofs(kit);
    sacristy(kit);
    wing(kit);
    hall(kit);
    gardens(kit);
  },
};
