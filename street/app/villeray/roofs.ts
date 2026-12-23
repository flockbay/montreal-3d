import * as T from "three";
import { inside, roofY, type Point, type Roof } from "./geo.ts";

// What the aerial photograph shows of one roof: who shares it, its colours and what stands on it.
// Places are counted from the middle of the building in units of 5 cm.
export type Unit = {
  r: number[];
  c?: string;
  m?: number;
  seen?: number;
  o?: [kind: number, x: number, z: number, long: number, short: number][];
};
export type RoofRecord = {
  // The direction of the walls.
  a: number;
  u: Unit[];
  // Middle, sides, turn and height of each room on top of the roof.
  rooms?: [number, number, number, number, number, number][];
};
export type RoofRecords = Record<string, RoofRecord>;
// One level of a building: everything under one flat or pitched roof.
export type Volume = {
  roof: Roof;
  owner: number;
  // The ground under the middle of the building, and the top of the walls above it.
  base: number;
  h: number;
  rings: Point[][];
  layer: "always" | "read" | "plain";
};
export const materials = { gravel: 0, membrane: 1, shingle: 2, metal: 3, plain: 4 };

// Roofs the photograph does not show: the usual colours, in their usual proportions.
const usual = [
  "#5d5d5b", "#66645f", "#555654", "#6f6d68", "#5f605f", "#787671", "#4b4a49",
  "#8c8b86", "#c9cac6", "#6a5f57",
];
const copings = ["#a5a8a7", "#8f9393", "#b9bab6", "#6d6e6c", "#57504a", "#c6c4bd", "#7d8181"];

export function numbers(seed: number) {
  let state = (Math.imul(seed + 7, 48271) >>> 0) % 2147483647 || 1;
  for (let i = 0; i < 3; i++) state = (state * 16807) % 2147483647;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

export const area = (r: Point[]) =>
  r.reduce((sum, [x, z], i) => {
    const [u, v] = r[(i + 1) % r.length];
    return sum + (x * v - u * z) / 2;
  }, 0);

/** How far the walls rise above the roof they enclose. */
export function parapet(b: Roof, h = b.h) {
  if (b.pitch) return 0;
  if (h < 4.2 && Math.abs(area(b.rings[0])) < 70) return 0.05;
  return b.use === "residential" || h < 5 ? 0.3 : 0.5;
}

/** The convex shape two convex shapes share. */
export function shared(a: Point[], b: Point[]): Point[] {
  const turn = Math.sign(area(b));
  let kept = a;
  for (let i = 0; i < b.length && kept.length; i++) {
    const [x, z] = b[i],
      [u, v] = b[(i + 1) % b.length];
    const side = ([p, q]: Point) => ((u - x) * (q - z) - (v - z) * (p - x)) * turn;
    const next: Point[] = [];
    kept.forEach((p, j) => {
      const q = kept[(j + 1) % kept.length],
        s = side(p),
        e = side(q);
      if (s >= 0) next.push(p);
      if (s >= 0 !== e >= 0) {
        const t = s / (s - e);
        next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    });
    kept = next;
  }
  return kept.length > 2 ? kept : [];
}

export function triangles(rings: Point[][]): Point[][] {
  const [outer, ...holes] = rings.map((r) => r.map(([x, z]) => new T.Vector2(x, z)));
  const points = rings.flat();
  return T.ShapeUtils.triangulateShape(outer, holes).map((t) => t.map((i) => points[i]));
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
const apart = (a: Box, b: Box) => a[0] > b[2] || b[0] > a[2] || a[1] > b[3] || b[1] > a[3];

/** Volumes by place, to ask what stands beside a wall. */
export function heights(volumes: Volume[]) {
  const cell = 24;
  const cells = new Map<string, { v: Volume; b: Box }[]>();
  for (const v of volumes) {
    const b = box(v.rings[0]);
    for (let i = Math.floor(b[0] / cell); i * cell <= b[2]; i++)
      for (let j = Math.floor(b[1] / cell); j * cell <= b[3]; j++) {
        const key = i + " " + j;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key)!.push({ v, b });
      }
  }
  return ([x, z]: Point, layer: Volume["layer"] = "always") => {
    let best = -Infinity;
    for (const { v, b } of cells.get(Math.floor(x / cell) + " " + Math.floor(z / cell)) ?? []) {
      if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
      if (v.layer !== "always" && v.layer !== (layer === "plain" ? "plain" : "read")) continue;
      const y = v.base + roofY({ ...v.roof, h: v.h }, [x, z]);
      if (y > best && inside([x, z], v.rings)) best = y;
    }
    return best;
  };
}

/** Quads and triangles with a colour, a material and a place on the roof in metres. */
export class Sheets {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];
  places: number[] = [];
  index: number[] = [];
  owners: number[] = [];
  private count = 0;
  fan(
    points: [number, number, number][],
    normal: [number, number, number],
    color: T.Color,
    material: number,
    place: (p: [number, number, number]) => Point,
    owner: number,
  ) {
    for (const p of points) {
      this.positions.push(...p);
      this.normals.push(...normal.map((n) => Math.round(n * 127)), 0);
      // The shader reads these as they are: more even steps in the dark than plain light.
      this.colors.push(...[color.r, color.g, color.b].map((v) => Math.round(Math.sqrt(v) * 255)), material * 32);
      const [u, v] = place(p);
      this.places.push(...[u, v].map((n) => T.MathUtils.clamp(Math.round(n * 100), -32767, 32767)));
    }
    for (let i = 2; i < points.length; i++) {
      this.index.push(this.count, this.count + i - 1, this.count + i);
      this.owners.push(owner);
    }
    this.count += points.length;
  }
  mesh(material: T.Material) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("normal", new T.Int8BufferAttribute(this.normals, 4, true));
    g.setAttribute("tone", new T.Uint8BufferAttribute(this.colors, 4, true));
    g.setAttribute("place", new T.Int16BufferAttribute(this.places, 2));
    g.setIndex(this.index);
    const mesh = new T.Mesh(g, material);
    mesh.userData.owners = this.owners;
    return mesh;
  }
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

/** Roof surfaces, the walls around them and everything that stands on them. */
export function layRoofs(volumes: Volume[], records: RoofRecords, above = heights(volumes)) {
  const block = 500;
  const sheets = new Map<string, Sheets>();
  const things: Thing[] = [];
  const furnished = new Set<number>();
  for (const v of volumes) {
    const { roof: b, base, rings, layer, owner } = v;
    const key = [layer, ...b.center.map((n) => Math.floor(n / block))].join(" ");
    if (!sheets.has(key)) sheets.set(key, new Sheets());
    const sheet = sheets.get(key)!;
    const record = records[b.id];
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
      const color = u.c ?? (known && own() < 0.5 ? known.c! : usual[Math.floor(own() * usual.length)]);
      return { color: new T.Color(color), material: u.m ?? (b.pitch ? 2 : 0) };
    });
    if (!looks.length)
      looks.push({ color: new T.Color(b.pitch ? "#5b544e" : spare), material: b.pitch ? 2 : 0 });
    const up: [number, number, number] = [0, 1, 0];
    if (b.pitch) {
      pitched(sheet, v, looks[0].color, place);
      continue;
    }
    const rise = parapet(b, v.h);
    const y = base + v.h - rise;
    const flat = (shape: Point[], look: (typeof looks)[number]) => {
      const points = shape.map(([x, z]): [number, number, number] => [x, y, z]);
      if (area(shape) > 0) points.reverse();
      sheet.fan(points, up, look.color, look.material, place, owner);
    };
    const whole = units.map((u) => unitRing(u, b.center));
    const plain =
      layer === "always" && rings.length === 1 && rings[0] === b.rings[0] && whole.length > 0;
    if (plain) whole.forEach((ring, i) => triangles([ring]).forEach((t) => flat(t, looks[i])));
    else {
      const pieces = triangles(rings);
      let left = pieces.reduce((n, t) => n + Math.abs(area(t)), 0);
      const cut = whole.flatMap((ring, i) => triangles([ring]).map((t) => ({ t, i, b: box(t) })));
      const parts: [Point[], number][] = [];
      for (const piece of pieces) {
        const reach = box(piece);
        for (const { t, i, b } of cut) {
          if (apart(reach, b)) continue;
          const part = shared(piece, t);
          const size = Math.abs(area(part));
          if (size < 1e-4) continue;
          left -= size;
          parts.push([part, i]);
        }
      }
      // A slightly larger outline than the photographed one keeps its nearest colour.
      if (left > 0.3) {
        const look = looks[parts[0]?.[1] ?? 0];
        for (const t of pieces) flat(t, look);
        for (const [part, i] of parts)
          sheet.fan(
            (area(part) > 0 ? [...part].reverse() : part).map(([x, z]) => [x, y + 0.012, z]),
            up, looks[i].color, looks[i].material, place, owner,
          );
      } else for (const [part, i] of parts) flat(part, looks[i]);
    }

    // Walls around the roof, capped with sheet metal.
    const thick = rise < 0.1 ? 0.12 : rise > 0.4 ? 0.34 : 0.27;
    const cap = new T.Color(copings[Math.floor(random() * copings.length)]);
    const strip = (
      a: Point, d: Point, e: Point, f: Point, high: number, color: T.Color, material: number,
    ) => {
      const shape = [a, d, e, f];
      if (area(shape) > 0) shape.reverse();
      sheet.fan(shape.map(([x, z]) => [x, high, z]), up, color, material, place, owner);
    };
    const upright = (
      a: Point, d: Point, from: number, to: number, out: Point, color: T.Color, material = materials.plain,
    ) => {
      const quad: [number, number, number][] = [
        [a[0], from, a[1]], [d[0], from, d[1]], [d[0], to, d[1]], [a[0], to, a[1]],
      ];
      // Counter-clockwise as seen from the side it faces.
      if ((d[1] - a[1]) * out[0] - (d[0] - a[0]) * out[1] > 0) quad.reverse();
      sheet.fan(quad, [out[0], 0, out[1]], color, material, place, owner);
    };
    const at = (p: Point) => {
      const i = whole.findIndex((ring) => inside(p, [ring]));
      return looks[Math.max(0, i)];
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
        if (run < 0.05) return;
        const out: Point = [((d[1] - a[1]) / run) * turn, (-(d[0] - a[0]) / run) * turn];
        const mid: Point = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2];
        const next = above([mid[0] + out[0] * 0.4, mid[1] + out[1] * 0.4], layer);
        // A taller neighbour already closes this side.
        if (next > top + 0.2) return;
        const same = Math.abs(next - top) <= 0.2;
        const look = at([mid[0] - out[0] * 0.5, mid[1] - out[1] * 0.5]);
        const skirt = look.color.clone().multiplyScalar(0.9);
        strip(same ? a : beyond[i], same ? d : beyond[j], within[j], within[i], top + 0.02, cap, materials.metal);
        upright(within[i], within[j], y, top + 0.02, [-out[0], -out[1]], skirt);
        if (!same) upright(beyond[i], beyond[j], top - 0.09, top + 0.02, out, cap, materials.metal);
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
          const out: Point = [((d[1] - a[1]) / run) * turn, (-(d[0] - a[0]) / run) * turn];
          const mid: Point = [(a[0] + d[0]) / 2 + out[0] * 0.2, (a[1] + d[1]) / 2 + out[1] * 0.2];
          const other = whole.findIndex((r, j) => j !== i && inside(mid, [r]));
          if (other <= i || !inside(mid, rings)) return;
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
          strip(on(p, -half), on(q, -half), on(q, half), on(p, half), high, color, metal ? 3 : 4);
          upright(on(p, half), on(q, half), y, high, out, looks[other].color);
          upright(on(p, -half), on(q, -half), y, high, [-out[0], -out[1]], looks[i].color);
        });
      });

    if (layer === "plain") continue;
    furnish(v, y, record, whole, looks, things, furnished.has(owner), sheet, place);
    furnished.add(owner);
  }
  return { sheets, things };
}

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
  const offset = ([x, z]: Point) => (x - p.center[0]) * p.axis[0] + (z - p.center[1]) * p.axis[1];
  const flatFrom = (p.ridge - p.eave) / Math.max(0.01, p.slope);
  const far = 400;
  const [ax, az] = p.axis;
  const stripes: [number, number][] = [
    [-far, -flatFrom], [-flatFrom, 0], [0, flatFrom], [flatFrom, far],
  ];
  for (const t of triangles(rings))
    for (const [from, to] of stripes) {
      const corner = (s: number, l: number): Point => [
        p.center[0] + ax * s - az * l,
        p.center[1] + az * s + ax * l,
      ];
      const part = shared(t, [corner(from, -far), corner(to, -far), corner(to, far), corner(from, far)]);
      if (Math.abs(area(part)) < 1e-4) continue;
      const slope = Math.abs(from) === far || Math.abs(to) === far ? 0 : p.slope * Math.sign(from + to);
      const l = Math.hypot(slope, 1);
      if (area(part) > 0) part.reverse();
      sheet.fan(
        part.map((q) => [q[0], base + roofY(b, q) + 0.02, q[1]]),
        [(ax * slope) / l, 1 / l, (az * slope) / l],
        color,
        slope ? materials.shingle : materials.membrane,
        // Courses of shingles run along the ridge.
        slope ? (q) => [-(q[0] - p.center[0]) * az + (q[2] - p.center[1]) * ax, Math.abs(offset([q[0], q[2]])) * l] : place,
        owner,
      );
    }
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
  again: boolean,
  sheet: Sheets,
  place: (p: [number, number, number]) => Point,
) {
  const { roof: b, rings } = v;
  const turn = -(record?.a ?? 0);
  const here = (p: Point) => inside(p, rings);
  const old = b.year > 1880 && b.year < 1955;
  const home = b.use === "residential" || (b.use === "other" && b.h < 14);
  units.forEach((ring, i) => {
    const random = numbers(b.id * 13 + i * 7 + 3);
    const size = Math.abs(area(ring));
    if (size < 38 || v.h < 3.4) return;
    const u = record!.u[i];
    const pick = <V>(list: V[]) => list[Math.floor(random() * list.length)];
    const add = (kind: string, [x, z]: Point, w: number, d: number, h: number, color: string, spin = turn) => {
      if (here([x, z])) things.push({ kind, x, y, z, turn: spin, size: [w, h, d], color });
    };
    const [x0, z0, x1, z1] = box(ring);
    // A free spot at least `edge` metres from the walls.
    const taken: [number, number, number][] = [];
    const spot = (edge: number, room: number): Point | undefined => {
      for (let n = 0; n < 24; n++) {
        const p: Point = [x0 + random() * (x1 - x0), z0 + random() * (z1 - z0)];
        if (taken.some(([a, c, r]) => Math.hypot(a - p[0], c - p[1]) < r + room)) continue;
        if ([0, 1, 2, 3, 4, 5].every((k) => inside([p[0] + edge * Math.cos(k * 1.047), p[1] + edge * Math.sin(k * 1.047)], [ring]))) {
          taken.push([...p, room]);
          return p;
        }
      }
    };
    const put = (kind: string, p: Point | undefined, long = 0, short = 0) => {
      if (!p) return;
      if (kind === "vent") add(kind, p, 1, 1, 0.8 + random() * 0.6, pick(["#4c4d4d", "#77797a", "#3a3a3a", "#8c8f8f"]));
      else if (kind === "hood") {
        const s = T.MathUtils.clamp((long || 0.9) * 0.85, 0.7, 1.25);
        add(kind, p, s, s, s, pick(galvanised));
      } else if (kind === "skylight")
        add(kind, p, T.MathUtils.clamp(long || 1.2, 0.8, 3), T.MathUtils.clamp(short || 0.9, 0.7, 2), 1, "#cfd6d8");
      else if (kind === "hatch")
        add(kind, p, T.MathUtils.clamp(long * 0.7 || 1, 0.9, 1.6), T.MathUtils.clamp(short || 0.9, 0.8, 1.3), 1, pick(["#8d8f8d", "#6f6a62", "#a5a7a4"]));
      else if (long > 3) add("plant", p, long, Math.max(1.3, short), T.MathUtils.clamp(short * 0.7, 1.2, 2.2), pick(["#b9bcba", "#a7a9a4", "#c4c3bb"]));
      else add("condenser", p, 0.9, 0.9, 0.9, pick(["#b3b4ae", "#c3c1b8", "#8d8f8d"]));
    };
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
      for (let n = 0; n < Math.min(9, 2 + size / 45); n++) put("vent", spot(0.8, 1.2));
      for (let n = 0; n < Math.min(6, size / 110); n++) put(random() < 0.6 ? "hood" : "skylight", spot(1.2, 1.6));
      if (random() < 0.3) put("hatch", spot(1.4, 2), 1.3, 0.9);
    }
    // Repairs show as rectangles of newer or older felt.
    if (looks[i].material !== materials.membrane)
      for (let n = random() < 0.6 ? 1 + Math.floor(random() * 3) : 0; n > 0; n--) {
        const w = 0.8 + random() * 2.2,
          d = 0.7 + random() * 1.1,
          p = spot(1.6, 0);
        if (!p || !here(p)) continue;
        taken.pop();
        const c = Math.cos(turn), s = Math.sin(turn);
        const corners = [[-w, -d], [-w, d], [w, d], [w, -d]].map(([m, k]): [number, number, number] => [
          p[0] + (m * c + k * s) / 2, y + 0.02, p[1] + (k * c - m * s) / 2,
        ]);
        sheet.fan(corners, [0, 1, 0], looks[i].color.clone().multiplyScalar(0.72 + random() * 0.5), materials.gravel, place, v.owner);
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
        add("chimney", [
          a[0] + (d[0] - a[0]) * t - ((d[1] - a[1]) / run) * side,
          a[1] + (d[1] - a[1]) * t + ((d[0] - a[0]) / run) * side,
        ], 0.62, 0.5, 1 + random() * 0.5, pick(["#7a4a3c", "#80584a", "#6c4437", "#8a7466"]));
      }
    }
    if (home && size < 400) {
      if (random() < 0.16) put("condenser", spot(1.6, 1.4), 1, 1);
      if (random() < 0.1) add("dish", spot(1, 1) ?? [NaN, NaN], 1, 1, 1, "#9b9d9c", 2.4 + random() * 0.4);
    }
    if (!home && size > 260) {
      const n = Math.min(9, Math.round(size / 330));
      for (let k = 0; k < n; k++) {
        const p = spot(3, 4.5);
        if (!p) continue;
        const long = 2.2 + random() * 2.6;
        put("plant", p, Math.max(3.1, long), 1.6 + random() * 0.7);
        if (random() < 0.45)
          add("duct", [p[0] + Math.cos(turn) * long, p[1] - Math.sin(turn) * long], 2.5 + random() * 4, 0.6, 0.55, pick(galvanised));
      }
    }
  });
  if (again) return;
  for (const [x, z, w, d, t, h] of record?.rooms ?? []) {
    const p: Point = [b.center[0] + x, b.center[1] + z];
    if (!here(p)) continue;
    const random = numbers(Math.round(x * 31 + z * 7) + b.id);
    things.push({
      kind: "room", x: p[0], y, z: p[1], turn: -t, size: [w, h + 0.3, d],
      color: ["#8f8a82", "#a39d92", "#7a5a4c", "#9a9c9a", "#b3aea4"][Math.floor(random() * 5)],
    });
  }
}
