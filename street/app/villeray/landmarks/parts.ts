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

export type Light = {
  /** Where its middle lies along the wall, its sill, its width and its height. */
  at: [a: number, y: number, w: number, h: number];
  head?: Head;
  /** Metres of a fixed pane above the sashes. */
  transom?: number;
  leaves?: number;
  /** Bars across: panes one above the other. */
  rows?: number;
  glass?: Finish;
  /** Holds a door instead of a window. */
  door?: DoorStyle;
  bare?: boolean;
};
export type Dressing = {
  depth?: number;
  frame?: Finish;
  glass?: Finish;
  reveal?: Finish;
  frameWidth?: number;
  bar?: number;
  sill?: Finish;
  lintel?: Finish;
  /** Height of the lintel, how far it reaches past the opening and how far it stands out. */
  lintelSize?: P3;
};
/** A wall with framed windows and doors, their stone sills and lintels. */
export function masonry(kit: Kit, wall: Frame, loop: P2[], f: Finish, list: Light[], dressing: Dressing = {}, others: Opening[] = []) {
  const { depth = 0.2, frame, glass, reveal, frameWidth = 0.08, bar = 0.07, sill, lintel, lintelSize = [0.24, 0.12, 0.03] } = dressing;
  const outline = ({ at: [a, y, w, h], head = "flat" }: Light) => arch(a, y, w, h, head, kit.sides(14));
  // Away from the viewer a window lies flat on an unbroken wall.
  const cut = kit.fine ? list : kit.far ? [] : list.filter((o) => o.door);
  kit.wall(wall, loop, f, [
    ...cut.map((o): Opening => ({
      loop: outline(o),
      depth,
      reveal,
      open: true,
      sill: sill && !o.door && !o.bare ? { finish: sill, h: 0.14, out: 0.07, wide: 0.1 } : undefined,
    })),
    ...others,
  ]);
  for (const o of list) {
    const [a, y, w, h] = o.at,
      top = o.transom ?? 0,
      low = h - top,
      head = o.head ?? "flat",
      pane = o.glass ?? glass,
      style = { frame, glass: pane, frameWidth, bar };
    if (!cut.includes(o)) {
      const plain: Finish = pane ?? ["glass", "#3a464c"];
      if (kit.far || head !== "flat") kit.panel(wall, outline(o), plain, 0.03);
      else {
        // A sheet in the colour of the frame with a pane in front for every sash.
        kit.panel(wall, outline(o), frame ?? ["paint", "#2f3a38"], 0.03);
        const [across, up] = [o.leaves ?? 1, o.rows ?? 1];
        const [pw, ph] = [(w - frameWidth) / across, (low - frameWidth) / up];
        const [x0, y0] = [a - (w - frameWidth) / 2, y + frameWidth / 2];
        for (let i = 0; i < across; i++)
          for (let j = 0; j < up; j++)
            kit.panel(wall, rect(x0 + pw * i + bar / 2, y0 + ph * j + bar / 2, x0 + pw * (i + 1) - bar / 2, y0 + ph * (j + 1) - bar / 2), plain, 0.06);
        if (top) kit.panel(wall, rect(x0 + bar / 2, y + low, x0 + w - frameWidth - bar / 2, y + h - frameWidth), plain, 0.06);
      }
    } else {
      if (o.door) door(kit, wall, a, y, w, low, -depth, o.door);
      else
        kit.glazing(wall, top ? rect(a - w / 2, y, a + w / 2, y + low) : outline(o), -depth, { ...style, columns: o.leaves ?? 1, rows: o.rows ?? 1 });
      if (top) kit.glazing(wall, arch(a, y + low, w, top, head, kit.sides(14)), -depth, style);
    }
    if (o.bare) continue;
    if (sill && !kit.fine && !kit.far && !o.door) kit.panel(wall, rect(a - w / 2 - 0.1, y - 0.14, a + w / 2 + 0.1, y), sill, 0.05);
    if (lintel && head === "flat") {
      const [tall, wide, out] = lintelSize;
      const strip = rect(a - w / 2 - wide, y + h, a + w / 2 + wide, y + h + tall);
      if (kit.fine) kit.slab(wall, strip, 0, out, lintel, { bevel: 0.01 });
      else kit.panel(wall, strip, lintel, out);
    }
  }
}

/** A roof of four slopes over a rectangle in plan, with its eaves boxed in below. Returns the height of its ridge. */
export function hipped(
  kit: Kit,
  [u0, v0, u1, v1]: [number, number, number, number],
  y: number,
  slope: number,
  f: Finish,
  edge: Finish,
  { over = 0.6, fascia = 0.2, gable = [] as ("left" | "right" | "front" | "rear")[] } = {},
) {
  const [l, r, b, t] = [u0 - over, u1 + over, v0 - over, v1 + over];
  const half = Math.min(r - l, t - b) / 2,
    top = y + half * slope;
  const wide = r - l >= t - b;
  const cut = (side: "left" | "right" | "front" | "rear") => (gable.includes(side) ? 0 : half);
  // The two ends of the ridge.
  const [p, q]: [P2, P2] = wide
    ? [[l + cut("left"), (b + t) / 2], [r - cut("right"), (b + t) / 2]]
    : [[(l + r) / 2, b + cut("rear")], [(l + r) / 2, t - cut("front")]];
  const P: P3 = [p[0], top, p[1]],
    Q: P3 = [q[0], top, q[1]];
  const at = (u: number, v: number): P3 => [u, y, v];
  const [lt, rt, rb, lb] = [at(l, t), at(r, t), at(r, b), at(l, b)];
  const slopes: P3[][] = wide
    ? [[lt, rt, Q, P], [rt, rb, Q], [rb, lb, P, Q], [lb, lt, P]]
    : [[lt, rt, Q], [rt, rb, P, Q], [rb, lb, P], [lb, lt, Q, P]];
  for (const s of slopes) kit.face(s, f);
  const plan = plot(l, b, r, t);
  kit.course(plan, y - fascia, [[0, 0], [0, fascia]], edge, { closed: true });
  kit.face([[l, y - fascia, b], [r, y - fascia, b], [r, y - fascia, t], [l, y - fascia, t]], edge);
  if (!kit.far) {
    const line = (a: P3, c: P3) => kit.tube([a, c], 0.05, f, 5);
    line(P, Q);
    for (const [c, e] of wide ? [[lt, P], [lb, P], [rt, Q], [rb, Q]] : [[lb, P], [rb, P], [lt, Q], [rt, Q]]) line(c, e);
  }
  return top;
}

/** A metal roof that slopes from the wall down to d in front of it, with a hip at either end. */
export function lean(
  kit: Kit,
  wall: Frame,
  a0: number,
  a1: number,
  high: number,
  low: number,
  d: number,
  f: Finish,
  edge: Finish,
  { hips = [0, 0] as P2, fascia = 0.18, seams = 0 } = {},
) {
  const [l, r] = [a0 + hips[0], a1 - hips[1]];
  const p = (a: number, b: number, c: number) => wall.at(a, b, c);
  kit.face([p(a0, low, d), p(a1, low, d), p(r, high, 0), p(l, high, 0)], f);
  if (hips[0]) kit.face([p(a0, low, 0), p(a0, low, d), p(l, high, 0)], f);
  if (hips[1]) kit.face([p(a1, low, d), p(a1, low, 0), p(r, high, 0)], f);
  kit.slab(wall, rect(a0, low - fascia, a1, low), 0, d, edge, { bevel: 0 });
  if (seams && kit.fine)
    row(a0, a1, seams, (a) => {
      const t = Math.min(1, hips[0] ? (a - a0) / hips[0] : 1, hips[1] ? (a1 - a) / hips[1] : 1);
      kit.tube([p(a, low + 0.02, d), p(a, low + (high - low) * t + 0.02, d * (1 - t))], 0.018, f, 4);
    });
}

/** A clipped hedge along a line in plan, that stands on the ground. */
export function hedge(kit: Kit, line: P2[], w: number, h: number, f: Finish) {
  line.slice(1).forEach((q, i) => {
    const p = line[i],
      wall = between(p, q),
      l = reach(p, q),
      n = Math.max(1, Math.round(l / (kit.fine ? 0.45 : 2.5)));
    // Uneven clipping, the same on every visit.
    const bump = (k: number, s: number) => (kit.fine ? 0.07 * Math.sin(k * 2.7 + s * 1.9) + 0.05 * Math.sin(k * 5.3 + s) : 0);
    const ring = (k: number) => {
      const a = (l * k) / n,
        [u, , v] = wall.at(a, 0),
        g = kit.ground(u, v);
      return ([[-0.42, 0], [-0.5, 0.55], [-0.36, 1], [0.36, 1], [0.5, 0.55], [0.42, 0]] as P2[]).map(([d, y], s) =>
        wall.at(a, g + y * h * (1 + bump(k, s)), d * w * (1 + bump(k + 3, s))),
      );
    };
    for (let k = 0; k < n; k++) {
      const [a, b] = [ring(k), ring(k + 1)];
      for (let s = 0; s + 1 < a.length; s++) kit.face([a[s], a[s + 1], b[s + 1], b[s]], f);
    }
    kit.face(ring(0).reverse(), f);
    kit.face(ring(n), f);
  });
}

/** A low iron fence of pickets along a line in plan, that stands on the ground. */
export function pickets(kit: Kit, line: P2[], h: number, f: Finish, every = 0.14) {
  if (kit.far) return;
  const stand = ([u, v]: P2): P3 => [u, kit.ground(u, v), v];
  for (const [p, q] of stretches(line, 2.2))
    kit.fence(p, q, h, "iron", () => handrail(kit, [stand(p), stand(q)], h, f, { every: 3, bars: kit.fine ? every : 0, r: 0.018 }));
}
/** The posts of a fence along a line in plan, about so far from each other, two by two. */
export function* stretches(line: P2[], step: number): Generator<[P2, P2]> {
  for (let i = 0; i + 1 < line.length; i++) {
    const [p, q] = [line[i], line[i + 1]],
      n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / step));
    const at = (t: number): P2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    for (let k = 0; k < n; k++) yield [at(k / n), at((k + 1) / n)];
  }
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

/** A box that stands on y with its centre at (u, v), turned to the right around the vertical. */
export function box(
  kit: Kit,
  [u, y, v]: P3,
  [w, h, d]: P3,
  f: Finish,
  { turn = 0, top = f, bevel = 0.02, under = false } = {},
) {
  const middle = facing(u, v, turn, y);
  for (const i of [0, 90, 180, 270]) {
    const [wide, deep] = i % 180 ? [d, w] : [w, d];
    const wall = middle.turn(i).move(0, 0, deep / 2);
    kit.panel(wall, rect(-wide / 2, 0, wide / 2, h - bevel), f);
  }
  const at = (a: number, b: number, c: number) => middle.at(a, b, c);
  const lid = (s: number, b: number) => [
    at(-w / 2 + s, b, d / 2 - s),
    at(w / 2 - s, b, d / 2 - s),
    at(w / 2 - s, b, -d / 2 + s),
    at(-w / 2 + s, b, -d / 2 + s),
  ];
  const [low, high] = [lid(0, h - bevel), lid(bevel, h)];
  kit.face(high, top);
  if (bevel) low.forEach((p, i) => kit.face([p, low[(i + 1) % 4], high[(i + 1) % 4], high[i]], top));
  if (under) kit.face(lid(0, 0).reverse(), f);
}

/** The top and the inner side of a parapet along the outer line of its walls. */
export function parapet(
  kit: Kit,
  line: P2[],
  roof: number,
  top: number,
  f: Finish,
  coping: Finish,
  { thick = 0.35, out = 0.07, h = 0.12, closed = false } = {},
) {
  kit.course(
    line,
    top,
    [[0, -0.03], [out, 0], [out, h * 0.85], [out * 0.7, h], [-thick - out, h], [-thick - out, 0], [-thick, -0.03]],
    coping,
    { closed },
  );
  if (!kit.far) kit.course(line, roof, [[-thick, top - roof], [-thick, 0]], f, { closed });
}

/** A plate that hangs or stands on a wall from depth 0 to d, with a railing on its three free sides. */
export function balcony(
  kit: Kit,
  wall: Frame,
  a: number,
  y: number,
  w: number,
  d: number,
  deck: Finish,
  rail: Finish,
  { h = 1, thick = 0.18, every = 0.13, cloth = undefined as Finish | undefined, gap = undefined as P2 | undefined } = {},
) {
  const [l, r] = [a - w / 2, a + w / 2];
  const p = (s: number, b: number, c: number) => wall.at(s, b, c);
  kit.slab(wall, rect(l, y - thick, r, y), 0, d, deck, { bevel: 0.015 });
  kit.face([p(l, y + 0.004, d), p(r, y + 0.004, d), p(r, y + 0.004, 0), p(l, y + 0.004, 0)], deck);
  kit.face([p(l, y - thick, 0), p(r, y - thick, 0), p(r, y - thick, d), p(l, y - thick, d)], deck);
  const e = 0.05;
  const runs: P3[][] = gap
    ? [
        [p(l + e, y, 0), p(l + e, y, d - e), p(gap[0], y, d - e)],
        [p(gap[1], y, d - e), p(r - e, y, d - e), p(r - e, y, 0)],
      ]
    : [[p(l + e, y, 0), p(l + e, y, d - e), p(r - e, y, d - e), p(r - e, y, 0)]];
  for (const run of runs) handrail(kit, run, h, rail, { every: 1.6, bars: kit.fine ? every : 1, r: 0.022 });
  if (cloth)
    for (const back of [false, true]) {
      const q = [p(l, y + 0.08, d + 0.01), p(r, y + 0.08, d + 0.01), p(r, y + h, d + 0.01), p(l, y + h, d + 0.01)];
      kit.face(back ? q.reverse() : q, cloth);
      for (const s of [l, r]) {
        const side = [p(s, y + 0.08, 0), p(s, y + 0.08, d), p(s, y + h, d), p(s, y + h, 0)];
        kit.face(back ? side.reverse() : side, cloth);
      }
    }
}

/** An open iron stair from the middle of its foot to the middle of its head, w metres wide. */
export function flight(
  kit: Kit,
  foot: P3,
  head: P3,
  w: number,
  f: Finish,
  { rail = f, treads = f, h = 0.95 } = {},
) {
  if (kit.far) return;
  const way = [head[0] - foot[0], head[2] - foot[2]],
    run = Math.hypot(...way),
    rise = head[1] - foot[1];
  const side: P2 = [(-way[1] / run) * (w / 2), (way[0] / run) * (w / 2)];
  const at = (t: number, s: number, up = 0): P3 => [
    foot[0] + way[0] * t + side[0] * s,
    foot[1] + rise * t + up,
    foot[2] + way[1] * t + side[1] * s,
  ];
  const count = Math.max(2, Math.round(rise / 0.19));
  const turn = (Math.atan2(way[0], way[1]) * 180) / Math.PI;
  for (let i = 1; i < count; i++) {
    const [u, y, v] = at(i / count, 0);
    box(kit, [u, y - 0.04, v], [w, 0.04, (run / count) * 1.1], treads, { turn, bevel: 0, under: true });
  }
  for (const s of [-1, 1]) {
    for (const up of [-0.05, -0.18]) kit.tube([at(0, s, up), at(1, s, up)], 0.03, f, 4);
    handrail(kit, [at(0, s), at(1, s)], h, rail, { every: 1.5, bars: 0.16, r: 0.02 });
  }
}

/** Something small on a flat roof: a pipe with a cap, or a turbine. */
export function vent(kit: Kit, u: number, y: number, v: number, f: Finish, h = 0.6, r = 0.14) {
  if (kit.far) return;
  kit.lathe([u, y, v], [[r * 0.7, 0], [r * 0.7, h * 0.6], [r * 1.25, h * 0.66], [r * 1.25, h * 0.9], [0, h]], kit.sides(12), f, { soft: false });
}

/** The sides of an arched recess that narrows from its outer edge at d0 to its inner edge at d1. */
export function splay(kit: Kit, frame: Frame, outer: P2[], d0: number, innerEdge: P2[], d1: number, f: Finish) {
  const n = outer.length;
  const side = (i: number): P2 => {
    const a = outer[Math.max(0, i - 1)],
      b = outer[Math.min(n - 1, i + 1)],
      l = reach(a, b) || 1;
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
  };
  const normal = (i: number) => {
    const [x, y] = side(i),
      open = reach(outer[i], innerEdge[i]) / Math.abs(d0 - d1),
      l = Math.hypot(1, open);
    return frame.dir(x / l, y / l, open / l);
  };
  let run = 0;
  for (let i = 0; i + 1 < n; i++) {
    const l = reach(outer[i], outer[i + 1]);
    kit.quad(
      [frame.at(...outer[i], d0), frame.at(...innerEdge[i], d1), frame.at(...innerEdge[i + 1], d1), frame.at(...outer[i + 1], d0)],
      [normal(i), normal(i), normal(i + 1), normal(i + 1)],
      [[run, d0], [run, d1], [run + l, d1], [run + l, d0]],
      f,
    );
    run += l;
  }
}

/** Faces between plans of equal length stacked at rising heights, each left to right from outside. */
export function tiers(kit: Kit, rings: { y: number; plan: P2[] }[], f: Finish, { lid = true } = {}) {
  for (let k = 0; k + 1 < rings.length; k++) {
    const [a, b] = [rings[k], rings[k + 1]];
    a.plan.forEach((p, i) => {
      const j = (i + 1) % a.plan.length,
        q = a.plan[j],
        s = b.plan[i],
        t = b.plan[j];
      const corners: P3[] = [[p[0], a.y, p[1]], [q[0], a.y, q[1]], [t[0], b.y, t[1]], [s[0], b.y, s[1]]];
      const distinct = corners.filter((c, n) => Math.hypot(...c.map((x, m) => x - corners[(n + 3) % 4][m])) > 1e-4);
      if (distinct.length > 2) kit.face(distinct, f);
    });
  }
  const top = rings[rings.length - 1];
  if (lid && Math.abs(top.plan[0][0] - top.plan[1][0]) > 1e-3) kit.face(top.plan.map(([u, v]): P3 => [u, top.y, v]), f);
}

/** A rectangle in plan with its corners cut by c, left to right from outside. */
export const chamfered = (u: number, v: number, w: number, d: number, c: number): P2[] => [
  [u - w / 2 + c, v + d / 2],
  [u + w / 2 - c, v + d / 2],
  [u + w / 2, v + d / 2 - c],
  [u + w / 2, v - d / 2 + c],
  [u + w / 2 - c, v - d / 2],
  [u - w / 2 + c, v - d / 2],
  [u - w / 2, v - d / 2 + c],
  [u - w / 2, v + d / 2 - c],
];

/** Sheets that lap over each other down a wall. */
export function laps(kit: Kit, plan: P2[], y0: number, y1: number, each: number, f: Finish, lip = 0.035) {
  const count = kit.far ? 1 : Math.max(1, Math.round((y1 - y0) / each)),
    h = (y1 - y0) / count;
  for (let i = 0; i < count; i++) kit.course(plan, y0 + i * h, [[0, 0], [kit.far ? 0 : lip, 0], [0, h]], f, { closed: true });
}

/** Long and short stones up the edge of a wall or an opening, that reach from a to the side given. */
export function quoins(
  kit: Kit,
  wall: Frame,
  a: number,
  side: number,
  y0: number,
  y1: number,
  f: Finish,
  { long = 0.55, short = 0.3, h = 0.32, d = 0.05 } = {},
) {
  if (kit.far) {
    const w = ((long + short) / 2) * side;
    kit.panel(wall, rect(Math.min(a, a + w), y0, Math.max(a, a + w), y1), f, d);
    return;
  }
  const count = Math.max(1, Math.round((y1 - y0) / h)),
    each = (y1 - y0) / count;
  for (let i = 0; i < count; i++) {
    const w = (i % 2 ? short : long) * side,
      y = y0 + i * each;
    kit.slab(wall, rect(Math.min(a, a + w), y, Math.max(a, a + w), y + each), 0, d, f, { bevel: 0.012 });
  }
}

/** A path or a drive that follows the ground along the middle line given. */
export function way(kit: Kit, line: P2[], w: number, f: Finish, { lift = 0.05, every = 1.6 } = {}) {
  const points: P2[] = [];
  line.slice(1).forEach((q, i) => {
    const p = line[i],
      n = Math.max(1, Math.round(reach(p, q) / (kit.fine ? every : every * 3)));
    for (let k = i ? 1 : 0; k <= n; k++) points.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
  });
  const edge = (i: number, side: number): P3 => {
    const a = points[Math.max(0, i - 1)],
      b = points[Math.min(points.length - 1, i + 1)],
      l = reach(a, b) || 1;
    const u = points[i][0] - ((b[1] - a[1]) / l) * side,
      v = points[i][1] + ((b[0] - a[0]) / l) * side;
    return [u, kit.ground(u, v) + lift, v];
  };
  const across = Math.max(1, Math.round(w / 2.2));
  for (let i = 0; i + 1 < points.length; i++)
    for (let k = 0; k < across; k++) {
      const s = -w / 2 + (w * k) / across,
        t = -w / 2 + (w * (k + 1)) / across;
      const [a, b, c, d] = [edge(i, t), edge(i + 1, t), edge(i + 1, s), edge(i, s)];
      kit.face([a, b, c], f);
      kit.face([a, c, d], f);
    }
}

/** The outline of n round lobes that meet in cusps, inside a circle of radius r. */
export function foils(x: number, y: number, r: number, n: number, segments = 8, turn = 0): P2[] {
  const s = Math.sin(Math.PI / n),
    c = r / (1 + s * 1.06),
    q = c * s * 1.06;
  const meet = c * Math.cos(Math.PI / n) + Math.sqrt(q * q - c * c * s * s);
  const half = Math.PI - Math.atan2(meet * s, c - meet * Math.cos(Math.PI / n));
  const path: P2[] = [];
  for (let i = 0; i < n; i++) {
    const t = turn + (2 * Math.PI * i) / n;
    for (let k = 0; k < segments; k++) {
      const a = t - half + (2 * half * k) / segments;
      path.push([x + c * Math.cos(t) + q * Math.cos(a), y + c * Math.sin(t) + q * Math.sin(a)]);
    }
  }
  return path;
}

/** A round window whose tracery is a ring of foiled circles about a larger one, d in front of the frame. */
export function rose(
  kit: Kit,
  frame: Frame,
  y: number,
  r: number,
  d: number,
  f: Finish,
  { petals = 8, lobes = 4, thick = 0.14 } = {},
) {
  if (kit.far) return;
  const seg = kit.fine ? 7 : 3,
    round = kit.sides(28);
  const s = Math.sin(Math.PI / petals),
    q = (r * s) / (1 + s),
    c = r - q;
  const disc = (x: number, h: number, size: number, n: number, turn: number) => {
    kit.slab(frame, circle(x, h, size, round), d, d + thick * 0.6, f, {
      holes: [foils(x, h, size * 0.86, n, seg, turn)],
      bevel: 0,
    });
    if (kit.fine) kit.band(frame, circle(x, h, size, round), -size * 0.1, 0, d, d + thick, f, { closed: true, bevel: 0.015 });
  };
  for (let i = 0; i < petals; i++) {
    const t = Math.PI / 2 + (2 * Math.PI * i) / petals;
    disc(c * Math.cos(t), y + c * Math.sin(t), q, lobes, t);
  }
  disc(0, y, c - q, petals, Math.PI / 2);
}

/** A round-headed or pointed window with a border of narrow panes, set in its opening at depth d. */
export function margins(kit: Kit, frame: Frame, loop: P2[], d: number, f: Finish, { edge = 0.3, bar = 0.05 } = {}) {
  if (!kit.far) kit.band(frame, loop, -edge - bar, -edge, d, d + 0.05, f, { bevel: 0 });
}

/** Slats that lean out in a tall opening. */
export function louvres(kit: Kit, frame: Frame, a: number, y: number, w: number, h: number, head: Head, d: number, f: Finish, every = 0.24) {
  const loop = arch(a, y, w, h, head, kit.sides(16));
  kit.panel(frame, loop, ["dark", "#17201d"], d);
  if (kit.far) return;
  const spring = head === "flat" ? h : head === "round" ? h - w / 2 : h - w * 0.866;
  row(0, h - 0.08, kit.fine ? every : every * 2, (b) => {
    const up = Math.max(0, b - spring);
    const half =
      up === 0 ? w / 2 : head === "round" ? Math.sqrt(Math.max(0, (w * w) / 4 - up * up)) : Math.sqrt(Math.max(0, w * w - up * up)) - w / 2;
    if (half < 0.06) return;
    const [l, r] = [a - half, a + half];
    kit.face(
      [frame.at(l, y + b - every * 0.32, d + 0.16), frame.at(r, y + b - every * 0.32, d + 0.16), frame.at(r, y + b + every * 0.32, d + 0.02), frame.at(l, y + b + every * 0.32, d + 0.02)],
      f,
    );
  });
}
