/** The summit and Beaver Lake. Models use metres from each building's centre, +z towards its principal view. */
import type { Point } from "../geo.ts";
import { Pieces, stuffs, tone, type Spot, type Tone } from "./dressing.ts";
import { mountain } from "./mountain.ts";
import { plans } from "./shapes.ts";
import type { Tile } from "./tiles.ts";

type Level = keyof typeof plans;
const { cross, tower, chalet, pavilion } = mountain;
const stone = tone(0xb7a994), trim = tone(0xe0d6c2), iron = tone(0x393c3c), timber = tone(0x503a2d);
const steel = tone(0x858688), white = tone(0xf0eee6), red = tone(0xb84432), windowBlue = tone(0x314655);
const sides = [-1, 1];

/** The same footprints survive simplification with slightly different bounds. Only match a whole envelope. */
function footprint(t: Tile, x: number, z: number, width: number, depth: number) {
  for (let b = 0, r = 0, k = 0; b < t.floor.length; b++) {
    const start = k, end = start + t.corners[r];
    for (let n = 0; n < t.rings[b]; n++) k += t.corners[r++];
    if (Math.abs(t.x[start] / 10 - x) > width / 2 + 3 || Math.abs(t.z[start] / 10 - z) > depth / 2 + 3) continue;
    const xs = t.x.subarray(start, end), zs = t.z.subarray(start, end);
    const fits = (a: Int16Array, centre: number, span: number) =>
      Math.abs(Math.min(...a) / 10 - centre + span / 2) < 3 && Math.abs(Math.max(...a) / 10 - centre - span / 2) < 3;
    if (fits(xs, x, width) && fits(zs, z, depth)) return { b, xs, zs };
  }
}

/** Both the initial ground texture and the sharper repaint use the outdoor rink as paving. */
export function paveRink(tile: Tile, kind: Level, i: number, j: number) {
  const size = plans[kind].size[0], x = 1800.4 - i * size, z = 5185.6 - j * size;
  if (kind === "far" || x < 0 || z < 0 || x >= size || z >= size) return;
  const rink = footprint(tile, x, z, 77, 58);
  if (!rink) return;
  tile.pavedRings = Uint16Array.of(...tile.pavedRings, rink.xs.length);
  const append = (a: Int16Array, b: Int16Array) => {
    const out = new Int16Array(a.length + b.length);
    out.set(a);
    out.set(b, a.length);
    return out;
  };
  tile.pavedX = append(tile.pavedX, rink.xs);
  tile.pavedZ = append(tile.pavedZ, rink.zs);
  return rink.b;
}

/** The terrace straddles two tiles. Grade the walking surface and its normal samples on both sides. */
function terraceLevel(tile: Tile, west: number, north: number) {
  const stride = Math.sqrt(tile.heights.length), rim = (stride - 65) / 2;
  for (let k = 0; k < tile.heights.length; k++) {
    const x = west + (k % stride - rim) * 8 - 2695.7;
    const z = north + (Math.floor(k / stride) - rim) * 8 - 4596.1;
    const distance = Math.hypot(x, z);
    if (distance < 36) tile.heights[k] += Math.round((14460 - tile.heights[k]) * Math.min(1, (36 - distance) / 10));
  }
}

export function royal(tile: Tile, kind: Level, i: number, j: number) {
  if (kind === "far") return;
  const size = plans[kind].size[0], west = i * size, north = j * size, near = kind === "near";
  if (near && i === 5 && (j === 8 || j === 9)) terraceLevel(tile, west, north);
  const here = ({ x, z }: { x: number; z: number }) => x >= west && x < west + size && z >= north && z < north + size;
  if (!here(cross) && !here(tower) && !here(chalet) && !here(pavilion)) return;
  const p = new Pieces(near ? 0.02 : 0.08), replaced = new Set<number>();
  const replace = (b?: number) => { if (b !== undefined) replaced.add(b); };
  const set = ({ x, z }: { x: number; z: number }, y: number, ux = 0.805, uz = -0.594) => {
    const a = x - west, b = z - north;
    p.of(0, 0, near ? 0 : Math.floor(a / 512) + 4 * Math.floor(b / 512));
    p.stand(a, y, b, ux, uz);
  };
  let footing;
  if (here(cross)) {
    if (near) footing = base(cross, 1.9, 1.4);
    set(cross, 172.1);
    summitCross(p, near);
  }
  if (here(tower)) {
    if (near) footing = base(tower, 8.4, 8.4);
    set(tower, 176);
    transmitter(p, near);
  }
  if (here(chalet)) {
    replace(footprint(tile, chalet.x - west, chalet.z - north, 61, 55)?.b);
    set(chalet, 148.6);
    hall(p, near);
    if (near) lookout(p);
  }
  const rink = paveRink(tile, kind, i, j);
  replace(rink);
  if (here(pavilion)) {
    replace(footprint(tile, pavilion.x - west, pavilion.z - north, 35, 36)?.b);
    set(pavilion, 115.3, -0.49, -0.872);
    lakeside(p, near);
  }
  return { shape: p.shape(), replaced, rink, footing };
}

function base({ x, z }: { x: number; z: number }, a: number, b: number) {
  const corner = (u: number, v: number): Point => [x + u * 0.805 + v * 0.594, z - u * 0.594 + v * 0.805];
  return { rings: [[corner(-a, -b), corner(a, -b), corner(a, b), corner(-a, b)]] };
}

/** Two crossing strips keep a narrow steel member visible from any direction. */
function beam(p: Pieces, a: Spot, b: Spot, radius: number, colour: Tone, stuff: number = stuffs.plain) {
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
  const strip = (u: number, v: number, w: number) => {
    const r = radius / Math.hypot(u, v, w);
    const edge = ([x, y, z]: Spot, s: number): Spot => [x + s * u * r, y + s * v * r, z + s * w * r];
    p.face([edge(a, 1), edge(b, 1), edge(b, -1), edge(a, -1)], colour, stuff);
  };
  if (x || z) {
    strip(-z, 0, x);
    strip(x * y, -x * x - z * z, z * y);
  } else {
    strip(1, 0, 0);
    strip(0, 0, 1);
  }
}

function summitCross(p: Pieces, near: boolean) {
  const light = tone(0xf6f7ff);
  if (!near) {
    p.box(-1, 1, -2, 30, -0.8, 0.8, steel, stuffs.beacon);
    p.box(-5, 5, 21, 23, -0.85, 0.85, steel, stuffs.beacon);
    return;
  }
  for (const x of [-1.5, -0.5, 0.5, 1.5]) for (const z of sides) {
    p.box(x - 0.36, x + 0.36, -1.4, 0.8, z - 0.36, z + 0.36, stone);
    beam(p, [x, 0.8, z], [Math.sign(x), 4, z], 0.11, steel);
  }
  for (const s of sides) {
    for (const t of sides) {
      p.box(s - 0.09, s + 0.09, 0.8, 30, t - 0.09, t + 0.09, steel);
      beam(p, [-5, 22 + s, t], [5, 22 + s, t], 0.12, steel);
      for (let y = 1; y < 30; y += 2) {
        const top = Math.min(y + 2, 30);
        beam(p, [s, y, t], [-s, top, t], 0.051, iron);
        beam(p, [s, y, t], [s, top, -t], 0.051, iron);
        if (t === 1) {
          beam(p, [-1, y, s], [1, y, s], 0.09, steel);
          beam(p, [s, y, -1], [s, y, 1], 0.09, steel);
        }
      }
      for (const x of [-5, -3, 1, 3]) beam(p, [x, 22 + s, t], [x + 2, 22 - s, t], 0.06, steel);
      for (const x of [-5, -3, 3, 5]) beam(p, [x, 22 + s, t], [x, 22 + s, -t], 0.085, steel);
      const led = (a: number, b: number, c: number, d: number) =>
        beam(p, [a, b, t * 1.15], [c, d, t * 1.15], 0.104, light, stuffs.beacon);
      led(s, 2, s, 21);
      led(s, 23, s, 30);
      led(s, 21, 5 * s, 21);
      led(s, 23, 5 * s, 23);
      led(5 * s, 21, 5 * s, 23);
    }
    for (const y of [2, 30]) beam(p, [-1, y, 1.15 * s], [1, y, 1.15 * s], 0.12, light, stuffs.beacon);
  }
  p.box(-1.18, 1.18, 29.82, 30, -1.18, 1.18, steel);
}

function transmitter(p: Pieces, near: boolean) {
  const radius = (y: number) => 2.6 + Math.max(0, 27 - y) * 0.19;
  for (let y = 0; y < 84; y += 6) {
    const a = radius(y), b = radius(y + 6), metal = Math.floor(y / 12) % 2 ? white : red;
    for (const s of sides) for (const t of sides) {
      const foot: Spot = [s * a, y, t * a];
      if (!y) p.box(s * a - 0.7, s * a + 0.7, -2, 1.4, t * a - 0.7, t * a + 0.7, stone);
      beam(p, foot, [s * b, y + 6, t * b], near ? 0.24 : 0.48, metal);
      if (near) {
        beam(p, foot, [-s * b, y + 6, t * b], 0.105, metal);
        beam(p, foot, [s * b, y + 6, -t * b], 0.105, metal);
        if (s === 1) beam(p, foot, [-a, y, t * a], 0.14, steel);
        if (t === 1) beam(p, foot, [s * a, y, -a], 0.14, steel);
      }
    }
  }
  p.box(-1, 1, -2, 84, -1, 1, iron);
  for (const y of [24, 29, 83]) p.box(-4.8, 4.8, y, y + 1, -4.8, 4.8, red);
  if (near) {
    for (const s of sides) for (const t of sides) {
      const z = t * 5, y = 24 + s * 2;
      const dish: Spot[] = [];
      for (let k = 0; k < 12; k++) {
        const angle = Math.PI * k / 6;
        dish.push([s * 4 + 1.34 * Math.sin(angle), y + 1.34 * Math.cos(angle), z]);
      }
      p.face(dish, white);
      beam(p, [s * 4, y, z], [s * 3, y, t * 3], 0.25, steel);
      for (let h = 32; h < 82; h += 3) beam(p, [s * 2.6, h, t * 2.6], [s * 3.5, h, t * 3.5], 0.14, steel);
    }
  }
  for (const s of sides) for (const t of sides) {
    const x = 3.6 * s, z = 3.6 * t, top = 106 + 3 * s + 2 * t;
    p.box(x - 0.4, x + 0.4, 84, top, z - 0.4, z + 0.4, steel);
    for (let y = top - 14; y < top; y += 6) p.box(x - 0.45, x + 0.45, y, y + 2, z - 0.45, z + 0.45, red);
    p.box(x - 0.48, x + 0.48, top, top + 0.9, z - 0.48, z + 0.48, red, stuffs.beacon);
  }
}

/** A segmental arch over glazed doors, with stone voussoirs and a timber transom. */
function arcade(p: Pieces, x: number, width: number) {
  const arch = (step: number, outside: boolean): Spot => {
    const a = step * 0.22;
    const r = width / Math.sin(0.88) + (outside ? 0.37 : 0);
    return [x + r * Math.sin(a), 3.5 + r * Math.cos(a) - width / Math.tan(0.88), 12.93];
  };
  const outline: Spot[] = [[x - width, 0, 12.93], [x + width, 0, 12.93]];
  for (let k = 4; k >= -4; k--) {
    outline.push(arch(k, false));
    if (k > -4) p.face([arch(k, false), arch(k, true), arch(k - 1, true), arch(k - 1, false)], k % 2 ? trim : stone);
  }
  p.face(outline, windowBlue, stuffs.glass);
  for (const s of sides) {
    const a = x + s * (width + 0.19);
    p.box(a - 0.19, a + 0.19, 0, 3.52, 12.8, 13.04, trim);
    p.box(a - 0.25, a + 0.25, 3.3, 3.56, 12.8, 13.1, stone);
  }
  p.box(x - width, x + width, 3.06, 3.27, 12.94, 13.09, timber);
  p.box(x - width, x + width, 0, 0.63, 12.94, 13.04, timber);
  for (let k = -3; k <= 3; k++) {
    const [a, y] = arch(k, false);
    p.box(a - 0.055, a + 0.055, 0.04, y, 12.94, 13.06, timber);
  }
}

function hall(p: Pieces, near: boolean) {
  const clay = tone(0x924e38), ridge = tone(0xa55e43), masonry = tone(0xb3a38e);
  p.box(-28.2, 28.2, -4.4, 7.6, -12.8, 12.8, masonry, stuffs.fieldstone);
  p.box(-30.4, 30.4, 7.4, 7.9, -14.9, 14.9, timber);
  for (const s of sides) {
    const z = s * 15.2;
    p.face([[-30.7 * s, 7.9, z], [30.7 * s, 7.9, z], [15.5 * s, 14.6, 0], [-15.5 * s, 14.6, 0]], clay);
    p.face([[30.7 * s, 7.9, z], [30.7 * s, 7.9, -z], [15.5 * s, 14.6, 0]], clay);
    const end = 13 * s;
    p.face([[0, 13.9, -19.6], [end, 8.2, -19.6], [end, 8.2, -2], [0, 13.9, -2]], clay);
    beam(p, [0, 13.9, -19.6], [end, 8.2, -19.6], 0.28, timber);
  }
  p.box(-12, 12, -2.2, 8.4, -18.4, -9, masonry, stuffs.fieldstone);
  p.face([[-12, 8.4, -18.4], [0, 13.68, -18.4], [12, 8.4, -18.4]], masonry, stuffs.fieldstone);
  if (!near) return;
  p.box(-1.7, 1.7, 12, 15.6, -2, -0.5, masonry, stuffs.fieldstone);
  p.box(-1.86, 1.86, 15.6, 15.84, -2.1, -0.4, iron);
  for (const x of [-1, 0, 1]) p.box(x - 0.25, x + 0.25, 15.84, 16.28, -1.5, -1, steel);
  beam(p, [-15.5, 14.62, 0], [15.5, 14.62, 0], 0.18, ridge);
  for (const s of sides) {
    for (let x = -29; x <= 29; x += 1) {
      const length = Math.min(15.2, 30.7 - Math.abs(x));
      beam(p, [x, 7.94, 15.2 * s], [x, 7.94 + 6.7 * length / 15.2, (15.2 - length) * s], 0.055, ridge);
    }
    for (let z = -9; z <= 9; z += 4.5) {
      const x = s * 28.26;
      p.box(x - 0.1, x + 0.1, 1.35, 4.95, z - 1.1, z + 1.1, trim);
      p.box(x - 0.14, x + 0.14, 1.62, 4.64, z - 0.88, z + 0.88, windowBlue, stuffs.glass);
      beam(p, [x + s * 0.18, 1.5, z], [x + s * 0.18, 4.7, z], 0.075, timber);
    }
    for (const x of [4, 8, 17, 23]) {
      const z = x < 12 ? -18.4 : -12.8;
      for (const y of x < 12 ? [0.6, 5] : [0.6]) {
        if (x === 4 && y === 5) continue;
        const a = s * x;
        p.box(a - 1.68, a + 1.68, y, y + 3.1, z - 0.12, z, trim);
        p.box(a - 1.41, a + 1.41, y + 0.27, y + 2.83, z - 0.19, z, windowBlue, stuffs.glass);
        for (const dx of [-0.47, 0.47]) p.box(a + dx - 0.06, a + dx + 0.06, y, y + 3, z - 0.24, z, timber);
      }
    }
    for (const x of [1.3, 3.6]) {
      const a = x * s;
      p.box(a - 0.73, a + 0.73, 5, 7.75, -18.69, -18.35, timber);
    }
    for (const x of [17.5, 23.5]) {
      const a = s * x;
      p.box(a - 0.09, a + 0.09, -2.5, 12, 24, 24.18, white);
      p.box(a - 0.32, a + 0.32, -2.6, -1.2, 23.8, 24.4, stone);
    }
  }
  for (const radius of [1.27, 0.93]) {
    const ring: Spot[] = [];
    for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8;
      ring.push([radius * Math.cos(a), 10 + radius * Math.sin(a), -18.8 + radius / 5]);
    }
    p.face(ring.reverse(), radius > 1 ? trim : iron);
  }
  for (const s of sides) {
    const a = s * 0.97;
    p.box(a - 0.79, a + 0.79, -1, 3.7, -18.6, -18.4, timber);
    p.box(a - 0.6, a + 0.6, 1.68, 3.41, -18.7, -18.6, windowBlue, stuffs.glass);
  }
  for (let k = -4; k <= 4; k++) arcade(p, k * 6.35, Math.abs(k) === 4 ? 1.36 : 2.04);
  for (let x = -22.225; x < 23; x += 6.35) {
    p.box(x - 0.43, x + 0.43, 0, 3.78, 12.81, 12.99, trim);
    p.box(x - 0.29, x + 0.29, 0.82, 3.6, 13, 13.07, windowBlue, stuffs.glass);
    p.box(x - 0.21, x + 0.21, 5.45, 7.6, 12.78, 13.5, timber);
    beam(p, [x, 5.38, 13.25], [x, 7.5, 14.8], 0.17, timber);
    p.box(x - 0.19, x + 0.19, 3.66, 4.12, 13.06, 13.38, trim, stuffs.lamp);
  }
  p.box(-28.5, 28.5, -3.4, 0, 12.65, 16.8, trim, stuffs.kerb);
  for (const s of sides) {
    const centre = 22 * s;
    for (let k = 0; k < 3; k++) {
      const z = 16.8 + k * 2.6, y = -0.45 - k * 0.66;
      p.box(centre - 5.95, centre + 5.95, -3.7, y, z, z + 2.6, masonry, stuffs.fieldstone);
      p.box(centre - 6, centre + 6, y, y + 0.17, z, z + 2.66, trim);
      p.box(centre - 5.7, centre + 5.7, y + 0.17, y + 0.45, z + 0.38, z + 2.19, tone(0x4c713b));
      for (let n = -5; n <= 5; n++)
        p.box(centre + n - 0.3, centre + n + 0.3, y + 0.44, y + 0.63, z + 1.4, z + 2.1, n % 2 ? tone(0xa33944) : trim);
    }
  }
  for (let k = 0; k < 14; k++) {
    const z = 16.8 + k * 0.62;
    p.box(-16, 16, -3, -0.17 * (k + 1), z, z + 0.62, k % 2 ? trim : stone, stuffs.kerb);
  }
}

const landing = [[24.5, -2.33, 28], [30, -2.98, 26], [34.5, -3.72, 22], [41, -3.95, 17]];

/** The walk, stairs and terrace in the chalet's frame. */
export function lookoutHeight(x: number, z: number) {
  const dx = x - chalet.x, dz = z - chalet.z;
  const u = Math.abs(dx * 0.805 - dz * 0.594), v = dx * 0.594 + dz * 0.805;
  if (Math.hypot(u, v - 54.5) <= 20) return 144.68;
  if (u <= 16 && v >= 16.8 && v < 24.5) return 148.6 - 0.17 * (1 + Math.floor((v - 16.8) / 0.62));
  for (let k = 1; k < landing.length; k++) {
    const [a, high, wide] = landing[k - 1], [b, low, thin] = landing[k];
    const t = (v - a) / (b - a);
    if (t >= 0 && t <= 1 && u <= wide + (thin - wide) * t) return 148.6 + high + (low - high) * t;
  }
}

function lookout(p: Pieces) {
  const at = (a: number, radius: number, y: number): Spot =>
    [radius * Math.sin(a), y, 54.5 + radius * Math.cos(a)];
  const pavement = tone(0xcdbfaa);
  // Sloping landing between the foot of the steps and the circular terrace.
  const rows = landing;
  for (let k = 1; k < rows.length; k++) {
    const [z, y, w] = rows[k - 1], [end, low, half] = rows[k];
    p.face([[-half, low, end], [half, low, end], [w, y, z], [-w, y, z]], pavement, stuffs.paving);
    for (const s of sides)
      p.face([[s * half, low, end], [s * w, y, z], [s * w, y - 2, z], [s * half, low - 2, end]], stone);
  }
  for (const s of sides) {
    const x = s * 18;
    p.box(x - 0.16, x + 0.16, -3.6, 1.5, 28, 28.26, iron);
    for (const dx of [-0.51, 0.51]) {
      beam(p, [x, 0.4, 28.13], [x + dx, 1.13, 28.13], 0.078, iron);
      p.box(x + dx - 0.21, x + dx + 0.21, 1.12, 1.66, 27.92, 28.34, trim, stuffs.lamp);
    }
  }
  for (let k = -24; k < 24; k++) {
    const a = k * Math.PI / 24, b = (k + 1) * Math.PI / 24;
    p.face([[0, -3.92, 54.5], at(a, 18.6, -3.92), at(b, 18.6, -3.92)], pavement, stuffs.paving);
    p.face([at(a, 18.6, -3.92), at(a, 20, -3.92), at(b, 20, -3.92), at(b, 18.6, -3.92)], trim);
    if (k < -14 || k >= 14) continue;
    p.face([at(a, 20, -7), at(b, 20, -7), at(b, 20, -3.92), at(a, 20, -3.92)], stone);
    for (const y of [-3.8, -2.85]) {
      beam(p, at(a, 19.8, y), at(b, 19.8, y), 0.19, trim);
    }
    for (let n = 0; n < 6; n++) {
      const [x, , z] = at(a + n * (b - a) / 6, 19.8, 0), r = n === 0 ? 0.24 : 0.085;
      p.box(x - r, x + r, -3.92, -2.84, z - r, z + r, stone);
    }
    if (k % 6 === 0) {
      const [x, , z] = at(a, 19.2, 0);
      p.box(x - 0.1, x + 0.1, -3.92, 0.45, z - 0.1, z + 0.1, iron);
      p.box(x - 0.28, x + 0.28, 0.45, 1.15, z - 0.28, z + 0.28, trim, stuffs.lamp);
      p.box(x - 0.35, x + 0.35, 1.15, 1.33, z - 0.35, z + 0.35, iron);
    }
  }
}

/** A folded plate on three glazed bays. The upper storey opens onto the hillside at the back. */
function lakeside(p: Pieces, near: boolean) {
  const concrete = tone(0xe2dfcd), fascia = tone(0x4e8784), glass = tone(0x385d70);
  p.box(-16.7, 13.3, -2, 3.8, -6, 9, windowBlue, stuffs.glass);
  p.box(-18, 14.6, 3.74, 4.18, -7, 12.7, concrete);
  p.box(-11.6, 10, -1, 7.7, -12, -5, concrete);
  p.box(-16.7, 13.3, 4.18, 8.46, -6, 10.8, glass, stuffs.glass);
  const peak = (x: number) => 8.5 + 2.1 * (1 - Math.abs(((x + 26.7) % 10) - 5) / 5);
  for (let k = -1; k <= 6; k++) {
    const a = -16.7 + (k === -1 ? -2.3 : 5 * k), b = k === 6 ? 15.6 : -16.7 + 5 * (k + 1);
    const y = peak(a), h = peak(b);
    for (const d of [0, 0.38]) {
      const plate: Spot[] = [[a, y + d, 14], [b, h + d, 14], [b, h + d, -8], [a, y + d, -8]];
      p.face(d ? plate : plate.reverse(), concrete);
    }
    for (const z of [-8, 14]) p.face([[a, y, z], [b, h, z], [b, h + 0.38, z], [a, y + 0.38, z]], fascia);
  }
  for (const x of [-11.7, -1.7, 8.3]) {
    for (const z of [-6, 10.8]) p.face([[x - 5, 8.46, z], [x + 5, 8.46, z], [x, 10.61, z]], glass, stuffs.glass);
    p.box(x - 3.9, x + 1.8, 0.45, 3.34, 9, 9.13, tone(0xc8441a));
  }
  if (!near) return;
  for (let k = 0; k <= 24; k++) {
    const x = -16.7 + k * 1.25, r = k % 8 === 0 ? 0.21 : 0.045;
    for (const z of [-6, 10.8]) p.box(x - r, x + r, 4.15, peak(x), z - 0.08, z + 0.08, concrete);
    if (k % 8 === 0) p.box(x - 0.3, x + 0.3, -1, 3.8, 10.6, 11.2, concrete);
    if (k % 8 === 6 || k % 8 === 7) p.box(x - 0.09, x + 0.09, 0, 3.78, 9, 9.16, white);
  }
  for (const y of [5.2, 6.9, 8.45]) p.box(-16.7, 13.3, y, y + 0.075, 10.8, 10.94, concrete);
  for (const x of [-16.7, 13.3]) {
    for (let z = -6; z < 11; z += 1.4) p.box(x - 0.085, x + 0.085, 4.1, 8.52, z, z + 0.13, concrete);
  }
  p.box(-18, 14.6, 4.14, 5.24, 12.4, 12.49, iron, stuffs.rail);
  p.box(-18, 14.6, 5.24, 5.34, 12.35, 12.54, iron);
  for (let k = 0; k < 3; k++) p.box(-18, 14.6, -1, 0.54 - 0.17 * k, 8.8 + k * 2, 10.8 + k * 2, concrete, stuffs.kerb);
}
