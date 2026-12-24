import * as T from "three";
import { inside, roofY, type Point, type Roof } from "./geo.ts";
import { pieces } from "./pieces.ts";

// What the aerial photograph shows of one roof: who shares it, its colours and what stands on it.
// Places are counted from the middle of the building in units of 5 cm.
export type Unit = {
  r: number[];
  c?: string;
  m?: number;
  seen?: number;
  // Stains, repairs and parts of another colour, with their outlines.
  p?: [string, ...number[]][];
  o?: [kind: number, x: number, z: number, long: number, short: number][];
};
export type RoofRecord = {
  // The direction of the walls.
  a: number;
  u: Unit[];
  // The colour of the metal on its walls.
  k?: string;
  // Middle, sides and turn of each room on top of the roof, how far it rises above that roof,
  // and the level of the roof above the ground.
  rooms?: [
    x: number,
    z: number,
    w: number,
    d: number,
    turn: number,
    rise: number,
    level: number,
  ][];
  // The way to the back lane, for a shed or garage beside one.
  g?: number;
};
export type RoofRecords = Record<string, RoofRecord>;
// One level of a building: everything under one flat or pitched roof.
export type Volume = {
  /** Height of the parapet, where it is not the usual one of the building. */
  rim?: number;
  roof: Roof;
  owner: number;
  // The ground under the middle of the building, and the top of the walls above it.
  base: number;
  h: number;
  rings: Point[][];
  layer: "always" | "read" | "plain";
};
export const materials = {
  gravel: 0,
  membrane: 1,
  shingle: 2,
  metal: 3,
  plain: 4,
};

// Roofs the photograph does not show: the usual colours, in their usual proportions.
const usual = [
  "#5d5d5b",
  "#66645f",
  "#555654",
  "#6f6d68",
  "#5f605f",
  "#787671",
  "#4b4a49",
  "#8c8b86",
  "#c9cac6",
  "#6a5f57",
];
const copings = [
  "#a5a8a7",
  "#8f9393",
  "#b9bab6",
  "#6d6e6c",
  "#57504a",
  "#c6c4bd",
  "#7d8181",
];

export function numbers(seed: number) {
  let state = (Math.imul(seed + 7, 48271) >>> 0) % 2147483647 || 1;
  for (let i = 0; i < 3; i++) state = (state * 16807) % 2147483647;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

export function area(r: Point[]) {
  let sum = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i],
      q = r[(i + 1) % r.length];
    sum += (p[0] * q[1] - q[0] * p[1]) / 2;
  }
  return sum;
}

/** How far the walls rise above the roof they enclose. */
export function parapet(b: Roof, h = b.h) {
  if (b.pitch) return 0;
  if (h < 4.2 && Math.abs(area(b.rings[0])) < 70) return 0.05;
  return b.use === "residential" || h < 5 ? 0.3 : 0.5;
}

const middle = (r: Point[]): Point => [
  r.reduce((n, p) => n + p[0], 0) / r.length,
  r.reduce((n, p) => n + p[1], 0) / r.length,
];

/** The convex shape two convex shapes share. */
export function shared(a: Point[], b: Point[]): Point[] {
  const turn = Math.sign(area(b));
  // Outlines with corners along a straight wall are cut into some triangles without a surface.
  if (!turn) return [];
  let kept = a;
  for (let i = 0; i < b.length && kept.length; i++) {
    const from = b[i],
      to = b[(i + 1) % b.length],
      u = (to[0] - from[0]) * turn,
      v = (to[1] - from[1]) * turn;
    const side = (p: Point) => u * (p[1] - from[1]) - v * (p[0] - from[0]);
    const next: Point[] = [];
    for (let j = 0; j < kept.length; j++) {
      const p = kept[j],
        q = kept[(j + 1) % kept.length],
        s = side(p),
        e = side(q);
      if (s >= 0) next.push(p);
      if (s >= 0 !== e >= 0) {
        const t = s / (s - e);
        next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    kept = next;
  }
  return kept.length > 2 ? kept : [];
}

export function triangles(rings: Point[][]): Point[][] {
  const [outer, ...holes] = rings.map((r) =>
    r.map(([x, z]) => new T.Vector2(x, z)),
  );
  const points = rings.flat();
  return T.ShapeUtils.triangulateShape(outer, holes).map((t) =>
    t.map((i) => points[i]),
  );
}

type Box = [x0: number, z0: number, x1: number, z1: number];
const box = (points: Point[]): Box => {
  const b: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, z] of points) {
    b[0] = Math.min(b[0], x);
    b[1] = Math.min(b[1], z);
    b[2] = Math.max(b[2], x);
    b[3] = Math.max(b[3], z);
  }
  return b;
};
const apart = (a: Box, b: Box) =>
  a[0] > b[2] || b[0] > a[2] || a[1] > b[3] || b[1] > a[3];

// Rows of a shape's edges, so that asking about one point only looks at the edges beside it.
const band = 3;
export type Region = (x: number, z: number) => boolean;
export function region(rings: Point[][]): Region {
  const [x0, z0, x1, z1] = box(rings[0]);
  const bands: number[][] = Array.from(
    { length: Math.floor((z1 - z0) / band) + 1 },
    () => [],
  );
  for (const ring of rings) {
    let [a, b] = ring[ring.length - 1];
    for (const [c, d] of ring) {
      const from = Math.max(0, Math.floor((Math.min(b, d) - z0) / band)),
        to = Math.min(
          bands.length - 1,
          Math.floor((Math.max(b, d) - z0) / band),
        );
      for (let i = from; i <= to; i++) bands[i].push(a, b, c, d);
      a = c;
      b = d;
    }
  }
  return (x, z) => {
    if (!(x >= x0 && x <= x1 && z >= z0 && z <= z1)) return false;
    const edges = bands[Math.floor((z - z0) / band)];
    let hit = false;
    for (let i = 0; i < edges.length; i += 4) {
      const b = edges[i + 1],
        d = edges[i + 3];
      if (
        b > z !== d > z &&
        x < ((edges[i + 2] - edges[i]) * (z - b)) / (d - b) + edges[i]
      )
        hit = !hit;
    }
    return hit;
  };
}

/** Volumes by place, to ask what stands beside a wall. */
export function heights(volumes: Volume[]) {
  const cell = 24;
  type Row = { v: Volume; b: Box; holds: Region };
  const cells = new Map<number, Row[]>();
  const at = (i: number, j: number) => i * 4096 + j;
  for (const v of volumes) {
    const b = box(v.rings[0]);
    const row = { v, b, holds: region(v.rings) };
    for (let i = Math.floor(b[0] / cell); i * cell <= b[2]; i++)
      for (let j = Math.floor(b[1] / cell); j * cell <= b[3]; j++) {
        const key = at(i, j);
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key)!.push(row);
      }
  }
  return (x: number, z: number, layer: Volume["layer"] = "always") => {
    let best = -Infinity;
    for (const { v, b, holds } of cells.get(
      at(Math.floor(x / cell), Math.floor(z / cell)),
    ) ?? []) {
      if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
      if (
        v.layer !== "always" &&
        v.layer !== (layer === "plain" ? "plain" : "read")
      )
        continue;
      const y = v.base + (v.roof.pitch ? roofY(v.roof, [x, z]) : v.h);
      if (y > best && holds(x, z)) best = y;
    }
    return best;
  };
}

/** Numbers that keep arriving, stored as tightly as the graphics card reads them. */
export class Column<
  A extends Float32Array | Int8Array | Uint8Array | Int16Array | Uint32Array,
> {
  data: A;
  length = 0;
  private make: new (n: number) => A;
  constructor(make: new (n: number) => A) {
    this.make = make;
    this.data = new make(4096);
  }
  room(n: number) {
    if (this.length + n <= this.data.length) return;
    const wider = new this.make(
      Math.max(this.length + n, this.data.length * 2),
    );
    wider.set(this.data);
    this.data = wider;
  }
  add(a: number, b: number, c?: number, d?: number) {
    if (this.length + 4 > this.data.length) this.room(4);
    this.data[this.length++] = a;
    this.data[this.length++] = b;
    if (c !== undefined) this.data[this.length++] = c;
    if (d !== undefined) this.data[this.length++] = d;
  }
  whole() {
    return this.data.slice(0, this.length) as A;
  }
}
const root = (v: number) =>
  Math.round(Math.sqrt(T.MathUtils.clamp(v, 0, 1)) * 255);

/** Quads and triangles with a colour, a material and a place on the roof in metres. */
export class Sheets {
  positions = new Column(Float32Array);
  normals = new Column(Int8Array);
  colors = new Column(Uint8Array);
  places = new Column(Int16Array);
  index = new Column(Uint32Array);
  owners: number[] = [];
  /** The width of the part each triangle belongs to, and whether it only shows from above. */
  widths: number[] = [];
  skyward: boolean[] = [];
  private count = 0;
  /** `weight` tells how much a part stands out, `hidden` that only somebody above it sees it. */
  fan(
    points: [number, number, number][],
    normal: [number, number, number],
    color: T.Color,
    material: number,
    place: (p: [number, number, number]) => Point,
    owner: number,
    weight = 1,
    hidden = normal[1] === 1,
  ) {
    const r = root(color.r),
      g = root(color.g),
      b = root(color.b);
    for (const p of points) {
      this.positions.add(p[0], p[1], p[2]);
      this.normals.add(
        Math.round(normal[0] * 127),
        Math.round(normal[1] * 127),
        Math.round(normal[2] * 127),
        0,
      );
      // The shader squares these: more even steps in the dark than plain light has.
      this.colors.add(r, g, b, material * 32);
      const [u, v] = place(p);
      this.places.add(
        T.MathUtils.clamp(Math.round(u * 100), -32767, 32767),
        T.MathUtils.clamp(Math.round(v * 100), -32767, 32767),
      );
    }
    const width = weight * across(points);
    for (let i = 2; i < points.length; i++) {
      this.index.add(this.count, this.count + i - 1, this.count + i);
      this.owners.push(owner);
      this.widths.push(width);
      this.skyward.push(hidden);
    }
    this.count += points.length;
  }
  /** A flat stain that fades from the roof's colour at its outline to its own at its heart. */
  stain(
    ring: Point[],
    inner: Point[],
    y: number,
    roof: { color: T.Color; material: number },
    color: T.Color,
    place: (p: [number, number, number]) => Point,
    owner: number,
  ) {
    const from = this.count,
      n = ring.length;
    for (const [points, shade] of [
      [ring, roof.color],
      [inner, color],
    ] as const)
      for (const [x, z] of points)
        this.fan([[x, y, z]], [0, 1, 0], shade, roof.material, place, owner);
    // Its colour is close to the roof's, so it fades from sight long before a cap of its size.
    const width = 0.3 * across(ring.map(([x, z]) => [x, y, z]));
    const face = (a: number, b: number, c: number) => {
      const [p, q, r] = [a, b, c].map((i) => (i < n ? ring[i] : inner[i - n]));
      if (area([p, q, r]) > 0) this.index.add(from + a, from + c, from + b);
      else this.index.add(from + a, from + b, from + c);
      this.owners.push(owner);
      this.widths.push(width);
      this.skyward.push(true);
    };
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      face(i, j, n + j);
      face(i, n + j, n + i);
    }
    const shape = inner.map(([x, z]) => new T.Vector2(x, z));
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(shape, []))
      face(n + a, n + b, n + c);
  }
  meshes(material: T.Material, cell = 150) {
    const g = new T.BufferGeometry();
    const positions = this.positions.whole();
    g.setAttribute("position", new T.BufferAttribute(positions, 3));
    g.setAttribute(
      "normal",
      new T.BufferAttribute(this.normals.whole(), 4, true),
    );
    g.setAttribute("tone", new T.BufferAttribute(this.colors.whole(), 4, true));
    g.setAttribute("place", new T.BufferAttribute(this.places.whole(), 2));
    g.setIndex(new T.BufferAttribute(this.index.whole(), 1));
    g.boundingSphere = bounds(positions);
    return pieces(g, material, {
      cell,
      size: (t) => this.widths[t],
      skyward: (t) => this.skyward[t],
      owners: this.owners,
    });
  }
}
/** The width of a flat outline across its longest line. */
function across(points: [number, number, number][]) {
  let long = 0,
    [x, y, z] = [0, 0, 0];
  const [a, b, c] = points[0];
  points.forEach((p, i) => {
    for (let j = 0; j < i; j++) {
      const q = points[j];
      long = Math.max(long, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
    }
    if (i < 2) return;
    const q = points[i - 1];
    const [d, e, f] = [q[0] - a, q[1] - b, q[2] - c],
      [g, h, k] = [p[0] - a, p[1] - b, p[2] - c];
    x += e * k - f * h;
    y += f * g - d * k;
    z += d * h - e * g;
  });
  return Math.hypot(x, y, z) / 2 / Math.max(long, 1e-9);
}
/** A sphere around every third number from the first, read as places. */
export function bounds(p: ArrayLike<number>) {
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const v = p[i + k];
      if (v < low[k]) low[k] = v;
      if (v > high[k]) high[k] = v;
    }
  const a = new T.Vector3(...low),
    b = new T.Vector3(...high);
  return new T.Sphere(
    a.clone().add(b).multiplyScalar(0.5),
    a.distanceTo(b) / 2,
  );
}

const inset = (ring: Point[], turn: number, by: number) =>
  ring.map((p, i): Point => {
    const before = ring[(i + ring.length - 1) % ring.length],
      after = ring[(i + 1) % ring.length];
    const way = (a: Point, b: Point): Point => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(-(b[1] - a[1]) / l) * turn, ((b[0] - a[0]) / l) * turn];
    };
    const m = way(before, p),
      n = way(p, after);
    // Sharp corners would send the mitre far away.
    const k = by / Math.max(0.45, 1 + m[0] * n[0] + m[1] * n[1]);
    return [p[0] + (m[0] + n[0]) * k, p[1] + (m[1] + n[1]) * k];
  });

/** The inside of a stain, up to `by` metres from its outline, but never so far that it folds over. */
export function heart(ring: Point[], by: number) {
  const size = Math.abs(area(ring)),
    turn = Math.sign(area(ring));
  for (;;) {
    const inner = inset(ring, turn, by);
    const covered = ring.reduce(
      (sum, a, i) => {
        const j = (i + 1) % ring.length;
        return (
          sum +
          Math.abs(area([a, ring[j], inner[j]])) +
          Math.abs(area([a, inner[j], inner[i]]))
        );
      },
      triangles([inner]).reduce((sum, t) => sum + Math.abs(area(t)), 0),
    );
    if (by < 0.02 || covered < size + 0.001) return inner;
    by *= 0.7;
  }
}

export type Thing = {
  kind: string;
  x: number;
  y: number;
  z: number;
  turn: number;
  size: [number, number, number];
  color: string;
  // Part of a front that is drawn in full close by.
  street?: boolean;
};

const quantum = 0.05;
export function unitRing(u: Unit, [x, z]: Point): Point[] {
  return Array.from({ length: u.r.length / 2 }, (_, i) => [
    x + u.r[2 * i] * quantum,
    z + u.r[2 * i + 1] * quantum,
  ]);
}

/**
 * One roof: its surface alone, or with `full` also the walls around it and what stands on it.
 */
export function layRoof(
  v: Volume,
  record: RoofRecord | undefined,
  sheet: Sheets,
  full?: {
    above: ReturnType<typeof heights>;
    things: Thing[];
    /** Where another model stands, with its eaves. */
    closed?: Region;
  },
) {
  const { roof: b, base, rings, layer, owner } = v;
  const random = numbers(b.id);
  const units = record?.u ?? [];
  const angle = record?.a ?? 0,
    cos = Math.cos(angle),
    sin = Math.sin(angle);
  const place = ([x, , z]: [number, number, number]): Point => {
    const u = x - b.center[0],
      w = z - b.center[1];
    return [u * cos + w * sin, w * cos - u * sin];
  };
  const spare = usual[Math.floor(random() * usual.length)];
  const known = units.find((u) => u.c);
  const looks = units.map((u, i) => {
    const own = numbers(b.id * 31 + i);
    const color =
      u.c ??
      (known && own() < 0.5
        ? known.c!
        : usual[Math.floor(own() * usual.length)]);
    return { color: new T.Color(color), material: u.m ?? (b.pitch ? 2 : 0) };
  });
  if (!looks.length)
    looks.push({
      color: new T.Color(b.pitch ? "#5b544e" : spare),
      material: b.pitch ? 2 : 0,
    });
  const up: [number, number, number] = [0, 1, 0];
  if (b.pitch) {
    pitched(sheet, v, looks[0].color, place);
    return;
  }
  const rise = v.rim ?? parapet(b, v.h);
  const y = base + v.h - rise;
  const flat = (shape: Point[], look: (typeof looks)[number]) => {
    const points = shape.map(([x, z]): [number, number, number] => [x, y, z]);
    if (area(shape) > 0) points.reverse();
    sheet.fan(points, up, look.color, look.material, place, owner, Infinity);
  };
  const whole = units.map((u) => unitRing(u, b.center));
  const holds = whole.map((ring) => region([ring]));
  const size = rings.reduce(
    (n, r, i) => n + Math.abs(area(r)) * (i ? -1 : 1),
    0,
  );
  const at = (p: Point) =>
    looks[
      Math.max(
        0,
        holds.findIndex((f) => f(...p)),
      )
    ];
  const middleOf = middle(rings[0]);
  const main = holds.findIndex((f) => f(...middleOf));
  if (rings.length === 1 && rings[0] === b.rings[0] && whole.length)
    whole.forEach((ring, i) =>
      triangles([ring]).forEach((t) => flat(t, looks[i])),
    );
  // A part of a row that is about as large as one home is that home.
  else if (
    !full ||
    whole.length < 2 ||
    size < 1.35 * Math.abs(area(whole[Math.max(0, main)]))
  )
    for (const t of triangles(rings)) flat(t, looks[Math.max(0, main)]);
  else {
    const pieces = triangles(rings);
    for (const t of pieces) flat(t, looks[Math.max(0, main)]);
    const reaches = pieces.map(box);
    whole.forEach((ring, i) => {
      if (i === Math.max(0, main)) return;
      for (const t of triangles([ring])) {
        const own = box(t);
        pieces.forEach((piece, k) => {
          if (apart(reaches[k], own)) return;
          const part = shared(piece, t);
          if (part.length < 3 || Math.abs(area(part)) < 0.02) return;
          if (area(part) > 0) part.reverse();
          sheet.fan(
            part.map(([x, z]) => [x, y + 0.012, z]),
            up,
            looks[i].color,
            looks[i].material,
            place,
            owner,
            Infinity,
          );
        });
      }
    });
  }
  if (!full) return;
  const { above, things } = full;
  const here = region(rings);

  // Walls around the roof, capped with sheet metal.
  const thick = rise < 0.1 ? 0.12 : rise > 0.4 ? 0.34 : 0.27;
  const spareCap = copings[Math.floor(random() * copings.length)];
  const cap = new T.Color(record?.k ?? spareCap);
  const strip = (
    a: Point,
    d: Point,
    e: Point,
    f: Point,
    high: number,
    color: T.Color,
    material: number,
  ) => {
    const shape = [a, d, e, f];
    if (area(shape) > 0) shape.reverse();
    sheet.fan(
      shape.map(([x, z]) => [x, high, z]),
      up,
      color,
      material,
      place,
      owner,
    );
  };
  const upright = (
    a: Point,
    d: Point,
    from: number,
    to: number,
    out: Point,
    color: T.Color,
    material = materials.plain,
    // Only the outer edge shows from the street. The others are close to the roof's colour.
    edge = false,
  ) => {
    const quad: [number, number, number][] = [
      [a[0], from, a[1]],
      [d[0], from, d[1]],
      [d[0], to, d[1]],
      [a[0], to, a[1]],
    ];
    // Counter-clockwise as seen from the side it faces.
    if ((d[1] - a[1]) * out[0] - (d[0] - a[0]) * out[1] > 0) quad.reverse();
    sheet.fan(
      quad,
      [out[0], 0, out[1]],
      color,
      material,
      place,
      owner,
      edge ? 1 : 0.5,
      !edge,
    );
  };
  const top = base + v.h;
  rings.forEach((ring, hole) => {
    const turn = Math.sign(area(ring)) * (hole ? -1 : 1);
    const within = inset(ring, turn, thick),
      beyond = inset(ring, turn, -0.035);
    ring.forEach((a, i) => {
      const j = (i + 1) % ring.length,
        d = ring[j];
      const run = Math.hypot(d[0] - a[0], d[1] - a[1]);
      if (run < 0.12) return;
      const out: Point = [
        ((d[1] - a[1]) / run) * turn,
        (-(d[0] - a[0]) / run) * turn,
      ];
      const mid: Point = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2];
      const next = above(mid[0] + out[0] * 0.4, mid[1] + out[1] * 0.4, layer);
      // A taller neighbour already closes this side.
      if (next > top + 0.2) return;
      const same = Math.abs(next - top) <= 0.2;
      const look = at([mid[0] - out[0] * 0.5, mid[1] - out[1] * 0.5]);
      const skirt = look.color.clone().multiplyScalar(0.9);
      strip(
        same ? a : beyond[i],
        same ? d : beyond[j],
        within[j],
        within[i],
        top + 0.02,
        cap,
        materials.metal,
      );
      upright(within[i], within[j], y, top + 0.02, [-out[0], -out[1]], skirt);
      if (!same && run > 0.5)
        upright(
          beyond[i],
          beyond[j],
          top - 0.09,
          top + 0.02,
          out,
          cap,
          materials.metal,
          true,
        );
    });
  });
  // Where two homes share a wall, it shows as a low curb across the roof.
  if (whole.length > 1)
    whole.forEach((ring, i) => {
      const turn = Math.sign(area(ring));
      ring.forEach((a, k) => {
        const d = ring[(k + 1) % ring.length];
        const run = Math.hypot(d[0] - a[0], d[1] - a[1]);
        if (run < 1.2) return;
        const out: Point = [
          ((d[1] - a[1]) / run) * turn,
          (-(d[0] - a[0]) / run) * turn,
        ];
        const mid: Point = [
          (a[0] + d[0]) / 2 + out[0] * 0.2,
          (a[1] + d[1]) / 2 + out[1] * 0.2,
        ];
        const other = holds.findIndex((f, j) => j !== i && f(...mid));
        if (other <= i || !here(...mid)) return;
        // The curb follows this level only as far as the level goes.
        const [p, q] = within(a, d, rings);
        if (q - p < 1) return;
        const on = (t: number, side: number): Point => [
          a[0] + ((d[0] - a[0]) * t) / run + out[0] * side,
          a[1] + ((d[1] - a[1]) * t) / run + out[1] * side,
        ];
        const wall = numbers(b.id * 17 + i * 5 + k);
        const high = y + (wall() < 0.75 ? 0.12 + wall() * 0.16 : 0.05),
          half = 0.13;
        const metal = wall() < 0.62;
        const color = metal
          ? new T.Color(copings[Math.floor(wall() * copings.length)])
          : looks[i].color.clone().multiplyScalar(0.82);
        strip(
          on(p, -half),
          on(q, -half),
          on(q, half),
          on(p, half),
          high,
          color,
          metal ? 3 : 4,
        );
        upright(on(p, half), on(q, half), y, high, out, looks[other].color);
        upright(
          on(p, -half),
          on(q, -half),
          y,
          high,
          [-out[0], -out[1]],
          looks[i].color,
        );
      });
    });

  const { closed } = full;
  furnish(
    v,
    y,
    record,
    whole,
    looks,
    things,
    sheet,
    place,
    closed ? (x, z) => here(x, z) && !closed(x, z) : here,
  );
}

/** The outlines of the rooms on top of a roof. */
export const roomRings = (b: Roof, record: RoofRecord | undefined) =>
  (record?.rooms ?? []).map(([x, z, w, d, turn]): Point[] => {
    const c = Math.cos(turn),
      s = Math.sin(turn);
    return [
      [-w, -d],
      [w, -d],
      [w, d],
      [-w, d],
    ].map(([u, v]) => [
      b.center[0] + x + (u * c - v * s) / 2,
      b.center[1] + z + (u * s + v * c) / 2,
    ]);
  });

/** The same outline with its corners cut off. */
export const rounded = (ring: Point[]): Point[] =>
  ring.flatMap(([x, z], i): Point[] => {
    const [u, v] = ring[(i + 1) % ring.length];
    return [
      [x * 0.75 + u * 0.25, z * 0.75 + v * 0.25],
      [x * 0.25 + u * 0.75, z * 0.25 + v * 0.75],
    ];
  });

/** The stretch of a segment inside the rings, in metres from its start. */
function within(a: Point, d: Point, rings: Point[][]): Point {
  const run = Math.hypot(d[0] - a[0], d[1] - a[1]);
  const cuts = [0, run];
  for (const ring of rings)
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      const ex = d[0] - a[0],
        ez = d[1] - a[1],
        fx = q[0] - p[0],
        fz = q[1] - p[1];
      const det = ex * fz - ez * fx;
      if (Math.abs(det) < 1e-9) return;
      const t = ((p[0] - a[0]) * fz - (p[1] - a[1]) * fx) / det,
        s = ((p[0] - a[0]) * ez - (p[1] - a[1]) * ex) / det;
      if (t > 0 && t < 1 && s >= 0 && s <= 1) cuts.push(t * run);
    });
  cuts.sort((m, n) => m - n);
  let best: Point = [0, 0];
  for (let i = 1; i < cuts.length; i++) {
    const m = (cuts[i] + cuts[i - 1]) / 2 / run;
    if (
      cuts[i] - cuts[i - 1] > best[1] - best[0] &&
      inside([a[0] + (d[0] - a[0]) * m, a[1] + (d[1] - a[1]) * m], rings)
    )
      best = [cuts[i - 1], cuts[i]];
  }
  return best;
}

function pitched(
  sheet: Sheets,
  { roof: b, base, rings, owner }: Volume,
  color: T.Color,
  place: (p: [number, number, number]) => Point,
) {
  const p = b.pitch!;
  const offset = ([x, z]: Point) =>
    (x - p.center[0]) * p.axis[0] + (z - p.center[1]) * p.axis[1];
  const flatFrom = (p.ridge - p.eave) / Math.max(0.01, p.slope);
  const far = 400;
  const [ax, az] = p.axis;
  const stripes: [number, number][] = [
    [-far, -flatFrom],
    [-flatFrom, 0],
    [0, flatFrom],
    [flatFrom, far],
  ];
  for (const t of triangles(rings))
    for (const [from, to] of stripes) {
      const corner = (s: number, l: number): Point => [
        p.center[0] + ax * s - az * l,
        p.center[1] + az * s + ax * l,
      ];
      const part = shared(t, [
        corner(from, -far),
        corner(to, -far),
        corner(to, far),
        corner(from, far),
      ]);
      if (Math.abs(area(part)) < 1e-4) continue;
      const slope =
        Math.abs(from) === far || Math.abs(to) === far
          ? 0
          : p.slope * Math.sign(from + to);
      const l = Math.hypot(slope, 1);
      if (area(part) > 0) part.reverse();
      sheet.fan(
        part.map((q) => [q[0], base + roofY(b, q) + 0.02, q[1]]),
        [(ax * slope) / l, 1 / l, (az * slope) / l],
        color,
        slope ? materials.shingle : materials.membrane,
        // Courses of shingles run along the ridge.
        slope
          ? (q) => [
              -(q[0] - p.center[0]) * az + (q[2] - p.center[1]) * ax,
              Math.abs(offset([q[0], q[2]])) * l,
            ]
          : place,
        owner,
        Infinity,
        false,
      );
    }
}

const light = (c: T.Color) => 0.21 * c.r + 0.72 * c.g + 0.07 * c.b;
/** What a stain read on the photograph leaves on a roof: at most 12% lighter or darker. */
export function stained(roof: T.Color, read: T.Color) {
  const change = light(read) / Math.max(0.001, light(roof)) - 1;
  return roof
    .clone()
    .multiplyScalar(1 + T.MathUtils.clamp(change, -0.12, 0.12));
}

/** Whether a place lies under a building drawn by its own model, whose eaves pass its outline. */
export function overhung(modelled: Roof[], eaves = 1.6): Region {
  const list = modelled.map(({ rings: [ring] }) => ({
    corners: Float64Array.from(ring.flat()),
    reach: box(ring),
    holds: region([ring]),
  }));
  // Asked for every thing on every roof, so it makes nothing that has to be cleared away.
  const beside = (ring: Float64Array, x: number, z: number) => {
    for (let i = 0; i < ring.length; i += 2) {
      const a = ring[i],
        c = ring[i + 1],
        next = (i + 2) % ring.length,
        u = ring[next] - a,
        v = ring[next + 1] - c;
      const t = T.MathUtils.clamp(
        ((x - a) * u + (z - c) * v) / (u * u + v * v || 1),
        0,
        1,
      );
      if ((a + u * t - x) ** 2 + (c + v * t - z) ** 2 < eaves * eaves)
        return true;
    }
    return false;
  };
  return (x, z) => {
    for (const { corners, reach, holds } of list)
      if (
        x > reach[0] - eaves &&
        x < reach[2] + eaves &&
        z > reach[1] - eaves &&
        z < reach[3] + eaves &&
        (holds(x, z) || beside(corners, x, z))
      )
        return true;
    return false;
  };
}

/** Metres of clear roof around whatever stands on it: the parapet and a step. */
export const clearance = 0.5;
/** Width and depth of each shape for one metre of its size, with its curb and hoods. */
const spread: Record<string, Point> = {
  plant: [1.22, 1.08],
  vent: [0.3, 0.3],
  chimney: [1.14, 1.18],
  duct: [1, 1.08],
};
/** The corners of a thing seen from above, `margin` metres outside it. */
export function footprint(
  { kind, x, z, turn, size }: Pick<Thing, "kind" | "x" | "z" | "turn" | "size">,
  margin = 0,
): Point[] {
  const [wide, deep] = spread[kind] ?? [1.02, 1.02];
  const w = (size[0] * wide) / 2 + margin,
    d = (size[2] * deep) / 2 + margin,
    c = Math.cos(turn),
    s = Math.sin(turn);
  return [
    [-w, -d],
    [w, -d],
    [w, d],
    [-w, d],
  ].map(([u, v]) => [x + u * c + v * s, z + v * c - u * s]);
}
/** The nearest place where a thing stands free on its roof, or nothing. */
function settled(
  thing: Thing,
  free: Region,
  corners: Point[],
  margin: number,
) {
  const ring = footprint({ ...thing, x: 0, z: 0 }, margin);
  const rim = ring.flatMap(([x, z], i): Point[] => {
    const [u, v] = ring[(i + 1) % 4];
    const n = Math.max(1, Math.ceil(Math.hypot(u - x, v - z) / 0.5));
    return Array.from({ length: n }, (_, k) => [
      x + ((u - x) * k) / n,
      z + ((v - z) * k) / n,
    ]);
  });
  const holds = region([ring]);
  // Slits in a wall are narrower than the steps along the rim, but their corners show.
  const stands = (x: number, z: number) => {
    if (!free(x, z)) return false;
    for (let i = 0; i < rim.length; i++)
      if (!free(x + rim[i][0], z + rim[i][1])) return false;
    for (let i = 0; i < corners.length; i++)
      if (holds(corners[i][0] - x, corners[i][1] - z)) return false;
    return true;
  };
  if (stands(thing.x, thing.z)) return thing;
  const most = Math.max(...thing.size) + margin;
  for (let r = 0.3; r < most; r += 0.3)
    for (let k = 0; k < 12; k++) {
      const x = thing.x + r * Math.cos(k * 0.5236),
        z = thing.z + r * Math.sin(k * 0.5236);
      if (stands(x, z)) return { ...thing, x, z };
    }
}

/**
 * The height of each stain, repair or seam above its roof: a step above those it covers, so that
 * two colours never share a plane and flicker. `place` turns a corner into the roof's own axes,
 * where most of them lie straight.
 */
export function layers(place: (p: [number, number, number]) => Point) {
  const laid: { reach: Box; high: number }[] = [];
  return (ring: Point[]) => {
    const reach = box(ring.map(([x, z]) => place([x, 0, z])));
    let high = 0.02;
    for (const below of laid)
      if (below.high >= high && !apart(below.reach, reach))
        high = below.high + 0.002;
    laid.push({ reach, high });
    return high;
  };
}

const galvanised = ["#9da1a1", "#8d9192", "#b0b3b1", "#7c8080"];
const kinds = ["vent", "hood", "skylight", "hatch", "unit"];

/** Puts back what the photograph shows on a roof, or what such a roof usually carries. */
function furnish(
  v: Volume,
  y: number,
  record: RoofRecord | undefined,
  units: Point[][],
  looks: { color: T.Color; material: number }[],
  things: Thing[],
  sheet: Sheets,
  place: (p: [number, number, number]) => Point,
  holds: Region,
) {
  const { roof: b } = v;
  const turn = -(record?.a ?? 0);
  const rooms = roomRings(b, record).map((ring) => region([ring]));
  // Nothing stands where a room does.
  const here: Region = (x, z) =>
    holds(x, z) && !rooms.some((room) => room(x, z));
  const corners = v.rings.flat();
  const layer = layers(place);
  const old = b.year > 1880 && b.year < 1955;
  const home = b.use === "residential" || (b.use === "other" && b.h < 14);
  units.forEach((ring, i) => {
    const random = numbers(b.id * 13 + i * 7 + 3);
    const size = Math.abs(area(ring));
    if (size < 38 || v.h < 3.4) return;
    const u = record!.u[i];
    const pick = <V>(list: V[]) => list[Math.floor(random() * list.length)];
    const add = (
      kind: string,
      [x, z]: Point,
      w: number,
      d: number,
      h: number,
      color: string,
      spin = turn,
    ) => {
      const thing = settled(
        { kind, x, y, z, turn: spin, size: [w, h, d], color },
        here,
        kind === "chimney" ? [] : corners,
        // Chimneys grow out of the walls themselves.
        kind === "chimney" ? 0 : clearance,
      );
      if (thing) things.push(thing);
      return thing;
    };
    const [x0, z0, x1, z1] = box(ring);
    // A free spot at least `edge` metres from the walls.
    const taken: [number, number, number][] = [];
    const own = region([ring]);
    const spot = (edge: number, room: number): Point | undefined => {
      for (let n = 0; n < 24; n++) {
        const p: Point = [x0 + random() * (x1 - x0), z0 + random() * (z1 - z0)];
        if (
          taken.some(([a, c, r]) => Math.hypot(a - p[0], c - p[1]) < r + room)
        )
          continue;
        if (
          [0, 1, 2, 3, 4, 5].every((k) =>
            own(
              p[0] + edge * Math.cos(k * 1.047),
              p[1] + edge * Math.sin(k * 1.047),
            ),
          )
        ) {
          taken.push([...p, room]);
          return p;
        }
      }
    };
    const put = (kind: string, p: Point | undefined, long = 0, short = 0) => {
      if (!p) return;
      if (kind === "vent")
        add(
          kind,
          p,
          1,
          1,
          0.8 + random() * 0.6,
          pick(["#4c4d4d", "#77797a", "#3a3a3a", "#8c8f8f"]),
        );
      else if (kind === "hood") {
        const s = T.MathUtils.clamp((long || 0.9) * 0.85, 0.7, 1.25);
        add(kind, p, s, s, s, pick(galvanised));
      } else if (kind === "skylight")
        add(
          kind,
          p,
          T.MathUtils.clamp(long || 1.2, 0.8, 3),
          T.MathUtils.clamp(short || 0.9, 0.7, 2),
          1,
          "#cfd6d8",
        );
      else if (kind === "hatch")
        add(
          kind,
          p,
          T.MathUtils.clamp(long * 0.7 || 1, 0.9, 1.6),
          T.MathUtils.clamp(short || 0.9, 0.8, 1.3),
          1,
          pick(["#8d8f8d", "#6f6a62", "#a5a7a4"]),
        );
      else if (long > 3)
        add(
          "plant",
          p,
          long,
          Math.max(1.3, short),
          T.MathUtils.clamp(short * 0.7, 1.2, 2.2),
          pick(["#b9bcba", "#a7a9a4", "#c4c3bb"]),
        );
      else
        add(
          "condenser",
          p,
          0.9,
          0.9,
          0.9,
          pick(["#b3b4ae", "#c3c1b8", "#8d8f8d"]),
        );
    };
    for (const [color, ...r] of u.p ?? []) {
      const ring = rounded(unitRing({ r }, b.center));
      if (!here(...middle(ring))) continue;
      sheet.stain(
        ring,
        heart(ring, 0.6),
        y + layer(ring),
        looks[i],
        stained(looks[i].color, new T.Color(color)),
        place,
        v.owner,
      );
    }
    if (u.seen) {
      const c = b.center;
      // The survey of 2018 is trusted for places, up to a believable number.
      const most = Math.max(7, size / 9);
      for (const [kind, x, z, long, short] of [...(u.o ?? [])]
        .sort((m, n) => n[3] * n[4] - m[3] * m[4])
        .slice(0, most)) {
        const p: Point = [c[0] + x * quantum, c[1] + z * quantum];
        taken.push([...p, 0.6]);
        put(kinds[kind], p, long / 10, short / 10);
      }
    } else {
      for (let n = 0; n < Math.min(9, 2 + size / 45); n++)
        put("vent", spot(0.8, 1.2));
      for (let n = 0; n < Math.min(6, size / 110); n++)
        put(random() < 0.6 ? "hood" : "skylight", spot(1.2, 1.6));
      if (random() < 0.3) put("hatch", spot(1.4, 2), 1.3, 0.9);
    }
    // Repairs show as rectangles of newer or older felt.
    if (!u.p && looks[i].material !== materials.membrane)
      for (
        let n = random() < 0.6 ? 1 + Math.floor(random() * 3) : 0;
        n > 0;
        n--
      ) {
        const w = 0.8 + random() * 2.2,
          d = 0.7 + random() * 1.1,
          p = spot(1.6, 0);
        if (!p || !here(...p)) continue;
        taken.pop();
        const c = Math.cos(turn),
          s = Math.sin(turn);
        const patch = [
          [-w, -d],
          [-w, d],
          [w, d],
          [w, -d],
        ].map(([m, k]): Point => [
          p[0] + (m * c + k * s) / 2,
          p[1] + (k * c - m * s) / 2,
        ]);
        const high = y + layer(patch);
        sheet.fan(
          patch.map(([x, z]) => [x, high, z]),
          [0, 1, 0],
          looks[i].color.clone().multiplyScalar(0.88 + random() * 0.24),
          materials.gravel,
          place,
          v.owner,
        );
      }
    if (home && old && random() < 0.38) {
      // Chimneys rise from the wall between two homes, near the back.
      const k = Math.floor(random() * ring.length),
        a = ring[k],
        d = ring[(k + 1) % ring.length];
      const run = Math.hypot(d[0] - a[0], d[1] - a[1]);
      if (run > 6) {
        const t = 0.25 + random() * 0.5,
          side = Math.sign(area(ring)) * 0.32;
        add(
          "chimney",
          [
            a[0] + (d[0] - a[0]) * t - ((d[1] - a[1]) / run) * side,
            a[1] + (d[1] - a[1]) * t + ((d[0] - a[0]) / run) * side,
          ],
          0.62,
          0.5,
          1 + random() * 0.5,
          pick(["#7a4a3c", "#80584a", "#6c4437", "#8a7466"]),
        );
      }
    }
    if (home && size < 400) {
      if (random() < 0.16) put("condenser", spot(1.6, 1.4), 1, 1);
      if (random() < 0.1)
        add(
          "dish",
          spot(1, 1) ?? [NaN, NaN],
          0.65,
          0.65,
          0.65,
          "#9b9d9c",
          2.4 + random() * 0.4,
        );
    }
    if (size > 900) {
      // A wide roof is a floor of its own: rows of equipment, drains in shallow pools and long
      // seams, wherever the photograph records nothing.
      const c = Math.cos(turn),
        s = Math.sin(turn);
      const on = (m: number, k: number): Point => [
        b.center[0] + m * c + k * s,
        b.center[1] + k * c - m * s,
      ];
      const local = ring.map(([x, z]): Point => {
        const m = x - b.center[0],
          k = z - b.center[1];
        return [m * c - k * s, m * s + k * c];
      });
      const [m0, k0, m1, k1] = box(local);
      const seam = (a: Point, d: Point, wide: number, shade: number) => {
        const run = Math.hypot(d[0] - a[0], d[1] - a[1]),
          x = (d[0] - a[0]) / run,
          z = (d[1] - a[1]) / run;
        const reach = (t: number): Point => [a[0] + x * t, a[1] + z * t];
        // Only this level carries the seam, however far the roof goes on beside it.
        const [first, last] = within(a, d, [ring]);
        if (last - first < 4) return;
        const [from, to] = within(reach(first), reach(last), v.rings).map((t) => first + t);
        if (to - from < 4) return;
        const corner = (t: number, side: number): Point => [
          a[0] + x * t - z * side,
          a[1] + z * t + x * side,
        ];
        const middleOf: Point = [
          a[0] + (x * (from + to)) / 2,
          a[1] + (z * (from + to)) / 2,
        ];
        if (!holds(...middleOf)) return;
        const strip = [
          corner(from + 0.4, -wide / 2),
          corner(from + 0.4, wide / 2),
          corner(to - 0.4, wide / 2),
          corner(to - 0.4, -wide / 2),
        ];
        const high = y + layer(strip);
        sheet.fan(
          strip.map(([x, z]) => [x, high, z]),
          [0, 1, 0],
          looks[i].color.clone().multiplyScalar(shade),
          looks[i].material,
          place,
          v.owner,
        );
      };
      const lap = 5.5 + random() * 3;
      for (let k = k0 + lap * 0.6; k < k1; k += lap)
        seam(on(m0 - 1, k), on(m1 + 1, k), 0.24, 0.62 + random() * 0.14);
      for (let m = m0 + 12 + random() * 14; m < m1; m += 24 + random() * 16)
        seam(on(m, k0 - 1), on(m, k1 + 1), 0.4, 0.58);
      const pool = (p: Point, reach: number, shade: number) => {
        const lobes = [random() * 6.28, random() * 6.28];
        const shape = Array.from({ length: 16 }, (_, n): Point => {
          const t = (n * Math.PI) / 8,
            r =
              reach *
              (0.72 +
                0.2 * Math.sin(2 * t + lobes[0]) +
                0.1 * Math.sin(5 * t + lobes[1]));
          return [p[0] + r * Math.cos(t) * 1.25, p[1] + r * Math.sin(t) * 0.85];
        });
        if (!shape.every((p) => here(...p))) return;
        sheet.stain(
          shape,
          heart(shape, reach * 0.3),
          y + layer(shape),
          looks[i],
          looks[i].color.clone().multiplyScalar(shade),
          place,
          v.owner,
        );
      };
      const recorded = [...taken];
      const blank = ([x, z]: Point, room: number) =>
        !recorded.some(([a, d]) => Math.hypot(a - x, d - z) < room);
      const works = b.use === "industrial" || b.use === "commercial";
      const grid = 11 + random() * 4,
        skylit = random() < (works ? 0.6 : 0.3),
        busy = works ? 0.85 : 0.5;
      let row = 0;
      for (let k = k0 + grid * 0.55; k < k1; k += grid, row++) {
        const long = 2.6 + random() * 2.2,
          deep = 1.6 + random() * 0.7,
          shift = random() * grid;
        for (let m = m0 + shift * 0.5 + 3; m < m1; m += grid) {
          const p = on(m, k + (random() - 0.5) * 1.2);
          if (random() < 0.75)
            pool(
              on(m + random() * 5, k + (random() - 0.5) * grid),
              1.8 + random() * random() * 9,
              random() < 0.7 ? 0.62 + random() * 0.24 : 1.1,
            );
          if (!here(...p) || !own(...p)) continue;
          if (row % 2 && random() < 0.5) {
            const d = on(m + grid / 2, k + grid / 2);
            if (blank(d, 4)) {
              pool(d, 1.6 + random() * 2.2, 0.55);
              add("drain", d, 0.5, 0.5, 0.5, "#4b4d4d");
            }
          }
          if (!blank(p, 8)) continue;
          if (row % 2 === 0) {
            if (random() > busy) continue;
            const unit = add(
              "plant",
              p,
              long,
              deep,
              1.5 + random() * 0.7,
              pick(["#b9bcba", "#a7a9a4", "#c4c3bb"]),
            );
            if (unit && random() < 0.5) {
              const reach = 3 + random() * 4;
              add(
                "duct",
                on(m + long / 2 + 1.4 + reach / 2, k),
                reach,
                0.7,
                0.6,
                pick(galvanised),
              );
            }
          } else if (skylit) {
            add("skylight", p, 2.4, 1.5, 1, "#cfd6d8");
            add("skylight", on(m + 4, k), 2.4, 1.5, 1, "#cfd6d8");
          } else if (random() < 0.5)
            put(random() < 0.6 ? "hood" : "vent", p, 1.3, 1.3);
        }
      }
    } else if (!home && size > 260) {
      const n = Math.min(9, Math.round(size / 330));
      for (let k = 0; k < n; k++) {
        const p = spot(3, 4.5);
        if (!p) continue;
        const long = 2.2 + random() * 2.6;
        put("plant", p, Math.max(3.1, long), 1.6 + random() * 0.7);
        if (random() < 0.45)
          add(
            "duct",
            [p[0] + Math.cos(turn) * long, p[1] - Math.sin(turn) * long],
            2.5 + random() * 4,
            0.6,
            0.55,
            pick(galvanised),
          );
      }
    }
  });
}
