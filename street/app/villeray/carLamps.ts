import { parts, scale, stride, type CarModel } from "./carModels.ts";

/** The middle of a lamp on the right side of a car: ahead, up, aside, and how far it faces away from straight ahead or behind. */
export type Lamp = [x: number, y: number, z: number, turned: number];
export type CarLamps = { front: Lamp; rear: Lamp };
type Measures = Pick<CarModel, "size" | "grow">;
type Mesh = NonNullable<CarModel["levels"]>[number];

/** Metres between the places looked at, and how many of them a lamp may be interrupted for. */
const step = 0.02,
  gap = 1;
/** Between how many metres above the road the main lamps lie. Fog lamps and reflectors are lower, markers and flashers higher. */
const lowest = 0.4,
  highest = 1.7;
const lit = { front: [parts.lamp, parts.glow], rear: [parts.red, parts.bulb] };

/**
 * What one sees of the right half of a car from far ahead or behind, point by point: the first
 * surface that is not clear, how far out it lies and which way it is turned. Only where something
 * is made of `wanted`, or nothing without that.
 */
function seen({ vertices, clear, rest }: Mesh, { size, grow = 1 }: Measures, way: number, wanted: readonly number[]) {
  // Lamps lie in the last quarter of a car, unlike the lights on its mirrors and sides.
  const metre = grow / scale,
    // In the numbers of the shape.
    end = size[0] / 4 / metre,
    floor = lowest / metre,
    roof = highest / metre;
  let [low, high, inner, outer] = [Infinity, -Infinity, Infinity, -Infinity];
  // What only some of a model wear is not there on the others.
  const worn = (first: number) => vertices[first + 7] >> 5;
  for (const index of [rest, clear])
    for (let i = 0; i < index.length; i++) {
      const v = index[i] * stride;
      if (
        !wanted.includes(vertices[v + 3]) ||
        vertices[v] * way < end ||
        vertices[v + 1] < floor ||
        vertices[v + 1] > roof ||
        vertices[v + 2] < 0 ||
        worn(v)
      )
        continue;
      const y = vertices[v + 1] * metre,
        z = vertices[v + 2] * metre;
      low = Math.min(low, y);
      high = Math.max(high, y);
      inner = Math.min(inner, z);
      outer = Math.max(outer, z);
    }
  if (high < low) return;
  const wide = Math.ceil((outer - inner) / step) + 1,
    tall = Math.ceil((high - low) / step) + 1;
  const out = new Float32Array(wide * tall).fill(-1),
    part = new Int8Array(wide * tall).fill(-1),
    turned = new Float32Array(wide * tall),
    covered = new Uint8Array(wide * tall);
  /** The first and the last place between the least and the most of three numbers. */
  const first = (from: number, a: number, b: number, c: number) => Math.max(0, Math.ceil((Math.min(a, b, c) - from) / step)),
    last = (from: number, a: number, b: number, c: number, many: number) => Math.min(many - 1, Math.floor((Math.max(a, b, c) - from) / step));
  for (const index of [rest, clear])
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i] * stride,
        b = index[i + 1] * stride,
        c = index[i + 2] * stride,
        kind = vertices[a + 3];
      if (kind === parts.glass || worn(a) || Math.max(vertices[a] * way, vertices[b] * way, vertices[c] * way) < end) continue;
      const ay = vertices[a + 1] * metre,
        by = vertices[b + 1] * metre,
        cy = vertices[c + 1] * metre;
      const under = first(low, ay, by, cy),
        top = last(low, ay, by, cy, tall);
      if (under > top) continue;
      const az = vertices[a + 2] * metre,
        bz = vertices[b + 2] * metre,
        cz = vertices[c + 2] * metre;
      const left = first(inner, az, bz, cz),
        right = last(inner, az, bz, cz, wide);
      const area = (bz - az) * (cy - ay) - (cz - az) * (by - ay);
      if (left > right || Math.abs(area) < 1e-9) continue;
      const ax = vertices[a] * metre * way,
        bx = vertices[b] * metre * way,
        cx = vertices[c] * metre * way;
      // How much farther out it lies for each metre aside.
      const aside = ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / area;
      for (let row = under; row <= top; row++)
        for (let k = left; k <= right; k++) {
          const z = inner + k * step - az,
            y = low + row * step - ay;
          const u = (z * (cy - ay) - (cz - az) * y) / area,
            v = ((bz - az) * y - z * (by - ay)) / area;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const n = row * wide + k;
          if (kind === parts.lens && !wanted.includes(kind)) {
            covered[n] = 1;
            continue;
          }
          const x = ax + u * (bx - ax) + v * (cx - ax);
          if (x <= out[n]) continue;
          out[n] = x;
          part[n] = kind;
          turned[n] = -aside;
        }
    }
  return { wide, tall, low, inner, out, part, turned, covered };
}

/** The largest lamp that one sees at one end of a car. */
function largest(mesh: Mesh, model: Measures, way: number, wanted: readonly number[], apart: boolean): Lamp | undefined {
  const view = seen(mesh, model, way, wanted);
  if (!view) return;
  const { wide, tall, low, inner, out, part, turned, covered } = view;
  const is = (n: number) => wanted.includes(part[n]);
  const known = new Uint8Array(wide * tall);
  let best: number[] = [],
    most = 0;
  for (let start = 0; start < known.length; start++) {
    if (known[start] || !is(start)) continue;
    known[start] = 1;
    const piece = [start];
    for (const n of piece) {
      const row = Math.floor(n / wide),
        k = n % wide;
      for (let r = Math.max(0, row - gap); r <= Math.min(tall - 1, row + gap); r++)
        for (let c = Math.max(0, k - gap); c <= Math.min(wide - 1, k + gap); c++) {
          const m = r * wide + c;
          // The lights behind one cover are one lamp.
          if (known[m] || !(is(m) || (!apart && covered[m]))) continue;
          known[m] = 1;
          piece.push(m);
        }
    }
    const shown = piece.filter(is);
    if (apart && shown.some((n) => inner + (n % wide) * step < 0.2)) continue;
    // Of a pair as large as each other, the outer one.
    const weight = shown.reduce((sum, n) => sum + inner + (n % wide) * step, 0);
    if (weight > most) [best, most] = [shown, weight];
  }
  if (!best.length) return;
  const mean = (of: (n: number) => number) => best.reduce((sum, n) => sum + of(n), 0) / best.length;
  const across = mean((n) => n % wide),
    up = mean((n) => Math.floor(n / wide));
  // The middle of a bent or divided lamp may lie beside it.
  const away = (n: number) => Math.hypot((n % wide) - across, Math.floor(n / wide) - up);
  const middle = best.reduce((a, b) => (away(b) < away(a) ? b : a));
  return [
    out[middle] * way,
    low + Math.floor(middle / wide) * step,
    inner + (middle % wide) * step,
    // Towards the middle of the road it is only the bowl behind the glass that faces.
    Math.max(0, Math.atan(mean((n) => Math.max(-3, Math.min(3, turned[n]))))),
  ];
}

/** Where the headlights and the tail lights of a car sit, from its own shape. */
export function lampsOf(mesh: Mesh, model: Measures): CarLamps {
  const front =
      largest(mesh, model, 1, lit.front, false) ??
      // The simplest shapes only keep the cover of a lamp.
      largest(mesh, model, 1, [parts.lens], false) ??
      // Some old cars have lamps that are all chrome: the largest piece of it that stands by itself.
      largest(mesh, model, 1, [parts.chrome], true),
    rear = largest(mesh, model, -1, lit.rear, false);
  if (!front || !rear) throw new Error("A car without lamps");
  return { front, rear };
}
