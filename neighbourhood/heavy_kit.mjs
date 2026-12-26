/**
 * What the heavy vehicles are drawn with: sheets of metal on which windows, stripes and seams are
 * laid out as crisp shapes, boxes, tubes, wheels and letters. In metres: x ahead, y up, z to the right.
 */
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { parts } from "../street/app/villeray/carModels.ts";
import { unstack } from "../street/app/villeray/unstack.ts";

const require = createRequire(new URL("../street/package.json", import.meta.url));
const { ShapeUtils, Vector2 } = await import(require.resolve("three"));
const letters = JSON.parse(readFileSync(new URL("heavy_letters.json", import.meta.url)));

/** A part in one of the fixed colours of `tones.ts`, which only some of its kind may wear. */
export const toned = (part, tone = 0, variant = 0) => part + 32 * (tone + 32 * variant);
export const partOf = (kind) => kind & 31;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const l = Math.hypot(...a) || 1;
  return a.map((v) => v / l);
};
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** Numbers from one to another in steps no longer than this. */
export const steps = (from, to, long) => {
  const n = Math.max(1, Math.ceil(Math.abs(to - from) / long - 1e-6));
  return Array.from({ length: n + 1 }, (_, i) => mix(from, to, i / n));
};
export const merged = (...lists) =>
  [...new Set(lists.flat().map((v) => Math.round(v * 1e5) / 1e5))]
    .sort((a, b) => a - b)
    .filter((v, i, all) => !i || v - all[i - 1] > 0.004);

// ---------------------------------------------------------------- shapes on a sheet

export const rect = (x0, x1, y0, y1) => [
  [Math.min(x0, x1), Math.min(y0, y1)],
  [Math.max(x0, x1), Math.min(y0, y1)],
  [Math.max(x0, x1), Math.max(y0, y1)],
  [Math.min(x0, x1), Math.max(y0, y1)],
];
/** With round corners. */
export function round(x0, x1, y0, y1, r, n = 3) {
  if (n < 1) return rect(x0, x1, y0, y1);
  const [a, b, c, d] = [Math.min(x0, x1), Math.max(x0, x1), Math.min(y0, y1), Math.max(y0, y1)];
  const corner = (x, y, from) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const t = ((from + i / n) * Math.PI) / 2;
      return [x + Math.cos(t) * r, y + Math.sin(t) * r];
    });
  return [...corner(b - r, d - r, 0), ...corner(a + r, d - r, 1), ...corner(a + r, c + r, 2), ...corner(b - r, c + r, 3)];
}
export const disc = (x, y, r, n = 16, ry = r) =>
  Array.from({ length: n }, (_, i) => {
    const t = ((i + 0.5) / n) * 2 * Math.PI;
    return [x + (Math.cos(t) * r) / Math.cos(Math.PI / n), y + (Math.sin(t) * ry) / Math.cos(Math.PI / n)];
  });
const areaOf = (p) => p.reduce((s, [x, y], i) => s + x * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * y, 0) / 2;
const snap = (v) => Math.round(v * 1e5) / 1e5;
const tidy = (p) => {
  const out = p.map((v) => v.map(snap)).filter((v, i, all) => v[0] !== all.at(i - 1)[0] || v[1] !== all.at(i - 1)[1]);
  return out.length > 2 && Math.abs(areaOf(out)) > 2e-7 ? out : undefined;
};
/** What of a convex shape lies left of a line, and what right of it. */
function halved(shape, a, b) {
  const nx = a[1] - b[1],
    ny = b[0] - a[0],
    long = Math.hypot(nx, ny) || 1;
  const off = shape.map(([x, y]) => ((x - a[0]) * nx + (y - a[1]) * ny) / long).map((d) => (Math.abs(d) < 2e-5 ? 0 : d));
  const left = [],
    right = [];
  shape.forEach((p, i) => {
    const j = (i + 1) % shape.length,
      q = shape[j];
    if (off[i] >= 0) left.push(p);
    if (off[i] <= 0) right.push(p);
    if (off[i] * off[j] < 0) {
      const t = off[i] / (off[i] - off[j]),
        c = [mix(p[0], q[0], t), mix(p[1], q[1], t)];
      left.push(c);
      right.push(c);
    }
  });
  return [off.some((d) => d > 0) && tidy(left), off.some((d) => d < 0) && tidy(right)];
}
/** Lays a convex shape over what is there. */
function painted(cells, shape, kind) {
  const around = areaOf(shape) < 0 ? shape.toReversed() : shape;
  const low = [0, 1].map((k) => Math.min(...around.map((p) => p[k]))),
    high = [0, 1].map((k) => Math.max(...around.map((p) => p[k])));
  return cells.flatMap((cell) => {
    if ([0, 1].some((k) => cell.shape.every((p) => p[k] <= low[k]) || cell.shape.every((p) => p[k] >= high[k]))) return [cell];
    let within = cell.shape;
    const rest = [];
    for (let i = 0; i < around.length && within; i++) {
      const [inner, outer] = halved(within, around[i], around[(i + 1) % around.length]);
      if (outer) rest.push({ shape: outer, kind: cell.kind });
      within = inner;
    }
    return within ? [...rest, { shape: within, kind }] : [cell];
  });
}
/** The triangles of cells that share an edge meet in the same points along it. */
function triangles(cells) {
  const spots = new Map();
  const size = 0.25,
    name = (x, y) => `${Math.floor(x / size)},${Math.floor(y / size)}`;
  for (const { shape } of cells)
    for (const [x, y] of shape) {
      const key = name(x, y);
      if (!spots.has(key)) spots.set(key, new Map());
      spots.get(key).set(`${x},${y}`, [x, y]);
    }
  const between = (a, b) => {
    const found = [];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let i = Math.floor((Math.min(a[0], b[0]) - 1e-4) / size); i <= Math.floor((Math.max(a[0], b[0]) + 1e-4) / size); i++)
      for (let j = Math.floor((Math.min(a[1], b[1]) - 1e-4) / size); j <= Math.floor((Math.max(a[1], b[1]) + 1e-4) / size); j++)
        for (const p of spots.get(`${i},${j}`)?.values() ?? []) {
          const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / long / long;
          if (t * long < 3e-5 || (1 - t) * long < 3e-5) continue;
          const off = Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / long;
          if (off < 4e-5) found.push([t, p]);
        }
    return found.sort((m, n) => m[0] - n[0]).map(([, p]) => p);
  };
  return cells.flatMap(({ shape, kind }) => {
    const own = areaOf(shape) < 0 ? shape.toReversed() : shape;
    let ring = own.flatMap((p, i) => [p, ...between(p, own[(i + 1) % own.length])]);
    const out = [];
    while (ring.length > 3) {
      // The ear with the widest smallest angle comes off first, so that no sliver stays behind.
      let best = -1,
        most = 1e-7;
      for (let i = 0; i < ring.length; i++) {
        const [a, b, c] = [ring.at(i - 1), ring[i], ring[(i + 1) % ring.length]];
        const area = areaOf([a, b, c]);
        if (area < 1e-9) continue;
        const long = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]), Math.hypot(b[0] - c[0], b[1] - c[1]), Math.hypot(a[0] - c[0], a[1] - c[1]));
        // What is left must not fall flat.
        const left = ring.filter((_, k) => k !== i);
        const good = area / long / long + (Math.abs(areaOf(left)) < 1e-9 ? -1 : 0);
        if (good > most) [best, most] = [i, good];
      }
      if (best < 0) break;
      out.push({ corners: [ring.at(best - 1), ring[best], ring[(best + 1) % ring.length]], kind });
      ring = ring.filter((_, k) => k !== best);
    }
    if (ring.length === 3 && areaOf(ring) > 1e-10) out.push({ corners: ring, kind });
    return out;
  });
}

// ---------------------------------------------------------------- a drawing

export class Drawing {
  /** From 0, far away, to 4, right beside it. */
  constructor(detail) {
    this.detail = detail;
    this.pieces = { half: [], own: [], inside: [], wheel: [], rear: [] };
    this.into = "half";
    this.warp = undefined;
  }
  /** One of several numbers by detail, from the least. Those that are missing repeat the last. */
  by(...values) {
    return values[Math.min(this.detail, values.length - 1)];
  }
  /** Does something for one piece of the drawing. */
  on(piece, make) {
    const before = this.into;
    this.into = piece;
    make();
    this.into = before;
    return this;
  }
  /** Moves everything that is drawn meanwhile. */
  moved(warp, make) {
    const before = this.warp;
    this.warp = before ? (p) => before(warp(p)) : warp;
    make();
    this.warp = before;
    return this;
  }
  triangle(corners, normals, kind) {
    this.pieces[this.into].push({ corners, normals, kind });
  }
  /** One flat face with any number of corners around it. */
  face(corners, kind, normals) {
    const placed = this.warp ? corners.map(this.warp) : corners;
    let n = [0, 0, 0];
    for (let k = 1; k < placed.length - 1; k++) n = add(n, cross(sub(placed[k], placed[0]), sub(placed[k + 1], placed[0])));
    n = unit(n);
    for (let k = 1; k < placed.length - 1; k++)
      this.triangle([placed[0], placed[k], placed[k + 1]], normals ? [normals[0], normals[k], normals[k + 1]] : [n, n, n], kind);
  }
  /**
   * A sheet of metal: `map` says where a point (u, v) of it lies. It is cut along `us` and `vs`,
   * and then the shapes of `paint` are laid on it, each [shape, kind]. Without a kind it is a hole.
   */
  sheet({ map, us, vs, kind, paint = [], flip = false }) {
    let cells = [];
    for (let i = 1; i < us.length; i++)
      for (let j = 1; j < vs.length; j++) cells.push({ shape: rect(us[i - 1], us[i], vs[j - 1], vs[j]).map((p) => p.map(snap)), kind });
    for (const [shape, over] of paint) if (shape) cells = painted(cells, shape, over);
    const at = (u, v) => {
      const p = map(u, v);
      return this.warp ? this.warp(p) : p;
    };
    const known = new Map();
    const look = ([u, v]) => {
      const key = `${u},${v}`;
      if (!known.has(key)) {
        const e = 0.004;
        const n = unit(cross(sub(at(u + e, v), at(u - e, v)), sub(at(u, v + e), at(u, v - e))));
        known.set(key, [at(u, v), flip ? n.map((c) => -c) : n]);
      }
      return known.get(key);
    };
    for (const { corners, kind: own } of triangles(cells.filter((c) => c.kind !== undefined && c.kind !== null))) {
      const three = (flip ? corners.toReversed() : corners).map(look);
      this.triangle(three.map((t) => t[0]), three.map((t) => t[1]), own);
    }
  }
  /** A box, with its edges cut off by `cut`. `without` names sides that nobody sees: x X y Y z Z. */
  box([x0, x1], [y0, y1], [z0, z1], kind, { cut = 0, without = "" } = {}) {
    const c = this.detail > 1 ? Math.min(cut, (x1 - x0) / 2.01, (y1 - y0) / 2.01, (z1 - z0) / 2.01) : 0;
    // One half of something that goes on across the middle has no edge there.
    if (!z0 && without.includes("z")) z0 -= c;
    const lo = [x0, y0, z0],
      hi = [x1, y1, z1];
    const names = ["xX", "yY", "zZ"];
    const point = (signs, flat) => signs.map((s, k) => (s ? hi[k] - (k === flat ? 0 : c) : lo[k] + (k === flat ? 0 : c)));
    for (let axis = 0; axis < 3; axis++) {
      const [b, d] = [(axis + 1) % 3, (axis + 2) % 3];
      for (const s of [0, 1]) {
        if (without.includes(names[axis][s])) continue;
        const ring = [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ].map(([p, q]) => {
          const signs = [0, 0, 0];
          signs[axis] = s;
          signs[b] = p;
          signs[d] = q;
          return point(signs, axis);
        });
        this.face(s ? ring : ring.toReversed(), kind);
      }
      if (!c) continue;
      for (const p of [0, 1])
        for (const q of [0, 1]) {
          // The edge along this axis, between the two sides it joins.
          const ends = [0, 1].map((s) => {
            const signs = [0, 0, 0];
            signs[axis] = s;
            signs[b] = p;
            signs[d] = q;
            return [point(signs, b), point(signs, d)];
          });
          const ring = [ends[0][0], ends[1][0], ends[1][1], ends[0][1]];
          this.face(p === q ? ring.toReversed() : ring, kind);
        }
    }
    if (c)
      for (let n = 0; n < 8; n++) {
        const signs = [n & 1, (n >> 1) & 1, n >> 2];
        const ring = [0, 1, 2].map((k) => point(signs, k));
        this.face((signs[0] + signs[1] + signs[2]) % 2 ? ring : ring.toReversed(), kind);
      }
  }
  /** A flat shape in the plane across an axis, drawn out along it. Corners are [a, b] of the two others, in the order x y z. */
  prism(shape, axis, from, to, kind, { caps = "ab", side = kind, smooth = false } = {}) {
    const [a, b] = [0, 1, 2].filter((k) => k !== axis);
    const ring = (axis === 1 ? -1 : 1) * areaOf(shape) < 0 ? shape.toReversed() : shape;
    const at = ([p, q], along) => {
      const out = [0, 0, 0];
      out[axis] = along;
      out[a] = p;
      out[b] = q;
      return out;
    };
    const flat = ring.map((p) => new Vector2(...p));
    const [low, high] = [Math.min(from, to), Math.max(from, to)];
    const facing = [0, 0, 0];
    facing[axis] = 1;
    for (const three of ShapeUtils.triangulateShape(flat, [])) {
      const own = three.map((i) => ring[i]);
      const turnedRight = cross(sub(at(own[1], 0), at(own[0], 0)), sub(at(own[2], 0), at(own[0], 0)))[axis] > 0;
      if (caps.includes("b")) this.face((turnedRight ? own : own.toReversed()).map((p) => at(p, high)), kind);
      if (caps.includes("a")) this.face((turnedRight ? own.toReversed() : own).map((p) => at(p, low)), kind);
    }
    if (side === null) return;
    const count = ring.length;
    const across = ring.map((p, i) => {
      const q = ring[(i + 1) % count];
      return unit(cross(sub(at(q, 0), at(p, 0)), facing));
    });
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % count];
      const quad = [at(p, low), at(q, low), at(q, high), at(p, high)];
      const outward = cross(sub(quad[1], quad[0]), sub(quad[3], quad[0]));
      const right = outward.reduce((s, v, k) => s + v * across[i][k], 0) > 0;
      const one = smooth ? unit(add(across.at(i - 1), across[i])) : across[i],
        two = smooth ? unit(add(across[i], across[(i + 1) % count])) : across[i];
      const own = [one, two, two, one];
      this.face(right ? quad : quad.toReversed(), side, smooth && !this.warp ? (right ? own : own.toReversed()) : undefined);
    });
  }
  /** Something turned on a lathe: [how far along, how far out, kind of the band that begins here]. */
  lathe(profile, centre, axis, sides, { sharp = false } = {}) {
    const [a, b] = [(axis + 1) % 3, (axis + 2) % 3];
    const at = (along, out, t) => {
      const p = [...centre];
      p[axis] += along;
      p[a] += Math.cos(t) * out;
      p[b] += Math.sin(t) * out;
      return p;
    };
    const slope = (k) => {
      const [p, q] = [profile[k], profile[k + 1]];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      // Outwards for a profile that runs along the axis.
      return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l];
    };
    const way = ([along, out], t) => {
      const n = [0, 0, 0];
      n[axis] = along;
      n[a] = Math.cos(t) * out;
      n[b] = Math.sin(t) * out;
      return n;
    };
    for (let k = 0; k < profile.length - 1; k++) {
      const kind = profile[k][2];
      if (kind === undefined || kind === null) continue;
      const own = slope(k);
      const blend = (m) => {
        if (sharp || m < 0 || m >= profile.length - 1) return own;
        const other = slope(m);
        return own[0] * other[0] + own[1] * other[1] > 0.55 ? unit([own[0] + other[0], own[1] + other[1]]) : own;
      };
      const [n0, n1] = [blend(k - 1), blend(k + 1)];
      for (let i = 0; i < sides; i++) {
        const [s, t] = [(i / sides) * 2 * Math.PI, ((i + 1) / sides) * 2 * Math.PI];
        const [p, q] = [profile[k], profile[k + 1]];
        const ring = [
          [at(p[0], p[1], s), way(n0, s)],
          [at(q[0], q[1], s), way(n1, s)],
          [at(q[0], q[1], t), way(n1, t)],
          [at(p[0], p[1], t), way(n0, t)],
        ].toReversed();
        const kept = ring.filter((r, m) => Math.hypot(...sub(r[0], ring.at(m - 1)[0])) > 1e-6);
        if (kept.length > 2) this.face(kept.map((r) => r[0]), kind, this.warp ? undefined : kept.map((r) => r[1]));
      }
    }
  }
  /** A round bar between two places along an axis. */
  bar(axis, [from, to], centre, r, kind, sides = this.by(4, 6, 8, 10, 14), end = r) {
    const mid = [...centre];
    mid[axis] = 0;
    this.lathe([[from, 0, kind], [from, r, kind], [to, end, kind], [to, 0]], mid, axis, sides);
  }
  /** A bent pipe through some places. */
  tube(points, r, kind, sides = this.by(3, 3, 4, 5, 6)) {
    const rings = points.map((p, i) => {
      const along = unit(sub(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]));
      const u = unit(cross(along, Math.abs(along[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0])),
        v = cross(along, u);
      return Array.from({ length: sides }, (_, k) => {
        const t = (k / sides) * 2 * Math.PI;
        const n = add(u.map((c) => c * Math.cos(t)), v, Math.sin(t));
        return [add(p, n, r), n];
      });
    });
    for (let i = 1; i < rings.length; i++)
      for (let k = 0; k < sides; k++) {
        const j = (k + 1) % sides;
        const quad = [rings[i - 1][k], rings[i - 1][j], rings[i][j], rings[i][k]];
        this.face(quad.map((q) => q[0]), kind, this.warp ? undefined : quad.map((q) => q[1]));
      }
    for (const [ring, back] of [[rings[0], true], [rings.at(-1), false]]) this.face((back ? ring.toReversed() : ring).map((q) => q[0]), kind);
  }
  /** Letters flat in the plane of `right` and `up`, `size` metres from one line to the next, from their middle, left or right. */
  text(words, { at, right, up, size, kind, place = "middle", narrow = 1 }) {
    const wide = [...words].reduce((sum, c) => sum + (letters[c] ?? letters[" "])[0], 0) * size * narrow;
    let along = place === "middle" ? -wide / 2 : place === "right" ? -wide : 0;
    const n = unit(cross(right, up));
    for (const c of words) {
      const [step, drawn] = letters[c] ?? letters[" "];
      const rings = this.detail > 2 ? drawn : drawn.map((ring) => coarser(ring, 0.014));
      const outer = rings.filter((r) => areaOf(r) < 0),
        inner = rings.filter((r) => areaOf(r) > 0);
      for (const ring of outer) {
        const holds = ([x, y]) =>
          ring.reduce((odd, [ax, ay], i) => {
            const [bx, by] = ring.at(i - 1);
            return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !odd : odd;
          }, false);
        const holes = inner.filter((h) => holds(h[0]));
        const [shape, own] = [ring.toReversed(), holes.map((h) => h.toReversed())].map((r) => r);
        const all = [shape, ...own].flat();
        for (const three of ShapeUtils.triangulateShape(shape.map((p) => new Vector2(...p)), own.map((h) => h.map((p) => new Vector2(...p))))) {
          const flat = three.map((i) => all[i]);
          const placed = (areaOf(flat) > 0 ? flat : flat.toReversed()).map(([x, y]) =>
            add(add(at, right, along + x * size * narrow), up, (y - 0.35) * size),
          );
          const own = this.warp ? placed.map(this.warp) : placed;
          this.triangle(own, [n, n, n], kind);
        }
      }
      along += step * size * narrow;
    }
    return wide;
  }
  /** Words in the dots of a display, `step` metres from dot to dot. Returns how many dots wide they are. */
  dots(words, { at, right, up, step, kind }) {
    const columns = dotted(words);
    const n = unit(cross(right, up));
    const wide = columns.length;
    const fine = this.detail > 2;
    const lay = (x0, x1, y0, y1) => {
      const gap = fine ? 0.13 : 0.02;
      const corners = [
        [x0 + gap, y0 + gap],
        [x1 - gap, y0 + gap],
        [x1 - gap, y1 - gap],
        [x0 + gap, y1 - gap],
      ].map(([x, y]) => add(add(at, right, (x - wide / 2) * step), up, (y - 3.5) * step));
      this.face(corners, kind, [n, n, n, n]);
    };
    if (fine) columns.forEach((column, x) => column.forEach((on, y) => on && lay(x, x + 1, 6 - y, 7 - y)));
    else
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < wide; x++) {
          if (!columns[x][y]) continue;
          const from = x;
          while (columns[x + 1]?.[y]) x++;
          lay(from, x + 1, 6 - y, 7 - y);
        }
    return wide;
  }
  /** Brings faces of different parts apart that lie in one plane, where they would flicker. */
  settle() {
    const { half, own, inside, wheel, rear } = this.pieces;
    // The other side stands here too, so that what lies across the middle meets both.
    const other = half.map(({ corners, kind }) => ({ corners: [0, 2, 1].map((k) => [corners[k][0], corners[k][1], -corners[k][2]]), kind }));
    for (const list of [[...half, ...own, ...inside, ...other], wheel, rear]) {
      const at = Float32Array.from(list.flatMap(({ corners }) => corners.flat())),
        from = at.slice();
      unstack(at, list.length, (t) => list[t].kind);
      const moved = (t, k) => [0, 1, 2].map((i) => at[9 * t + 3 * k + i] - from[9 * t + 3 * k + i]);
      list.forEach((one, t) => {
        one.corners = one.corners.map((p, k) => add(p, moved(t, k)));
      });
      if (list === wheel || list === rear) continue;
      // Both sides are stored as one, which stands out as far as the further of the two.
      half.forEach((one, t) => {
        const mine = moved(t, 0),
          [x, y, z] = moved(list.length - other.length + t, 0);
        if (Math.hypot(x, y, z) > Math.hypot(...mine) + 1e-5) one.corners = one.corners.map((p) => add(add(p, mine, -1), [x, y, -z]));
      });
    }
  }
  /** The pieces as meshes. Corners that share a place, a normal and a part are one. */
  meshes() {
    this.settle();
    return Object.fromEntries(
      Object.entries(this.pieces).map(([name, list]) => {
        const at = new Map(),
          points = [],
          normals = [],
          kinds = [],
          index = [];
        for (const { corners, normals: facing, kind } of list) {
          const three = corners.map((p, k) => {
            const key = [...p.map((v) => Math.round(v * 8000)), ...facing[k].map((v) => Math.round(v * 40)), kind].join();
            if (!at.has(key)) {
              at.set(key, kinds.length);
              points.push(...p);
              normals.push(...facing[k]);
              kinds.push(kind);
            }
            return at.get(key);
          });
          if (three[0] !== three[1] && three[1] !== three[2] && three[0] !== three[2]) index.push(...three);
        }
        return [
          name,
          { points: Float32Array.from(points), normals: Float32Array.from(normals), kinds: Uint16Array.from(kinds), index: Uint32Array.from(index) },
        ];
      }),
    );
  }
}

/** A closed outline without the points that lie within `off` of a line between their neighbours. */
function coarser(ring, off) {
  const keep = (from, to) => {
    const [a, b] = [ring[from], ring[to % ring.length]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let far = off,
      at = 0;
    for (let i = from + 1; i < to; i++) {
      const [x, y] = [ring[i][0] - a[0], ring[i][1] - a[1]];
      const away = Math.abs(x * (b[1] - a[1]) - y * (b[0] - a[0])) / long;
      if (away > far) [far, at] = [away, i];
    }
    return at ? [...keep(from, at), ...keep(at, to)] : [a];
  };
  const away = ring.map(([x, y]) => Math.hypot(x - ring[0][0], y - ring[0][1]));
  const half = away.indexOf(Math.max(...away));
  const line = [...keep(0, half), ...keep(half, ring.length)];
  return line.length > 2 ? line : ring;
}

/** Letters of a display, five dots wide and seven tall, one row below the line. */
const font = {
  " ": "000 000 000 000 000 000 000 000", "-": "000 000 000 111 000 000 000 000",
  0: "01110 10001 10011 10101 11001 10001 01110 00000", 1: "010 110 010 010 010 010 111 000",
  3: "11111 00010 00100 00010 00001 10001 01110 00000", 5: "11111 10000 11110 00001 00001 10001 01110 00000",
  9: "01110 10001 10001 01111 00001 00010 01100 00000",
  S: "01111 10000 10000 01110 00001 00001 11110 00000", D: "11100 10010 10001 10001 10001 10010 11100 00000",
  L: "10000 10000 10000 10000 10000 10000 11111 00000", J: "00111 00010 00010 00010 00010 10010 01100 00000",
  V: "10001 10001 10001 10001 10001 01010 00100 00000",
  a: "00000 00000 01110 00001 01111 10001 01111 00000", e: "00000 00000 01110 10001 11111 10000 01110 00000",
  i: "010 000 110 010 010 010 111 000", l: "110 010 010 010 010 010 111 000", n: "00000 00000 10110 11001 10001 10001 10001 00000",
  r: "0000 0000 1011 1100 1000 1000 1000 0000", s: "00000 00000 01110 10000 01110 00001 11110 00000", t: "0100 0100 1110 0100 0100 0101 0010 0000",
  u: "00000 00000 10001 10001 10001 10011 01101 00000", y: "00000 00000 10001 10001 01111 00001 01110 00000",
};
function dotted(words) {
  return [...words].flatMap((c, k) => {
    const rows = font[c].split(" ");
    const own = Array.from({ length: rows[0].length }, (_, x) => rows.map((row) => row[x] === "1"));
    return k ? [rows.map(() => false), ...own] : own;
  });
}

// ---------------------------------------------------------------- a body with round corners

/**
 * The hull of a bus, a cab or a box: a wall that goes around it from the middle of its front along
 * the right side to the middle of its back, and over into the roof. Its outline may change with the height.
 * Places on it are (u, v): `front(z)`, `side(x)` and `back(z)` give u, and v is the height up to the eaves.
 */
export function hull({ front, back, half, bottom, eaves, bulge = 0, behind = 0, corner = 0.2, rear = corner, dome = 0.2, crown = 0, blend = 1, level = bottom }) {
  const fixed = (f) => (typeof f === "function" ? f : () => f);
  const [ahead, astern, wide] = [front, back, half].map(fixed);
  const H = wide(level),
    turn = (corner * Math.PI) / 2,
    turnBack = (rear * Math.PI) / 2;
  const X0 = ahead(level) - bulge - corner,
    X1 = astern(level) + behind + rear;
  const a = H - corner,
    b = a + turn,
    c = b + (X0 - X1),
    d = c + turnBack,
    e = d + H - rear;
  const rise = (dome * Math.PI) / 2,
    top = eaves + rise;
  function map(u, v) {
    // Over the eaves the wall leans in, until it lies flat.
    const t = clamp((v - eaves) / dome, 0, Math.PI / 2 + 0.03);
    const y = v < eaves ? v : eaves + dome * Math.sin(t),
      inset = v < eaves ? 0 : dome * (1 - Math.cos(t));
    const h = wide(y) - inset,
      fx = ahead(y) - inset,
      bx = astern(y) + inset;
    const [r, q] = [Math.max(0.01, corner - inset * 0.6), Math.max(0.01, rear - inset * 0.6)];
    if (u <= a) {
      const z = (u / a) * (h - r);
      return [fx - bulge * (z / h) ** 2, y, z];
    }
    if (u < b) {
      const s = (u - a) / corner,
        z = h - r + r * Math.sin(s);
      return [fx - bulge * (z / h) ** 2 - r * (1 - Math.cos(s)), y, z];
    }
    if (u <= c) {
      const x = X0 - (u - b);
      const near = clamp((x - (X0 - blend)) / blend),
        far = clamp((X1 + blend - x) / blend);
      return [x + (fx - bulge - r - X0) * near + (bx + behind + q - X1) * far, y, h];
    }
    if (u < d) {
      const s = (d - u) / rear,
        z = h - q + q * Math.sin(s);
      return [bx + behind * (z / h) ** 2 + q * (1 - Math.cos(s)), y, z];
    }
    const z = clamp((e - u) / (H - rear), -0.1) * (h - q);
    return [bx + behind * (z / h) ** 2, y, z];
  }
  const it = {
    map,
    top,
    X0,
    X1,
    H,
    /** The ends of its parts: the middle, around the front corner, along the side, around the back. */
    ends: { a, b, c, d, e },
    front: (z) => z,
    side: (x) => b + (X0 - x),
    back: (z) => e - z,
    /** The place above a spot of the wall, for what is fixed to it, a little `off` it. */
    at(u, v, off = 0) {
      const p = map(u, v);
      if (!off) return p;
      const n = unit(cross(sub(map(u + 0.004, v), map(u - 0.004, v)), sub(map(u, v + 0.004), map(u, v - 0.004))));
      return add(p, n, -off);
    },
    /** Draws the wall and the roof into a drawing. */
    draw(pen, { kind, roof = kind, paint = [], us = [], vs = [], step = pen.by(4, 2.4, 1.1, 0.7, 0.45), high = pen.by(4, 4, 1.2, 0.8, 0.5), from = 0, to = e, side = 1, lid = true, turnsAt = pen.by(1, 2, 3, 4, 6), over = pen.by(1, 2, 3, 4, 6) }) {
      const inside = (list) => list.filter((u) => u >= from - 1e-6 && u <= to + 1e-6);
      const arc = (p, q) => Array.from({ length: turnsAt + 1 }, (_, i) => mix(p, q, i / turnsAt));
      const cut = merged(inside([...steps(0, a, Math.min(step, bulge ? pen.by(2, 0.7, 0.45, 0.3, 0.2) : step)), ...arc(a, b), ...steps(b, c, step), ...arc(c, d), ...steps(d, e, step), from, to, ...us]));
      const levels = merged([...steps(bottom, eaves, high), ...vs, ...(dome > 0.002 ? Array.from({ length: over + 1 }, (_, i) => mix(eaves, top, i / over)) : [eaves])]);
      const mirrored = (p) => [p[0], p[1], p[2] * side];
      pen.sheet({ map: (u, v) => mirrored(map(u, v)), us: cut, vs: levels, kind, paint, flip: side > 0 });
      if (!lid) return;
      // The flat of the roof, from the wall to the middle.
      const rim = cut.map((u) => map(u, top));
      const [tail, nose] = [map(e, top)[0], map(0, top)[0]];
      const reach = Math.min(H * 0.7, (nose - tail) * 0.45);
      // A wall that ends along the side keeps its roof up to there.
      const low = to <= c ? map(to, top)[0] : tail + reach,
        up = from >= b ? map(from, top)[0] : Math.max(low, nose - reach);
      const rows = pen.by(1, 1, 2, 2, 3);
      const spot = ([x, y, z], k) => {
        const share = k / rows,
          own = z * (1 - share),
          h = map(b, top)[2];
        return [mix(x, clamp(x, low, up), share), y + crown * (1 - (own / h) ** 2) - crown * (1 - (z / h) ** 2) * (1 - share), own];
      };
      for (let i = 1; i < rim.length; i++)
        for (let k = 0; k < rows; k++) {
          const quad = [spot(rim[i - 1], k), spot(rim[i], k), spot(rim[i], k + 1), spot(rim[i - 1], k + 1)].map(mirrored);
          const ring = quad.filter((p, n) => Math.hypot(...sub(p, quad.at(n - 1))) > 1e-6);
          if (ring.length < 3) continue;
          const lean = (p) => unit([0, 1, (2 * crown * p[2]) / H / H]);
          const own = side > 0 ? ring.toReversed() : ring;
          pen.face(own, roof, pen.warp ? undefined : own.map(lean));
        }
    },
  };
  return it;
}
export { parts, add, sub, unit, cross };
