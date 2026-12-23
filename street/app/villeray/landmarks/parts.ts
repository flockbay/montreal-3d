import {
  Frame,
  arch,
  around,
  between,
  circle,
  facing,
  inset,
  reach,
  rect,
  type Finish,
  type Head,
  type Kit,
  type Opening,
  type P2,
  type P3,
} from "./kit.ts";

/** Something repeated along a wall from a to b, about every `every` metres. */
export function row(
  a: number,
  b: number,
  every: number,
  each: (at: number, i: number) => void,
  ends = false,
) {
  const count = Math.max(1, Math.round((b - a) / every));
  if (ends) for (let i = 0; i <= count; i++) each(a + ((b - a) * i) / count, i);
  else for (let i = 0; i < count; i++) each(a + ((b - a) * (i + 0.5)) / count, i);
}

/** Moulding profiles from bottom to top as [out, up]. */
export const mouldings = {
  cornice: (out: number, h: number): P2[] => [
    [0, 0],
    [out * 0.22, h * 0.06],
    [out * 0.22, h * 0.24],
    [out * 0.38, h * 0.32],
    [out * 0.55, h * 0.5],
    [out * 0.86, h * 0.58],
    [out * 0.86, h * 0.76],
    [out, h * 0.84],
    [out, h * 0.94],
    [out * 0.93, h],
    [0, h + out * 0.12],
  ],
  string: (out: number, h: number): P2[] => [
    [0, 0],
    [out * 0.55, h * 0.22],
    [out, h * 0.42],
    [out, h * 0.72],
    [0, h],
  ],
  plinth: (out: number, h: number): P2[] => [
    [out, 0],
    [out, h],
    [out * 0.7, h + out * 0.35],
    [0, h + out],
  ],
  coping: (out: number, h: number): P2[] => [
    [0, -0.02],
    [out, 0],
    [out, h * 0.8],
    [out * 0.8, h],
    [0, h],
  ],
  eave: (out: number, h: number): P2[] => [
    [0, 0],
    [out * 0.7, 0],
    [out * 0.74, h * 0.2],
    [out, h * 0.55],
    [out, h * 0.92],
    [out * 0.96, h],
  ],
};

/** A round column with its base and a carved bell under a square slab. */
export function column(
  kit: Kit,
  [u, y, v]: P3,
  h: number,
  r: number,
  f: Finish,
  { turn = 0, plain = false } = {},
) {
  const n = kit.sides(16);
  const base = r * 0.9,
    bell = r * 2.1;
  if (kit.far) {
    kit.lathe([u, y, v], [[r * 1.1, 0], [r * 1.1, h]], 4, f, { flat: true, phase: 45 });
    return;
  }
  const plan = around(u, v, r * 2.7, r * 2.7, y);
  const square = plan.map(({ wall }) => {
    const p = wall.at(-r * 1.35, 0);
    return [p[0], p[2]] as P2;
  });
  kit.course(square, y, [[0, 0], [0, base * 0.5], [-r * 0.2, base * 0.5]], f, { closed: true });
  kit.lathe(
    [u, y, v],
    [
      [r * 1.3, base * 0.5],
      [r * 1.34, base * 0.7],
      [r * 1.2, base * 0.95],
      [r * 1.02, base * 1.05],
      [r, base * 1.3],
      [r * 0.93, h - bell - r * 0.25],
      [r * 1.08, h - bell - r * 0.12],
      [r * 0.95, h - bell],
      [r * 1.02, h - bell * 0.72],
      [r * 1.2, h - bell * 0.4],
      [r * 1.5, h - r * 0.45],
    ],
    n,
    f,
    kit.fine && !plain
      ? {
          phase: turn,
          lobes: (t, at) =>
            at > h - bell + 0.001
              ? 1 + 0.13 * Math.abs(Math.cos(t * 4)) * Math.sin(((at - h + bell) / bell) * 3)
              : 1,
        }
      : {},
  );
  kit.course(
    square,
    y + h - r * 0.45,
    [[-r * 0.3, 0], [r * 0.12, r * 0.08], [r * 0.12, r * 0.45], [-r * 1.3, r * 0.45]],
    f,
    { closed: true },
  );
}

/** A cross that stands at the frame's origin. */
export function cross(
  kit: Kit,
  frame: Frame,
  h: number,
  f: Finish,
  { t = h * 0.07, span = h * 0.62, at = 0.66, flare = 0, ring = 0 } = {},
) {
  const y = h * at;
  for (const side of [0, 180]) {
    const w = frame.turn(side);
    kit.slab(
      w,
      [
        [-t * (1 + flare), 0],
        [t * (1 + flare), 0],
        [t, h * 0.1],
        [t, y - t],
        [span / 2, y - t * (1 + flare)],
        [span / 2, y + t * (1 + flare)],
        [t, y + t],
        [t * (1 + flare), h],
        [-t * (1 + flare), h],
        [-t, y + t],
        [-span / 2, y + t * (1 + flare)],
        [-span / 2, y - t * (1 + flare)],
        [-t, y - t],
        [-t, h * 0.1],
      ],
      0,
      t * 0.8,
      f,
      { bevel: t * 0.3 },
    );
    if (ring && !kit.far)
      kit.slab(w, circle(0, y, ring, kit.sides(28)), 0, t * 0.5, f, {
        holes: [circle(0, y, ring - t * 1.1, kit.sides(28))],
        bevel: 0,
      });
  }
}

/** A draped standing figure, h metres tall, that faces along the frame. */
export function figure(
  kit: Kit,
  frame: Frame,
  h: number,
  f: Finish,
  { arms = "folded" as "folded" | "raised" | "open", child = false, crown = false } = {},
) {
  const [u, y, v] = frame.o;
  const turn = (Math.atan2(frame.n[0], frame.n[2]) * 180) / Math.PI;
  const s = h / 1.8;
  const n = kit.fine ? 28 : kit.sides(14);
  const body: P2[] = [
    [0.33, 0],
    [0.34, 0.05],
    [0.28, 0.4],
    [0.25, 0.75],
    [0.24, 0.98],
    [0.27, 1.2],
    [0.27, 1.36],
    [0.2, 1.45],
    [0.08, 1.5],
    [0.075, 1.55],
  ];
  kit.lathe([u, y, v], body.map(([r, t]) => [r * s, t * s]), n, f, {
    phase: turn,
    lobes: (t, at) => {
      const around = t - (turn * Math.PI) / 180;
      const folds = Math.max(0, 1 - at / (1.05 * s));
      return (
        (1 - 0.24 * Math.cos(around) ** 2) *
        (1 + folds * (0.13 * Math.sin(around * 9) + 0.06 * Math.sin(around * 14 + 1)))
      );
    },
  });
  // The head under a veil that falls to the shoulders.
  kit.lathe(
    [u, y, v],
    ([[0.07, 1.5], [0.135, 1.54], [0.13, 1.66], [0.1, 1.76], [0.05, 1.8], [0, 1.81]] as P2[]).map(
      ([r, t]) => [r * s, t * s],
    ),
    Math.max(6, n / 2),
    f,
    { phase: turn },
  );
  if (kit.far) return;
  const at = (a: number, b: number, d: number) => frame.at(a * s, b * s, d * s);
  const sleeve = (points: P3[]) => kit.tube(points, 0.065 * s, f, 8);
  for (const side of [-1, 1]) {
    if (arms === "raised" && side > 0)
      sleeve([at(0.22, 1.36, 0.02), at(0.36, 1.5, 0.1), at(0.38, 1.82, 0.14)]);
    else if (arms === "open")
      sleeve([at(side * 0.22, 1.36, 0.02), at(side * 0.36, 1.12, 0.08), at(side * 0.5, 1.05, 0.26)]);
    else
      sleeve([at(side * 0.23, 1.36, 0.02), at(side * 0.31, 1.08, 0.1), at(side * 0.06, 1.14, 0.24)]);
  }
  if (child) {
    kit.lathe(at(0.12, 1.12, 0.22), [[0.09 * s, 0], [0.1 * s, 0.2 * s], [0.04 * s, 0.32 * s]], 8, f);
    kit.lathe(at(0.12, 1.42, 0.22), [[0.03 * s, 0], [0.075 * s, 0.06 * s], [0.06 * s, 0.13 * s], [0, 0.16 * s]], 8, f);
  }
  if (crown)
    kit.lathe([u, y + 1.74 * s, v], [[0.1 * s, 0], [0.13 * s, 0.12 * s], [0.09 * s, 0.1 * s]], 10, f, { flat: true });
}

/** A run of steps that goes down and out from the wall, from height `top`. */
export function steps(
  kit: Kit,
  frame: Frame,
  a0: number,
  a1: number,
  top: number,
  count: number,
  rise: number,
  tread: number,
  f: Finish,
  flare = 0,
) {
  if (kit.far) {
    a0 -= (flare * count) / 2;
    a1 += (flare * count) / 2;
    const p = (a: number, b: number, d: number) => frame.at(a, b, d);
    const run = count * tread,
      low = top - count * rise;
    kit.face([p(a0, low, run), p(a1, low, run), p(a1, top, 0), p(a0, top, 0)], f);
    kit.face([p(a0, low - 1, run), p(a0, low, run), p(a0, top, 0), p(a0, low - 1, 0)].reverse(), f);
    kit.face([p(a1, low - 1, run), p(a1, low, run), p(a1, top, 0), p(a1, low - 1, 0)], f);
    return;
  }
  const bottom = top - count * rise - 1.2;
  for (let i = 0; i < count; i++) {
    const y = top - (i + 1) * rise,
      d = (i + 1) * tread,
      l = a0 - i * flare,
      r = a1 + i * flare;
    const low = i === count - 1 ? bottom : y - rise;
    kit.slab(frame, rect(l, low, r, y), 0, d, f, { bevel: 0.015 });
    kit.face(
      [
        frame.at(l, y, d - 0.015),
        frame.at(r, y, d - 0.015),
        frame.at(r, y, flare ? 0 : d - tread - 0.02),
        frame.at(l, y, flare ? 0 : d - tread - 0.02),
      ],
      f,
    );
  }
}

/** A handrail on posts through the points along its foot. */
export function handrail(
  kit: Kit,
  foot: P3[],
  h: number,
  f: Finish,
  { every = 1.4, r = 0.024, bars = 0 } = {},
) {
  if (kit.far) return;
  const lift = (p: P3, by: number): P3 => [p[0], p[1] + by, p[2]];
  kit.tube(foot.map((p) => lift(p, h)), r, f, 8);
  if (bars) kit.tube(foot.map((p) => lift(p, 0.12)), r * 0.7, f, 6);
  for (let i = 0; i + 1 < foot.length; i++) {
    const [p, q] = [foot[i], foot[i + 1]];
    const l = Math.hypot(q[0] - p[0], q[2] - p[2], q[1] - p[1]);
    const mix = (t: number) => p.map((x, k) => x + (q[k] - x) * t) as P3;
    row(0, l, every, (s) => kit.tube([lift(mix(s / l), -0.05), lift(mix(s / l), h)], r, f, 6), true);
    if (bars && kit.fine)
      row(0, l, bars, (s) => kit.tube([lift(mix(s / l), 0.12), lift(mix(s / l), h)], r * 0.45, f, 4));
  }
}

/** Two slopes between u0 and u1 of the frame, whose ridge runs along its depth from d0 to d1. */
export function saddle(
  kit: Kit,
  frame: Frame,
  half: number,
  eave: number,
  ridge: number,
  d0: number,
  d1: number,
  f: Finish,
  { over = 0.35, edge = f, thick = 0.16, seams = 0 } = {},
) {
  const slope = (ridge - eave) / half;
  const low = eave - slope * over;
  for (const s of [-1, 1]) {
    const p = (a: number, b: number, d: number) => frame.at(s * a, b, d);
    const flip = (list: P3[]) => (s < 0 ? list.reverse() : list);
    const w = half + over;
    kit.face(flip([p(w, low, d1), p(w, low, d0), p(0, ridge, d0), p(0, ridge, d1)]), f);
    kit.face(flip([p(w, low - thick, d1), p(w, low - thick, d0), p(w, low, d0), p(w, low, d1)]), edge);
    kit.face(flip([p(w, low - thick, d0), p(w, low - thick, d1), p(half - 0.1, low - thick, d1), p(half - 0.1, low - thick, d0)]), edge);
    for (const [d, out] of [[d1, 1], [d0, -1]]) {
      const end = [p(w, low - thick, d), p(w, low, d), p(0, ridge, d), p(0, ridge - thick, d)];
      kit.face(out * s > 0 ? end : end.reverse(), edge);
    }
    if (seams && kit.fine)
      row(d0, d1, seams, (d) =>
        kit.tube([p(w, low + 0.015, d), p(0, ridge + 0.015, d)], 0.022, f, 4),
      );
  }
  if (!kit.far) kit.tube([frame.at(0, ridge + 0.03, d0), frame.at(0, ridge + 0.03, d1)], 0.09, edge, 8);
}

/** A flat roof behind its parapet, with a coping all around. Plan goes counterclockwise from outside left to right. */
export function flatRoof(
  kit: Kit,
  plan: P2[],
  y: number,
  f: Finish,
  coping: Finish,
  { parapet = 0.5, thick = 0.35, out = 0.08, h = 0.14 } = {},
) {
  const level = (loop: P2[], at: number) =>
    kit.face(loop.map(([u, v]): P3 => [u, at, v]), f);
  // Left to right from outside runs clockwise on the map, so the face must be told which way is up.
  const inner = shrunk(plan, thick);
  level(inner, y - parapet);
  kit.course(plan, y, [[0, -0.02], [out, 0], [out, h * 0.8], [out * 0.7, h], [-thick - out, h], [-thick - out, 0]], coping, { closed: true });
  if (!kit.far)
    kit.course(inner.slice().reverse(), y - parapet, [[0, 0], [0, parapet]], f, { closed: true });
}
/** The same plan with every wall moved in by d. */
export function shrunk(plan: P2[], d: number): P2[] {
  const n = plan.length;
  return plan.map((p, i) => {
    const side = (k: number): P2 => {
      const a = plan[(k + n) % n],
        b = plan[(k + 1) % n],
        l = reach(a, b);
      return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    };
    const a = side(i - 1),
      b = side(i),
      k = d / Math.max(0.25, 1 + a[0] * b[0] + a[1] * b[1]);
    return [p[0] - (a[0] + b[0]) * k, p[1] - (a[1] + b[1]) * k];
  });
}


/** The corners of a box in plan, left to right as seen from outside, starting at its front. */
export const plot = (u0: number, v0: number, u1: number, v1: number): P2[] => [
  [u0, v1],
  [u1, v1],
  [u1, v0],
  [u0, v0],
];

/** Walls around a plan. `windows` gives the openings of each wall in its own coordinates, from its left end. */
export function shell(
  kit: Kit,
  plan: P2[],
  y0: number,
  y1: number,
  f: Finish,
  windows: (i: number, length: number, wall: Frame) => Opening[] = () => [],
  skip: number[] = [],
) {
  plan.forEach((p, i) => {
    if (skip.includes(i)) return;
    const q = plan[(i + 1) % plan.length],
      l = reach(p, q),
      wall = between(p, q);
    kit.wall(wall, rect(0, y0, l, y1), f, windows(i, l, wall));
  });
}

/** Evenly spaced windows between a and b of a wall. */
export function windows(
  a: number,
  b: number,
  count: number,
  y: number,
  w: number,
  h: number,
  head: Head,
  more: Omit<Opening, "loop"> = {},
  segments = 14,
): Opening[] {
  return Array.from({ length: count }, (_, i) => ({
    loop: arch(a + ((b - a) * (i + 0.5)) / count, y, w, h, head, segments),
    ...more,
  }));
}

export type DoorStyle = {
  leaves?: number;
  wood?: Finish;
  frame?: Finish;
  panels?: number;
  /** Share of the height that is glazed. */
  lights?: number;
  round?: boolean;
  glass?: Finish;
};
/** A panelled door set at depth d in its opening. */
export function door(
  kit: Kit,
  frame: Frame,
  a: number,
  y: number,
  w: number,
  h: number,
  d: number,
  {
    leaves = 2,
    wood = ["boards", "#7a4a22"],
    frame: jamb = wood,
    panels = 3,
    lights = 0.32,
    round = false,
    glass = ["glass", "#20262a"],
  }: DoorStyle = {},
) {
  kit.panel(frame, rect(a - w / 2, y, a + w / 2, y + h), wood, d);
  if (kit.far) return;
  const j = 0.09;
  for (const s of [-1, 1]) kit.block(frame, a + s * (w / 2 - j / 2), j, y, y + h, d, d + 0.09, jamb, 0.012);
  kit.block(frame, a, w, y + h - j, y + h, d, d + 0.09, jamb, 0.012);
  const each = (w - 2 * j) / leaves;
  for (let i = 0; i < leaves; i++) {
    const c = a - w / 2 + j + each * (i + 0.5);
    const lw = each - 0.02,
      lh = h - j - 0.02;
    const field: P2[][] = [];
    const m = Math.min(0.13, lw * 0.17);
    const solid = lh * (1 - lights);
    if (lights) {
      const count = round && lw > 0.95 ? 2 : 1;
      const lwEach = (lw - m * (count + 1)) / count;
      for (let k = 0; k < count; k++) {
        const at = c - lw / 2 + m + lwEach / 2 + k * (lwEach + m);
        const pane = [
          ...arch(at, y + solid, lwEach, lh * lights - m, round ? "round" : "flat", kit.sides(12)),
        ];
        kit.panel(frame, pane, glass, d + 0.02);
        field.push(pane);
      }
    }
    if (panels) {
      const ph = (solid - m * (panels + 1) - 0.08) / panels;
      for (let k = 0; k < panels; k++) {
        const b = y + 0.08 + m + k * (ph + m);
        const pane = rect(c - lw / 2 + m, b, c + lw / 2 - m, b + ph);
        field.push(pane);
        if (kit.fine) kit.slab(frame, inset(pane, 0.035), d + 0.015, d + 0.045, wood, { bevel: 0.03 });
      }
    }
    kit.slab(frame, rect(c - lw / 2, y + 0.01, c + lw / 2, y + 0.01 + lh), d, d + 0.06, wood, { holes: field, bevel: 0 });
    if (kit.fine) {
      const s = i % 2 ? -1 : 1;
      const x = c + s * (lw / 2 - 0.09);
      kit.tube([frame.at(x, y + 0.85, d + 0.07), frame.at(x, y + 0.87, d + 0.14), frame.at(x, y + 1.25, d + 0.14), frame.at(x, y + 1.27, d + 0.07)], 0.014, ["metal", "#6b5a35"], 6);
    }
  }
}

/** The strokes of capital letters on a grid 4 wide and 6 high. */
const strokes: Record<string, string> = {
  A: "00 26 40|11.2 32.2", B: "00 06 26 35.2 34 23.2 03.2|23.2 41.8 41 20 00", C: "45 36 16 05 01 10 30 41",
  D: "00 06 26 44.5 41.5 20 00", E: "40 00 06 46|03.2 33.2", F: "00 06 46|03.2 33.2",
  G: "45 36 16 05 01 10 30 41 43 23", H: "00 06|40 46|03 43", I: "20 26", J: "36 31 20 10 01", K: "00 06|46 02.6|13.6 40",
  L: "06 00 40", M: "00 06 22 46 40", N: "00 06 40 46", O: "10 01 05 16 36 45 41 30 10", P: "00 06 36 45 44 33 03",
  Q: "10 01 05 16 36 45 41 30 10|31.5 50", R: "00 06 36 45 44 33 03|23 40", S: "45 36 16 05 04 13 33 42 41 30 10 01",
  T: "20 26|06 46", U: "06 01 10 30 41 46", V: "06 20 46", W: "06 10 25 30 46", X: "00 46|06 40", Y: "06 23 46|23 20", Z: "06 46 00 40",
  "-": "13 33", "'": "26 24.6", ".": "20 20.4", "1": "15 26 20", "3": "06 46 23.6 43 41 30 10 01", "7": "06 46 10", "0": "10 01 05 16 36 45 41 30 10",
  "2": "05 16 36 45 44 00 40", "4": "30 36 02 42", "5": "46 06 03.4 33.4 42.6 41 30 10 01", "8": "13 04 05 16 36 45 44 33 13 02 01 10 30 41 42 33",
  "9": "01 10 30 41 45 36 16 05 04 13 43", "6": "45 36 16 05 01 10 30 41 42 33 03",
};
/** Raised capital letters centred on a, or bent around an arch of radius `bend`. */
export function letters(
  kit: Kit,
  frame: Frame,
  text: string,
  a: number,
  y: number,
  h: number,
  d: number,
  f: Finish,
  { spacing = 0.26, bend = 0, weight = 0.16, width = 1 } = {},
) {
  if (kit.level > 1) return;
  const unitH = h / 6,
    wide = unitH * width;
  const advance = (c: string) =>
    (c === " " ? 2.6 : "I1".includes(c) ? 1.2 : ".'".includes(c) ? 1 : c === "M" || c === "W" ? 4.6 : 4) * wide + spacing * h;
  const plain = [...text.normalize("NFD")];
  const base = plain.filter((c) => !/[\u0300-\u036f]/.test(c));
  const whole = base.reduce((sum, c) => sum + advance(c), 0) - spacing * h;
  let x = -whole / 2,
    i = -1;
  const put = (px: number, py: number): P2 => {
    if (!bend) return [a + px, y + py];
    const t = px / bend;
    return [a + (bend + py) * Math.sin(t), y + (bend + py) * Math.cos(t)];
  };
  let from = 0;
  const line = (p: P2, q: P2) => {
    const l = reach(p, q) || 1e-3,
      nx = (-(q[1] - p[1]) / l) * h * weight * 0.5,
      ny = ((q[0] - p[0]) / l) * h * weight * 0.5;
    const ex = ((q[0] - p[0]) / l) * h * weight * 0.35,
      ey = ((q[1] - p[1]) / l) * h * weight * 0.35;
    kit.slab(
      frame,
      ([
        [p[0] - nx - ex, p[1] - ny - ey],
        [p[0] + nx - ex, p[1] + ny - ey],
        [q[0] + nx + ex, q[1] + ny + ey],
        [q[0] - nx + ex, q[1] - ny + ey],
      ] as P2[]).map(([u, v]) => put(u, v)),
      d,
      d + h * 0.1,
      f,
      { bevel: 0 },
    );
  };
  for (const c of plain) {
    const accent = /[\u0300-\u036f]/.test(c);
    if (accent) {
      const s = c === "\u0300" ? 1 : -1;
      if (c === "\u0302") {
        line([from + wide, h * 1.1], [from + 2 * wide, h * 1.28]);
        line([from + 2 * wide, h * 1.28], [from + 3 * wide, h * 1.1]);
      } else line([from + (2 - s * 0.8) * wide, h * 1.28], [from + (2 + s * 0.8) * wide, h * 1.1]);
      continue;
    }
    i++;
    from = x;
    const shape = strokes[c];
    if (shape) {
      const shift = "I1".includes(c) ? -1.4 : ".'".includes(c) ? -1.5 : 0;
      for (const path of shape.split("|")) {
        const points = path.split(" ").map((s): P2 => {
          const [, u, v] = /^(\d)([\d.]+)$/.exec(s)!;
          const k = c === "M" || c === "W" ? 1.15 : 1;
          return [x + (Number(u) * k + shift) * wide, Number(v) * unitH];
        });
        for (let k = 0; k + 1 < points.length; k++) line(points[k], points[k + 1]);
      }
    }
    x += advance(c);
  }
}

/** A buttress with sloped set-offs. Stages go up as [height at the top, how far it stands out]. */
export function buttress(
  kit: Kit,
  wall: Frame,
  a: number,
  w: number,
  y0: number,
  stages: P2[],
  f: Finish,
  cap: Finish = f,
  narrowing = 0,
) {
  let from = y0;
  stages.forEach(([top, out], i) => {
    const next = stages[i + 1]?.[1] ?? 0,
      wide = w - i * narrowing,
      after = i + 1 < stages.length ? w - (i + 1) * narrowing : wide;
    const slope = (out - next) * 1.25;
    const body = top - slope;
    kit.slab(wall, rect(a - wide / 2, from, a + wide / 2, body), 0, out, f, { bevel: 0.03 });
    const p = (s: number, b: number, d: number, width = wide) => wall.at(a + (s * width) / 2, b, d);
    kit.face([p(-1, body, out), p(1, body, out), p(1, top, next, after), p(-1, top, next, after)], cap);
    kit.face([p(1, body, out), p(1, body, 0), p(1, top, 0, after), p(1, top, next, after)], cap);
    kit.face([p(-1, body, 0), p(-1, body, out), p(-1, top, next, after), p(-1, top, 0, after)], cap);
    from = top;
  });
}

/** Small brackets under a cornice. */
export function corbels(
  kit: Kit,
  wall: Frame,
  a0: number,
  a1: number,
  y: number,
  every: number,
  size: P3,
  f: Finish,
) {
  if (kit.far) return;
  const [w, h, d] = size;
  row(a0, a1, every, (a) => {
    if (!kit.fine) {
      kit.slab(wall, rect(a - w / 2, y - h, a + w / 2, y), 0, d * 0.8, f, { bevel: 0 });
      return;
    }
    // A bracket that curls back to the wall.
    const side = (s: number) =>
      new Frame(wall.at(a + (s * w) / 2, y), wall.dir(0, 0, -s), wall.dir(s, 0, 0));
    const shape: P2[] = [[0, 0], [-d, 0], [-d, -h * 0.35], [-d * 0.72, -h * 0.62], [-d * 0.3, -h * 0.8], [-d * 0.2, -h], [0, -h]];
    kit.panel(side(1), shape, f);
    kit.panel(side(-1), shape.map(([p, q]) => [-p, q]), f);
    const front = shape.slice(1).map(([p, q]): P2 => [-p, q]);
    for (let i = 0; i + 1 < front.length; i++)
      kit.face(
        [
          wall.at(a - w / 2, y + front[i + 1][1], front[i + 1][0]),
          wall.at(a + w / 2, y + front[i + 1][1], front[i + 1][0]),
          wall.at(a + w / 2, y + front[i][1], front[i][0]),
          wall.at(a - w / 2, y + front[i][1], front[i][0]),
        ],
        f,
      );
  });
}
/** Slabs that follow the ground over a rectangle of the plan. */
export function pave(
  kit: Kit,
  [u0, v0, u1, v1]: [number, number, number, number],
  f: Finish,
  [w, d]: P2,
  { lift = 0.06, gap = 0.02 } = {},
) {
  const across = Math.round((u1 - u0) / w),
    deep = Math.round((v1 - v0) / d);
  const at = (u: number, v: number): P3 => [u, kit.ground(u, v) + lift, v];
  const joint = kit.far ? 0 : gap / 2;
  if (joint) pave(kit, [u0, v0, u1, v1], ["limestone", "#4f4d48"], [w, d], { lift: lift - 0.012, gap: 0 });
  for (let i = 0; i < across; i++)
    for (let j = 0; j < deep; j++) {
      const a = u0 + ((u1 - u0) * i) / across + joint,
        b = u0 + ((u1 - u0) * (i + 1)) / across - joint,
        p = v0 + ((v1 - v0) * j) / deep + joint,
        q = v0 + ((v1 - v0) * (j + 1)) / deep - joint;
      kit.face([at(a, q), at(b, q), at(b, p)], f, i * 0.7);
      kit.face([at(a, q), at(b, p), at(a, p)], f, i * 0.7);
    }
}
export { facing, arch, around, between, circle, inset, reach, rect };
