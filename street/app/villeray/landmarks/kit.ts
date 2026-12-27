import * as T from "three";
import { unstack } from "../unstack.ts";
import { kindIndex, underRoof, type Kind } from "./finishes.ts";

// Plan and wall coordinates are in metres. In plan, u runs to the right along
// the front as seen from the street and v runs out towards it. y is up.
export type P2 = [number, number];
export type P3 = [number, number, number];
export type Finish = readonly [kind: Kind, color: string];

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: P3, b: P3): P3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: P3): P3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const rad = Math.PI / 180;

/** A wall plane: a runs to the right, b up and d out of the wall. */
export class Frame {
  o: P3;
  r: P3;
  n: P3;
  up: P3;
  constructor(o: P3, r: P3, n: P3, up: P3 = [0, 1, 0]) {
    this.o = o;
    this.r = r;
    this.n = n;
    this.up = up;
  }
  at(a: number, b: number, d = 0): P3 {
    const { o, r, n, up } = this;
    return [0, 1, 2].map(
      (i) => o[i] + r[i] * a + up[i] * b + n[i] * d,
    ) as P3;
  }
  dir(a: number, b: number, d: number): P3 {
    const { r, n, up } = this;
    return [0, 1, 2].map((i) => r[i] * a + up[i] * b + n[i] * d) as P3;
  }
  move(a: number, b: number, d = 0) {
    return new Frame(this.at(a, b, d), this.r, this.n, this.up);
  }
  /** The same spot, turned to the right around the vertical. */
  turn(degrees: number) {
    const c = Math.cos(degrees * rad),
      s = Math.sin(degrees * rad);
    return new Frame(this.o, this.dir(c, 0, -s), this.dir(s, 0, c), this.up);
  }
}
/** A wall at (u, v) that faces the street when turned by 0, the right at 90 and the rear at 180. */
export const facing = (u: number, v: number, degrees = 0, y = 0) =>
  new Frame([u, y, v], [1, 0, 0], [0, 0, 1]).turn(degrees);
/** A wall from its left end to its right end as seen from outside. */
export function between([u, v]: P2, [s, t]: P2, y = 0) {
  const l = Math.hypot(s - u, t - v);
  const r: P3 = [(s - u) / l, 0, (t - v) / l];
  return new Frame([u, y, v], r, [-r[2], 0, r[0]]);
}
export const reach = ([u, v]: P2, [s, t]: P2) => Math.hypot(s - u, t - v);
/** The four walls of a rectangle in plan, each from its centre, with half its width. */
export const around = (u: number, v: number, w: number, d: number, y = 0) =>
  [0, 90, 180, 270].map((turn, i) => {
    const half = i % 2 ? w / 2 : d / 2;
    return {
      wall: facing(u, v, turn, y).move(0, 0, half),
      half: i % 2 ? d / 2 : w / 2,
      turn,
    };
  });

const area = (loop: P2[]) =>
  loop.reduce((sum, [x, y], i) => {
    const [u, v] = loop[(i + 1) % loop.length];
    return sum + x * v - u * y;
  }, 0) / 2;
const turning = (loop: P2[]) => (area(loop) < 0 ? [...loop].reverse() : loop);
export const rect = (x0: number, y0: number, x1: number, y1: number): P2[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
export type Head = "flat" | "round" | "pointed" | "segment";
/** An opening from its lower left corner up over its head to its lower right corner. */
export function arch(
  x: number,
  y0: number,
  w: number,
  h: number,
  head: Head = "round",
  segments = 18,
): P2[] {
  const r = w / 2,
    path: P2[] = [[x - r, y0]];
  if (head === "flat") path.push([x - r, y0 + h], [x + r, y0 + h]);
  if (head === "round")
    for (let i = 0; i <= segments; i++) {
      const t = Math.PI * (1 - i / segments);
      path.push([x + r * Math.cos(t), y0 + h - r + r * Math.sin(t)]);
    }
  if (head === "pointed") {
    // Each side is struck from the opposite springing.
    const half = Math.max(2, Math.round(segments / 2)),
      spring = y0 + h - w * Math.sin(Math.PI / 3);
    for (let i = 0; i <= half; i++) {
      const t = (Math.PI / 3) * (i / half);
      path.push([x + r - w * Math.cos(t), spring + w * Math.sin(t)]);
    }
    for (let i = half - 1; i >= 0; i--) {
      const t = (Math.PI / 3) * (i / half);
      path.push([x - r + w * Math.cos(t), spring + w * Math.sin(t)]);
    }
  }
  if (head === "segment") {
    const rise = w * 0.16,
      R = (r * r + rise * rise) / (2 * rise),
      t0 = Math.asin(r / R);
    for (let i = 0; i <= segments; i++) {
      const t = -t0 + (2 * t0 * i) / segments;
      path.push([x + R * Math.sin(t), y0 + h - R + R * Math.cos(t)]);
    }
  }
  path.push([x + r, y0]);
  return path.filter(
    (p, i) => !i || Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) > 1e-4,
  );
}
export const circle = (x: number, y: number, r: number, segments = 40): P2[] =>
  Array.from({ length: segments }, (_, i) => {
    const t = (2 * Math.PI * i) / segments;
    return [x + r * Math.cos(t), y + r * Math.sin(t)];
  });
/** The loop moved in by d everywhere, or out when d is negative. */
export function inset(loop: P2[], d: number, closed = true): P2[] {
  const ring = closed ? turning(loop) : loop;
  const n = ring.length;
  return ring.map((p, i) => {
    const before = ring[(i + n - 1) % n],
      after = ring[(i + 1) % n];
    const normal = (a: P2, b: P2): P2 => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    };
    let a = normal(before, p),
      b = normal(p, after);
    if (!closed && !i) a = b;
    if (!closed && i === n - 1) b = a;
    const k = d / Math.max(0.3, 1 + a[0] * b[0] + a[1] * b[1]);
    return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k];
  });
}

export type Glazing = {
  /** What fills the opening. */
  glass?: Finish;
  /** The frame and its bars. */
  frame?: Finish;
  frameWidth?: number;
  columns?: number;
  rows?: number;
  bar?: number;
  /** A band of small round panes along the edge. */
  border?: number;
};
export type Opening = Glazing & {
  loop: P2[];
  depth?: number;
  reveal?: Finish;
  sill?: { finish: Finish; out?: number; h?: number; wide?: number };
  /** Leaves the hole open, for belfries and porches. */
  open?: boolean;
};

const crease = Math.cos(38 * rad);

/** A stretch of fence between two posts, and its corners among those of the model. */
export type Stretch = { a: P2; b: P2; tall: number; stuff: "iron" | "boards"; first: number; many: number };

/** Collects the surfaces of one building at one level of detail: 0 close by, 1 across a park, 2 from the air. */
export class Kit {
  level: number;
  /** Height of the ground above the building's own zero. */
  ground: (u: number, v: number) => number;
  #roofed = false;
  /** The fences that a car can break out of the model. */
  fences: Stretch[] = [];
  #panes: { points: P3[]; color: string }[] = [];
  #size = 0;
  #position = new Float32Array(1 << 16);
  #normal = new Int8Array(1 << 16);
  #uv = new Float32Array(1 << 16);
  #finish = new Uint8Array(1 << 16);
  #paint = new Map<string, [number, number, number]>();
  constructor(level = 0, ground: (u: number, v: number) => number = () => 0) {
    this.level = level;
    this.ground = ground;
  }
  get fine() {
    return this.level === 0;
  }
  get far() {
    return this.level === 2;
  }
  get triangles() {
    return this.#size / 3;
  }
  /** Draws a stretch of fence that can break out of the model by itself. */
  fence(a: P2, b: P2, tall: number, stuff: Stretch["stuff"], draw: () => void) {
    const first = this.#size;
    draw();
    if (this.#size > first) this.fences.push({ a, b, tall, stuff, first, many: this.#size - first });
  }
  /** A sheet of clear glass, seen from both sides. It lets the sun through and casts no shadow. */
  pane(points: P3[], color: string) {
    this.#panes.push({ points, color });
  }
  /** What is drawn here stands under a roof, where no snow comes. */
  sheltered(draw: () => void) {
    const before = this.#roofed;
    this.#roofed = true;
    draw();
    this.#roofed = before;
  }
  /** Fewer sides from further away. */
  sides(n: number) {
    return this.level === 0
      ? n
      : Math.max(this.level === 1 ? 6 : 4, Math.round(n / (this.level === 1 ? 2.2 : 4)));
  }
  #dye(color: string) {
    let found = this.#paint.get(color);
    if (!found) {
      const c = new T.Color(color);
      found = [c.r, c.g, c.b].map((v) =>
        Math.round(Math.sqrt(Math.min(1, v)) * 255),
      ) as [number, number, number];
      this.#paint.set(color, found);
    }
    return found;
  }
  vertex(p: P3, n: P3, u: number, v: number, [kind, color]: Finish) {
    const i = this.#size++;
    if (4 * i + 4 > this.#normal.length) {
      const grown = <A extends Float32Array | Int8Array | Uint8Array>(a: A) => {
        const more = new (a.constructor as new (n: number) => A)(a.length * 2);
        more.set(a);
        return more;
      };
      this.#position = grown(this.#position);
      this.#normal = grown(this.#normal);
      this.#uv = grown(this.#uv);
      this.#finish = grown(this.#finish);
    }
    this.#position.set(p, 3 * i);
    for (let k = 0; k < 3; k++) this.#normal[4 * i + k] = Math.round(n[k] * 127);
    this.#uv[2 * i] = u;
    this.#uv[2 * i + 1] = v;
    this.#finish.set(this.#dye(color), 4 * i);
    this.#finish[4 * i + 3] = kindIndex[kind] + (this.#roofed ? underRoof : 0);
  }
  /** Four corners, counterclockwise from outside, with normals and wall coordinates. */
  quad(p: P3[], n: P3[], uv: P2[], f: Finish) {
    const flat = (a: P3, b: P3) => Math.hypot(...sub(a, b)) < 1e-5;
    if (!flat(p[0], p[1]) && !flat(p[1], p[2]))
      for (const i of [0, 1, 2]) this.vertex(p[i], n[i], ...uv[i], f);
    if (!flat(p[2], p[3]) && !flat(p[3], p[0]))
      for (const i of [0, 2, 3]) this.vertex(p[i], n[i], ...uv[i], f);
  }
  /** A flat polygon anywhere. Its grain runs up the slope. */
  face(points: P3[], f: Finish, shift = 0, across?: P3) {
    const n: P3 = [0, 0, 0];
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length];
      n[0] += (p[1] - q[1]) * (p[2] + q[2]);
      n[1] += (p[2] - q[2]) * (p[0] + q[0]);
      n[2] += (p[0] - q[0]) * (p[1] + q[1]);
    });
    const normal = unit(n);
    const level: P3 = across ?? [normal[2], 0, -normal[0]];
    const r: P3 = Math.hypot(...level) < 1e-3 ? [1, 0, 0] : unit(level);
    const up = cross(normal, r);
    const flat = points.map((p): P2 => [dot(p, r), dot(p, up)]);
    for (const t of T.ShapeUtils.triangulateShape(
      flat.map(([x, y]) => new T.Vector2(x, y)),
      [],
    ))
      this.#triangle(t, points, flat, normal, f, shift);
  }
  #triangle(
    t: number[],
    points: P3[],
    flat: P2[],
    normal: P3,
    f: Finish,
    shift = 0,
  ) {
    const [a, b, c] = t.map((i) => flat[i]);
    const wound =
      (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]) > 0
        ? t
        : [t[0], t[2], t[1]];
    for (const i of wound)
      this.vertex(points[i], normal, flat[i][0] + shift, flat[i][1], f);
  }
  /** A flat part of a wall with holes in it, d in front of the frame. */
  panel(frame: Frame, loop: P2[], f: Finish, d = 0, holes: P2[][] = []) {
    const v = (list: P2[]) => list.map(([x, y]) => new T.Vector2(x, y));
    const outer = turning(loop);
    const flat = [outer, ...holes].flat();
    const points = flat.map(([a, b]) => frame.at(a, b, d));
    const base = dot(frame.o, frame.r),
      rise = frame.o[1];
    const uv = flat.map(([a, b]): P2 => [a + base, b + rise]);
    for (const t of T.ShapeUtils.triangulateShape(v(outer), holes.map(v)))
      this.#triangle(t, points, uv, frame.n, f);
  }
  /** The edge of a plate or the sides of a hole, from depth d0 out to d1. */
  rim(
    frame: Frame,
    path: P2[],
    d0: number,
    d1: number,
    f: Finish,
    { inward = false, closed = true, along = false } = {},
  ) {
    const loop = closed ? turning(path) : path;
    const n = loop.length,
      count = closed ? n : n - 1;
    const s = inward ? -1 : 1;
    const edge = (i: number): P2 => {
      const a = loop[(i + n) % n],
        b = loop[(i + 1 + n) % n],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [((b[1] - a[1]) / l) * s, (-(b[0] - a[0]) / l) * s];
    };
    const soft = (own: P2, other: P2): P2 => {
      if (own[0] * other[0] + own[1] * other[1] < crease) return own;
      const l = Math.hypot(own[0] + other[0], own[1] + other[1]);
      return [(own[0] + other[0]) / l, (own[1] + other[1]) / l];
    };
    let run = 0;
    const base = dot(frame.o, frame.r);
    for (let i = 0; i < count; i++) {
      const a = loop[i],
        b = loop[(i + 1) % n],
        own = edge(i);
      const na = closed || i ? soft(own, edge(i - 1)) : own,
        nb = closed || i < count - 1 ? soft(own, edge(i + 1)) : own;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const corners = [
        frame.at(...a, d1),
        frame.at(...a, d0),
        frame.at(...b, d0),
        frame.at(...b, d1),
      ];
      const normals = [na, na, nb, nb].map(([x, y]) => frame.dir(x, y, 0));
      // Upright sides keep the courses of the wall level.
      const upright = !along && Math.abs(b[0] - a[0]) < Math.abs(b[1] - a[1]);
      const uv: P2[] = upright
        ? [
            [base + d1, a[1] + frame.o[1]],
            [base + d0, a[1] + frame.o[1]],
            [base + d0, b[1] + frame.o[1]],
            [base + d1, b[1] + frame.o[1]],
          ]
        : [
            [run, d1],
            [run, d0],
            [run + l, d0],
            [run + l, d1],
          ];
      if (inward) {
        corners.reverse();
        normals.reverse();
        uv.reverse();
      }
      this.quad(corners, normals, uv, f);
      run += l;
    }
  }
  /** A plate of stone or wood with a softened edge. */
  slab(
    frame: Frame,
    path: P2[],
    d0: number,
    d1: number,
    f: Finish,
    { bevel = 0.02, holes = [] as P2[][], back = false } = {},
  ) {
    const loop = turning(path);
    const soft = this.fine && bevel ? Math.min(bevel, (d1 - d0) * 0.45) : 0;
    const top = soft ? inset(loop, soft) : loop;
    this.panel(frame, top, f, d1, holes);
    if (back)
      this.panel(
        new Frame(frame.o, frame.dir(-1, 0, 0), frame.dir(0, 0, -1), frame.up),
        loop.map(([a, b]) => [-a, b]),
        f,
        -d0,
      );
    this.rim(frame, loop, d0, d1 - soft, f);
    if (soft)
      loop.forEach((a, i) => {
        const j = (i + 1) % loop.length,
          b = loop[j];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const n = unit(frame.dir((b[1] - a[1]) / l, -(b[0] - a[0]) / l, 1));
        this.quad(
          [
            frame.at(...a, d1 - soft),
            frame.at(...b, d1 - soft),
            frame.at(...top[j], d1),
            frame.at(...top[i], d1),
          ],
          [n, n, n, n],
          [a, b, top[j], top[i]],
          f,
        );
      });
    for (const hole of holes) this.rim(frame, hole, d0, d1, f, { inward: true });
  }
  /** A block with its centre line at a, standing from b0 to b1 and d0 to d1 in front of the wall. */
  block(
    frame: Frame,
    a: number,
    w: number,
    b0: number,
    b1: number,
    d0: number,
    d1: number,
    f: Finish,
    bevel = 0.02,
  ) {
    this.slab(frame, rect(a - w / 2, b0, a + w / 2, b1), d0, d1, f, { bevel });
  }
  /** Glass with its frame and bars, set back in an opening. */
  glazing(
    frame: Frame,
    path: P2[],
    d: number,
    {
      glass = ["glass", "#26323a"],
      frame: wood = ["paint", "#2f3a38"],
      frameWidth = 0.07,
      columns = 1,
      rows = 1,
      bar = 0.045,
      border = 0,
    }: Glazing,
  ) {
    const loop = turning(path);
    this.panel(frame, loop, glass, d);
    if (this.far) return;
    const ring = (outer: P2[], width: number, out: number) => {
      const inner = inset(outer, width);
      this.panel(frame, outer, wood, d + out, [inner]);
      if (this.fine) this.rim(frame, inner, d, d + out, wood, { inward: true });
    };
    ring(loop, frameWidth, 0.06);
    const field = border ? inset(loop, border) : loop;
    if (border) ring(field, bar, 0.05);
    const xs = field.map((p) => p[0]),
      ys = field.map((p) => p[1]);
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)],
      [y0, y1] = [Math.min(...ys), Math.max(...ys)];
    // Where a line across the opening meets its edge.
    const span = (axis: 0 | 1, at: number) => {
      const hits: number[] = [];
      field.forEach((a, i) => {
        const b = field[(i + 1) % field.length];
        if (a[axis] > at !== b[axis] > at)
          hits.push(
            a[1 - axis] +
              ((b[1 - axis] - a[1 - axis]) * (at - a[axis])) /
                (b[axis] - a[axis]),
          );
      });
      return [Math.min(...hits), Math.max(...hits)];
    };
    const strip = (l: number, b: number, r: number, t: number) =>
      this.fine
        ? this.slab(frame, rect(l, b, r, t), d, d + 0.045, wood, { bevel: 0 })
        : this.panel(frame, rect(l, b, r, t), wood, d + 0.045);
    for (let i = 1; i < columns; i++) {
      const x = x0 + ((x1 - x0) * i) / columns,
        [b, t] = span(0, x);
      strip(x - bar / 2, b, x + bar / 2, t);
    }
    for (let i = 1; i < rows; i++) {
      const y = y0 + ((y1 - y0) * i) / rows,
        [l, r] = span(1, y);
      strip(l, y - bar / 2, r, y + bar / 2);
    }
    if (border && this.fine) {
      const middle = inset(loop, border / 2);
      const lengths = middle.map((p, i) => reach(p, middle[(i + 1) % middle.length]));
      const whole = lengths.reduce((a, b) => a + b, 0);
      const count = Math.round(whole / (border * 0.92));
      let i = 0,
        from = 0;
      for (let k = 0; k < count; k++) {
        const s = (whole * (k + 0.5)) / count;
        while (from + lengths[i] < s) from += lengths[i++];
        const t = (s - from) / lengths[i],
          p = middle[i],
          q = middle[(i + 1) % middle.length];
        const c = circle(
          p[0] + (q[0] - p[0]) * t,
          p[1] + (q[1] - p[1]) * t,
          border * 0.45,
          14,
        );
        this.panel(frame, c, wood, d + 0.03, [inset(c, bar * 0.6)]);
      }
    }
  }
  /** A wall with deep openings. */
  wall(frame: Frame, loop: P2[], f: Finish, openings: Opening[] = []) {
    const holes = openings.map((o) => turning(o.loop));
    this.panel(frame, loop, f, 0, holes);
    openings.forEach((o, i) => this.opening(frame, { ...o, loop: holes[i] }, f));
  }
  /** The reveal, the sill and the glass of one opening. */
  opening(frame: Frame, o: Opening, f: Finish) {
    const depth = o.depth ?? 0.3;
    this.rim(frame, o.loop, -depth, 0, o.reveal ?? f, { inward: true });
    if (!o.open) this.glazing(frame, o.loop, -depth, o);
    if (o.sill && !this.far) {
      const xs = o.loop.map((p) => p[0]),
        y = Math.min(...o.loop.map((p) => p[1]));
      const { finish, out = 0.09, h = 0.16, wide = 0.12 } = o.sill;
      this.slab(
        frame,
        rect(Math.min(...xs) - wide, y - h, Math.max(...xs) + wide, y + 0.02),
        -depth,
        out,
        finish,
      );
    }
  }
  /** A band of stone that follows an arch from width `inner` to `outer` beyond the opening. */
  band(
    frame: Frame,
    path: P2[],
    inner: number,
    outer: number,
    d0: number,
    d1: number,
    f: Finish,
    { closed = false, bevel = 0.03 } = {},
  ) {
    const line = closed ? turning(path) : path;
    // An arch runs clockwise over its head, a closed ring counterclockwise.
    const out = closed ? -1 : 1;
    const soft = this.fine ? Math.min(bevel, (outer - inner) * 0.3) : 0;
    const a = inset(line, inner * out, closed),
      b = inset(line, outer * out, closed),
      c = soft ? inset(line, (inner + soft) * out, closed) : a,
      e = soft ? inset(line, (outer - soft) * out, closed) : b;
    const n = line.length,
      count = closed ? n : n - 1;
    let run = 0;
    const front = frame.n;
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % n;
      const l = reach(line[i], line[j]);
      const strip = (p: P2[], q: P2[], dp: number, dq: number, normals: P3[]) => {
        const corners = [
          frame.at(...p[i], dp),
          frame.at(...q[i], dq),
          frame.at(...q[j], dq),
          frame.at(...p[j], dp),
        ];
        const uv: P2[] = [
          [run, 0.05],
          [run, outer - inner],
          [run + l, outer - inner],
          [run + l, 0.05],
        ];
        if (!closed) {
          corners.reverse();
          uv.reverse();
          normals = [...normals].reverse();
        }
        this.quad(corners, normals, uv, f);
      };
      const away = (k: number) => {
        const x = b[k][0] - a[k][0],
          y = b[k][1] - a[k][1],
          r = Math.hypot(x, y);
        return [x / r, y / r] as P2;
      };
      const [p, q] = [away(i), away(j)];
      const tilted = (s: number, w: number) =>
        [p, p, q, q].map(([x, y]) => unit(frame.dir(x * s, y * s, w)));
      strip(c, e, d1, d1, [front, front, front, front]);
      if (soft) {
        strip(a, c, d1 - soft, d1, tilted(-1, 1));
        strip(e, b, d1, d1 - soft, tilted(1, 1));
      }
      if (this.far) {
        run += l;
        continue;
      }
      strip(a, a.map((s) => s) as P2[], d0, d1 - soft, tilted(-1, 0));
      strip(b, b.map((s) => s) as P2[], d1 - soft, d0, tilted(1, 0));
      run += l;
    }
    if (!closed && !this.far)
      for (const k of [0, n - 1]) {
        const corners = [
          frame.at(...a[k], d0),
          frame.at(...b[k], d0),
          frame.at(...b[k], d1),
          frame.at(...a[k], d1),
        ];
        this.face(k ? corners : corners.reverse(), f);
      }
  }
  /**
   * A moulding along walls in plan, from left to right as seen from outside. The profile goes
   * from bottom to top as [out, up].
   */
  course(
    plan: P2[],
    y: number,
    profile: P2[],
    f: Finish,
    { closed = false, soft = false } = {},
  ) {
    const n = plan.length;
    const shape = this.far && profile.length > 4 ? simplified(profile) : profile;
    const corners = plan.map((_, i) => {
      const side = (k: number): P2 => {
        const a = plan[(k + n) % n],
          b = plan[(k + 1 + n) % n],
          l = reach(a, b) || 1;
        return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
      };
      let a = side(i - 1),
        b = side(i);
      if (!closed && !i) a = b;
      if (!closed && i === n - 1) b = a;
      const k = 1 / Math.max(0.25, 1 + a[0] * b[0] + a[1] * b[1]);
      return [(a[0] + b[0]) * k, (a[1] + b[1]) * k] as P2;
    });
    const at = (i: number, [out, up]: P2): P3 => [
      plan[i][0] + corners[i][0] * out,
      y + up,
      plan[i][1] + corners[i][1] * out,
    ];
    let run = 0;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = (i + 1) % n,
        l = reach(plan[i], plan[j]);
      if (l < 1e-6) continue;
      const wall = between(plan[i], plan[j]);
      const normals = shape.slice(1).map(([out, up], k): P2 => {
        const o = out - shape[k][0],
          u = up - shape[k][1],
          r = Math.hypot(o, u) || 1;
        return [u / r, -o / r];
      });
      let climb = 0;
      for (let k = 0; k + 1 < shape.length; k++) {
        const own = normals[k];
        const mix = (other?: P2): P2 =>
          !soft || !other || own[0] * other[0] + own[1] * other[1] < crease
            ? own
            : (unit([own[0] + other[0], own[1] + other[1], 0]).slice(0, 2) as P2);
        const low = mix(normals[k - 1]),
          high = mix(normals[k + 1]);
        const [nl, nh] = [low, high].map(([o, u]) => wall.dir(0, u, o));
        const step = Math.hypot(
          shape[k + 1][0] - shape[k][0],
          shape[k + 1][1] - shape[k][1],
        );
        this.quad(
          [at(i, shape[k]), at(j, shape[k]), at(j, shape[k + 1]), at(i, shape[k + 1])],
          [nl, nl, nh, nh],
          [
            [run, y + climb],
            [run + l, y + climb],
            [run + l, y + climb + step],
            [run, y + climb + step],
          ],
          f,
        );
        climb += step;
      }
      run += l;
    }
    if (!closed)
      for (const i of [0, n - 1]) {
        const ring = shape.map((p) => at(i, p));
        this.face(i ? ring : ring.reverse(), f);
      }
  }
  /** A turned shape around an upright axis. The profile goes from bottom to top as [radius, y]. */
  lathe(
    [u, y, v]: P3,
    profile: P2[],
    segments: number,
    f: Finish,
    {
      flat = false,
      phase = 0,
      from = 0,
      to = 360,
      soft = true,
      lobes = undefined as ((t: number, y: number) => number) | undefined,
    } = {},
  ) {
    const span = (to - from) * rad,
      whole = to - from >= 360;
    const widest = Math.max(...profile.map((p) => p[0]));
    const angle = (i: number) => (from + phase) * rad + (span * i) / segments;
    const at = (i: number, [r, h]: P2): P3 => {
      const t = angle(i);
      const k = lobes ? lobes(t, h) : 1;
      return [u + r * k * Math.sin(t), y + h, v + r * k * Math.cos(t)];
    };
    const normals = profile.slice(1).map(([r, h], k): P2 => {
      const o = r - profile[k][0],
        w = h - profile[k][1],
        l = Math.hypot(o, w) || 1;
      return [w / l, -o / l];
    });
    let climb = 0;
    for (let k = 0; k + 1 < profile.length; k++) {
      const own = normals[k];
      const mix = (other?: P2): P2 =>
        !soft || !other || own[0] * other[0] + own[1] * other[1] < crease
          ? own
          : (unit([own[0] + other[0], own[1] + other[1], 0]).slice(0, 2) as P2);
      const low = mix(normals[k - 1]),
        high = mix(normals[k + 1]);
      const a = profile[k],
        b = profile[k + 1],
        step = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let i = 0; i < segments; i++) {
        const middle = (angle(i) + angle(i + 1)) / 2;
        const turned = (t: number, [o, w]: P2): P3 => {
          const s = flat ? middle : t;
          return [o * Math.sin(s), w, o * Math.cos(s)];
        };
        const corners = [at(i, a), at(i + 1, a), at(i + 1, b), at(i, b)];
        let ns = [
          turned(angle(i), low),
          turned(angle(i + 1), low),
          turned(angle(i + 1), high),
          turned(angle(i), high),
        ];
        if (lobes) {
          const n = unit(
            cross(sub(corners[1], corners[3]), sub(corners[2], corners[0])),
          );
          ns = ns.map((m) => unit([m[0] * 0.5 + n[0], m[1] * 0.5 + n[1], m[2] * 0.5 + n[2]]));
        }
        // On a faceted shape the grain is centred on every side.
        const [x0, x1] = flat
          ? [-1, 1].map((s) => s * Math.tan(span / segments / 2))
          : [(angle(i) * widest) / (a[0] || 1), (angle(i + 1) * widest) / (a[0] || 1)];
        const uv: P2[] = flat
          ? [
              [x0 * a[0], y + climb],
              [x1 * a[0], y + climb],
              [x1 * b[0], y + climb + step],
              [x0 * b[0], y + climb + step],
            ]
          : [
              [angle(i) * widest, y + climb],
              [angle(i + 1) * widest, y + climb],
              [angle(i + 1) * widest, y + climb + step],
              [angle(i) * widest, y + climb + step],
            ];
        this.quad(corners, ns, uv, f);
      }
      climb += step;
    }
    return whole;
  }
  /** A round bar through the points. */
  tube(points: P3[], r: number, f: Finish, segments = 8) {
    if (this.far) return;
    const count = this.fine ? segments : 4;
    let before: P3 | undefined;
    const rings = points.map((p, i) => {
      const a = points[Math.max(0, i - 1)],
        b = points[Math.min(points.length - 1, i + 1)];
      const way = unit(sub(b, a));
      const side = before
        ? unit(sub(before, way.map((w) => w * dot(before!, way)) as P3))
        : unit(cross(way, Math.abs(way[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
      before = side;
      const other = cross(way, side);
      return Array.from({ length: count }, (_, k) => {
        const t = (2 * Math.PI * k) / count;
        const n = [0, 1, 2].map(
          (j) => side[j] * Math.cos(t) + other[j] * Math.sin(t),
        ) as P3;
        return { n, p: [0, 1, 2].map((j) => p[j] + n[j] * r) as P3 };
      });
    });
    for (let i = 0; i + 1 < rings.length; i++)
      for (let k = 0; k < count; k++) {
        const [a, b, c, d] = [
          rings[i][k],
          rings[i][(k + 1) % count],
          rings[i + 1][(k + 1) % count],
          rings[i + 1][k],
        ];
        this.quad([a.p, b.p, c.p, d.p], [a.n, b.n, c.n, d.n], [[0, 0], [0.1, 0], [0.1, 1], [0, 1]], f);
      }
    for (const [ring, back] of [[rings[0], true], [rings[rings.length - 1], false]] as const) {
      const cap = ring.map((v) => v.p);
      this.face(back ? cap.reverse() : cap, f);
    }
  }
  geometry() {
    // Clear glass comes last, so that it can be drawn apart.
    const solid = this.#size,
      clear = this.#panes.splice(0);
    for (const { points, color } of clear) this.face(points, ["glass", color]);
    const n = this.#size,
      g = new T.BufferGeometry(),
      position = this.#position.slice(0, 3 * n);
    const looks = new Uint32Array(this.#finish.buffer);
    unstack(position, n / 3, (t) => looks[3 * t]);
    g.setAttribute("position", new T.BufferAttribute(position, 3));
    g.setAttribute("normal", new T.BufferAttribute(this.#normal.slice(0, 4 * n), 4, true));
    g.setAttribute("uv", new T.BufferAttribute(this.#uv.slice(0, 2 * n), 2));
    g.setAttribute("finish", new T.BufferAttribute(this.#finish.slice(0, 4 * n), 4, true));
    if (this.fences.length) g.userData.fences = this.fences;
    if (clear.length) g.userData.clear = solid;
    return g;
  }
}
/** The foot, the widest point and the top of a moulding. */
function simplified(profile: P2[]): P2[] {
  const widest = profile.reduce((a, b) => (b[0] > a[0] ? b : a));
  return [profile[0], widest, profile[profile.length - 1]].filter(
    (p, i, list) => !i || p !== list[i - 1],
  );
}
