import { arch, between, circle, facing, Frame, inset, reach, rect, type Finish, type Kit, type P2, type P3 } from "./kit.ts";
import { letters } from "./parts.ts";

const blue: Finish = ["paint", "#0d5cad"];
const white: Finish = ["paint", "#eef0f2"];
const black: Finish = ["paint", "#17181a"];
const yellow: Finish = ["paint", "#e2ab1c"];
const steel: Finish = ["metal", "#b3b2ad"];
const pole: Finish = ["metal", "#9b9a94"];
const dim: Finish = ["hall", "#27323a"];
const concrete: Finish = ["limestone", "#a8a296"];

/** The face of the blue sign with the white arrow, w metres wide, with its middle at a and its foot at b. */
export function emblem(kit: Kit, wall: Frame, a: number, b: number, w: number, d: number) {
  const k = w / 1.2,
    at = (x: number, y: number): P2 => [a + x * k, b + y * k];
  kit.panel(wall, rect(...at(-0.6, 0), ...at(0.6, 1.5)), white, d);
  kit.panel(wall, rect(...at(-0.56, 0.4), ...at(0.56, 1.46)), blue, d + 0.006);
  kit.panel(wall, rect(...at(-0.56, 0.04), ...at(0.56, 0.36)), kit.far ? blue : black, d + 0.006);
  const c = at(0, 0.93);
  kit.panel(wall, circle(...c, 0.47 * k, kit.sides(40)), white, d + 0.012, [circle(...c, 0.345 * k, kit.sides(40))]);
  kit.panel(wall, rect(...at(-0.063, 0.7), ...at(0.063, 1.29)), white, d + 0.013);
  kit.panel(wall, [at(0, 0.585), at(0.345, 0.93), at(0.26, 1.015), at(0, 0.755), at(-0.26, 1.015), at(-0.345, 0.93)], white, d + 0.014);
  letters(kit, wall, "MÉTRO", a, b + 0.08 * k, 0.19 * k, d + 0.01, white, { weight: 0.17, spacing: 0.24, width: 1.15 });
}

/** The sign on its pole, seen from both sides. */
export function signpost(kit: Kit, u: number, v: number, degrees: number, { foot = true, bottom = 3.05, w = 1.2 } = {}) {
  const ground = kit.ground(u, v),
    h = w * 1.25,
    front = facing(u, v, degrees, ground);
  if (foot) {
    const plan = circle(0, 0, 0.8, 8).map(([x, y]): P2 => [u + x, v - y]);
    kit.course(plan, ground, [[0, -0.6], [0, 0.42], [-0.06, 0.48], [-0.8, 0.48]], concrete, { closed: true });
  }
  if (kit.far) kit.block(front, 0, 0.12, 0, bottom, -0.06, 0.06, pole);
  else kit.tube([front.at(0, 0.3), front.at(0, bottom + 0.1)], 0.06, pole, 12);
  kit.slab(front, rect(-w / 2, bottom, w / 2, bottom + h), -0.13, 0.13, steel, { bevel: 0.02, back: true });
  for (const side of [front, front.turn(180)]) emblem(kit, side, 0, bottom, w * 0.98, 0.132);
}

/** Steel swing doors with the yellow strips and the black name board over them. */
export function swingDoors(kit: Kit, wall: Frame, a: number, y: number, w: number, h: number, d: number, name: string, { leaves = 2, board = 0.24 } = {}) {
  const [x0, x1, top] = [a - w / 2, a + w / 2, y + h];
  const each = (w - 0.1) / leaves,
    head = top - board;
  const lights = Array.from({ length: leaves }, (_, i) => rect(x0 + 0.05 + i * each + 0.08, y + 0.2, x0 + 0.05 + (i + 1) * each - 0.08, head - 0.12));
  kit.panel(wall, rect(x0, y, x1, top), dim, d);
  kit.slab(wall, rect(x0, y, x1, top), d, d + 0.05, steel, { bevel: 0, holes: lights });
  kit.panel(wall, rect(x0 + 0.04, head + 0.02, x1 - 0.04, top - 0.03), black, d + 0.056);
  letters(kit, wall, name, a, head + 0.06, board * 0.5, d + 0.058, white, { weight: 0.16, spacing: 0.3 });
  if (kit.far) return;
  lights.forEach((light, i) => {
    const [l, r] = [light[0][0], light[1][0]],
      b = y + 0.95,
      t = b + 0.17;
    if (i % 2) kit.panel(wall, rect(l, b, r, t), yellow, d + 0.03);
    else {
      kit.panel(wall, rect(l, b, r, t), black, d + 0.03);
      if (kit.fine)
        for (let x = l + 0.05; x < r - 0.14; x += 0.17) {
          const m = (b + t) / 2;
          kit.panel(wall, [[x, b], [x + 0.07, b], [x + 0.13, m], [x + 0.07, t], [x, t], [x + 0.06, m]], yellow, d + 0.033);
        }
    }
    if (!kit.fine) return;
    const c = l + (r - l) * (i % 2 ? 0 : 1) + (i % 2 ? -0.04 : 0.04);
    kit.tube([wall.at(c, y + 0.85, d + 0.05), wall.at(c, y + 0.87, d + 0.12), wall.at(c, y + 1.4, d + 0.12), wall.at(c, y + 1.42, d + 0.05)], 0.014, steel, 6);
  });
  if (kit.fine) kit.panel(wall, rect(a - 0.008, y, a + 0.008, head), black, d + 0.052);
}

/** Panes that differ a little: the sky, the hall behind or the street. */
const chance = (n: number) => Math.abs((Math.sin(n * 91.7 + 5.3) * 24634.6) % 1);
export const shade = (n: number, colors: string[]): Finish => ["glass", colors[Math.floor(chance(n) * colors.length)]];
/** The same for a hall that travellers go through. */
export const lobby = (n: number, colors: string[]): Finish => ["hall", shade(n, colors)[1]];

/** A leaning plane given by its lower corners and one point above the left one. */
export function leaning(left: P3, right: P3, above: P3) {
  const minus = (p: P3, q: P3): P3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const unit = (p: P3): P3 => {
    const l = Math.hypot(...p);
    return [p[0] / l, p[1] / l, p[2] / l];
  };
  const r = unit(minus(right, left)),
    raw = minus(above, left),
    along = raw[0] * r[0] + raw[1] * r[1] + raw[2] * r[2];
  const up = unit([raw[0] - r[0] * along, raw[1] - r[1] * along, raw[2] - r[2] * along]);
  const n: P3 = [r[1] * up[2] - r[2] * up[1], r[2] * up[0] - r[0] * up[2], r[0] * up[1] - r[1] * up[0]];
  return new Frame(left, r, n, up);
}

/** A plant of the bed: leaves arch out from its middle, and a bright colour stands above them as blossoms. */
function tuft(kit: Kit, [x, y, z]: P3, s: number, color: string, seed: number) {
  const blossoms = parseInt(color.slice(1, 3), 16) > 0x90;
  const leaf: [Finish, Finish] = blossoms ? [["gravel", "#33481f"], ["gravel", "#4a642d"]] : [["gravel", shaded(color, 0.72)], ["gravel", shaded(color, 1.18)]];
  const start = chance(seed) * 6.28;
  for (let i = 0; i < 9; i++) {
    // An outer ring that hangs over the soil, and an inner one that stands.
    const inner = i > 4,
      a = start + (i * 6.28) / (inner ? 4 : 5) + chance(seed + i * 0.37) * 0.7,
      long = s * (inner ? 0.8 : 1.45) * (0.8 + 0.4 * chance(seed + i * 0.71)),
      high = s * (inner ? 1.5 : 0.75),
      wide = s * 0.34;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    const at = (along: number, side: number, up: number): P3 => [x + c * along - d * side, y + up, z + d * along + c * side];
    const mid = long * 0.55;
    kit.face([at(0, 0, high * 0.35), at(mid, wide, high), at(long, 0, high * 0.72), at(mid, -wide, high)], leaf[inner ? 1 : 0]);
  }
  if (!blossoms) return;
  for (let i = 0; i < 5; i++) {
    const a = start + i * 2.4,
      r = s * 0.95 * Math.sqrt((i + 0.3) / 5),
      w = s * (0.34 + 0.16 * chance(seed + i * 0.53)),
      h = y + s * (1.75 - 0.5 * (i / 5));
    const [u, v] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
    kit.face([[u - w, h, v], [u, h + w * 0.35, v + w], [u + w, h, v], [u, h - w * 0.35, v - w]], ["gravel", shaded(color, 0.85 + 0.4 * chance(seed + i * 0.91))]);
  }
}
const shaded = (color: string, k: number) =>
  "#" + [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(color.slice(i, i + 2), 16) * k)).toString(16).padStart(2, "0")).join("");

/** A low concrete bed with planting, its outline from left to right as seen from outside. */
export function bed(kit: Kit, outline: P2[], h: number, { curb = 0.32, bloom = ["#a8662c", "#465e30", "#3f562b", "#50683a"], every = 0.42 } = {}) {
  const base = Math.min(...outline.map(([u, v]) => kit.ground(u, v)));
  kit.course(outline, base, [[0, -0.6], [0, h - 0.1], [0.05, h - 0.1], [0.05, h], [-curb, h], [-curb, h - 0.12]], concrete, { closed: true });
  const soil = inset(outline, curb);
  kit.face(soil.map(([u, v]): P3 => [u, base + h - 0.1, v]), ["gravel", "#4a4034"]);
  if (!kit.fine || !bloom.length) return;
  const inside = ([u, v]: P2) =>
    soil.reduce((odd, [a, b], i) => {
      const [c, d] = soil[(i + 1) % soil.length];
      return b > v !== d > v && u < ((c - a) * (v - b)) / (d - b) + a ? !odd : odd;
    }, false);
  const us = soil.map((p) => p[0]),
    vs = soil.map((p) => p[1]);
  let n = 0;
  for (let u = Math.min(...us) + 0.25; u < Math.max(...us); u += every)
    for (let v = Math.min(...vs) + 0.25; v < Math.max(...vs); v += every) {
      const p: P2 = [u + (chance(++n) - 0.5) * 0.3, v + (chance(n + 0.5) - 0.5) * 0.3];
      if (!inside(p)) continue;
      const s = 0.11 + chance(n * 1.7) * 0.1;
      tuft(kit, [p[0], base + h - 0.12, p[1]], s, bloom[Math.floor(chance(n * 2.3) * bloom.length)], n * 3.1);
    }
}

export { arch, between, reach };

/** Paving that follows the ground inside a convex outline, in squares of w metres. */
export function floor(kit: Kit, outline: P2[], f: Finish, { w = 2.5, lift = 0.1 } = {}) {
  const us = outline.map((p) => p[0]),
    vs = outline.map((p) => p[1]);
  const each = kit.fine ? w : w * 3;
  const cut = (loop: P2[], axis: 0 | 1, limit: number, side: 1 | -1) =>
    loop.flatMap((p, i): P2[] => {
      const q = loop[(i + 1) % loop.length],
        [a, b] = [(p[axis] - limit) * side, (q[axis] - limit) * side];
      const t = a / (a - b);
      const cross: P2 = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      return a >= 0 ? (b >= 0 ? [p] : [p, cross]) : b > 0 ? [cross] : [];
    });
  for (let u = Math.min(...us); u < Math.max(...us); u += each)
    for (let v = Math.min(...vs); v < Math.max(...vs); v += each) {
      const cell = cut(cut(cut(cut(outline, 0, u, 1), 0, u + each, -1), 1, v, 1), 1, v + each, -1);
      const [a, ...rest] = cell.map(([x, y]): P3 => [x, kit.ground(x, y) + lift, y]);
      for (let i = 0; i + 1 < rest.length; i++) {
        const [b, c] = [rest[i], rest[i + 1]];
        if (Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])) < 1e-4) continue;
        const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0;
        kit.face(up ? [a, b, c] : [a, c, b], f, 0, [1, 0, 0]);
      }
    }
}
