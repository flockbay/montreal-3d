import * as T from "three";

export type Vec = [number, number, number];
export type Plan = [number, number];

// What a face is made of. The number picks its pattern in the shader.
export const finishes = {
  concrete: 0,
  steel: 1,
  cladding: 2,
  block: 3,
  shutter: 4,
  roof: 5,
  court: 6,
  printed: 7,
  plants: 9,
  deck: 10,
  gravel: 11,
} as const;
export type Finish = keyof typeof finishes;

const tones = new Map<string, Plan | number[]>();
function tone(color: string) {
  let c = tones.get(color);
  if (!c)
    tones.set(
      color,
      (c = new T.Color(color).toArray().map((v) => Math.sqrt(v) * 255)),
    );
  return c;
}

/** Flat faces gathered into one mesh. Every face keeps its own colour and finish. */
export class Solid {
  position: number[] = [];
  normal: number[] = [];
  color: number[] = [];
  finish: number[] = [];
  get triangles() {
    return this.finish.length / 3;
  }
  triangle(a: Vec, b: Vec, c: Vec, color: string, finish: Finish) {
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2];
    const x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx,
      l = Math.hypot(x, y, z);
    if (l < 1e-7) return;
    const t = tone(color),
      kind = finishes[finish];
    for (const p of [a, b, c]) {
      this.position.push(p[0], p[1], p[2]);
      this.normal.push((x / l) * 127, (y / l) * 127, (z / l) * 127);
      this.color.push(t[0], t[1], t[2]);
      this.finish.push(kind);
    }
  }
  /** A quad seen from above, whichever way round its corners come. */
  level(a: Vec, b: Vec, c: Vec, d: Vec, color: string, finish: Finish) {
    const up =
      (c[2] - a[2]) * (d[0] - b[0]) - (c[0] - a[0]) * (d[2] - b[2]) > 0;
    if (up) this.quad(a, b, c, d, color, finish);
    else this.quad(d, c, b, a, color, finish);
  }
  quad(a: Vec, b: Vec, c: Vec, d: Vec, color: string, finish: Finish) {
    this.triangle(a, b, c, color, finish);
    this.triangle(a, c, d, color, finish);
  }
  /** Eight corners: four below and the four above them, in the same order. */
  block(low: Vec[], high: Vec[], color: string, finish: Finish, open = false) {
    const area = low.reduce((n, p, i) => {
      const q = low[(i + 1) % 4];
      return n + p[0] * q[2] - q[0] * p[2];
    }, 0);
    if (area > 0) {
      low = [...low].reverse();
      high = [...high].reverse();
    }
    this.quad(high[0], high[1], high[2], high[3], color, finish);
    if (!open) this.quad(low[3], low[2], low[1], low[0], color, finish);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(low[i], low[j], high[j], high[i], color, finish);
    }
  }
  /** A box from its two extreme corners. */
  box(
    u0: number,
    h0: number,
    v0: number,
    u1: number,
    h1: number,
    v1: number,
    color: string,
    finish: Finish,
  ) {
    const ring: Plan[] = [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    ];
    this.block(
      ring.map(([u, v]) => [u, h0, v]),
      ring.map(([u, v]) => [u, h1, v]),
      color,
      finish,
    );
  }
  /** A straight member of `w` by `t` metres between two points. */
  beam(
    a: Vec,
    b: Vec,
    w: number,
    t: number,
    color: string,
    finish: Finish = "steel",
  ) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2],
      l = Math.hypot(dx, dy, dz),
      flat = Math.hypot(dx, dz);
    // Across the member, level with the ground, then square to both.
    const s: Vec = flat < 1e-4 ? [1, 0, 0] : [-dz / flat, 0, dx / flat];
    const up: Vec = [
      (s[1] * dz - s[2] * dy) / l,
      (s[2] * dx - s[0] * dz) / l,
      (s[0] * dy - s[1] * dx) / l,
    ];
    const at = (p: Vec, i: number, j: number): Vec => [
      p[0] + (s[0] * i * w) / 2 + (up[0] * j * t) / 2,
      p[1] + (s[1] * i * w) / 2 + (up[1] * j * t) / 2,
      p[2] + (s[2] * i * w) / 2 + (up[2] * j * t) / 2,
    ];
    const near = [at(a, -1, -1), at(a, 1, -1), at(a, 1, 1), at(a, -1, 1)],
      far = [at(b, -1, -1), at(b, 1, -1), at(b, 1, 1), at(b, -1, 1)];
    const middle: Vec = [
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
    ];
    const face = (p: Vec, q: Vec, r: Vec, o: Vec) => {
      const n = new T.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).cross(
        new T.Vector3(o[0] - p[0], o[1] - p[1], o[2] - p[2]),
      );
      const out =
        n.x * ((p[0] + r[0]) / 2 - middle[0]) +
        n.y * ((p[1] + r[1]) / 2 - middle[1]) +
        n.z * ((p[2] + r[2]) / 2 - middle[2]);
      if (out > 0) this.quad(p, q, r, o, color, finish);
      else this.quad(o, r, q, p, color, finish);
    };
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      face(near[i], near[j], far[j], far[i]);
    }
    face(near[0], near[1], near[2], near[3]);
    face(far[0], far[1], far[2], far[3]);
  }
  /** A many-sided upright post, slimmer at the top when `r1` is given. */
  post(
    u: number,
    v: number,
    h0: number,
    h1: number,
    r: number,
    color: string,
    r1 = r,
    sides = 10,
    lean: Plan = [0, 0],
  ) {
    const at = (i: number, h: number, q: number, far: boolean): Vec => {
      const a = (i / sides) * Math.PI * 2;
      return [
        u + q * Math.cos(a) + (far ? lean[0] : 0),
        h,
        v + q * Math.sin(a) + (far ? lean[1] : 0),
      ];
    };
    for (let i = 0; i < sides; i++) {
      this.quad(
        at(i, h0, r, false),
        at(i, h1, r1, true),
        at(i + 1, h1, r1, true),
        at(i + 1, h0, r, false),
        color,
        "steel",
      );
      this.triangle(
        at(i, h1, r1, true),
        [u + lean[0], h1, v + lean[1]],
        at(i + 1, h1, r1, true),
        color,
        "steel",
      );
    }
  }
  /** A level plate with any outline. */
  slab(
    ring: Plan[],
    top: number,
    thick: number,
    color: string,
    finish: Finish,
    side: Finish = finish,
    sideColor = color,
  ) {
    const points = ring.map(([u, v]) => new T.Vector2(u, v));
    if (T.ShapeUtils.isClockWise(points)) points.reverse();
    for (const [i, j, k] of T.ShapeUtils.triangulateShape(points, [])) {
      const p = [i, j, k].map((q) => points[q]);
      this.triangle(
        [p[0].x, top, p[0].y],
        [p[2].x, top, p[2].y],
        [p[1].x, top, p[1].y],
        color,
        finish,
      );
      this.triangle(
        [p[0].x, top - thick, p[0].y],
        [p[1].x, top - thick, p[1].y],
        [p[2].x, top - thick, p[2].y],
        sideColor,
        side,
      );
    }
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length];
      this.quad(
        [a.x, top, a.y],
        [b.x, top, b.y],
        [b.x, top - thick, b.y],
        [a.x, top - thick, a.y],
        sideColor,
        side,
      );
    });
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.position, 3));
    g.setAttribute(
      "normal",
      new T.BufferAttribute(Int8Array.from(this.normal), 3, true),
    );
    g.setAttribute(
      "tone",
      new T.BufferAttribute(Uint8Array.from(this.color), 3, true),
    );
    g.setAttribute(
      "finish",
      new T.BufferAttribute(Uint8Array.from(this.finish), 1),
    );
    return g;
  }
}

/** Sheets of glass, each with the colour of the room behind it. */
export class Panes {
  position: number[] = [];
  normal: number[] = [];
  tone: number[] = [];
  spot: number[] = [];
  /** Corners run around the pane, starting below. `out` is where it looks. */
  add(a: Vec, b: Vec, c: Vec, d: Vec, out: Vec, color = "#2b3338") {
    const n = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      .cross(new T.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2]))
      .normalize();
    const flip = n.x * out[0] + n.y * out[1] + n.z * out[2] < 0;
    if (flip) n.negate();
    const t = new T.Color(color);
    const w = Math.hypot(b[0] - a[0], b[2] - a[2]),
      h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const corners: [Vec, number, number][] = [
      [a, 0, 0],
      [b, w, 0],
      [c, w, h],
      [a, 0, 0],
      [c, w, h],
      [d, 0, h],
    ];
    for (const i of flip ? [0, 2, 1, 3, 5, 4] : [0, 1, 2, 3, 4, 5]) {
      const [p, x, y] = corners[i];
      this.position.push(...p);
      this.normal.push(n.x, n.y, n.z);
      this.tone.push(t.r, t.g, t.b);
      this.spot.push(x, y);
    }
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(this.normal, 3));
    g.setAttribute("tone", new T.Float32BufferAttribute(this.tone, 3));
    g.setAttribute("spot", new T.Float32BufferAttribute(this.spot, 2));
    return g;
  }
}

/** Rectangles that carry a picture from a shared sheet. */
export class Prints {
  position: number[] = [];
  normal: number[] = [];
  uv: number[] = [];
  /** Corners as read: bottom left, bottom right, top right, top left. */
  add(
    a: Vec,
    b: Vec,
    c: Vec,
    d: Vec,
    [u0, v0, u1, v1]: [number, number, number, number],
  ) {
    const n = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      .cross(new T.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2]))
      .normalize();
    const corners: [Vec, number, number][] = [
      [a, u0, v0],
      [b, u1, v0],
      [c, u1, v1],
      [a, u0, v0],
      [c, u1, v1],
      [d, u0, v1],
    ];
    for (const [p, u, v] of corners) {
      this.position.push(...p);
      this.normal.push(n.x, n.y, n.z);
      this.uv.push(u, v);
    }
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(this.normal, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(this.uv, 2));
    return g;
  }
}
