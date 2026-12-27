import type { Point } from "./geo";

/** What a triangle belongs to, by the numbers in the packed models. */
export const parts = {
  paint: 0,
  /** Windows, clear covers of lamps and red ones let light through, from here … */
  glass: 1,
  lens: 2,
  /** … to here. */
  red: 3,
  tyre: 4,
  rim: 5,
  disc: 6,
  plate: 7,
  /** Seats, the wheel and the dashboard. */
  inside: 8,
  /** Rough black plastic. */
  trim: 9,
  /** Polished black. */
  gloss: 10,
  chrome: 11,
  /** The bright bowl of a lamp. */
  lamp: 12,
  /** White lights that are on by day. */
  glow: 13,
  amber: 14,
  /** Red lights behind their lens. */
  bulb: 15,
  mirror: 16,
  /** The lamp on the roof, which only some cars wear. */
  taxi: 17,
  /** The second colour of a livery. */
  coat: 18,
  /** Lights that flash on the roof of a police car, an ambulance or a fire engine. */
  beacon: 19,
  /** Bare metal, such as aluminium or galvanised steel. */
  metal: 20,
  /** The dots of a lit display. */
  sign: 21,
  /** Tape that throws the light of lamps back. */
  tape: 22,
};
/** The colours behind the numbers that a vertex can carry beside its part, from 1. */
export const tones = [
  "#e9ecee", // 1 white
  "#1591d3", // 2 sky blue
  "#3f9b41", // 3 leaf green
  "#e6d433", // 4 lemon
  "#7f8487", // 5 grey
  "#0b0c0d", // 6 black
  "#b3121a", // 7 red
  "#c3c6c8", // 8 aluminium
  "#f07a12", // 9 orange
  "#1c5cb4", // 10 blue
  "#303336", // 11 dark grey
  "#ff8a1c", // 12 the amber of a display
  "#e2a60c", // 13 the yellow of school buses
  "#5b4634", // 14 earth
  "#5e6266", // 15 steel
  "#ffffff", // 16 the white of a lamp
  // From here on, what a bus holds. Its lamps shine on it after dark.
  "#d9dbd8", // 17 ceiling
  "#23408f", // 18 seats
  "#d8a514", // 19 poles
  "#777a7c", // 20 panels
  "#2c2e31", // 21 floor
] as const;
/** The first of the colours that lie in the light of a bus. */
export const indoors = 17;
/** Stands for one of the two colours of the company that owns the truck. */
export const company = { first: 30, second: 31 };
/** The number of a colour behind each part, and after it which of four kinds of the model wears the part, from 1. */
export const toned = (part: number, tone = 0, variant = 0) => part + 32 * (tone + 32 * variant);
/** Whether something lies behind this part that shows through it. */
export const isClear = (part: number) => part >= parts.glass && part <= parts.red;
/** Whether it turns with the wheels. */
export const isWheel = (part: number) => part >= parts.tyre && part <= parts.disc;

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
type Stored = {
  vertices: [at: number, count: number];
  index: [at: number, count: number];
};
type Vec = [number, number, number];
type Packed = {
  name: string;
  size: [length: number, width: number, height: number];
  shape: Shape;
  /** The middle of the right front wheel. */
  hub: Vec;
  /** How far ahead the front and the rear axle lie. */
  axles: Point;
  /** How far a second rear axle lies behind the first. */
  tandem?: number;
  plate: { points: number[]; normal: Vec };
  /** The model it stands in for, now and then. */
  instead?: string;
  /** The place of the driver, where the roof of the whole does not tell. */
  cab?: Pick<Shape, "roof" | "cabin" | "belt" | "height"> & { entry?: "right" };
  /** The one of its kind that looks best from the seat of its driver. */
  finest?: boolean;
  /** Up to which height the sills and arches are of black plastic. */
  cladding?: number;
  /** Behind which place the windows are darker, and how dark. */
  tint?: Point;
  /** How many times smaller than the car its stored places are: whole numbers end at four metres. */
  grow?: number;
  /** One half of what is the same on both sides, what is not, what is inside, and one wheel. */
  levels: Level[];
};
type Level = { half?: Stored; own?: Stored; inside?: Stored; wheel?: Stored; /** The rear ones, where they differ. */ rear?: Stored };
/** The room a level needs: its vertices, and the corners of what light passes through and of the rest. */
type Room = [vertices: number, clear: number, rest: number];
/** One whose shape lies in a file of its own, which comes after the street is there. */
type Announced = Omit<Packed, "levels"> & { rooms: Room[] };
type Mesh = {
  /** Eight whole numbers for each vertex: place, part, folded normal, how open it lies, and its colour. */
  vertices: Int16Array;
  /** Three vertices for each triangle: first of what light passes through, then of the rest. */
  clear: Uint16Array;
  rest: Uint16Array;
};
export type CarModel = Omit<Packed, "levels" | "plate"> & {
  rooms: Room[];
  /** Missing until the shape has come. */
  levels?: Mesh[];
};
/** Numbers of one vertex. The last two say how open it lies and its colour, or the place on the plate. */
export const stride = 8;
export const scale = 8000;
/** The largest number of a folded normal, and of a share. */
export const unit = 32000;
const fields = 7;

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
}: Shape, grow = 1): Mesh {
  const rest: number[] = [],
    clear: number[] = [],
    vertices: number[] = [];
  type V = Vec;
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
    const first = vertices.length / stride;
    for (const corner of corners)
      vertices.push(
        ...corner.map((v) => Math.round((v / grow) * scale)),
        part,
        Math.round(p * unit),
        Math.round(q * unit),
        unit,
        0,
      );
    list.push(...[0, 1, 2, 0, 2, 3].map((i) => first + i));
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
    [rest, parts.glass],
    parts.paint,
  );
  return {
    vertices: Int16Array.from(vertices),
    clear: Uint16Array.from(clear),
    rest: Uint16Array.from(rest),
  };
}

/** Rows of numbers from their steps: first all low bytes, then all high ones. */
function rowsOf(bytes: Uint8Array, [at, count]: [number, number], wide: number) {
  const total = count * wide,
    out = new Int16Array(total);
  for (let k = 0, n = 0; k < wide; k++) {
    let last = 0;
    for (let i = 0; i < count; i++, n++) {
      const step = bytes[at + n] | (bytes[at + total + n] << 8);
      last = (last + ((step >> 1) ^ -(step & 1))) | 0;
      out[i * wide + k] = last;
    }
  }
  return out;
}

/** 12 by 6 inches, in metres. */
const plateSize = [0.3048, 0.1524];
/** The corners of a plate of the right size where the model holds its own, however far that leans. */
function plateCorners({ points }: Packed["plate"]) {
  const at = (i: number) => points.slice(i * 3, i * 3 + 3);
  const [a, b, c] = [at(0), at(1), at(2)];
  const middle = a.map((v, k) => (v + c[k]) / 2);
  const [along, up] = [[a, b], [b, c]].map(([from, to], n) => {
    const way = to.map((v, k) => v - from[k]);
    return way.map((v) => (v / Math.hypot(...way) / 2) * plateSize[n]);
  });
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) =>
    middle.map((m, k) => m + along[k] * u + up[k] * v),
  );
}

/** Puts a car together from its pieces. */
function assembled({ hub, axles, tandem, plate, grow = 1 }: Packed, level: Level, bytes: Uint8Array, plated: boolean): Mesh {
  const metre = scale / grow;
  const places = tandem ? [...axles, axles[1] - tandem] : axles;
  const wheels = [1, -1].flatMap((side) => places.map((x): [Vec, number] => [[x, hub[1], hub[2] * side], side]));
  const middle: [Vec, number][] = [[[0, 0, 0], 1]];
  const copies = {
    half: [...middle, [[0, 0, 0], -1] as [Vec, number]],
    own: middle,
    inside: middle,
    wheel: level.rear ? wheels.filter(([[x]]) => x === axles[0]) : wheels,
    rear: wheels.filter(([[x]]) => x !== axles[0]),
  };
  const pieces = (Object.keys(copies) as (keyof typeof copies)[]).flatMap((name) => {
    const piece = level[name];
    if (!piece) return [];
    const rows = rowsOf(bytes, piece.vertices, fields),
      index = new Uint16Array(rowsOf(bytes, piece.index, 1).buffer);
    return copies[name].map(([at, side]) => ({ rows, index, at, side }));
  });
  const count = pieces.reduce((n, p) => n + p.rows.length / fields, plated ? 4 : 0);
  const vertices = new Int16Array(count * stride);
  // Size the two index buffers before copying the triangles. Window glass draws separately.
  let transparent = 0, indices = plated ? 6 : 0;
  for (const { rows, index } of pieces) {
    indices += index.length;
    for (let k = 0; k < index.length; k += 3)
      if (isClear(rows[index[k] * fields + 6] & 31)) transparent += 3;
  }
  const clear = new Uint16Array(transparent), rest = new Uint16Array(indices - transparent);
  let first = 0, glass = 0, body = 0;
  for (const { rows, index, at, side } of pieces) {
    const own = rows.length / fields;
    // The packed rows carry position, two normal components, exposure and the part number.
    for (let r = 0, v = first * stride; r < rows.length; r += fields, v += stride) {
      const part = rows[r + 6];
      vertices[v] = rows[r] * 2 + at[0] * metre;
      vertices[v + 1] = rows[r + 1] * 2 + at[1] * metre;
      vertices[v + 2] = rows[r + 2] * 2 * side + at[2] * metre;
      vertices[v + 3] = part & 31;
      vertices[v + 4] = rows[r + 3] * 64;
      vertices[v + 5] = rows[r + 4] * 64 * side;
      vertices[v + 6] = (rows[r + 5] / 60) * unit;
      vertices[v + 7] = part >> 5;
    }
    for (let k = 0; k < index.length; k += 3) {
      const window = isClear(rows[index[k] * fields + 6] & 31);
      const list = window ? clear : rest, start = window ? glass : body;
      // In a mirror, triangles turn the other way.
      list[start] = first + index[k];
      list[start + 1] = first + index[k + (side > 0 ? 1 : 2)];
      list[start + 2] = first + index[k + (side > 0 ? 2 : 1)];
      if (window) glass += 3;
      else body += 3;
    }
    first += own;
  }
  if (plated) {
    const [x, y, z] = plate.normal,
      l = Math.abs(x) + Math.abs(y) + Math.abs(z),
      corners = plateCorners(plate);
    [0, 1, 2, 3].forEach((i) =>
      vertices.set(
        [
          ...corners[i].map((v) => v * metre),
          parts.plate,
          (x / l) * unit,
          (z / l) * unit,
          i % 3 ? unit : 0,
          i > 1 ? unit : 0,
        ],
        (first + i) * stride,
      ),
    );
    rest.set([0, 1, 2, 0, 2, 3].map((i) => first + i), body);
  }
  return { vertices, clear, rest };
}

/** What a file of models holds: a list of them, and the bytes that their shapes count in. */
function unpacked(buffer: ArrayBuffer) {
  const long = new DataView(buffer).getUint32(0, true);
  const head: { models: (Packed | Announced)[] } = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 4, long)),
  );
  return { models: head.models, bytes: new Uint8Array(buffer, 4 + long) };
}
const roomOf = ({ vertices, clear, rest }: Mesh): Room => [vertices.length / stride, clear.length, rest.length];
/** Its levels of detail. The last one is made of plain faces. */
const levelsOf = (packed: Packed, bytes: Uint8Array) => [
  ...packed.levels.map((level, n) => assembled(packed, level, bytes, n < 3)),
  plainCar(packed.shape, packed.grow),
];

/** Reads the packed models, with the names and sizes of those whose shapes come later. */
export function carModels(buffer: ArrayBuffer): CarModel[] {
  const { models, bytes } = unpacked(buffer);
  return models.map((packed) => {
    if ("rooms" in packed) return packed;
    const { levels: _stored, plate: _plate, ...car } = packed;
    const levels = levelsOf(packed, bytes);
    return { ...car, rooms: levels.map(roomOf), levels };
  });
}
/** The shapes that come later, one at a time. */
export function* lateShapes(buffer: ArrayBuffer): Generator<{ name: string; levels: Mesh[] }> {
  const { models, bytes } = unpacked(buffer);
  for (const packed of models)
    if ("levels" in packed) yield { name: packed.name, levels: levelsOf(packed, bytes) };
}
