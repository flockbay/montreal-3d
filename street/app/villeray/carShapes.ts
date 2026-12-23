// Bodies of parked cars, in metres. A car faces +x, y is up and +z is its right.
// Every model has the same number of vertices in the same order at each level of
// detail, so one instanced mesh can draw them all.

type Curve = [at: number, value: number][];

export type CarModel = {
  name: string;
  length: number;
  width: number;
  height: number;
  /** Wheel radius, and axles measured from the front bumper. */
  wheel: number;
  axles: [number, number];
  sill: number;
  /** Top of the lower body, from the front bumper to the rear one. */
  shoulder: Curve;
  /** Foot of the windshield, front and rear of the roof, foot of the rear window. */
  cabin: [number, number, number, number];
  /** Half width of the glass at its foot and at the roof, as a share of the body. */
  lean: [number, number];
  /** How far the nose and the tail stand back at the bottom, the bumper and the top. */
  nose: [number, number, number];
  tail: [number, number, number];
  rails: boolean;
  /** Pillars behind the front door, measured from the front bumper. */
  pillars: number[];
  /** Where the side glass ends. */
  glassEnd: number;
  cladding: boolean;
};

export const carModels: CarModel[] = [
  {
    name: "hatch",
    length: 4.2,
    width: 1.77,
    height: 1.49,
    wheel: 0.325,
    axles: [0.83, 3.45],
    sill: 0.2,
    shoulder: [
      [0, 0.7],
      [0.3, 0.83],
      [1.05, 0.99],
      [2.2, 1.01],
      [3.6, 1.07],
      [4.2, 1.08],
    ],
    cabin: [1.02, 1.92, 3.6, 4.12],
    lean: [0.94, 0.71],
    nose: [0.09, 0, 0.16],
    tail: [0.1, 0, 0.05],
    rails: false,
    pillars: [2.2, 3.08],
    glassEnd: 3.8,
    cladding: false,
  },
  {
    name: "sedan",
    length: 4.62,
    width: 1.8,
    height: 1.44,
    wheel: 0.335,
    axles: [0.92, 3.6],
    sill: 0.19,
    shoulder: [
      [0, 0.66],
      [0.32, 0.8],
      [1.2, 0.965],
      [2.4, 0.985],
      [3.8, 1.05],
      [4.42, 1.085],
      [4.62, 1.06],
    ],
    cabin: [1.16, 2.16, 3.2, 4.12],
    lean: [0.935, 0.67],
    nose: [0.1, 0, 0.2],
    tail: [0.12, 0, 0.1],
    rails: false,
    pillars: [2.36, 3.26],
    glassEnd: 3.74,
    cladding: false,
  },
  {
    name: "crossover",
    length: 4.42,
    width: 1.83,
    height: 1.63,
    wheel: 0.36,
    axles: [0.88, 3.53],
    sill: 0.24,
    shoulder: [
      [0, 0.82],
      [0.25, 0.96],
      [1.05, 1.1],
      [2.2, 1.115],
      [3.7, 1.19],
      [4.42, 1.2],
    ],
    cabin: [1.08, 1.96, 3.72, 4.32],
    lean: [0.945, 0.72],
    nose: [0.12, 0, 0.13],
    tail: [0.12, 0, 0.07],
    rails: true,
    pillars: [2.3, 3.2],
    glassEnd: 4.0,
    cladding: true,
  },
  {
    name: "suv",
    length: 4.78,
    width: 1.92,
    height: 1.75,
    wheel: 0.39,
    axles: [0.94, 3.76],
    sill: 0.27,
    shoulder: [
      [0, 0.9],
      [0.2, 1.04],
      [1.2, 1.17],
      [2.4, 1.18],
      [4, 1.23],
      [4.78, 1.23],
    ],
    cabin: [1.26, 2.08, 4.28, 4.7],
    lean: [0.94, 0.76],
    nose: [0.12, 0, 0.08],
    tail: [0.12, 0, 0.05],
    rails: true,
    pillars: [2.5, 3.42],
    glassEnd: 4.44,
    cladding: false,
  },
  {
    name: "minivan",
    length: 5.12,
    width: 1.97,
    height: 1.75,
    wheel: 0.36,
    axles: [0.96, 4],
    sill: 0.21,
    shoulder: [
      [0, 0.74],
      [0.3, 0.9],
      [1.0, 1.06],
      [2.4, 1.08],
      [4.4, 1.12],
      [5.12, 1.12],
    ],
    cabin: [1.0, 2.05, 4.68, 5.04],
    lean: [0.935, 0.76],
    nose: [0.08, 0, 0.13],
    tail: [0.1, 0, 0.05],
    rails: true,
    pillars: [2.42, 3.6],
    glassEnd: 4.74,
    cladding: false,
  },
  {
    name: "pickup",
    length: 5.75,
    width: 2,
    height: 1.88,
    wheel: 0.4,
    axles: [1, 4.55],
    sill: 0.36,
    shoulder: [
      [0, 1.02],
      [0.16, 1.12],
      [1.3, 1.22],
      [2.5, 1.22],
      [3.85, 1.24],
      [5.75, 1.25],
    ],
    cabin: [1.3, 2.08, 3.45, 3.72],
    lean: [0.93, 0.75],
    nose: [0.12, 0, 0.03],
    tail: [0.1, 0, 0.05],
    rails: false,
    pillars: [2.62],
    glassEnd: 3.58,
    cladding: true,
  },
  {
    name: "van",
    length: 5.9,
    width: 2.03,
    height: 2.4,
    wheel: 0.36,
    axles: [0.98, 4.4],
    sill: 0.28,
    shoulder: [
      [0, 0.92],
      [0.25, 1.05],
      [0.8, 1.22],
      [2, 1.24],
      [5.9, 1.24],
    ],
    cabin: [0.72, 1.75, 5.72, 5.84],
    lean: [0.955, 0.86],
    nose: [0.08, 0, 0.12],
    tail: [0.06, 0, 0.04],
    rails: false,
    pillars: [2.12],
    glassEnd: 2.12,
    cladding: true,
  },
  {
    name: "citycar",
    length: 3.92,
    width: 1.76,
    height: 1.57,
    wheel: 0.335,
    axles: [0.72, 3.28],
    sill: 0.2,
    shoulder: [
      [0, 0.74],
      [0.24, 0.91],
      [0.85, 1.04],
      [2, 1.05],
      [3.4, 1.11],
      [3.92, 1.11],
    ],
    cabin: [0.84, 1.8, 3.42, 3.86],
    lean: [0.94, 0.71],
    nose: [0.08, 0, 0.1],
    tail: [0.1, 0, 0.05],
    rails: false,
    pillars: [2.04, 2.88],
    glassEnd: 3.56,
    cladding: false,
  },
];

export function along(curve: Curve, at: number) {
  let i = 1;
  while (i < curve.length - 1 && curve[i][0] < at) i++;
  const [a, u] = curve[i - 1],
    [b, v] = curve[i];
  const t = Math.min(1, Math.max(0, (at - a) / (b - a)));
  return u + (v - u) * t;
}
/** Smooth through its points, for lines the eye follows along the body. */
export function flowing(curve: Curve, at: number) {
  let sum = 0;
  for (let i = -2; i <= 2; i++) sum += along(curve, at + i * 0.09);
  return sum / 5;
}

/** The lines of the windows, from their foot (g = 0) to the roof (g = 1). */
export function glassHouse({ cabin, lean, height, name }: CarModel) {
  const [cowl, roofA, roofB, foot] = cabin;
  return {
    windshield: (g: number) => cowl + (roofA - cowl) * (g + 0.1 * g * (1 - g)),
    hatchback: (g: number) => foot + (roofB - foot) * (g + 0.16 * g * (1 - g)),
    share: (g: number) =>
      lean[0] + (lean[1] - lean[0]) * (g + 0.12 * g * (1 - g)),
    roofline(u: number) {
      const m = roofA + (roofB - roofA) * 0.35;
      const reach = u < m ? m - cowl : foot - m;
      const arc = name === "van" ? 0.022 : 0.075;
      return height - 0.03 - arc * ((u - m) / reach) ** 2;
    },
  };
}

// Faces of the drawing that covers a car.
export const views = {
  side: 0,
  front: 1,
  rear: 2,
  top: 3,
  wheel: 4,
  black: 5,
  paint: 6,
  plate: 7,
  tyre: 8,
  metal: 9,
  headLamp: 10,
  tailLamp: 11,
} as const;
type View = (typeof views)[keyof typeof views];

export type CarMesh = {
  /** x, y, z, view for each vertex. */
  positions: number[];
  normals: number[];
  /** Metres on the drawing of that view. */
  uvs: number[];
  indices: number[];
};

type Detail = {
  corner: number;
  between: number;
  arch: number;
  levels: number[];
  deck: number[];
  cabinSide: number;
  cabinLevels: number[];
  roof: number[];
  wheel: number;
  extras: boolean;
};
const details: Detail[] = [
  {
    corner: 5,
    between: 7,
    arch: 10,
    levels: [0, 0.05, 0.16, 0.34, 0.5, 0.63, 0.68, 0.8, 0.9, 0.955, 0.985, 1],
    deck: [0.95, 0.88, 0.55, 0.25, 0],
    cabinSide: 7,
    cabinLevels: [0, 0.1, 0.35, 0.6, 0.8, 0.9, 0.95, 0.98, 1],
    roof: [0.93, 0.6, 0.3, 0],
    wheel: 28,
    extras: true,
  },
  {
    corner: 3,
    between: 3,
    arch: 6,
    levels: [0, 0.1, 0.34, 0.65, 0.9, 1],
    deck: [0.9, 0.5, 0],
    cabinSide: 3,
    cabinLevels: [0, 0.5, 0.9, 1],
    roof: [0.8, 0],
    wheel: 14,
    extras: true,
  },
  {
    corner: 2,
    between: 1,
    arch: 0,
    levels: [0, 0.55, 1],
    deck: [0.6, 0],
    cabinSide: 1,
    cabinLevels: [0, 0.9, 1],
    roof: [0],
    wheel: 8,
    extras: false,
  },
];
/** The last level is two plain blocks, for cars a few pixels long. */
export const carDetails = details.length + 1;

const bulge: Curve = [
  [0, 0.9],
  [0.06, 0.93],
  [0.2, 0.968],
  [0.5, 0.998],
  [0.63, 1],
  [0.68, 0.99],
  [0.9, 0.968],
  [0.955, 0.954],
  [0.985, 0.938],
  [1, 0.915],
];

type LampShape = {
  rear: boolean;
  /** Where it starts across the bumper and how far back it reaches. */
  from: number;
  to: number;
  top: (t: number) => number;
  low: (t: number) => number;
};
function lampShapes(model: CarModel): LampShape[] {
  const w = model.width / 2,
    belt = (u: number) => flowing(model.shoulder, u);
  const upright = model.name === "pickup" || model.name === "van";
  const ease = (t: number) => {
    const c = Math.max(0, Math.min(1, t));
    return c * c * (3 - 2 * c);
  };
  const lamp = (
    rear: boolean,
    from: number,
    to: number,
    middle: (t: number) => number,
    deep: number,
    point: number,
  ): LampShape => {
    const tall = (t: number) =>
      (deep / 2) *
      (0.62 + 0.38 * ease(t / 0.2)) *
      (point + (1 - point) * ease((1 - t) / 0.5));
    return {
      rear,
      from,
      to,
      top: (t) => middle(t) + tall(t),
      low: (t) => middle(t) - tall(t),
    };
  };
  const top = Math.min(belt(0.12) - 0.02, belt(0) + 0.05);
  const square = upright || model.name === "suv";
  const head = lamp(
    false,
    w - (square ? 0.37 : 0.47),
    upright ? 0.4 : 0.5,
    (t) => top - 0.07 + (square ? 0.01 : 0.085 * t - 0.03),
    square ? 0.2 : 0.15,
    square ? 0.6 : 0.22,
  );
  const end = belt(model.length);
  const tail =
    model.name === "van"
      ? lamp(true, w - 0.1, 0.24, () => 0.86, 0.22, 0.8)
      : lamp(
          true,
          w - (upright ? 0.18 : model.name === "sedan" ? 0.5 : 0.38),
          upright ? 0.22 : 0.36,
          () => end - (upright ? 0.2 : model.name === "sedan" ? 0.13 : 0.18),
          upright ? 0.32 : model.name === "sedan" ? 0.16 : 0.23,
          upright ? 0.9 : 0.4,
        );
  return [head, tail];
}

function blocks(model: CarModel): CarMesh {
  const mesh: CarMesh = { positions: [], normals: [], uvs: [], indices: [] };
  const [cowl, roofA, roofB, back] = model.cabin;
  const half = model.width / 2;
  const middle = flowing(model.shoulder, (roofA + roofB) / 2);
  /** Low and high rectangles as front, rear, height and half width. */
  const block = (low: number[], high: number[]) => {
    const corner = ([front, rear, y, w]: number[], u: number, v: number) => [
      model.length / 2 - (u > 0 ? front : rear),
      y,
      w * v,
    ];
    const face = (points: number[][], normal: number[], view: View) => {
      const at = mesh.positions.length / 4;
      for (const [x, y, z] of points) {
        mesh.positions.push(x, y, z, view);
        mesh.normals.push(...normal);
        mesh.uvs.push(
          view === views.side || view === views.top ? x : z,
          view === views.top ? z : y,
        );
      }
      mesh.indices.push(at, at + 1, at + 2, at, at + 2, at + 3);
    };
    const slab = (u: number, v: number, a: number, b: number) => [
      corner(low, u, v),
      corner(low, a, b),
      corner(high, a, b),
      corner(high, u, v),
    ];
    face(slab(-1, 1, 1, 1), [0, 0.2, 0.98], views.side);
    face(slab(1, -1, -1, -1), [0, 0.2, -0.98], views.side);
    face(slab(1, 1, 1, -1), [0.9, 0.43, 0], views.front);
    face(slab(-1, -1, -1, 1), [-0.9, 0.43, 0], views.rear);
    face(
      [
        corner(high, 1, 1),
        corner(high, 1, -1),
        corner(high, -1, -1),
        corner(high, -1, 1),
      ],
      [0, 1, 0],
      views.top,
    );
  };
  block(
    [0, model.length, 0.18, half],
    [0.1, model.length - 0.05, middle, half * 0.95],
  );
  block(
    [cowl, back, middle - 0.02, half * model.lean[0]],
    [roofA, roofB, model.height, half * model.lean[1]],
  );
  return mesh;
}

export function carMesh(model: CarModel, level: number): CarMesh {
  if (level === details.length) return blocks(model);
  const d = details[level];
  const mesh: CarMesh = { positions: [], normals: [], uvs: [], indices: [] };
  const { length, width, wheel, sill } = model;
  const half = width / 2,
    x = (u: number) => length / 2 - u;
  const add = (p: number[], n: number[], view: View, uv?: number[]) => {
    const [a, b] =
      uv ??
      (view === views.side || view === views.top
        ? [p[0], view === views.side ? p[1] : p[2]]
        : [p[2], p[1]]);
    mesh.positions.push(p[0], p[1], p[2], view);
    mesh.normals.push(...n);
    mesh.uvs.push(a, b);
    return mesh.positions.length / 4 - 1;
  };

  // A grid of points over half of the car, smooth across its whole surface.
  function skin(
    grid: number[][][],
    viewOf: (i: number, j: number) => View,
    flat = false,
  ) {
    const rows = grid.length,
      cols = grid[0].length;
    const sums = grid.map((r) => r.map(() => [0, 0, 0]));
    const quads: [number, number][][] = [];
    for (let i = 0; i + 1 < rows; i++)
      for (let j = 0; j + 1 < cols; j++) {
        const q: [number, number][] = [
          [i, j],
          [i, j + 1],
          [i + 1, j + 1],
          [i + 1, j],
        ];
        quads.push(q);
        const [a, b, c, e] = q.map(([r, s]) => grid[r][s]);
        const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
          v = [e[0] - b[0], e[1] - b[1], e[2] - b[2]];
        const n = [
          u[1] * v[2] - u[2] * v[1],
          u[2] * v[0] - u[0] * v[2],
          u[0] * v[1] - u[1] * v[0],
        ];
        // Small faces near an edge count as much as wide ones beside them.
        const w = 1 / Math.sqrt(Math.hypot(n[0], n[1], n[2]) + 1e-9);
        for (const [r, s] of q)
          for (let k = 0; k < 3; k++) sums[r][s][k] += n[k] * w;
      }
    const normal = (i: number, j: number) => {
      const n = [...sums[i][j]];
      if (Math.abs(grid[i][j][2]) < 1e-4) n[2] = 0;
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      return n.map((v) => v / l);
    };
    for (const mirror of [1, -1]) {
      const known = new Map<string, number>();
      for (const q of quads) {
        const view = viewOf(q[0][0], q[0][1]);
        const ids = q.map(([i, j]) => {
          const key = i + "," + j + "," + view;
          let id = known.get(key);
          if (id === undefined) {
            const p = grid[i][j],
              n = normal(i, j);
            id = add(
              [p[0], p[1], p[2] * mirror],
              [n[0], n[1], n[2] * mirror],
              view,
            );
            known.set(key, id);
          }
          return id;
        });
        const [a, b, c, e] =
          mirror > 0 ? ids : [ids[0], ids[3], ids[2], ids[1]];
        mesh.indices.push(a, b, c, a, c, e);
      }
    }
    return flat;
  }

  // Lower body. Points go around the right half from the nose to the tail.
  const arch = wheel + 0.05;
  const bow = 0.09,
    round = level > 1 ? 0.12 : 0.26,
    roundRear = level > 1 ? 0.08 : 0.2;
  type Spot = { u: number; z: number; foot: number; end: -1 | 0 | 1 };
  const spots: Spot[] = [];
  const low = level > 1 ? 0.16 : sill;
  const ends = (rear: boolean) => {
    const r = rear ? roundRear : round,
      b = rear ? 0.05 : bow;
    const list: Spot[] = [];
    for (const f of level > 1 ? [0] : level ? [0, 0.6] : [0, 0.3, 0.6])
      list.push({
        u: b * f * f,
        z: f * (half - r),
        foot: low + 0.03,
        end: rear ? 1 : -1,
      });
    for (let k = 0; k <= d.corner; k++) {
      const a = (Math.PI / 2) * (k / d.corner);
      list.push({
        u: b + r * (1 - Math.cos(a)),
        z: half - r + r * Math.sin(a),
        foot: low + 0.03 * (1 - k / d.corner),
        end: rear ? 1 : -1,
      });
    }
    return list;
  };
  const nose = ends(false),
    tail = ends(true).reverse();
  spots.push(...nose);
  const start = nose[nose.length - 1].u,
    stop = length - tail[0].u;
  let from = start;
  for (const axle of model.axles) {
    const a = axle - arch,
      b = axle + arch;
    const n = axle === model.axles[0] ? 1 : d.between;
    if (d.arch) {
      for (let k = 1; k <= n; k++)
        spots.push({
          u: from + (Math.max(from + 0.02, a) - from) * (k / n),
          z: half,
          foot: low,
          end: 0,
        });
      for (let k = 0; k <= d.arch; k++) {
        const t = Math.PI * (k / d.arch);
        spots.push({
          u: axle - arch * Math.cos(t),
          z: half,
          foot: wheel + arch * Math.sin(t),
          end: 0,
        });
      }
      spots.push({ u: b, z: half, foot: low, end: 0 });
      from = b;
    } else if (level === 2) spots.push({ u: axle, z: half, foot: low, end: 0 });
  }
  if (d.arch) spots.push({ u: (from + stop) / 2, z: half, foot: low, end: 0 });
  spots.push(...tail.map((s) => ({ ...s, u: length - s.u })));
  const set = ([foot, mid, top]: [number, number, number], f: number) =>
    f < 0.4
      ? foot + (mid - foot) * Math.min(1, f / 0.25)
      : f < 0.6
        ? mid
        : mid + (top - mid) * ((f - 0.6) / 0.4) ** 1.5;
  const crown = 0.045;
  // The lids are flat where they meet the nose and the tail.
  const rise = (u: number) => {
    const t = Math.max(0, Math.min(1, Math.min(u, length - u) / 0.7));
    return t * t * (3 - 2 * t);
  };
  // Where the top edge of the body really is once its ends lean back, so that
  // the nose rises to meet the hood without a step.
  const [lean, trail] = [model.nose[2], model.tail[2]];
  const crest = (s: Spot) => {
    const u =
      s.end < 0
        ? s.u + lean
        : s.end > 0
          ? s.u - trail
          : Math.min(Math.max(s.u, start + lean), stop - trail);
    const settle = (v: number, back: number, join: number) =>
      v < join ? ((v - back) / (join - back)) * join : v;
    return u < length / 2
      ? settle(u, lean, start + lean)
      : length - settle(length - u, trail, length - stop + trail);
  };
  const tub = spots.map((s) => {
    const ridge = crest(s);
    const row = d.levels.map((f) => {
      const top = flowing(model.shoulder, ridge);
      const y = Math.max(s.foot, low + (top - low) * f);
      let u = s.u;
      if (s.end < 0) u += set(model.nose, f);
      else if (s.end > 0) u -= set(model.tail, f);
      else
        u = Math.min(
          Math.max(u, start + set(model.nose, f)),
          stop - set(model.tail, f),
        );
      // Wings swell a little around the wheels.
      const near = Math.min(
        ...model.axles.map((a) => Math.hypot(s.u - a, y - wheel) - arch),
      );
      const swell =
        s.end || level > 1
          ? 0
          : 0.022 * Math.exp(-Math.max(0, near) * 9) * (f < 0.9 ? 1 : 0);
      const share = level > 1 ? (f === 1 ? 0.95 : 0.985) : along(bulge, f);
      return [x(u), y, s.z * share + swell];
    });
    const edge = row[row.length - 1];
    for (const k of d.deck)
      row.push([
        edge[0],
        edge[1] + crown * (1 - k * k) * rise(ridge),
        edge[2] * k,
      ]);
    return row;
  });
  const cornerMid = nose.length - 1 - Math.ceil(d.corner / 2),
    tailMid = spots.length - 1 - cornerMid;
  skin(tub, (i, j) =>
    j >= d.levels.length - 1
      ? views.top
      : i < cornerMid
        ? views.front
        : i >= tailMid
          ? views.rear
          : views.side,
  );

  // Glass house.
  const [cowl, roofA, roofB] = model.cabin;
  const narrow = model.lean[1];
  const spread = level > 1 ? 0.05 : 0.13;
  const outline: { t: number; f: number; side: -1 | 0 | 1; dip: number }[] = [];
  const glass = level > 1 ? [0] : level ? [0, 0.6] : [0, 0.35, 0.7];
  for (const f of glass)
    outline.push({ t: 0, f: f * 0.93, side: -1, dip: spread * f * f });
  outline.push({ t: 0, f: 0.95, side: -1, dip: spread });
  outline.push({ t: 0, f: 1, side: 0, dip: spread + 0.07 });
  for (let k = 1; k < d.cabinSide; k++)
    outline.push({ t: k / d.cabinSide, f: 1, side: 0, dip: 0 });
  outline.push({ t: 1, f: 1, side: 0, dip: -0.07 - spread * 0.5 });
  outline.push({ t: 1, f: 0.95, side: 1, dip: -spread * 0.5 });
  for (const f of [...glass].reverse())
    outline.push({ t: 1, f: f * 0.93, side: 1, dip: -spread * 0.5 * f * f });
  const { roofline, windshield, hatchback, share } = glassHouse(model);
  const cabin = outline.map((o) => {
    const row = d.cabinLevels.map((g) => {
      const a = windshield(g),
        b = hatchback(g);
      const u = a + (b - a) * o.t + o.dip;
      const base = flowing(model.shoulder, u) - 0.02 + (o.side ? 0.03 : 0);
      const y =
        base + (roofline(u) - base) * (g > 0.9 ? 0.9 + (g - 0.9) * 1 : g);
      const w = half * share(g);
      const tuck = g > 0.8 ? 1 - 0.09 * ((g - 0.8) / 0.2) ** 2 : 1;
      return [x(u), y, w * o.f * tuck];
    });
    const edge = row[row.length - 1];
    for (const k of d.roof)
      row.push([edge[0], edge[1] + 0.035 * (1 - k * k), edge[2] * k]);
    return row;
  });
  const front = glass.length,
    back = outline.length - 1 - front;
  skin(cabin, (i, j) =>
    j >= d.cabinLevels.length - 1
      ? views.top
      : i < front
        ? views.front
        : i >= back
          ? views.rear
          : views.side,
  );

  /** A lamp that wraps around a corner of the body, a little proud of it. */
  function housing({ rear, from, to, top, low: bottom }: LampShape) {
    const rows = spots.map((s, i) => ({
      z: s.z,
      u: rear ? length - s.u : s.u,
      points: tub[i].slice(0, d.levels.length),
    }));
    if (rear) rows.reverse();
    // The way along the bumper and then along the side.
    const way = [0];
    for (let i = 1; i < rows.length; i++)
      way.push(
        way[i - 1] +
          Math.hypot(rows[i].u - rows[i - 1].u, rows[i].z - rows[i - 1].z),
      );
    const first = rows.findIndex((q) => q.z >= from);
    const start =
      way[first] -
      ((way[first] - way[first - 1]) * (rows[first].z - from)) /
        (rows[first].z - rows[first - 1].z);
    const flank = rows.findIndex((q) => q.z >= half - 1e-6);
    const stop = way[flank] + Math.max(0.02, to - rows[flank].u);
    const across = level ? 8 : 16,
      high = level ? 3 : 6;
    const place = (t: number, v: number) => {
      const s = start + (stop - start) * t;
      let i = way.findIndex((w) => w > s) - 1;
      if (i < 0) i = way.length - 2;
      const f = (s - way[i]) / (way[i + 1] - way[i]);
      const y = bottom(t) + (top(t) - bottom(t)) * v;
      const [a, b] = [rows[i].points, rows[i + 1].points].map((p) => {
        let k = p.findIndex((q) => q[1] >= y);
        if (k < 0) return p[p.length - 1];
        k = Math.max(1, k);
        const g = Math.max(0, (y - p[k - 1][1]) / (p[k][1] - p[k - 1][1] || 1));
        return p[k].map((c, n) => p[k - 1][n] + (c - p[k - 1][n]) * g);
      });
      return a.map((c, n) => c + (b[n] - c) * f);
    };
    for (const m of [1, -1]) {
      const at = mesh.positions.length / 4;
      for (let i = 0; i <= across; i++)
        for (let j = 0; j <= high; j++) {
          const t = i / across,
            v = j / high,
            e = 0.02;
          const p = place(t, v),
            a = place(Math.max(0, t - e), v),
            b = place(Math.min(1, t + e), v),
            c = place(t, Math.max(0, v - 0.2)),
            g = place(t, Math.min(1, v + 0.2));
          const along = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
            up = [g[0] - c[0], g[1] - c[1], g[2] - c[2]];
          let n = [
            along[1] * up[2] - along[2] * up[1],
            along[2] * up[0] - along[0] * up[2],
            along[0] * up[1] - along[1] * up[0],
          ];
          const l = Math.hypot(...n) || 1;
          const out = n[2] + n[0] * (rear ? -1 : 1) < 0 ? -1 : 1;
          n = n.map((k) => (k / l) * out);
          const rim = !i || !j || i === across || j === high;
          const proud = rim ? -0.006 : 0.009;
          add(
            [
              p[0] + n[0] * proud,
              p[1] + n[1] * proud,
              (p[2] + n[2] * proud) * m,
            ],
            [n[0], n[1], n[2] * m],
            rear ? views.tailLamp : views.headLamp,
            [t, v],
          );
        }
      const w = high + 1;
      for (let i = 0; i < across; i++)
        for (let j = 0; j < high; j++) {
          const a = at + i * w + j,
            b = a + w;
          if (m > 0 !== rear) mesh.indices.push(a, b + 1, b, a, a + 1, b + 1);
          else mesh.indices.push(a, b, b + 1, a, b + 1, a + 1);
        }
    }
  }
  function box(
    c: number[],
    s: number[],
    view: View,
    sides = [1, -1],
    soft = 0.6,
  ) {
    for (const m of sides) {
      const at = mesh.positions.length / 4;
      for (let k = 0; k < 8; k++) {
        const e = [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1];
        const n = [e[0] * soft, e[1], e[2] * soft];
        const l = Math.hypot(...n);
        add(
          [
            c[0] + (e[0] * s[0]) / 2,
            c[1] + (e[1] * s[1]) / 2,
            (c[2] + (e[2] * s[2]) / 2) * m,
          ],
          [n[0] / l, n[1] / l, (n[2] / l) * m],
          view,
          [0, 0],
        );
      }
      for (const f of [
        [0, 2, 3, 1],
        [4, 5, 7, 6],
        [0, 1, 5, 4],
        [2, 6, 7, 3],
        [0, 4, 6, 2],
        [1, 3, 7, 5],
      ]) {
        const [a, b, e, g] = m > 0 ? f : [f[0], f[3], f[2], f[1]];
        mesh.indices.push(at + a, at + b, at + e, at + a, at + e, at + g);
      }
    }
  }
  // Wheels, with the face of the rim set back inside the tyre.
  if (d.wheel) {
    const thick = 0.21 + (wheel - 0.31) * 0.4;
    const rings: [r: number, out: number, view: View][] =
      level === 2
        ? [
            [0, 0, views.wheel],
            [1, 0, views.wheel],
          ]
        : [
            [0, -0.035, views.wheel],
            [0.3, -0.03, views.wheel],
            [0.66, -0.012, views.wheel],
            [0.69, 0.002, views.wheel],
            [0.7, 0.004, views.tyre],
            [0.86, 0.006, views.tyre],
            [0.96, -0.012, views.tyre],
            [1, -0.04, views.tyre],
            [1, -thick, views.tyre],
            [0.6, -thick, views.tyre],
          ];
    for (const axle of model.axles)
      for (const m of [1, -1]) {
        const at = mesh.positions.length / 4;
        const z = half - (level === 2 ? 0.0 : 0.062);
        rings.forEach(([r, out, view], k) => {
          const before = rings[Math.max(0, k - 1)],
            after = rings[Math.min(rings.length - 1, k + 1)];
          let nr = before[1] - after[1],
            nz = (after[0] - before[0]) * wheel;
          const l = Math.hypot(nr, nz) || 1;
          nr /= l;
          nz /= l;
          for (let s = 0; s <= d.wheel; s++) {
            const a = (s / d.wheel) * Math.PI * 2,
              c = Math.cos(a),
              e = Math.sin(a);
            add(
              [x(axle) + c * r * wheel, wheel + e * r * wheel, (z + out) * m],
              [c * nr, e * nr, nz * m],
              view,
              view === views.wheel ? [c * r, e * r] : [0, 0],
            );
          }
        });
        const w = d.wheel + 1;
        for (let k = 0; k + 1 < rings.length; k++)
          for (let s = 0; s < d.wheel; s++) {
            const a = at + k * w + s,
              b = a + w;
            if (m > 0) mesh.indices.push(a, b, b + 1, a, b + 1, a + 1);
            else mesh.indices.push(a, b + 1, b, a, a + 1, b + 1);
          }
      }
  }
  if (d.arch)
    // The dark inside of each wheel arch.
    for (const m of [1, -1]) {
      const at = mesh.positions.length / 4;
      let n = 0;
      for (const [i, s] of spots.entries()) {
        const p = tub[i][0];
        for (const inner of [0, 1])
          add(
            [p[0], p[1], (p[2] - inner * 0.34) * m],
            [0, -1, 0],
            views.black,
            [0, 0],
          );
        if (i && !s.end && !spots[i - 1].end) {
          const a = at + n * 2;
          if (m > 0) mesh.indices.push(a - 2, a, a + 1, a - 2, a + 1, a - 1);
          else mesh.indices.push(a - 2, a + 1, a, a - 2, a - 1, a + 1);
        }
        n++;
      }
    }
  // What fills the body between the wheels, so nobody sees through the arches.
  const under = d.arch ? wheel * 2 - 0.02 : low + 0.18;
  box(
    [0, (low + 0.02 + under) / 2, 0],
    [length * 0.84, under - low - 0.02, width - 0.7],
    views.black,
    [1],
    1,
  );
  if (d.arch) for (const lamp of lampShapes(model)) housing(lamp);
  if (d.extras) {
    const y = flowing(model.shoulder, cowl + 0.5) + 0.1;
    // Mirrors: a shell rounded on every side, with its glass facing back.
    const c = [x(cowl + 0.64), y, half + 0.075],
      size = [0.085, 0.075, 0.115];
    for (const m of [1, -1]) {
      const at = mesh.positions.length / 4,
        rings = 6,
        around = 10;
      for (let i = 0; i <= rings; i++)
        for (let j = 0; j <= around; j++) {
          const a = (i / rings) * Math.PI,
            b = (j / around) * Math.PI * 2;
          const n = [
            Math.cos(a),
            Math.sin(a) * Math.sin(b),
            Math.sin(a) * Math.cos(b),
          ];
          const bent = n.map((v) => Math.sign(v) * Math.abs(v) ** 0.6);
          bent[0] = Math.max(-0.45, bent[0]);
          add(
            bent.map((v, k) => (c[k] + v * size[k]) * (k === 2 ? m : 1)),
            [n[0], n[1], n[2] * m],
            i > rings - 1 ? views.metal : views.paint,
            [0, 0],
          );
        }
      const w = around + 1;
      for (let i = 0; i < rings; i++)
        for (let j = 0; j < around; j++) {
          const a = at + i * w + j,
            b = a + w;
          if (m > 0) mesh.indices.push(a, b + 1, b, a, a + 1, b + 1);
          else mesh.indices.push(a, b, b + 1, a, b + 1, a + 1);
        }
    }
    box([x(cowl + 0.61), y - 0.07, half], [0.07, 0.03, 0.12], views.black);
    const r = model.rails ? 1 : 0;
    const mid = (roofA + roofB) / 2 + 0.05;
    box(
      [x(mid), roofline(mid) - 0.005 + 0.02 * r, half * narrow * 0.9],
      [(roofB - roofA) * 0.74 * r, 0.028 * r, 0.03 * r],
      views.metal,
    );
  }
  // The plate at the back, or on the bumper of a taller car.
  if (level < 2) {
    const y =
      model.name === "pickup" || model.name === "van"
        ? 0.62
        : level < 2
          ? flowing(model.shoulder, length) - 0.3
          : 0;
    const f = (y - low) / (flowing(model.shoulder, length) - low);
    const u = -length / 2 + set(model.tail, f) - 0.012;
    const at = mesh.positions.length / 4;
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ])
      add([u, y + b * 0.076, a * 0.152], [-1, 0.05, 0], views.plate, [
        a * 0.5 + 0.5,
        b * 0.5 + 0.5,
      ]);
    mesh.indices.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  return mesh;
}
