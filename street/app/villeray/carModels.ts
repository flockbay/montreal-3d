import type { Point } from "./geo";

/** What a vertex belongs to. The first seven come with the packed models. */
export const parts = {
  body: 0,
  glass: 1,
  lamp: 2,
  wheel: 3,
  plate: 4,
  panel: 5,
  inside: 6,
  paint: 7,
  trim: 8,
};
type Shape = {
  roof: Point;
  cabin: Point;
  belt: number;
  wide: number;
  hood: number;
  trunk: number;
  length: number;
  height: number;
};
type Packed = {
  name: string;
  size: [length: number, width: number, height: number];
  shape: Shape;
  levels: {
    vertices: number;
    fields: [at: number, count: number];
    index: [at: number, count: number];
  }[];
};
export type CarModel = Omit<Packed, "levels"> & {
  /** Three vertices for each triangle, eight whole numbers for each vertex. */
  levels: { glass: Int16Array; rest: Int16Array }[];
};
/** Numbers of one vertex: place, part, folded normal and place on the sheet. */
export const stride = 8;
export const scale = 8000;

function undone(steps: Int16Array, rows: number) {
  const out = new Int16Array(steps.length);
  for (let i = 0; i < steps.length; i++)
    out[i] = steps[i] + (i % rows ? out[i - 1] : 0);
  return out;
}

/** A body and a cabin with plain faces, for cars a few pixels wide. */
export function plainCar({
  roof,
  cabin,
  belt,
  wide,
  hood,
  trunk,
  length,
  height,
}: Shape) {
  const rest: number[] = [],
    glass: number[] = [];
  type V = [number, number, number];
  function quad(list: number[], part: number, corners: V[]) {
    const [a, b, c] = corners;
    const u = b.map((v, i) => v - a[i]),
      w = c.map((v, i) => v - a[i]);
    const n = [
      u[1] * w[2] - u[2] * w[1],
      u[2] * w[0] - u[0] * w[2],
      u[0] * w[1] - u[1] * w[0],
    ];
    const l = n.reduce((sum, v) => sum + Math.abs(v), 0) || 1;
    let [p, q] = [n[0] / l, n[2] / l];
    // Normals that point down fold over the edges of the square.
    if (n[1] < 0)
      [p, q] = [
        (1 - Math.abs(q)) * (p < 0 ? -1 : 1),
        (1 - Math.abs(p)) * (q < 0 ? -1 : 1),
      ];
    for (const i of [0, 1, 2, 0, 2, 3])
      list.push(
        ...corners[i].map((v) => Math.round(v * scale)),
        part,
        Math.round(p * 127) * 256,
        Math.round(q * 127) * 256,
        0,
        0,
      );
  }
  /** Four sides and a top between two rectangles: back, front, half width and height. */
  function frustum(
    [b0, f0, w0, yb0, yf0]: number[],
    [b1, f1, w1, yb1, yf1]: number[],
    sides: [number[], number],
    top: number,
  ) {
    const low: V[] = [
        [f0, yf0, w0],
        [f0, yf0, -w0],
        [b0, yb0, -w0],
        [b0, yb0, w0],
      ],
      high: V[] = [
        [f1, yf1, w1],
        [f1, yf1, -w1],
        [b1, yb1, -w1],
        [b1, yb1, w1],
      ];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      quad(...sides, [low[i], low[j], high[j], high[i]]);
    }
    quad(rest, top, [high[0], high[1], high[2], high[3]]);
  }
  const half = length / 2;
  frustum(
    [-half + 0.08, half - 0.1, wide - 0.04, 0.12, 0.12],
    [-half, half, wide, 0.36, 0.36],
    [rest, parts.trim],
    parts.trim,
  );
  frustum(
    [-half, half, wide, 0.36, 0.36],
    [-half + 0.06, half - 0.22, wide * 0.93, trunk, hood],
    [rest, parts.paint],
    parts.paint,
  );
  frustum(
    [cabin[0] - 0.08, cabin[1] + 0.1, wide * 0.88, belt - 0.03, belt - 0.03],
    [roof[0] + 0.05, roof[1], wide * 0.7, height, height],
    [glass, parts.glass],
    parts.paint,
  );
  return { glass: Int16Array.from(glass), rest: Int16Array.from(rest) };
}

/** Reads the packed models. Each gets a last level made of plain faces. */
export function carModels(buffer: ArrayBuffer): CarModel[] {
  const long = new DataView(buffer).getUint32(0, true);
  const head: { models: Packed[] } = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 4, long)),
  );
  const numbers = ([at, count]: [number, number]) =>
    new Int16Array(buffer, 4 + long + at, count);
  return head.models.map(({ name, size, shape, levels }) => ({
    name,
    size,
    shape,
    levels: [
      ...levels.map(({ vertices, fields, index }) => {
        const values = undone(numbers(fields), vertices),
          ids = undone(numbers(index), index[1]);
        const wide = fields[1] / vertices;
        const lists: Record<"glass" | "rest", number[]> = {
          glass: [],
          rest: [],
        };
        for (let i = 0; i < ids.length; i += 3) {
          const part = values[(wide - 1) * vertices + ids[i]];
          const list = part === parts.glass ? lists.glass : lists.rest;
          for (let k = 0; k < 3; k++) {
            const v = ids[i + k],
              field = (f: number) => values[f * vertices + v];
            list.push(field(0), field(1), field(2), field(7));
            list.push(field(3), field(4), field(5), field(6));
          }
        }
        return {
          glass: Int16Array.from(lists.glass),
          rest: Int16Array.from(lists.rest),
        };
      }),
      plainCar(shape),
    ],
  }));
}
