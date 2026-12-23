import * as T from "three";
import { inside, parkOffset, type Point } from "../geo.ts";
import { pavementHeight } from "../slabs.ts";
import {
  buildingMaterial,
  glassMaterial,
  seatMaterial,
  sinkGround,
} from "./arenaFinishes.ts";
import { Panes, Prints, Solid, type Plan, type Vec } from "./solid.ts";
import { sheet, type Sign } from "./signs.ts";
import { Seating, type Bay } from "./seats.ts";
import plan from "./stadium.json" with { type: "json" };

// Everything is measured from the centre of the main court: `u` runs along it
// toward the railway, `v` across it away from the indoor courts, and heights
// start on its surface. The sizes come from the 2015 laser survey.
const site = plan.site as [number, number, number];
const [ru, rv] = plan.rogers as Plan;
// The stands are symmetrical about a line just beside the net's middle.
const axis = -0.2;
// The centre of the horseshoe's circles.
const [cu, cv] = plan.round;

const concrete = "#aaa69c",
  worn = "#97938a",
  steel = "#7e8f92",
  red = "#b1282c",
  coral = "#c4584c",
  navy = "#1d2c50",
  white = "#d4d6d4",
  shutter = "#cdcfcc",
  masonry = "#a5a197",
  shade = "#53585b",
  soffit = "#85877f",
  bronze = "#372d29",
  dark = "#1d2022";
const slate = "#8192a1",
  pearl = "#b7bbbd",
  azure = "#2a55bd";

type Range = [number, number];
type Terrace = {
  // Where a distance from the court and a place along the row lie on the plan.
  at: (d: number, t: number) => Plan;
  // Metres per unit along the row at this distance.
  scale: (d: number) => number;
  rows: { d: number; h: number }[];
  depth: number;
  rise: number;
  // Parts of the row that exist, at a given distance from the court.
  spans: (d: number, row: number) => Range[];
  aisles: number[];
  aisle: number;
  // Rows without seats still get steps.
  seated?: (row: number, t: number) => boolean;
  seat: string;
  step: number;
  // Direction of the court, seen from a place along the row.
  turn: (t: number) => number;
  foot: number;
  rails?: number;
};

const arc = (r: number, a: number): Plan => [
  cu + r * Math.cos(a),
  cv + r * Math.sin(a),
];
const rows = (
  n: number,
  d: number,
  depth: number,
  h: number,
  rise: number,
  from = 0,
) =>
  Array.from({ length: n - from }, (_, i) => ({
    d: d + depth * (i + from),
    h: h + rise * (i + from),
  }));
const evenly = (a: number, b: number, n: number) =>
  Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
const cut = ([a, b]: Range, [c, d]: Range): Range[] =>
  [[a, Math.min(b, c)] as Range, [Math.max(a, d), b] as Range].filter(
    ([p, q]) => q - p > 0.05,
  );

class Builder {
  // Large parts, seen from everywhere, and small ones, seen from nearby.
  main = new Solid();
  fine = new Solid();
  summer = new Solid();
  glass = new Panes();
  prints = new Prints();
  bays: Bay[] = [];
  // Tennis nets and wire fences, as upright sheets.
  netting: Vec[][] = [];
  mesh: Vec[][] = [];
  ground: (u: number, v: number) => number;
  constructor(ground: (u: number, v: number) => number) {
    this.ground = ground;
  }

  print(a: Vec, b: Vec, c: Vec, d: Vec, sign: Sign) {
    this.prints.add(a, b, c, d, sheet.place(sign));
  }

  /** Rows of seats that step up from the court, with their aisles and stairs. */
  terrace(o: Terrace) {
    const { main, fine } = this;
    const point = (d: number, t: number, h: number): Vec => {
      const [u, v] = o.at(d, t);
      return [u, h, v];
    };
    o.rows.forEach(({ d, h }, k) => {
      const near = o.spans(d, k),
        far = o.spans(d + o.depth - 0.001, k);
      near.forEach(([a, b], i) => {
        const [c, e] = far[i] ?? [a, b];
        const n = Math.max(1, Math.ceil(((b - a) * o.scale(d)) / o.step));
        const below = k ? h - o.rise : o.foot;
        for (let j = 0; j < n; j++) {
          const t0 = a + ((b - a) * j) / n,
            t1 = a + ((b - a) * (j + 1)) / n,
            s0 = c + ((e - c) * j) / n,
            s1 = c + ((e - c) * (j + 1)) / n;
          main.level(
            point(d, t0, h),
            point(d, t1, h),
            point(d + o.depth, s1, h),
            point(d + o.depth, s0, h),
            concrete,
            "concrete",
          );
          main.quad(
            point(d, t0, below),
            point(d, t1, below),
            point(d, t1, h),
            point(d, t0, h),
            worn,
            "concrete",
          );
        }
        // The cheek wall that closes the end of each row.
        for (const [t, s] of [
          [a, c],
          [b, e],
        ])
          main.quad(
            point(d, t, o.foot),
            point(d + o.depth, s, o.foot),
            point(d + o.depth, s, h),
            point(d, t, h),
            worn,
            "concrete",
          );
        const gap = o.aisle / 2 / o.scale(d);
        const stops = o.aisles.filter((t) => t > a + gap && t < b - gap);
        for (const t of stops) {
          const w = gap * 0.98,
            half = o.depth / 2;
          if (k)
            main.block(
              [
                point(d - half, t - w, h - o.rise),
                point(d - half, t + w, h - o.rise),
                point(d, t + w, h - o.rise),
                point(d, t - w, h - o.rise),
              ],
              [
                point(d - half, t - w, h - o.rise / 2),
                point(d - half, t + w, h - o.rise / 2),
                point(d, t + w, h - o.rise / 2),
                point(d, t - w, h - o.rise / 2),
              ],
              "#b9b4a6",
              "concrete",
              true,
            );
          if (o.rails && k % 4 === 1 && k + 1 < o.rows.length) {
            const p = point(d + 0.1, t, h),
              q = point(d + 0.1 + o.depth * 1.5, t, h + o.rise * 1.5);
            const lift = ([u, y, v]: Vec, m: number): Vec => [u, y + m, v];
            for (const m of [0.52, 0.92])
              fine.beam(lift(p, m), lift(q, m), 0.05, 0.05, steel);
            fine.beam(p, lift(p, 0.94), 0.05, 0.05, steel);
            fine.beam(lift(q, -o.rise / 2), lift(q, 0.94), 0.05, 0.05, steel);
          }
        }
        // Seats fill the row between two aisles.
        const marks = [
          a + (a > -1e3 ? gap * 0.7 : 0),
          ...stops.flatMap((t) => [t - gap, t + gap]),
          b - gap * 0.7,
        ];
        const [c0, e0] = [Math.max(a, c), Math.min(b, e)];
        for (let m = 0; m < marks.length; m += 2) {
          const from = Math.max(marks[m], c0 + gap * 0.7),
            to = Math.min(marks[m + 1], e0 - gap * 0.7),
            middle = (from + to) / 2;
          const wide = o.scale(d + o.depth * 0.62);
          const count = Math.floor(((to - from) * wide) / 0.5);
          if (count < 2 || (o.seated && !o.seated(k, middle))) continue;
          const seats = Array.from({ length: count }, (_, q) => {
            const t = from + ((to - from) * (q + 0.5)) / count;
            const [u, v] = o.at(d + o.depth * 0.62, t);
            return [u, h, v, o.turn(t)] as [number, number, number, number];
          });
          this.bays.push({ seats, color: o.seat });
        }
      });
    });
  }

  /** Posts and level bars along a line. */
  railing(
    line: Vec[],
    o: {
      height?: number;
      bars?: number;
      top?: string;
      color?: string;
      gap?: number;
      coarse?: boolean;
    } = {},
  ) {
    const {
      height = 1.07,
      bars = 4,
      top = steel,
      color = steel,
      gap = 2.5,
      coarse = false,
    } = o;
    const to = this.fine;
    const lift = ([u, h, v]: Vec, m: number): Vec => [u, h + m, v];
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1],
        b = line[i];
      const n = Math.max(
        1,
        Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / gap),
      );
      for (let k = 0; k <= n; k++) {
        if (k === n && i < line.length - 1) continue;
        const p = a.map((x, j) => x + ((b[j] - x) * k) / n) as Vec;
        to.beam(p, lift(p, height), 0.06, 0.06, color);
      }
      (coarse ? this.main : to).beam(
        lift(a, height),
        lift(b, height),
        0.07,
        0.07,
        top,
      );
      for (let k = 1; k <= bars; k++)
        to.beam(
          lift(a, (height * k) / (bars + 1)),
          lift(b, (height * k) / (bars + 1)),
          0.028,
          0.028,
          color,
        );
    }
  }

  /** A wall of glass in a painted grid. */
  glazing(
    a: Plan,
    b: Plan,
    h0: number,
    h1: number,
    out: Plan,
    o: { gap?: number; bars?: number[]; frame?: string; room?: string } = {},
  ) {
    const { gap = 1.9, bars = [], frame = "#c3c8c8", room = "#2b3338" } = o;
    const facing: Vec = [out[0], 0, out[1]];
    this.glass.add(
      [a[0], h0, a[1]],
      [b[0], h0, b[1]],
      [b[0], h1, b[1]],
      [a[0], h1, a[1]],
      facing,
      room,
    );
    const n = Math.max(
      1,
      Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / gap),
    );
    const lift = 0.03;
    const p = (t: number, h: number): Vec => [
      a[0] + (b[0] - a[0]) * t + out[0] * lift,
      h,
      a[1] + (b[1] - a[1]) * t + out[1] * lift,
    ];
    for (let i = 0; i <= n; i++)
      this.fine.beam(p(i / n, h0), p(i / n, h1), 0.07, 0.09, frame);
    for (const h of [h0 + 0.03, h1 - 0.03, ...bars])
      this.fine.beam(p(0, h), p(1, h), 0.09, 0.07, frame);
  }

  /** A flight of steps between two landings, with a rail on both sides. */
  flight(a: Vec, b: Vec, width: number, color = steel, railed = true) {
    const du = b[0] - a[0],
      dv = b[2] - a[2],
      run = Math.hypot(du, dv),
      n = Math.max(2, Math.round(Math.abs(b[1] - a[1]) / 0.18));
    const s: Plan = [(-dv / run) * (width / 2), (du / run) * (width / 2)];
    const edge = (p: Vec, k: number, m = 0): Vec => [
      p[0] + s[0] * k,
      p[1] + m,
      p[2] + s[1] * k,
    ];
    for (const k of [-1, 1]) {
      this.fine.beam(edge(a, k, -0.12), edge(b, k, -0.12), 0.07, 0.28, color);
      if (railed) {
        for (const m of [0.55, 1])
          this.fine.beam(
            edge(a, k, m),
            edge(b, k, m),
            0.045,
            0.045,
            m === 1 ? red : color,
          );
        for (const t of [0.05, 0.5, 0.95]) {
          const p = a.map((x, j) => x + (b[j] - x) * t) as Vec;
          this.fine.beam(edge(p, k), edge(p, k, 1), 0.045, 0.045, color);
        }
      }
    }
    for (let i = 0; i < n; i++) {
      const p = a.map((x, j) => x + ((b[j] - x) * (i + 0.5)) / n) as Vec;
      const q: Plan = [((du / run) * run) / n / 2, ((dv / run) * run) / n / 2];
      const corner = (x: number, y: number, m: number): Vec => [
        p[0] + s[0] * x + q[0] * y,
        p[1] + m,
        p[2] + s[1] * x + q[1] * y,
      ];
      const ring: Plan[] = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ];
      this.main.block(
        ring.map(([x, y]) => corner(x, y, -0.05)),
        ring.map(([x, y]) => corner(x, y, 0)),
        "#8d9293",
        "steel",
      );
    }
  }

  /** A lighting mast with two racks of lamps that look at `target`. */
  mast(
    u: number,
    v: number,
    foot: number,
    top: number,
    target: Plan,
    big = true,
  ) {
    const { main, fine } = this;
    main.post(
      u,
      v,
      foot,
      top,
      big ? 0.42 : 0.24,
      big ? bronze : "#6d7172",
      big ? 0.24 : 0.13,
      12,
    );
    main.post(
      u,
      v,
      foot,
      foot + 0.5,
      big ? 0.7 : 0.4,
      worn,
      big ? 0.7 : 0.4,
      12,
    );
    const l = Math.hypot(target[0] - u, target[1] - v),
      f: Plan = [(target[0] - u) / l, (target[1] - v) / l],
      s: Plan = [-f[1], f[0]];
    const at = (x: number, y: number, h: number): Vec => [
      u + s[0] * x + f[0] * y,
      h,
      v + s[1] * x + f[1] * y,
    ];
    const racks: [number, number, number][] = big
      ? [
          [top - 0.7, 5, 2],
          [top - 3.1, 5, 3],
        ]
      : [[top - 0.4, 4, 2]];
    for (const [high, count, lines] of racks) {
      const w = big ? 2.1 : 1.5,
        gap = 0.72;
      for (let j = 0; j < lines; j++) {
        const h = high - j * gap;
        main.beam(
          at(-w, 0.42, h),
          at(w, 0.42, h),
          0.1,
          0.1,
          big ? bronze : "#6d7172",
        );
        fine.beam(
          at(-w, -0.2, h),
          at(w, -0.2, h),
          0.06,
          0.06,
          big ? bronze : "#6d7172",
        );
        for (let i = 0; i < count; i++) {
          const x = -w + 0.25 + ((2 * w - 0.5) * i) / (count - 1);
          // A round reflector that tips down toward the court.
          const back = at(x, 0.5, h + 0.24),
            lip = at(x, 0.95, h + 0.02);
          this.lamp(back, lip, 0.12, 0.29);
        }
      }
      for (const x of [-w, 0, w]) {
        fine.beam(
          at(x, 0.42, high),
          at(x, 0.42, high - (lines - 1) * gap),
          0.07,
          0.07,
          bronze,
        );
        fine.beam(at(x, -0.2, high), at(x, 0.42, high), 0.06, 0.06, bronze);
      }
      for (let i = 0; i < 4; i++) {
        const a = -w + (i * w) / 2;
        fine.beam(
          at(a, -0.2, high),
          at(a + w / 2, 0.42, high - (lines - 1) * gap),
          0.04,
          0.04,
          bronze,
        );
      }
    }
    if (big)
      for (const x of [-0.9, 0.9])
        this.lamp(at(x, 0.3, top - 5.7), at(x * 1.5, 1, top - 5.95), 0.15, 0.4);
    // Rungs for the crew that changes the lamps.
    if (big)
      for (let h = foot + 3; h < top - 1; h += 0.9)
        fine.beam(at(-0.62, 0, h), at(0.62, 0, h), 0.035, 0.035, bronze);
  }
  lamp(a: Vec, b: Vec, r0: number, r1: number) {
    const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const x = new T.Vector3(0, 1, 0).cross(d).normalize(),
      y = d.clone().cross(x);
    const ring = (p: Vec, r: number, i: number): Vec => {
      const t = (i / 8) * Math.PI * 2;
      return [0, 1, 2].map(
        (k) =>
          p[k] +
          r *
            (Math.cos(t) * x.getComponent(k) + Math.sin(t) * y.getComponent(k)),
      ) as Vec;
    };
    for (let i = 0; i < 8; i++) {
      this.main.quad(
        ring(a, r0, i),
        ring(a, r0, i + 1),
        ring(b, r1, i + 1),
        ring(b, r1, i),
        "#8f9698",
        "steel",
      );
      this.main.triangle(
        b,
        ring(b, r1 * 0.94, i),
        ring(b, r1 * 0.94, i + 1),
        "#e2e4e0",
        "printed",
      );
    }
  }

  /** A square stair tower of steel, with a landing on every level. */
  stairs(
    u: number,
    v: number,
    turn: number,
    long: number,
    wide: number,
    levels: number[],
    top: number,
  ) {
    const c = Math.cos(turn),
      s = Math.sin(turn);
    const at = (x: number, y: number, h: number): Vec => [
      u + c * x - s * y,
      h,
      v + s * x + c * y,
    ];
    const foot = this.ground(u, v) - 0.2;
    const a = long / 2,
      b = wide / 2;
    for (const x of [-a, a])
      for (const y of [-b, b])
        this.main.beam(at(x, y, foot), at(x, y, top), 0.22, 0.22, "#a9b4b4");
    for (const h of [top, ...levels]) {
      for (const y of [-b, b])
        this.main.beam(
          at(-a, y, h - 0.1),
          at(a, y, h - 0.1),
          0.14,
          0.24,
          "#a9b4b4",
        );
      for (const x of [-a, a])
        this.main.beam(
          at(x, -b, h - 0.1),
          at(x, b, h - 0.1),
          0.14,
          0.24,
          "#a9b4b4",
        );
    }
    const stops = [foot + 0.2, ...levels];
    const pad = 1.15;
    for (let i = 1; i < stops.length; i++) {
      const low = stops[i - 1],
        high = stops[i],
        half = (low + high) / 2;
      const deck = (x0: number, x1: number, h: number) =>
        this.main.slab(
          [at(x0, -b, 0), at(x1, -b, 0), at(x1, b, 0), at(x0, b, 0)].map(
            ([p, , q]) => [p, q] as Plan,
          ),
          h,
          0.12,
          "#8d9293",
          "steel",
        );
      deck(-a, -a + pad, high);
      deck(a - pad, a, half);
      this.flight(
        at(-a + pad, -b / 2, low),
        at(a - pad, -b / 2, half),
        b * 0.86,
      );
      this.flight(
        at(a - pad, b / 2, half),
        at(-a + pad, b / 2, high),
        b * 0.86,
      );
      this.railing(
        [
          at(a - pad, -b, half),
          at(a, -b, half),
          at(a, b, half),
          at(a - pad, b, half),
        ],
        { bars: 3, top: red },
      );
    }
  }

  /** A clump of leaves around a dark middle. */
  shrub(
    u: number,
    h: number,
    v: number,
    w: number,
    d: number,
    tall: number,
    color: string,
  ) {
    const n = 6;
    let seed = Math.abs(Math.sin(u * 12.9898 + v * 78.233) * 43758.5453) % 1;
    const chance = () => (seed = (seed * 9301 + 0.2113) % 1);
    const core = new T.Color(color).multiplyScalar(0.45).getStyle();
    const ring = (y: number, q: number) =>
      Array.from({ length: n }, (_, i): Vec => {
        const t = (i / n) * Math.PI * 2;
        return [
          u + (Math.cos(t) * w * q) / 2,
          h + y,
          v + (Math.sin(t) * d * q) / 2,
        ];
      });
    const low = ring(0, 0.7),
      high = ring(tall * 0.55, 0.66);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.summer.quad(low[i], high[i], high[j], low[j], core, "plants");
      this.summer.triangle(
        high[i],
        [u, h + tall * 0.75, v],
        high[j],
        core,
        "plants",
      );
    }
    const bright = [0.8, 1, 1.2].map((k) =>
      new T.Color(color).multiplyScalar(k).getStyle(),
    );
    for (let i = 0; i < 72; i++) {
      const t = chance() * Math.PI * 2,
        rise = chance() * 1.35,
        out = 0.8 + 0.3 * chance();
      const c = Math.cos(t) * Math.cos(rise),
        e = Math.sin(t) * Math.cos(rise);
      const middle: Vec = [
        u + (c * w * out) / 2,
        h + tall * (0.12 + 0.85 * Math.sin(rise) * out),
        v + (e * d * out) / 2,
      ];
      const size = 0.06 + 0.05 * chance(),
        spin = chance() * Math.PI * 2;
      const corner = (k: number): Vec => {
        const x = Math.cos(spin + k * 2.1) * size,
          y = Math.sin(spin + k * 2.1) * size;
        return [
          middle[0] - Math.sin(t) * x + c * y * 0.5,
          middle[1] + y * Math.cos(rise) + 0.02,
          middle[2] + Math.cos(t) * x + e * y * 0.5,
        ];
      };
      this.summer.triangle(
        corner(0),
        corner(1),
        corner(2),
        bright[i % 3],
        "plants",
      );
    }
  }
}

/** Which way a seat turns so that it looks along a direction on the plan. */
const look = (u: number, v: number) => Math.atan2(u, v);

function mainStands(b: Builder) {
  const { main, fine } = b;
  for (const side of [-1, 1]) {
    const at = (d: number, t: number): Plan => [t, axis + side * d];
    const turn = () => look(0, -side);
    const line = { at, turn, scale: () => 1, step: 90, aisle: 1.15 };
    // Lower rows meet the end rows on a diagonal.
    b.terrace({
      ...line,
      rows: rows(15, 13, 0.93, 0.3, 0.3),
      depth: 0.93,
      rise: 0.3,
      foot: -0.1,
      spans: (d, k) => {
        const start = -Math.max(20.4, 5.54 + d);
        return side < 0 && k < 9 ? [[-17.6, 20.4]] : [[start, 20.4]];
      },
      aisles: [-25.6, -19.9, -14.2, -8.5, -2.8, 2.9, 8.6, 14.3],
      seat: slate,
      rails: 1,
    });
    if (side < 0) {
      // The players come in through a passage under the lower rows.
      const a = axis - 13,
        z = axis - 21.37;
      main.box(-20.4, -0.1, z - 0.02, -17.6, 0.02, a, "#8f8b83", "concrete");
      main.box(-20.62, -0.1, z, -20.4, 3, a - 0.2, worn, "concrete");
      main.box(-20.4, 0, z - 0.3, -17.6, 3, z, dark, "steel");
      for (const u of [-20.5, -17.6])
        b.railing(
          [
            [u, 1.2, a - 0.4],
            [u, 3, z],
          ],
          { top: red, color: red, bars: 2 },
        );
      b.railing(
        [
          [-20.5, 3, z],
          [-17.6, 3, z],
        ],
        { top: red, color: red },
      );
      // Rows behind the passage's outer cheek.
      b.terrace({
        ...line,
        rows: rows(7, 14.86, 0.93, 0.9, 0.3),
        depth: 0.93,
        rise: 0.3,
        foot: -0.1,
        spans: (d) => [[-(5.54 + d), -20.62]],
        aisles: [-25.6],
        seat: slate,
      });
    }
    b.terrace({
      ...line,
      rows: rows(9, 29.5, 0.835, 5.7, 0.34),
      depth: 0.835,
      rise: 0.34,
      foot: 4.7,
      spans: (_, k) => (k < 7 ? cut([-31, 20.4], [-6.7, -3.9]) : [[-31, 20.4]]),
      aisles: [-20.2, -12.8, 2.7, 10.3],
      seat: slate,
      rails: 1,
    });
    b.terrace({
      ...line,
      rows: rows(9, 37.4, 0.845, 12, 0.405),
      depth: 0.845,
      rise: 0.405,
      foot: 11.5,
      spans: (d) =>
        d < 38.8
          ? [[-43.2, 28.2]]
          : cut([-43.2, 28.2], [-41.1, -37.6]).flatMap((r) =>
              cut(r, [24.9, 26.4]),
            ),
      aisles: evenly(-27.5, 17.5, 6),
      seated: (_, t) => t > -35.4 && t < 24.9,
      seat: pearl,
      rails: 1,
    });
    // Stairs drop through the upper deck at both ends.
    for (const [u, w] of [
      [-39.35, 3.3],
      [25.65, 1.4],
    ]) {
      const [, z0] = at(45, 0),
        [, z1] = at(38.9, 0);
      b.flight([u, 15.7, z0], [u, 11.4, z1], w, steel, false);
      main.box(
        u - w / 2,
        8.5,
        Math.min(z0, z1),
        u + w / 2,
        8.6,
        Math.max(z0, z1),
        shade,
        "concrete",
      );
      for (const e of [-w / 2, w / 2])
        b.railing(
          [
            [u + e, 12.6, z1],
            [u + e, 15.7, z0],
          ],
          { top: red, bars: 3 },
        );
    }
    crossings(
      b,
      [-35.4, 20.4],
      [-30.4, -20.2, -12.8, -7.6, -3, 2.7, 10.3, 19.8],
      (d, t) => at(d, t),
    );
    vomitory(
      b,
      (d, t) => at(d, t),
      [-6.7, -3.9],
      29.5,
      35.3,
      side < 0 ? "2" : "3",
    );
    upperFront(b, (d, t) => at(d, t), [-43.2, 28.2], 37.4);
    suites(b, (d, t) => at(d, t), [-43.2, 28.2], 37, 39.2, [0, side]);
    facade(
      b,
      (o, t) => at(45.2 + o, t),
      [-51, 28.2],
      [0, side],
      side > 0 ? 6 : 0,
    );
    // The top concourse and the short floors at the corners of the bowl.
    const v = (d: number) => axis + side * d;
    main.slab(
      [
        [-54.2, v(45)],
        [37, v(45)],
        [37, v(48.3)],
        [-54.2, v(48.3)],
      ],
      15.7,
      0.28,
      concrete,
      "concrete",
      "steel",
      steel,
    );
    main.slab(
      [
        [-35.5, v(26.9)],
        [20.4, v(26.9)],
        [20.4, v(29.7)],
        [-35.5, v(29.7)],
      ],
      4.8,
      0.3,
      concrete,
      "concrete",
    );
    main.slab(
      [
        [-35.5, v(29.7)],
        [-31, v(29.7)],
        [-31, v(45)],
        [-35.5, v(45)],
      ],
      4.8,
      0.3,
      concrete,
      "concrete",
    );
    main.slab(
      [
        [-43.2, v(34.3)],
        [-35.5, v(34.3)],
        [-35.5, v(45)],
        [-43.2, v(45)],
      ],
      3.3,
      0.3,
      worn,
      "concrete",
    );
    main.slab(
      [
        [24.4, v(33)],
        [38, v(33)],
        [38, v(45)],
        [24.4, v(45)],
      ],
      3.6,
      0.3,
      worn,
      "concrete",
    );
    b.railing(
      [
        [-35.5, 4.8, v(34.4)],
        [-35.5, 4.8, v(37.3)],
      ],
      { top: red },
    );
    // Walls under the ends of the upper deck.
    for (const [a, z] of [
      [-43.2, -31.2],
      [20.6, 28.2],
    ])
      main.box(a, 3, v(40.5) - 0.15, z, 12.4, v(40.5) + 0.15, masonry, "block");
  }
}

/** The end stand toward the park, whose rows close the bowl. */
function endStand(b: Builder) {
  const { main } = b;
  const at = (d: number, t: number): Plan => [-d, axis + t];
  const line = {
    at,
    turn: () => look(1, 0),
    scale: () => 1,
    step: 90,
    aisle: 1.15,
  };
  b.terrace({
    ...line,
    rows: rows(15, 18.54, 0.93, 0.3, 0.3, 2),
    depth: 0.93,
    rise: 0.3,
    foot: -0.1,
    spans: (d) => [[-(d - 5.54), d - 5.54]],
    aisles: [-20, -14.3, -8.6, -2.9, 2.9, 8.6, 14.3, 20],
    seat: slate,
    rails: 1,
  });
  b.terrace({
    ...line,
    rows: rows(9, 35.5, 0.85, 5.7, 0.34),
    depth: 0.85,
    rise: 0.34,
    foot: 3,
    spans: (_, k) =>
      k < 6 ? cut([-34.2, 34.2], [-3.3, 3.3]) : [[-34.2, 34.2]],
    aisles: [-26.1, -18.5, -10.9, 10.9, 18.5, 26.1],
    seat: slate,
    rails: 1,
  });
  b.terrace({
    ...line,
    rows: rows(9, 43.3, 0.845, 12, 0.405),
    depth: 0.845,
    rise: 0.405,
    foot: 11.5,
    spans: () => [[-37.2, 37.2]],
    aisles: evenly(-26.25, 26.25, 7),
    seated: (_, t) => Math.abs(t) < 34.6,
    seat: pearl,
    rails: 1,
  });
  main.slab(
    [
      [-35.5, axis - 26.9],
      [-32.45, axis - 26.9],
      [-32.45, axis + 26.9],
      [-35.5, axis + 26.9],
    ],
    4.8,
    0.3,
    concrete,
    "concrete",
  );
  main.slab(
    [
      [-54.2, axis - 45],
      [-50.9, axis - 45],
      [-50.9, axis + 45],
      [-54.2, axis + 45],
    ],
    15.7,
    0.28,
    concrete,
    "concrete",
    "steel",
    steel,
  );
  crossings(
    b,
    [-34, 34],
    [-33.6, -26.1, -18.5, -10.9, -4, 4, 10.9, 18.5, 26.1, 33.6],
    (d, t) => at(d + 6, t),
  );
  upperFront(b, at, [-37.2, 37.2], 43.3);
  suites(b, at, [-37.2, 37.2], 43, 45.2, [-1, 0]);
  facade(b, (o, t) => at(50.9 + o, t), [-37.2, 37.2], [-1, 0], 9, [-3.3, 3.3]);
  // The way in from the park runs under the stand and up into the bowl.
  main.box(-51, 2.7, axis - 3.3, -40.6, 3.12, axis + 3.3, worn, "concrete");
  main.block(
    [
      [-40.6, 2.7, axis - 3.3],
      [-35.5, 2.7, axis - 3.3],
      [-35.5, 2.7, axis + 3.3],
      [-40.6, 2.7, axis + 3.3],
    ],
    [
      [-40.6, 3.12, axis - 3.3],
      [-35.5, 4.8, axis - 3.3],
      [-35.5, 4.8, axis + 3.3],
      [-40.6, 3.12, axis + 3.3],
    ],
    concrete,
    "concrete",
  );
  for (const s of [-1, 1]) {
    main.box(
      -50.7,
      2.8,
      axis + s * 3.5 - 0.2,
      -40.6,
      8.4,
      axis + s * 3.5 + 0.2,
      masonry,
      "block",
    );
    b.railing(
      [
        [-40.6, 7.4, axis + s * 3.3],
        [-35.6, 5.7, axis + s * 3.3],
      ],
      { top: red },
    );
  }
  main.box(-50.7, 7.2, axis - 3.3, -40.6, 7.5, axis + 3.3, soffit, "deck");
  for (let i = -5; i <= 5; i++)
    b.fine.beam(
      [-46, 3.1, axis + i * 0.62],
      [-46, 6.4, axis + i * 0.62],
      0.05,
      0.05,
      "#3b4144",
    );
  for (const h of [3.3, 5, 6.4])
    b.fine.beam(
      [-46, h, axis - 3.2],
      [-46, h, axis + 3.2],
      0.06,
      0.06,
      "#3b4144",
    );
}

/** Short stairs and red rails on the walkway between two tiers. */
function crossings(
  b: Builder,
  [from, to]: Range,
  stops: number[],
  at: (d: number, t: number) => Plan,
) {
  const p = (d: number, t: number, h: number): Vec => {
    const [u, v] = at(d, t);
    return [u, h, v];
  };
  for (const t of stops) {
    const w = 1.1;
    const a = Math.max(from, t - w),
      z = Math.min(to, t + w);
    b.main.block(
      [p(28.4, a, 4.75), p(28.4, z, 4.75), p(29.5, z, 4.75), p(29.5, a, 4.75)],
      [p(28.4, a, 5.25), p(28.4, z, 5.25), p(29.5, z, 5.25), p(29.5, a, 5.25)],
      concrete,
      "concrete",
    );
    b.railing(
      [
        p(29.45, a, 5.25),
        p(28.4, a, 5.25),
        p(28.4, z, 5.25),
        p(29.45, z, 5.25),
      ],
      { top: red, color: red, bars: 2, gap: 1.2, coarse: true },
    );
  }
  let last = from;
  for (const t of [...stops, to + 1.1]) {
    if (t - 1.1 - last > 0.6)
      b.railing([p(29.5, last, 5.5), p(29.5, t - 1.1, 5.5)], {
        top: steel,
        height: 0.85,
        bars: 2,
      });
    last = t + 1.1;
  }
}

/** A gap in the rows that leads to the concourse, with its number above. */
function vomitory(
  b: Builder,
  at: (d: number, t: number) => Plan,
  [t0, t1]: Range,
  near: number,
  far: number,
  number: string,
) {
  const p = (d: number, t: number, h: number): Vec => {
    const [u, v] = at(d, t);
    return [u, h, v];
  };
  b.main.block(
    [p(near, t0, 4.6), p(near, t1, 4.6), p(far, t1, 4.6), p(far, t0, 4.6)],
    [p(near, t0, 4.8), p(near, t1, 4.8), p(far, t1, 4.8), p(far, t0, 4.8)],
    concrete,
    "concrete",
  );
  b.main.quad(
    p(far, t0, 4.8),
    p(far, t1, 4.8),
    p(far, t1, 7.7),
    p(far, t0, 7.7),
    dark,
    "steel",
  );
  for (const t of [t0, t1])
    b.railing([p(near, t, 5.7), p(far, t, 8)], { top: red, bars: 2, gap: 1.6 });
  b.railing([p(far, t0, 8), p(far, t1, 8)], { top: red, bars: 2 });
  const [a, z] = facing(
    p(far - 0.12, t1, 8.15),
    p(far - 0.12, t0, 8.15),
    at(0, t0),
  );
  board(b, a, z, 0.85, { kind: "gate", text: number });
}

/** A printed board that stands up from a line, readable from the side of the court. */
function board(
  b: Builder,
  a: Vec,
  z: Vec,
  tall: number,
  sign: Sign,
  thick = 0.1,
) {
  const du = z[0] - a[0],
    dv = z[2] - a[2],
    l = Math.hypot(du, dv);
  // Out of the page, for someone who reads from `a` to `z`.
  const n: Plan = [(-dv / l) * thick, (du / l) * thick];
  const up = (p: Vec, h: number, k: number): Vec => [
    p[0] + n[0] * k,
    p[1] + h,
    p[2] + n[1] * k,
  ];
  b.main.block(
    [up(a, 0, 0), up(z, 0, 0), up(z, 0, -1), up(a, 0, -1)],
    [up(a, tall, 0), up(z, tall, 0), up(z, tall, -1), up(a, tall, -1)],
    "#3c4347",
    "steel",
  );
  b.print(
    up(a, 0.02, 0.15),
    up(z, 0.02, 0.15),
    up(z, tall - 0.02, 0.15),
    up(a, tall - 0.02, 0.15),
    sign,
  );
}

/** The band across the front of an upper deck and the raking slab behind it. */
function upperFront(
  b: Builder,
  at: (d: number, t: number) => Plan,
  [t0, t1]: Range,
  d: number,
) {
  const p = (e: number, t: number, h: number): Vec => {
    const [u, v] = at(d + e, t);
    return [u, h, v];
  };
  b.main.block(
    [p(-0.32, t0, 11.3), p(-0.32, t1, 11.3), p(0, t1, 11.3), p(0, t0, 11.3)],
    [
      p(-0.32, t0, 12.62),
      p(-0.32, t1, 12.62),
      p(0, t1, 12.62),
      p(0, t0, 12.62),
    ],
    navy,
    "printed",
  );
  b.railing([p(-0.15, t0, 12.62), p(-0.15, t1, 12.62)], {
    height: 0.34,
    bars: 0,
    top: red,
    color: red,
    coarse: true,
  });
  b.main.quad(
    p(0, t0, 11.35),
    p(0, t1, 11.35),
    p(7.7, t1, 15.1),
    p(7.7, t0, 15.1),
    soffit,
    "deck",
  );
  // Raking beams carry the rows, one at every bay.
  const n = Math.round((t1 - t0) / 7.5);
  for (const t of evenly(t0 + 0.3, t1 - 0.3, n)) {
    b.main.beam(p(0, t, 11.2), p(7.7, t, 14.8), 0.3, 0.6, steel);
    b.main.beam(p(0.5, t, 8.4), p(0.5, t, 11.4), 0.26, 0.26, "#5f7078");
  }
  // Quiet marks where a tournament would hang its banners.
  const marks = Math.floor((t1 - t0 - 6) / 9);
  for (const t of evenly(t0 + 6, t1 - 6, marks)) {
    const [a, z] = [p(-0.34, t - 1.7, 11.5), p(-0.34, t + 1.7, 11.5)];
    const [m] = [Math.round(t * 7) % 3];
    readable(
      b,
      a,
      z,
      0.9,
      { kind: "band", text: ["MONTRÉAL", "PARC JARRY", "TENNIS"][Math.abs(m)] },
      at(0, t),
    );
  }
}

/** Two ends of a line in reading order, left then right, for someone at `eye`. */
function facing(a: Vec, z: Vec, eye: Plan): [Vec, Vec] {
  const front =
    -(z[2] - a[2]) * (eye[0] - a[0]) + (z[0] - a[0]) * (eye[1] - a[2]) > 0;
  return front ? [a, z] : [z, a];
}

/** Prints a sign the right way round for someone at `eye`. */
function readable(
  b: Builder,
  a: Vec,
  z: Vec,
  tall: number,
  sign: Sign,
  eye: Plan,
) {
  const [p, q] = facing(a, z, eye);
  b.print(p, q, [q[0], q[1] + tall, q[2]], [p[0], p[1] + tall, p[2]], sign);
}

/** The glazed rooms between the two upper tiers. */
function suites(
  b: Builder,
  at: (d: number, t: number) => Plan,
  [t0, t1]: Range,
  edge: number,
  wall: number,
  out: Plan,
) {
  const p = (d: number, t: number, h: number): Vec => {
    const [u, v] = at(d, t);
    return [u, h, v];
  };
  const ring = (a: number, z: number): Plan[] => [
    at(a, t0),
    at(a, t1),
    at(z, t1),
    at(z, t0),
  ];
  b.main.slab(ring(edge, wall + 6), 8.65, 0.3, "#8f8d86", "concrete");
  b.main.slab(ring(wall, wall + 6), 11.6, 0.1, soffit, "deck");
  b.glazing(at(wall, t0), at(wall, t1), 8.65, 11.3, [-out[0], -out[1]], {
    bars: [9.6],
    frame: "#aeb8ba",
    room: "#39332c",
  });
  b.main.quad(
    p(wall + 0.02, t0, 11.25),
    p(wall + 0.02, t1, 11.25),
    p(wall + 0.02, t1, 12.4),
    p(wall + 0.02, t0, 12.4),
    shade,
    "steel",
  );
  b.railing([p(edge + 0.15, t0, 8.65), p(edge + 0.15, t1, 8.65)], {
    top: red,
    bars: 3,
  });
}

/** The outside of a straight stand: shutters, a planted balcony, glass and the concourse on its brackets. */
function facade(
  b: Builder,
  at: (o: number, t: number) => Plan,
  [t0, t1]: Range,
  out: Plan,
  flags: number,
  gate?: Range,
) {
  const { main, fine } = b;
  const p = (o: number, t: number, h: number): Vec => {
    const [u, v] = at(o, t);
    return [u, h, v];
  };
  const foot = (t: number) => {
    const [u, v] = at(0, t);
    return b.ground(u, v);
  };
  const face = (
    a: number,
    z: number,
    o: number,
    h0: number,
    h1: number,
    color: string,
    finish: "block" | "shutter" | "steel" | "cladding",
  ) =>
    main.quad(
      p(o, a, h0),
      p(o, z, h0),
      p(o, z, h1),
      p(o, a, h1),
      color,
      finish,
    );
  const n = Math.round((t1 - t0) / 7.5);
  const posts = evenly(t0, t1, n);
  for (let i = 0; i < n; i++) {
    const [a, z] = [posts[i], posts[i + 1]];
    const g = Math.min(foot(a), foot(z));
    const parts = gate ? cut([a, z], gate) : [[a, z] as Range];
    for (const [c, e] of parts) {
      face(c, e, 0, g - 0.6, g + 0.95, masonry, "block");
      main.block(
        [
          p(0, c, g + 0.9),
          p(0, e, g + 0.9),
          p(0.09, e, g + 0.9),
          p(0.09, c, g + 0.9),
        ],
        [p(0, c, g + 1), p(0, e, g + 1), p(0.09, e, g + 1), p(0.09, c, g + 1)],
        "#bdbab1",
        "concrete",
      );
      face(c, e, -0.12, g + 0.95, g + 1.75, "#7d868a", "steel");
      face(c, e, 0, g + 1.75, 8.35, shutter, "shutter");
      face(c, e, 0.03, 7.1, 8.35, "#b8bbb8", "shutter");
      const m = (c + e) / 2;
      if (e - c > 3)
        fine.beam(p(0.04, m, g + 1), p(0.04, m, 8.3), 0.09, 0.09, steel);
      fine.beam(
        p(0.05, c, g + 1.75),
        p(0.05, e, g + 1.75),
        0.08,
        0.08,
        "#e0e1dd",
      );
    }
  }
  for (const t of posts) {
    const g = foot(t);
    if (!(gate && t > gate[0] && t < gate[1]))
      main.beam(p(0.12, t, g - 0.4), p(0.12, t, 8.5), 0.24, 0.24, steel);
    main.beam(p(0.05, t, 6.9), p(2.7, t, 8.35), 0.14, 0.2, steel);
    // The struts that hold the concourse out over the balcony.
    main.beam(p(-0.1, t, 11.2), p(-0.1, t, 15.5), 0.24, 0.24, steel);
    main.beam(p(0, t, 12.7), p(2.7, t, 15.25), 0.2, 0.2, steel);
    main.beam(p(-0.1, t, 15.25), p(3.1, t, 15.25), 0.18, 0.34, steel);
  }
  if (gate) {
    for (const t of gate)
      main.beam(p(0.05, t, 2.5), p(0.05, t, 8.4), 0.2, 0.3, steel);
    face(gate[0], gate[1], 0.02, 7.2, 8.35, masonry, "block");
    const [c] = [(gate[0] + gate[1]) / 2];
    readable(
      b,
      p(3.05, c - 2.4, 9.05),
      p(3.05, c + 2.4, 9.05),
      0.62,
      { kind: "gate", text: "ENTRÉE" },
      at(40, c),
    );
  }
  // Balcony.
  main.slab(
    [at(0, t0), at(0, t1), at(2.95, t1), at(2.95, t0)],
    8.68,
    0.2,
    concrete,
    "concrete",
  );
  main.beam(p(2.95, t0, 8.45), p(2.95, t1, 8.45), 0.16, 0.42, steel);
  main.beam(p(0.06, t0, 8.45), p(0.06, t1, 8.45), 0.2, 0.4, steel);
  b.railing([p(2.95, t0, 8.68), p(2.95, t1, 8.68)], {
    top: red,
    bars: 1,
    coarse: true,
  });
  const boxes = Math.round((t1 - t0) / 3.75);
  evenly(t0, t1, boxes)
    .slice(1)
    .forEach((t, i) => {
      if (gate && t > gate[0] - 0.5 && t - 1.9 < gate[1] + 0.5) return;
      main.block(
        [
          p(2.99, t - 1.85, 8.72),
          p(2.99, t - 0.1, 8.72),
          p(3.36, t - 0.1, 8.72),
          p(3.36, t - 1.85, 8.72),
        ],
        [
          p(2.99, t - 1.85, 9.35),
          p(2.99, t - 0.1, 9.35),
          p(3.42, t - 0.1, 9.35),
          p(3.42, t - 1.85, 9.35),
        ],
        red,
        "steel",
      );
      main.quad(
        p(3.03, t - 3.6, 8.95),
        p(3.03, t - 1.98, 8.95),
        p(3.03, t - 1.98, 9.55),
        p(3.03, t - 3.6, 9.55),
        "#a32428",
        "steel",
      );
      for (const k of [0.3, 0.75, 1.2, 1.6]) {
        const [u, v] = at(3.18, t - 1.9 + k);
        b.shrub(
          u,
          9.3,
          v,
          0.55,
          0.55,
          0.4 + 0.12 * Math.sin(i * 5 + k * 9),
          k > 1 ? "#6d3a55" : i % 3 ? "#54713a" : "#c79a3a",
        );
      }
    });
  // Glass rooms under a sloping white roof.
  b.glazing(at(-0.02, t0), at(-0.02, t1), 8.68, 11.2, out, {
    bars: [9.7, 10.55],
    room: "#30363a",
  });
  main.quad(
    p(0.55, t0, 11.2),
    p(0.55, t1, 11.2),
    p(-1.9, t1, 13.3),
    p(-1.9, t0, 13.3),
    white,
    "roof",
  );
  main.quad(
    p(0.55, t0, 11.2),
    p(0.55, t1, 11.2),
    p(-0.05, t1, 11.2),
    p(-0.05, t0, 11.2),
    white,
    "roof",
  );
  main.beam(p(0.5, t0, 11.18), p(0.5, t1, 11.18), 0.14, 0.14, "#c9ccca");
  // Concourse edge.
  main.beam(
    p(3.05, t0 - 3.1, 15.42),
    p(3.05, t1 + 3.1, 15.42),
    0.16,
    0.42,
    steel,
  );
  main.quad(
    p(-1, t0, 15.4),
    p(3, t0, 15.4),
    p(3, t1, 15.4),
    p(-1, t1, 15.4),
    soffit,
    "deck",
  );
  if (flags) {
    const colors = [red, "#dfe1df", "#2a4a8c", red, "#dfe1df"];
    evenly(t0 - 1.5, t1 + 1.5, flags).forEach((t, i) => {
      const [u, v] = at(3.24, t);
      main.post(u, v, 14.6, 22.2, 0.075, "#e3e4e1", 0.035, 8);
      for (const h of [14.8, 15.5])
        fine.beam(p(3.05, t, h), p(3.26, t, h), 0.12, 0.08, steel);
      flag(b, [u, 21.9, v], colors[i % 5], i);
    });
  }
}

/** Cloth that ripples away from its pole, downwind. */
function flag(b: Builder, [u, h, v]: Vec, color: string, seed: number) {
  const n = 8,
    wind = 0.6 + 0.12 * Math.sin(seed * 3);
  const at = (i: number, top: boolean): Vec => {
    const s = (i / n) * 1.7,
      sway = 0.16 * (i / n) * Math.sin(s * 4.4 + seed * 2);
    return [
      u + s * Math.cos(wind) - sway * Math.sin(wind),
      h - s * 0.12 - (top ? 0 : 0.95) - 0.1 * (i / n) * Math.sin(s * 3 + seed),
      v + s * Math.sin(wind) + sway * Math.cos(wind),
    ];
  };
  for (let i = 0; i < n; i++)
    b.summer.quad(
      at(i, false),
      at(i + 1, false),
      at(i + 1, true),
      at(i, true),
      color,
      "printed",
    );
}

/** The rows, the press rooms and the round roof toward the railway. */
function horseshoe(b: Builder) {
  const { main, fine } = b;
  const polar = (r: number, a: number, h: number): Vec => {
    const [u, v] = arc(r, a);
    return [u, h, v];
  };
  // Low straight rows, cut by the round walkway behind them.
  const reach = (u: number) =>
    Math.sqrt(Math.max(0, 21.4 ** 2 - (u - cu) ** 2));
  b.terrace({
    at: (d, t) => [d, axis + t],
    scale: () => 1,
    turn: () => look(-1, 0),
    rows: rows(12, 20.65, 0.915, 0.92, 0.32),
    depth: 0.915,
    rise: 0.32,
    foot: -0.1,
    spans: (d) => [[-Math.min(12.9, reach(d)), Math.min(12.9, reach(d))]],
    aisles: [-8.9, -3, 3, 8.9],
    aisle: 1.1,
    seat: slate,
    step: 90,
    rails: 1,
  });
  // Planted steps fill the two corners.
  for (const s of [-1, 1])
    for (let k = 0; k < 4; k++) {
      const u0 = 20.4 + k * 1.7,
        z0 = 12.9,
        z1 = reach(u0 + 1.7);
      if (z1 < z0 + 0.4) break;
      const [a, z] = [axis + s * z0, axis + s * z1];
      main.box(
        u0,
        -0.1,
        Math.min(a, z),
        u0 + 1.7,
        1.6 + k * 0.75,
        Math.max(a, z),
        worn,
        "concrete",
      );
      const count = Math.floor((z1 - z0) / 0.9);
      for (let i = 0; i < count; i++)
        b.shrub(
          u0 + 0.85,
          1.55 + k * 0.75,
          axis + s * (z0 + 0.5 + i * 0.9),
          1.5,
          1.25,
          0.7,
          i % 3 ? "#5b7a3a" : "#b89a44",
        );
    }
  const seg = 40;
  const sweep = (r: number, half: number, n = seg) =>
    evenly(-half, half, n).map((a) => arc(r, a));
  const open = Math.acos((24.4 - cu) / 23.7),
    shut = Math.acos((20.4 - cu) / 21.5);
  main.slab(
    [
      [20.4, axis - 45],
      [24.4, axis - 45],
      ...sweep(23.85, open),
      [24.4, axis + 45],
      [20.4, axis + 45],
      ...sweep(21.5, shut).reverse(),
    ],
    4.8,
    0.3,
    concrete,
    "concrete",
  );
  const curve = (
    r: number,
    half: number,
    h0: number,
    h1: number,
    color: string,
    finish: "concrete" | "cladding" | "steel" | "printed" | "roof",
    r1 = r,
    n = seg,
  ) => {
    const marks = evenly(-half, half, n);
    for (let i = 0; i < n; i++)
      main.quad(
        polar(r, marks[i], h0),
        polar(r, marks[i + 1], h0),
        polar(r1, marks[i + 1], h1),
        polar(r1, marks[i], h1),
        color,
        finish,
      );
  };
  const ring = (
    r0: number,
    r1: number,
    half: number,
    h: number,
    color: string,
    finish: "concrete" | "roof" | "deck" | "steel",
    h1 = h,
    n = seg,
  ) => {
    const marks = evenly(-half, half, n);
    for (let i = 0; i < n; i++)
      main[finish === "deck" ? "quad" : "level"](
        polar(r0, marks[i], h),
        polar(r1, marks[i], h1),
        polar(r1, marks[i + 1], h1),
        polar(r0, marks[i + 1], h),
        color,
        finish,
      );
  };
  const rail = (
    r: number,
    half: number,
    h: number,
    o: Parameters<Builder["railing"]>[1],
    n = 28,
  ) =>
    b.railing(
      evenly(-half, half, n).map((a) => polar(r, a, h)),
      o,
    );
  curve(21.5, shut, -0.1, 4.8, worn, "concrete");
  for (const s of [-1, 1])
    main.quad(
      [20.45, -0.1, axis + s * 18.6],
      [20.45, -0.1, axis + s * 45],
      [20.45, 4.8, axis + s * 45],
      [20.45, 4.8, axis + s * 18.6],
      worn,
      "concrete",
    );
  rail(21.55, shut, 4.8, { top: steel });
  // The large curved tier.
  const limit = (r: number) =>
    Math.min(Math.acos((24.4 - cu) / r), Math.asin(Math.min(1, 33.3 / r)));
  const doors = [-0.84, 0, 0.84];
  b.terrace({
    at: arc,
    scale: (d) => d,
    turn: (t) => look(-Math.cos(t), -Math.sin(t)),
    rows: rows(18, 23.85, 0.83, 5.1, 0.345),
    depth: 0.83,
    rise: 0.345,
    foot: 4.7,
    spans: (r, k) => {
      let spans: Range[] = [[-limit(r), limit(r)]];
      if (k > 1 && k < 8)
        for (const a of doors)
          spans = spans.flatMap((s) =>
            cut(s, [a - 1.15 / 27.5, a + 1.15 / 27.5]),
          );
      return spans;
    },
    aisles: [-0.84, -0.5, -0.166, 0.166, 0.5, 0.84],
    aisle: 1.15,
    seat: pearl,
    step: 1.7,
    rails: 1,
  });
  for (const a of doors) {
    const w = 1.15 / 27.5,
      [r0, r1] = [25.5, 30.5];
    for (const s of [-w, w]) {
      main.quad(
        polar(r0, a + s, 4.8),
        polar(r1, a + s, 4.8),
        polar(r1, a + s, 7.9),
        polar(r0, a + s, 5.9),
        worn,
        "concrete",
      );
      b.railing([polar(r0, a + s, 5.8), polar(r1, a + s, 7.7)], {
        top: red,
        bars: 2,
        gap: 1.6,
      });
    }
    main.quad(
      polar(r0, a - w, 4.85),
      polar(r0, a + w, 4.85),
      polar(r1, a + w, 4.85),
      polar(r1, a - w, 4.85),
      concrete,
      "concrete",
    );
    main.quad(
      polar(r1, a - w, 4.8),
      polar(r1, a + w, 4.8),
      polar(r1, a + w, 7.7),
      polar(r1, a - w, 7.7),
      dark,
      "steel",
    );
    board(b, polar(r1 - 0.1, a - w, 7.75), polar(r1 - 0.1, a + w, 7.75), 0.8, {
      kind: "gate",
      text: a < 0 ? "9" : a ? "13" : "11",
    });
  }
  const end = 0.921;
  // Landing behind the last row, then the dark concourse under the press rooms.
  ring(38.75, 47, end, 11.25, concrete, "concrete");
  rail(38.8, end, 11.25, { bars: 3 });
  curve(43.2, end, 11.25, 14.6, "#77797a", "cladding");
  for (const a of evenly(-end + 0.03, end - 0.03, 13)) {
    main.beam(polar(38.6, a, 10.8), polar(38.6, a, 14.4), 0.3, 0.3, "#5f7078");
    main.beam(
      polar(38, a, 14.45),
      polar(49.4, a, 14.45),
      0.24,
      0.34,
      "#5f7078",
    );
  }
  // Balcony of the press rooms, with its band of screens.
  ring(37.9, 49.5, end, 14.9, concrete, "concrete");
  ring(37.9, 49.5, end, 14.55, soffit, "deck");
  curve(37.88, end, 13.95, 14.95, navy, "printed");
  rail(37.95, end, 14.95, { bars: 3, height: 0.95 });
  // Folding chairs wait on the balcony.
  const chairs = evenly(-end + 0.04, end - 0.04, 118).filter(
    (_, i) => i % 13 < 11,
  );
  b.bays.push({
    color: slate,
    seats: chairs.map(
      (a) =>
        [...polar(39, a, 14.9), look(-Math.cos(a), -Math.sin(a))] as [
          number,
          number,
          number,
          number,
        ],
    ),
  });
  const bays = 26;
  const marks = evenly(-end, end, bays);
  for (let i = 0; i < bays; i++) {
    const [a, z] = [marks[i], marks[i + 1]],
      m = (a + z) / 2,
      wide = i < 5;
    const front: Plan = [-Math.cos(m), -Math.sin(m)];
    // Broadcast studios on one side have taller windows than the press rooms.
    const sill = wide ? 15.2 : 16.3,
      head = wide ? 19 : 17.95;
    const f = (t: number, h: number, r = 40.3): Vec =>
      polar(r, a + (z - a) * t, h);
    main.quad(
      f(0, 14.9),
      f(1, 14.9),
      f(1, sill),
      f(0, sill),
      white,
      "cladding",
    );
    main.quad(
      f(0, head),
      f(1, head),
      f(1, 19.75),
      f(0, 19.75),
      white,
      "cladding",
    );
    for (const [p, q] of [
      [0, 0.05],
      [0.95, 1],
    ])
      main.quad(
        f(p, sill),
        f(q, sill),
        f(q, head),
        f(p, head),
        i % 5 ? white : "#7a8286",
        "steel",
      );
    const l = f(0.05, 0, 40.42),
      r = f(0.95, 0, 40.42);
    b.glazing([l[0], l[2]], [r[0], r[2]], sill, head, front, {
      gap: wide ? 1.7 : 0.85,
      bars: wide ? [16.4] : [],
      frame: "#e4e6e4",
      room: wide ? "#4a4238" : "#22282b",
    });
    const back: Plan = [Math.cos(m), Math.sin(m)];
    const l2 = polar(49.32, a, 0),
      r2 = polar(49.32, z, 0);
    if (i % 2)
      b.glazing([l2[0], l2[2]], [r2[0], r2[2]], 17.1, 18.5, back, {
        gap: 1.5,
        frame: "#9aa4a6",
      });
  }
  curve(49.3, end, 11.2, 19.8, "#c2c6c5", "cladding");
  for (const s of [-end, end]) {
    main.quad(
      polar(40.3, s, 11.25),
      polar(49.3, s, 11.25),
      polar(49.3, s, 19.8),
      polar(40.3, s, 19.8),
      white,
      "cladding",
    );
    main.quad(
      polar(38.3, s, 20),
      polar(51.4, s, 20),
      polar(51.4, s, 20.62),
      polar(38.3, s, 20.55),
      white,
      "steel",
    );
  }
  // The roof dips a little toward its gutter.
  ring(38.3, 44.6, end, 20.56, "#d6d6d1", "roof", 20.42);
  ring(44.6, 51.4, end, 20.42, "#d6d6d1", "roof", 20.62);
  curve(38.3, end, 20.22, 20.57, "#777f82", "steel");
  curve(51.4, end, 20.15, 20.63, "#a9b0b1", "steel");
  ring(38.3, 40.4, end, 20.22, "#c5c8c6", "steel", 19.7);
  ring(49.2, 51.4, end, 19.8, "#b4b9b8", "steel", 20.15);
  for (const a of [-0.76, -0.55, -0.3, -0.1, 0.13, 0.37, 0.6, 0.8]) {
    const n = 3;
    for (let i = 0; i < n; i++) {
      const [u, v] = arc(44.2 + (i % 2) * 1.6, a + i * 0.035),
        w = 0.5 + 0.35 * ((i * 7 + Math.round(a * 50)) % 3);
      main.box(
        u - w,
        20.4,
        v - w * 0.7,
        u + w,
        21.1 + 0.25 * (i % 2),
        v + w * 0.7,
        i % 2 ? "#a8acab" : "#8b9092",
        "steel",
      );
      fine.beam([u, 20.7, v], [u + 1.4, 20.7, v + 0.9], 0.12, 0.12, "#9a5a3c");
    }
  }
  // Lamps and cameras stand on the middle of the roof.
  const [lu, lv] = [47.7, -0.1];
  for (const v of [lv - 1.1, lv + 1.1])
    main.beam([lu, 20.4, v], [lu, 22.6, v], 0.12, 0.12, dark);
  for (const h of [21.5, 22.5]) {
    main.beam([lu, h, lv - 1.3], [lu, h, lv + 1.3], 0.1, 0.1, dark);
    for (const v of [-0.95, -0.32, 0.32, 0.95])
      b.lamp([lu - 0.1, h + 0.2, lv + v], [lu - 0.6, h, lv + v], 0.12, 0.27);
  }
  // Outside, two walkways hang between the columns.
  for (const h of [12.62, 15.66]) {
    ring(49.3, 51.35, end, h, concrete, "concrete");
    ring(49.3, 51.35, end, h - 0.25, soffit, "deck");
    curve(51.4, end, h - 0.42, h + 0.02, steel, "steel");
    rail(51.35, end, h, { bars: 3, top: red, coarse: true });
  }
  const columns = evenly(-end + 0.02, end - 0.02, 14);
  columns.forEach((a, i) => {
    const [u, v] = arc(50.4, a),
      g = b.ground(u, v);
    main.beam([u, g - 0.4, v], [u, 20, v], 0.34, 0.34, "#c3c8c6");
    main.post(u, v, g - 0.4, g + 0.55, 0.42, "#b9b6ac");
    main.beam(polar(47, a, 12.3), polar(51.3, a, 12.3), 0.2, 0.32, steel);
    if (i % 4 === 2 && i + 1 < columns.length) {
      const [x, y] = arc(50.4, columns[i + 1]);
      for (const [low, high] of [
        [g + 0.7, 12],
        [12.8, 15.3],
      ]) {
        main.beam([u, low, v], [x, high, y], 0.18, 0.18, "#c3c8c6");
        main.beam([u, high, v], [x, low, y], 0.18, 0.18, "#c3c8c6");
      }
    }
  });
  // The back of the bowl leans out over a paved yard.
  curve(46.6, 0.95, 1.8, 4.4, "#b5b1a7", "concrete", 46.6);
  curve(46.6, 0.95, 4.4, 12.3, "#c1beb4", "concrete", 48.2);
  ring(46, 49.4, 0.95, 12.3, worn, "concrete");
  for (const [i, a] of evenly(-0.8, 0.8, 9).entries()) {
    const [u, v] = arc(46.45, a);
    if (i % 3 === 1) {
      const [x, y] = arc(46.45, a + 0.055);
      main.quad(
        [u + Math.cos(a) * 0.3, 2.6, v + Math.sin(a) * 0.3],
        [x + Math.cos(a) * 0.3, 2.6, y + Math.sin(a) * 0.3],
        [x + Math.cos(a) * 0.3, 5.2, y + Math.sin(a) * 0.3],
        [u + Math.cos(a) * 0.3, 5.2, v + Math.sin(a) * 0.3],
        "#6d7a7f",
        "steel",
      );
    }
  }
}

/** The four square corner towers, their stairs and the rooms beside them. */
function towers(b: Builder) {
  const { main } = b;
  for (const [u0, u1, s] of [
    [-51, -43.2, -1],
    [-51, -43.2, 1],
    [28.2, 35.5, -1],
    [28.2, 35.5, 1],
  ]) {
    const near = axis + s * 37.25,
      far = axis + s * 45.2;
    const [v0, v1] = [Math.min(near, far), Math.max(near, far)];
    const foot = b.ground((u0 + u1) / 2, far) - 0.6;
    main.box(u0, foot, v0, u1, 19.45, v1, masonry, "block");
    // A steel edge, then a roof set down behind it.
    for (const v of [v0, v1])
      main.beam([u0 - 0.06, 19.6, v], [u1 + 0.06, 19.6, v], 0.24, 0.36, steel);
    for (const u of [u0, u1])
      main.beam([u, 19.6, v0], [u, 19.6, v1], 0.24, 0.36, steel);
    main.box(
      u0 + 0.1,
      19.4,
      v0 + 0.1,
      u1 - 0.1,
      19.55,
      v1 - 0.1,
      "#9fa3a1",
      "roof",
    );
    main.box(
      u0 + 2,
      19.5,
      v0 + 2.2,
      u0 + 3.7,
      20.5,
      v0 + 3.6,
      "#9aa0a0",
      "steel",
    );
    main.post(u1 - 2.2, v1 - 2.4, 19.5, 20.4, 0.45, "#b3b7b6", 0.45, 12);
    main.post(u1 - 2.2, v0 + 2, 19.5, 20.1, 0.25, "#b3b7b6", 0.25, 10);
    const outer = u0 < 0 ? u0 : u1,
      side = u0 < 0 ? -1 : 1;
    const x = outer + side * 0.1,
      z = far + s * 0.1;
    // Corner columns and long braces on the two outer faces.
    for (const [u, v] of [
      [x, z],
      [x, near],
      [u0 < 0 ? u1 : u0, z],
    ])
      main.beam([u, foot, v], [u, 19.5, v], 0.3, 0.3, steel);
    for (const [low, high] of [
      [foot + 0.7, 8.3],
      [8.9, 15.2],
    ]) {
      const mu = (u0 + u1) / 2,
        mv = (near + far) / 2;
      main.beam([x, low, near + s * 0.4], [x, high, mv], 0.18, 0.2, steel);
      main.beam([x, low, far - s * 0.3], [x, high, mv], 0.18, 0.2, steel);
      main.beam([u0 + 0.3, low, z], [mu, high, z], 0.2, 0.18, steel);
      main.beam([u1 - 0.3, low, z], [mu, high, z], 0.2, 0.18, steel);
    }
    // Balcony and concourse turn the corner outside the tower.
    const w = axis + s * 48.3;
    if (u0 < 0) {
      main.slab(
        [
          [-54.2, near],
          [-51, near],
          [-51, far],
          [-54.2, far],
        ],
        8.68,
        0.22,
        concrete,
        "concrete",
        "steel",
        steel,
      );
      main.slab(
        [
          [-54.2, far],
          [u1, far],
          [u1, w],
          [-54.2, w],
        ],
        8.68,
        0.22,
        concrete,
        "concrete",
        "steel",
        steel,
      );
      b.railing(
        [
          [-54.1, 8.68, near],
          [-54.1, 8.68, w],
          [u1, 8.68, w],
        ],
        { top: red, bars: 3, coarse: true },
      );
      b.railing(
        [
          [-54.1, 15.7, near],
          [-54.1, 15.7, w],
          [u1, 15.7, w],
        ],
        { top: red, height: 1.3, bars: 5, coarse: true },
      );
      for (const [a, z1] of [
        [
          [-51, 12.4, far],
          [-54, 15.4, w],
        ],
        [
          [-51, 5.8, far],
          [-54, 8.4, w],
        ],
      ] as [Vec, Vec][])
        main.beam(a, z1, 0.2, 0.24, steel);
    } else {
      main.slab(
        [
          [28.2, far],
          [37, far],
          [37, w],
          [28.2, w],
        ],
        8.68,
        0.22,
        concrete,
        "concrete",
        "steel",
        steel,
      );
      b.railing(
        [
          [28.2, 15.7, w],
          [37, 15.7, w],
          [37, 15.7, axis + s * 44.4],
          [40.6, 15.7, axis + s * 42.6],
        ],
        { top: red, height: 1.3, bars: 5, coarse: true },
      );
      b.railing(
        [
          [28.2, 8.68, w],
          [37, 8.68, w],
        ],
        { top: red, bars: 3, coarse: true },
      );
      main.slab(
        [
          [35.5, axis + s * 45],
          [40.6, axis + s * 45],
          [40.6, axis + s * 42],
          [35.5, axis + s * 35.5],
        ],
        15.7,
        0.3,
        concrete,
        "concrete",
        "steel",
        steel,
      );
      for (const u of [29, 36.6])
        main.beam([u, 12.6, far], [u, 15.3, w], 0.2, 0.2, steel);
      // Control room at the end of the press gallery, with windows on the court.
      const room: Plan[] = [
        [28.4, axis + s * 37.3],
        [28.4, axis + s * 34.2],
        [31.2, axis + s * 31.6],
        [34.6, axis + s * 31.2],
        [37.4, axis + s * 34.6],
        [35.6, axis + s * 37.3],
      ];
      main.slab(room, 18.4, 0.55, white, "roof", "cladding");
      main.slab(room, 16, 1.5, white, "cladding");
      main.slab(room, 12.9, 1.9, white, "cladding");
      for (let i = 0; i < 3; i++) {
        const [a, z1] = [room[i], room[i + 1]];
        for (const [h0, h1] of [
          [16, 17.85],
          [12.9, 14.5],
        ])
          b.glazing(a, z1, h0, h1, [-0.75, -s * 0.65], {
            gap: 1.1,
            frame: "#dfe2e1",
            room: "#262c2f",
          });
      }
      main.beam(
        [30.4, 3, axis + s * 33.6],
        [30.4, 11, axis + s * 33.6],
        0.35,
        0.35,
        "#8d9293",
      );
      b.stairs(
        46.2,
        axis + s * 43.4,
        s * 0.86,
        4.6,
        4.2,
        [6.3, 9.45, 12.6, 15.66],
        18.6,
      );
    }
  }
  // Stair up to the back of the press gallery.
  b.stairs(68.2, 0, 0, 9, 3.9, [6.3, 9.45, 12.6, 15.66], 18.5);
  main.slab(
    [
      [61.6, -1.7],
      [64, -1.7],
      [64, 1.7],
      [61.6, 1.7],
    ],
    15.68,
    0.2,
    concrete,
    "concrete",
    "steel",
    steel,
  );
  for (const s of [-1.7, 1.7])
    b.railing(
      [
        [61.6, 15.68, s],
        [64, 15.68, s],
      ],
      { top: red },
    );
  // A small plant room on the corner toward the entrance.
  main.box(-51, 15.6, axis - 37.2, -48, 19.8, axis - 33.9, white, "cladding");
  // Bridges to the indoor courts.
  for (const [u, w, h, far, face] of [
    [-48.1, 3.4, 8.7, -62.2, "#c4c9c8"],
    [23.5, 3.2, 15.72, -62.2, "#8d989c"],
  ] as [number, number, number, number, string][]) {
    main.box(
      u - w / 2,
      h - 0.35,
      far,
      u + w / 2,
      h,
      axis - 48.2,
      concrete,
      "concrete",
    );
    for (const s of [-1, 1]) {
      main.beam(
        [u + (s * w) / 2, h - 0.2, far],
        [u + (s * w) / 2, h - 0.2, axis - 48.2],
        0.2,
        0.7,
        face,
      );
      b.railing(
        [
          [u + (s * w) / 2, h, far],
          [u + (s * w) / 2, h, axis - 48.2],
        ],
        { bars: 3, gap: 1.6, coarse: true },
      );
    }
    for (const v of [-52.6, -57.8]) {
      main.beam(
        [u - w / 2 + 0.2, b.ground(u, v) - 0.4, v],
        [u - w / 2 + 0.2, h - 0.4, v],
        0.3,
        0.3,
        steel,
      );
      main.beam(
        [u + w / 2 - 0.2, b.ground(u, v) - 0.4, v],
        [u + w / 2 - 0.2, h - 0.4, v],
        0.3,
        0.3,
        steel,
      );
    }
  }
}

/** The court surface with the padded wall around it, the net and what the players need. */
function courtside(
  b: Builder,
  o: {
    u: number;
    v: number;
    floor: number;
    box: [number, number, number, number];
    heights: [number, number];
    gaps?: [string, Range][];
  },
) {
  const { main, summer, fine } = b;
  const { u, v, floor } = o;
  const [u0, v0, u1, v1] = o.box;
  main.level(
    [u0, floor, v0],
    [u1, floor, v0],
    [u1, floor, v1],
    [u0, floor, v1],
    "#5f7f55",
    "court",
  );
  const [low, high] = o.heights;
  const wall = (a: Plan, z: Plan, h: number, inner: Plan, name: string) => {
    const gaps = (o.gaps ?? []).filter(([n]) => n === name).map(([, r]) => r);
    const along = Math.abs(z[0] - a[0]) > Math.abs(z[1] - a[1]) ? 0 : 1;
    let spans: Range[] = [
      [Math.min(a[along], z[along]), Math.max(a[along], z[along])],
    ];
    for (const g of gaps) spans = spans.flatMap((s) => cut(s, g));
    for (const [p, q] of spans) {
      const at = (t: number, k: number, y: number): Vec =>
        along ? [a[0] + inner[0] * k, y, t] : [t, y, a[1] + inner[1] * k];
      main.block(
        [
          at(p, 0, floor),
          at(q, 0, floor),
          at(q, -0.22, floor),
          at(p, -0.22, floor),
        ],
        [at(p, 0, h), at(q, 0, h), at(q, -0.22, h), at(p, -0.22, h)],
        navy,
        "printed",
      );
      main.block(
        [at(p, 0.05, h), at(q, 0.05, h), at(q, -0.27, h), at(p, -0.27, h)],
        [
          at(p, 0.05, h + 0.1),
          at(q, 0.05, h + 0.1),
          at(q, -0.27, h + 0.1),
          at(p, -0.27, h + 0.1),
        ],
        coral,
        "printed",
      );
      // Pads change every few metres.
      const n = Math.max(1, Math.round((q - p) / 6.4));
      const names = ["MONTRÉAL", "PARC JARRY", "TENNIS", "VILLERAY"];
      evenly(p, q, n)
        .slice(1)
        .forEach((t, i) => {
          fine.beam(
            at(t, 0.012, floor + 0.05),
            at(t, 0.012, h - 0.02),
            0.02,
            0.02,
            "#33456f",
            "printed",
          );
          const half = 1.35,
            c = t - (q - p) / n / 2,
            tall = 0.62;
          readable(
            b,
            at(c - half, 0.03, floor + (h - floor - tall) / 2),
            at(c + half, 0.03, floor + (h - floor - tall) / 2),
            tall,
            { kind: "band", text: names[(i + Math.round(Math.abs(a[0]))) % 4] },
            [u, v],
          );
        });
    }
  };
  wall([u0, v0], [u1, v0], low, [0, 1], "east");
  wall([u0, v1], [u1, v1], low, [0, -1], "west");
  wall([u0, v0], [u0, v1], high, [1, 0], "north");
  wall([u1, v0], [u1, v1], high, [-1, 0], "south");
  // The city's name is painted behind both baselines.
  for (const s of [-1, 1]) {
    const c = u + s * 15.1,
      h = floor + 0.015;
    const p = (x: number, y: number): Vec => [c + s * y, h, v - s * x];
    b.print(p(-1.9, 0.42), p(1.9, 0.42), p(1.9, -0.42), p(-1.9, -0.42), {
      kind: "paint",
      text: "MONTRÉAL",
    });
  }
  net(b, u, v, floor);
  const chair = v + 7.3;
  umpire(b, u, chair, floor);
  for (const s of [-1, 1]) {
    const x = u + s * 2.6;
    // Each player has a bench, a cooler and a parasol.
    summer.box(
      x - 0.85,
      floor + 0.42,
      chair + 1.6,
      x + 0.85,
      floor + 0.5,
      chair + 2.1,
      "#e7e8e4",
      "printed",
    );
    summer.box(
      x - 0.85,
      floor + 0.5,
      chair + 2.06,
      x + 0.85,
      floor + 0.92,
      chair + 2.12,
      "#e7e8e4",
      "printed",
    );
    for (const e of [-0.7, 0.7])
      summer.box(
        x + e - 0.04,
        floor,
        chair + 1.65,
        x + e + 0.04,
        floor + 0.42,
        chair + 2.08,
        "#767d80",
        "steel",
      );
    summer.box(
      x + s * 1.3 - 0.32,
      floor,
      chair + 1.6,
      x + s * 1.3 + 0.32,
      floor + 0.7,
      chair + 2.1,
      "#294c94",
      "printed",
    );
    summer.post(
      x + s * 0.95,
      chair + 2.2,
      floor,
      floor + 2.45,
      0.025,
      "#d8dad7",
      0.025,
      6,
    );
    const peak: Vec = [x + s * 0.95, floor + 2.6, chair + 2.2];
    for (let i = 0; i < 8; i++) {
      const e = (j: number): Vec => [
        peak[0] + 1.15 * Math.cos((j * Math.PI) / 4),
        floor + 2.25,
        peak[2] + 1.15 * Math.sin((j * Math.PI) / 4),
      ];
      summer.triangle(
        e(i),
        peak,
        e(i + 1),
        i % 2 ? "#e6e7e3" : navy,
        "printed",
      );
    }
    // Line judges sit in the corners behind the baselines.
    for (const e of [-4.1, 0, 4.1]) {
      const q = u + s * 18.6;
      summer.box(
        q - 0.22,
        floor + 0.42,
        v + e - 0.22,
        q + 0.22,
        floor + 0.47,
        v + e + 0.22,
        navy,
        "printed",
      );
      summer.box(
        q + s * 0.2 - 0.02,
        floor,
        v + e - 0.22,
        q + s * 0.2 + 0.02,
        floor + 0.88,
        v + e + 0.22,
        navy,
        "printed",
      );
    }
  }
}

function net(b: Builder, u: number, v: number, floor: number) {
  const { summer } = b;
  for (const s of [-1, 1])
    summer.post(
      u,
      v + s * 6.4,
      floor,
      floor + 1.09,
      0.045,
      "#23282a",
      0.045,
      8,
    );
  // The tape sags to 91 cm, where a strap holds it down.
  const height = (z: number) =>
    floor + 0.914 + 0.156 * Math.min(1, Math.abs(z) / 6.4) ** 1.4;
  const marks = evenly(-6.4, 6.4, 16);
  for (let i = 1; i < marks.length; i++) {
    const [p, q] = [marks[i - 1], marks[i]];
    summer.beam(
      [u, height(p) - 0.03, v + p],
      [u, height(q) - 0.03, v + q],
      0.03,
      0.07,
      "#ecece6",
      "printed",
    );
    b.netting.push([
      [u, floor + 0.02, v + p],
      [u, floor + 0.02, v + q],
      [u, height(q) - 0.05, v + q],
      [u, height(p) - 0.05, v + p],
    ]);
  }
  summer.beam(
    [u, floor, v],
    [u, floor + 0.9, v],
    0.05,
    0.02,
    "#ecece6",
    "printed",
  );
}

function umpire(b: Builder, u: number, v: number, floor: number) {
  const { summer } = b;
  const paint = "#e9ebe8";
  for (const s of [-0.4, 0.4]) {
    summer.beam(
      [u + s, floor, v - 0.5],
      [u + s * 0.75, floor + 1.85, v - 0.12],
      0.06,
      0.06,
      paint,
    );
    summer.beam(
      [u + s, floor, v + 0.75],
      [u + s * 0.75, floor + 1.85, v + 0.4],
      0.06,
      0.06,
      paint,
    );
    summer.beam(
      [u + s * 0.8, floor + 1.85, v - 0.1],
      [u + s * 0.8, floor + 2.2, v - 0.1],
      0.05,
      0.05,
      paint,
    );
    summer.beam(
      [u + s * 0.8, floor + 2.2, v - 0.15],
      [u + s * 0.8, floor + 2.2, v + 0.4],
      0.07,
      0.05,
      paint,
    );
  }
  for (const h of [0.35, 0.7, 1.05, 1.4])
    summer.beam(
      [u - 0.38, floor + h, v - 0.5 + h * 0.2],
      [u + 0.38, floor + h, v - 0.5 + h * 0.2],
      0.09,
      0.04,
      paint,
    );
  summer.box(
    u - 0.32,
    floor + 1.83,
    v - 0.12,
    u + 0.32,
    floor + 1.9,
    v + 0.42,
    "#2a3f74",
    "printed",
  );
  summer.box(
    u - 0.32,
    floor + 1.9,
    v + 0.38,
    u + 0.32,
    floor + 2.55,
    v + 0.44,
    "#2a3f74",
    "printed",
  );
}

/** Screens on the masts at two opposite corners. */
function scoreboards(b: Builder) {
  for (const [u, v, a, m] of [
    [27, axis - 32.3, 0.62, "SIMPLE"],
    [-38.2, axis + 34.6, 0.62 + Math.PI, "DOUBLE"],
  ] as [number, number, number, string][]) {
    // Along the screen, as read from the court.
    const s: Plan = [Math.cos(a), Math.sin(a)];
    const w = 2.75;
    const p: Vec = [u + s[0] * w, 13.1, v + s[1] * w],
      q: Vec = [u - s[0] * w, 13.1, v - s[1] * w];
    const eye: Plan = [0, 0];
    const front = [-u, -v].map((x) => x / Math.hypot(u, v));
    const back = (c: Vec, k: number, h: number): Vec => [
      c[0] - front[0] * k,
      c[1] + h,
      c[2] - front[1] * k,
    ];
    b.main.block(
      [back(p, 0, 0), back(q, 0, 0), back(q, 0.45, 0), back(p, 0.45, 0)],
      [
        back(p, 0, 3.4),
        back(q, 0, 3.4),
        back(q, 0.45, 3.4),
        back(p, 0.45, 3.4),
      ],
      "#24282b",
      "steel",
    );
    readable(
      b,
      back(p, -0.03, 0.12),
      back(q, -0.03, 0.12),
      3.16,
      { kind: "score", text: m },
      eye,
    );
    for (const h of [0.5, 2.8])
      b.main.beam(
        back([u, 13.1, v], 0.3, h),
        back([u, 13.1, v], 2.2, h),
        0.2,
        0.2,
        bronze,
      );
  }
}

/** The second court: a sunken bowl with three steel stands around one end. */
function rogersCourt(b: Builder) {
  const { main } = b;
  const floor = -2.13;
  const at =
    (side: number) =>
    (d: number, t: number): Plan => [ru + t, rv - 0.15 + side * d];
  const low = {
    depth: 0.78,
    rise: 0.387,
    scale: () => 1,
    step: 90,
    aisle: 1.1,
    rails: 1,
  };
  for (const side of [-1, 1]) {
    b.terrace({
      ...low,
      at: at(side),
      turn: () => look(0, -side),
      rows: rows(12, 10.95, 0.78, -1.75, 0.387),
      foot: floor - 0.1,
      // Rows wrap around both ends on diagonals, and a ramp cuts one side.
      spans: (d) => {
        const e = Math.max(20.95, 8.95 + d);
        const whole: Range = [-e, e];
        return side > 0 ? cut(whole, [11.4, 16.2]) : [whole];
      },
      aisles: [-15.4, -5.2, 5.2, 15.4],
      seat: azure,
    });
    // Upper stands rest on open steel frames.
    b.terrace({
      ...low,
      at: at(side),
      turn: () => look(0, -side),
      rows: rows(11, 21.95, 0.78, 5.27, 0.494),
      rise: 0.494,
      foot: 5,
      spans: () => [[-30, -10]],
      aisles: [-25.4, -14.6],
      seat: pearl,
    });
    openStand(b, at(side), [-30, -10], 21.95, 5.27, 0.494, 11, 6.2);
    const v = (d: number) => rv - 0.15 + side * d;
    // Stair down at the inner end.
    main.slab(
      [
        [ru - 10, v(30.4)],
        [ru + 1.5, v(30.4)],
        [ru + 1.5, v(33.6)],
        [ru - 10, v(33.6)],
      ].map(([p, q]) => [p + (p > ru ? 0 : 7), q] as Plan),
      7.05,
      0.16,
      "#8d9293",
      "steel",
    );
    b.flight([ru - 10, 10.72, v(32)], [ru - 3, 7.05, v(32)], 2.4);
    b.flight(
      [ru + 1.5, 7.05, v(32)],
      [ru + 9.4, b.ground(ru + 9.4, v(32)), v(32)],
      2.4,
    );
    for (const u of [-3, 1.5])
      for (const d of [30.6, 33.4])
        main.beam([ru + u, 2.2, v(d)], [ru + u, 7, v(d)], 0.18, 0.18, steel);
    // A catwalk joins the stands across the corner.
    const p0: Plan = [ru - 30, v(34.2)],
      p1: Plan = [ru - 42.4, v(21)];
    const dir = [p1[0] - p0[0], p1[1] - p0[1]],
      l = Math.hypot(...dir),
      w: Plan = [(-dir[1] / l) * 1.25, (dir[0] / l) * 1.25];
    main.slab(
      [
        [p0[0] + w[0], p0[1] + w[1]],
        [p1[0] + w[0], p1[1] + w[1]],
        [p1[0] - w[0], p1[1] - w[1]],
        [p0[0] - w[0], p0[1] - w[1]],
      ],
      10.72,
      0.3,
      concrete,
      "concrete",
      "steel",
      steel,
    );
    for (const k of [-1, 1])
      b.railing(
        [
          [p0[0] + w[0] * k, 10.72, p0[1] + w[1] * k],
          [p1[0] + w[0] * k, 10.72, p1[1] + w[1] * k],
        ],
        { bars: 4, top: steel },
      );
    b.stairs(ru - 43.3, v(25.2), 0, 5.4, 3.6, [6.6, 10.72], 11.9);
  }
  for (const side of [-1, 1])
    b.terrace({
      ...low,
      at: (d, t) => [ru + side * d, rv - 0.15 + t],
      turn: () => look(-side, 0),
      rows: rows(12, 18.0, 0.78, -1.75, 0.387, 4),
      foot: floor - 0.1,
      spans: (d) => [[-(d - 8.95), d - 8.95]],
      aisles: [-10.4, 0, 10.4],
      seat: azure,
    });
  const north = (d: number, t: number): Plan => [ru - d, rv - 0.15 + t];
  b.terrace({
    ...low,
    at: north,
    turn: () => look(1, 0),
    rows: rows(11, 29.5, 0.78, 5.27, 0.49),
    rise: 0.49,
    foot: 5,
    spans: () => [[-20.4, 21]],
    aisles: [-10.3, 0, 10.3],
    seat: pearl,
  });
  openStand(b, north, [-20.4, 21], 29.5, 5.27, 0.49, 11, 6.4);
  // Paths at street level around the sunken rows.
  const v = (d: number) => rv - 0.15 + d;
  main.slab(
    [
      [ru - 29.4, v(-22.4)],
      [ru + 29.4, v(-22.4)],
      [ru + 29.4, v(-20.25)],
      [ru - 29.4, v(-20.25)],
    ],
    2.8,
    0.35,
    concrete,
    "concrete",
  );
  for (const [a, z] of [
    [-29.4, 11.2],
    [16.4, 29.4],
  ])
    main.slab(
      [
        [ru + a, v(20.25)],
        [ru + z, v(20.25)],
        [ru + z, v(22.4)],
        [ru + a, v(22.4)],
      ],
      2.8,
      0.35,
      concrete,
      "concrete",
    );
  for (const e of [-1, 1])
    main.slab(
      [
        [ru + e * 27.3, v(-20.3)],
        [ru + e * 29.6, v(-20.3)],
        [ru + e * 29.6, v(20.3)],
        [ru + e * 27.3, v(20.3)],
      ],
      2.8,
      0.35,
      concrete,
      "concrete",
    );
  b.railing(
    [
      [ru + 29.5, 2.8, v(-22.3)],
      [ru + 29.5, 2.8, v(22.3)],
    ],
    { bars: 4 },
  );
  for (const side of [-1, 1])
    b.railing(
      [
        [ru - 9, 2.8, v(side * 22.3)],
        [ru + (side > 0 ? 11.2 : 29.5), 2.8, v(side * 22.3)],
      ],
      { bars: 4 },
    );
  // The ramp down to the court.
  main.block(
    [
      [ru + 11.4, floor - 0.3, v(10.7)],
      [ru + 16.2, floor - 0.3, v(10.7)],
      [ru + 16.2, floor - 0.3, v(38.6)],
      [ru + 11.4, floor - 0.3, v(38.6)],
    ],
    [
      [ru + 11.4, floor, v(10.7)],
      [ru + 16.2, floor, v(10.7)],
      [ru + 16.2, 2.5, v(38.6)],
      [ru + 11.4, 2.5, v(38.6)],
    ],
    "#b3a88f",
    "concrete",
  );
  for (const u of [11.25, 16.35]) {
    main.box(
      ru + u - 0.15,
      floor,
      v(10.9),
      ru + u + 0.15,
      2.9,
      v(38.6),
      worn,
      "concrete",
    );
    b.railing(
      [
        [ru + u, 2.9, v(20)],
        [ru + u, 2.9, v(38.6)],
      ],
      { bars: 3 },
    );
  }
  courtside(b, {
    u: ru,
    v: rv,
    floor,
    box: [ru - 20.95, rv - 11.05, ru + 20.95, rv + 10.75],
    heights: [-0.85, -0.45],
    gaps: [["west", [ru + 11.4, ru + 16.2]]],
  });
}

/** The frames, the back rail and the deck of a stand without walls. */
function openStand(
  b: Builder,
  at: (d: number, t: number) => Plan,
  [t0, t1]: Range,
  d: number,
  h: number,
  rise: number,
  count: number,
  deck: number,
) {
  const { main } = b;
  const p = (e: number, t: number, y: number): Vec => {
    const [u, v] = at(d + e, t);
    return [u, y, v];
  };
  const run = count * 0.78,
    top = h + rise * count;
  main.slab(
    [
      at(d + run - 0.05, t0),
      at(d + run - 0.05, t1),
      at(d + run + deck, t1),
      at(d + run + deck, t0),
    ],
    10.72,
    0.25,
    concrete,
    "concrete",
    "steel",
    steel,
  );
  main.quad(
    p(0, t0, h - 0.35),
    p(0, t1, h - 0.35),
    p(run, t1, top - 0.35),
    p(run, t0, top - 0.35),
    soffit,
    "deck",
  );
  main.block(
    [
      p(-0.12, t0, h - 0.5),
      p(-0.12, t1, h - 0.5),
      p(0, t1, h - 0.5),
      p(0, t0, h - 0.5),
    ],
    [
      p(-0.12, t0, h + 0.45),
      p(-0.12, t1, h + 0.45),
      p(0, t1, h + 0.45),
      p(0, t0, h + 0.45),
    ],
    "#8d9799",
    "steel",
  );
  b.railing([p(-0.06, t0, h + 0.4), p(-0.06, t1, h + 0.4)], {
    height: 0.6,
    bars: 1,
  });
  b.railing(
    [
      p(0, t0, h),
      p(run, t0, top),
      p(run + deck - 0.1, t0, 10.72),
      p(run + deck - 0.1, t1, 10.72),
      p(run, t1, top),
      p(0, t1, h),
    ],
    { bars: 5, height: 1.1, coarse: true },
  );
  const n = Math.max(2, Math.round((t1 - t0) / 5.2));
  const frames = evenly(t0 + 0.3, t1 - 0.3, n);
  frames.forEach((t, i) => {
    const foot = (e: number) => {
      const [u, v] = at(d + e, t);
      return b.ground(u, v) - 0.3;
    };
    main.beam(p(0, t, h - 0.65), p(run, t, top - 0.65), 0.22, 0.5, steel);
    main.beam(p(run, t, 10.3), p(run + deck, t, 10.3), 0.2, 0.36, steel);
    main.beam(p(0.6, t, foot(0.6)), p(0.6, t, h - 0.4), 0.26, 0.26, steel);
    main.beam(
      p(run - 0.6, t, foot(run)),
      p(run - 0.6, t, 10.2),
      0.26,
      0.26,
      steel,
    );
    main.beam(
      p(run + deck - 1.4, t, foot(run + deck)),
      p(run + deck - 1.4, t, 10.2),
      0.26,
      0.26,
      steel,
    );
    main.beam(
      p(0.6, t, foot(0.6) + 0.4),
      p(run - 0.6, t, 8),
      0.16,
      0.16,
      steel,
    );
    if (i % 2 === 0 && i < n) {
      const q = frames[i + 1];
      for (const e of [run - 0.6, run + deck - 1.4]) {
        main.beam(p(e, t, foot(e) + 0.4), p(e, q, 9.9), 0.13, 0.13, steel);
        main.beam(p(e, t, 9.9), p(e, q, foot(e) + 0.4), 0.13, 0.13, steel);
      }
    }
  });
}

/** The indoor courts: a wide low hall and a taller one with a window band and a deep roof edge. */
function indoorCourts(b: Builder) {
  const { main, fine } = b;
  const [w, z] = [-62.1, -138.3];
  const sides = (u0: number, u1: number, v0: number, v1: number) =>
    [
      [
        [u0, v1],
        [u1, v1],
        [0, 1],
      ],
      [
        [u0, v0],
        [u1, v0],
        [0, -1],
      ],
      [
        [u0, v0],
        [u0, v1],
        [-1, 0],
      ],
      [
        [u1, v0],
        [u1, v1],
        [1, 0],
      ],
    ] as [Plan, Plan, Plan][];
  // Low hall.
  for (const [a, e, out] of sides(-58, 22, z, w)) {
    const length = Math.hypot(e[0] - a[0], e[1] - a[1]);
    if (out[0] > 0) continue;
    const n = Math.round(length / 7.5);
    const p = (t: number, o: number, h: number): Vec => [
      a[0] + (e[0] - a[0]) * t + out[0] * o,
      h,
      a[1] + (e[1] - a[1]) * t + out[1] * o,
    ];
    main.quad(
      p(0, 0, 0.4),
      p(1, 0, 0.4),
      p(1, 0, 4),
      p(0, 0, 4),
      masonry,
      "block",
    );
    main.quad(
      p(0, 0.05, 3.85),
      p(1, 0.05, 3.85),
      p(1, 0.05, 15.35),
      p(0, 0.05, 15.35),
      white,
      "cladding",
    );
    main.beam(p(0, 0.08, 15.5), p(1, 0.08, 15.5), 0.3, 0.34, "#a7aeae");
    for (let i = 0; i <= n; i++)
      main.beam(p(i / n, 0.1, 2), p(i / n, 0.1, 15.4), 0.2, 0.16, "#a3abac");
  }
  // The roof falls to a gutter along its middle.
  const middle = -100;
  main.level(
    [-57.9, 15.55, w],
    [22, 15.55, w],
    [22, 15.05, middle],
    [-57.9, 15.05, middle],
    "#a09a8f",
    "gravel",
  );
  main.level(
    [-57.9, 15.05, middle],
    [22, 15.05, middle],
    [22, 15.55, z],
    [-57.9, 15.55, z],
    "#a09a8f",
    "gravel",
  );
  for (const [u, v] of [
    [-50, -100],
    [-50, -83],
    [-30, -117],
    [2, -117],
    [6, -100],
    [2, -84],
    [-26, -74],
    [-12, -126],
  ]) {
    main.box(u - 1.9, 15, v - 1.1, u + 1.9, 16.9, v + 1.1, "#a9aeae", "steel");
    main.box(
      u - 1.6,
      16.9,
      v - 0.8,
      u + 0.2,
      17.2,
      v + 0.8,
      "#7f8688",
      "steel",
    );
    fine.box(u + 2, 15.1, v - 0.3, u + 5, 15.6, v + 0.3, "#b4b8b7", "steel");
  }
  // Tall hall.
  const [t0, t1] = [22, 63.2];
  for (const [a, e, out] of sides(t0, t1, z, w)) {
    const length = Math.hypot(e[0] - a[0], e[1] - a[1]);
    const n = Math.round(length / 6);
    const p = (t: number, o: number, h: number): Vec => [
      a[0] + (e[0] - a[0]) * t + out[0] * o,
      h,
      a[1] + (e[1] - a[1]) * t + out[1] * o,
    ];
    const f = (t: number, h: number): Plan => {
      const q = p(t, 0.02, h);
      return [q[0], q[2]];
    };
    if (out[0] >= 0) {
      main.quad(
        p(0, 0, 0.4),
        p(1, 0, 0.4),
        p(1, 0, 4),
        p(0, 0, 4),
        masonry,
        "block",
      );
      main.quad(
        p(0, 0.04, 3.85),
        p(1, 0.04, 3.85),
        p(1, 0.04, 16.4),
        p(0, 0.04, 16.4),
        white,
        "cladding",
      );
    } else
      main.quad(
        p(0, 0, 14.5),
        p(1, 0, 14.5),
        p(1, 0, 16.4),
        p(0, 0, 16.4),
        white,
        "cladding",
      );
    main.quad(
      p(0, 0.04, 21.6),
      p(1, 0.04, 21.6),
      p(1, 0.04, 25.3),
      p(0, 0.04, 25.3),
      "#c8cbca",
      "cladding",
    );
    for (let i = 0; i < n; i++) {
      const [c, d] = [(i + 0.12) / n, (i + 0.88) / n];
      b.glazing(f(c, 0), f(d, 0), 16.4, 21.6, out, {
        gap: 1.5,
        bars: [17.3, 18.2, 19.1, 20, 20.8],
        frame: "#cfd3d2",
        room: "#454a48",
      });
      for (const [q, r] of [
        [i / n, c],
        [d, (i + 1) / n],
      ])
        main.quad(
          p(q, 0.04, 16.4),
          p(r, 0.04, 16.4),
          p(r, 0.04, 21.6),
          p(q, 0.04, 21.6),
          "#a4acae",
          "cladding",
        );
      main.beam(p(i / n, 0.1, 4), p(i / n, 0.1, 25.2), 0.18, 0.14, "#a3abac");
    }
  }
  const eave: Plan[] = [
    [t0 - 1.3, z - 0.8],
    [t1 + 1.6, z - 0.8],
    [t1 + 1.6, w + 1.5],
    [t0 - 1.3, w + 1.5],
  ];
  main.slab(eave, 26.05, 0.55, "#cfd1cd", "roof", "steel", "#8f979a");
  main.slab(
    [
      [t0 - 0.3, z],
      [t1 + 0.6, z],
      [t1 + 0.6, w + 0.5],
      [t0 - 0.3, w + 0.5],
    ],
    25.5,
    0.3,
    "#777f82",
    "steel",
  );
  for (const v of [-76, -98, -120])
    main.box(40, 26, v - 1.4, 44, 27.5, v + 1.4, "#a5abab", "steel");
  // Planted roof along the foot of the tall hall, and its two stair blocks.
  main.box(28.5, 2, w, 63.2, 5.7, w + 1.9, "#b7b2a6", "concrete");
  main.box(28.7, 5.7, w, 63, 5.8, w + 1.7, "#6d6354", "plants");
  for (const [a, e] of [
    [-127.5, -119.2],
    [-86.2, -72.9],
  ]) {
    main.box(63.2, 1.4, a, 67.6, 20.9, e, white, "cladding");
    main.box(63.1, 20.9, a - 0.15, 67.75, 21.2, e + 0.15, "#8f979a", "steel");
    b.glazing([67.65, a + 1.2], [67.65, e - 1.2], 6, 19.6, [1, 0], {
      gap: 1.5,
      bars: [8.7, 11.4, 14.1, 16.8],
    });
  }
  // Terrace rail on the low roof.
  b.railing(
    [
      [21.2, 15.5, w - 0.4],
      [21.2, 15.5, z + 0.6],
    ],
    { bars: 1, gap: 1.8, color: "#dfe2e0", top: "#dfe2e0" },
  );
  // Glazed entrance hall toward the park, with a canopy on thin posts.
  const g = b.ground(-61, -80);
  main.box(-62.6, 1.6, -92, -58, g + 5.2, -67, "#c2c7c6", "cladding");
  main.slab(
    [
      [-66.6, -93.2],
      [-58, -93.2],
      [-58, -65.8],
      [-66.6, -65.8],
    ],
    g + 5.6,
    0.36,
    "#d3d6d4",
    "roof",
    "steel",
    "#7f949e",
  );
  b.glazing([-62.66, -91.4], [-62.66, -67.6], g + 0.1, g + 4.9, [-1, 0], {
    gap: 1.7,
    bars: [g + 2.5, g + 3.6],
    room: "#4b4337",
  });
  b.glazing([-62.4, -66.94], [-58.2, -66.94], g + 0.1, g + 4.9, [0, 1], {
    gap: 1.4,
    bars: [g + 2.5, g + 3.6],
    room: "#4b4337",
  });
  for (const v of [-92, -85.4, -79.5, -73.6, -67])
    main.post(-65.9, v, g - 0.3, g + 5.3, 0.11, "#dfe2e0");
  readable(
    b,
    [-66.68, g + 5.75, -83.6],
    [-66.68, g + 5.75, -75.4],
    0.95,
    { kind: "letters", text: "CENTRE DE TENNIS" },
    [-100, -79],
  );
}

/** Paving, leaning lamp posts, planters, benches, ticket gates and small buildings outside. */
function forecourt(b: Builder) {
  const { main, fine } = b;
  for (const v of evenly(-44, 44, 11)) {
    const g = b.ground(-62, v),
      lean = 0.55;
    main.box(
      -62.35,
      g - 0.2,
      v - 0.35,
      -61.65,
      g + 0.14,
      v + 0.35,
      "#b9bbb7",
      "concrete",
    );
    main.post(-62, v, g, g + 7.4, 0.13, "#e4e5e1", 0.1, 10, [lean * 0.6, 0]);
    for (const h of [5.9, 6.7]) {
      const u = -62 + (lean * 0.6 * h) / 7.4;
      fine.beam([u, g + h, v], [u + 0.95, g + h, v], 0.07, 0.07, "#e4e5e1");
      main.box(
        u + 0.6,
        g + h - 0.06,
        v - 0.16,
        u + 1.15,
        g + h + 0.06,
        v + 0.16,
        "#cfd3d1",
        "steel",
      );
    }
  }
  for (const v of [-38, -27, -16, 16, 27, 38]) {
    const g = b.ground(-57.5, v) + 0.05;
    main.box(
      -58.3,
      g - 0.2,
      v - 1.3,
      -57,
      g + 0.72,
      v + 1.3,
      "#3e4243",
      "concrete",
    );
    main.box(
      -58.16,
      g + 0.6,
      v - 1.16,
      -57.14,
      g + 0.73,
      v + 1.16,
      "#4b3b2c",
      "plants",
    );
    for (const k of [-0.8, 0, 0.8])
      b.shrub(
        -57.65,
        g + 0.7,
        v + k,
        0.95,
        0.95,
        0.75,
        k ? "#4f6d37" : "#a8434b",
      );
    const e = v + 3.2;
    for (const k of [-0.17, 0, 0.17])
      main.box(
        -57.7 + k - 0.07,
        g + 0.42,
        e - 0.9,
        -57.7 + k + 0.07,
        g + 0.47,
        e + 0.9,
        "#8d6a4a",
        "printed",
      );
    for (const k of [-0.7, 0.7])
      main.box(
        -57.95,
        g,
        e + k - 0.04,
        -57.45,
        g + 0.42,
        e + k + 0.04,
        "#343a3c",
        "steel",
      );
  }
  // Ticket gates between the stadium and the indoor courts.
  const g = b.ground(-60, -55);
  for (let i = 0; i < 5; i++) {
    const v = -61 + i * 2.5;
    main.box(
      -63.2,
      g - 0.1,
      v - 0.16,
      -61.6,
      g + 1.06,
      v + 0.16,
      "#8f989b",
      "steel",
    );
    if (i < 4)
      for (const h of [0.45, 0.75, 1])
        fine.beam(
          [-62.4, g + h, v + 0.16],
          [-62.4, g + h, v + 1.15],
          0.04,
          0.04,
          "#d5d8d6",
        );
  }
  main.slab(
    [
      [-64.4, -62.2],
      [-60.4, -62.2],
      [-60.4, -49.8],
      [-64.4, -49.8],
    ],
    g + 3.5,
    0.22,
    "#dcdedb",
    "roof",
    "steel",
    red,
  );
  for (const u of [-64.1, -60.7])
    for (const v of [-61.9, -56, -50.1])
      main.post(u, v, g - 0.2, g + 3.3, 0.08, "#dfe2e0");
  readable(
    b,
    [-64.44, g + 3.55, -59.6],
    [-64.44, g + 3.55, -52.4],
    0.8,
    { kind: "letters", text: "STADE · STADIUM" },
    [-90, -56],
  );
  // The stadium's name over the way in.
  main.box(-54.72, 12.9, axis - 5.6, -54.5, 15, axis + 5.6, "#e3e5e2", "steel");
  readable(
    b,
    [-54.76, 12.98, axis - 5.5],
    [-54.76, 12.98, axis + 5.5],
    1.94,
    { kind: "name", text: "STADE" },
    [-90, 0],
  );
  for (const e of [-4.5, 0, 4.5])
    for (const h of [13.4, 14.7])
      main.beam(
        [-51, h + 0.4, axis + e],
        [-54.5, h, axis + e],
        0.1,
        0.1,
        steel,
      );
  // Kiosk and stores between the two courts.
  for (const [u0, u1, a, z, h, color] of [
    [-31, -23, 59.4, 63.3, 3.6, "#d9dbd7"],
    [-24, -18.5, 55.6, 58.6, 3, "#c9ccc9"],
    [5, 7.4, 55.5, 63.5, 2.7, "#4c5254"],
    [14, 16.4, 57, 65, 2.6, "#d9dbd7"],
    [36, 38.4, 58, 64, 2.6, "#a2413a"],
    [40, 42.4, 58.5, 64.5, 2.6, "#d9dbd7"],
  ] as [number, number, number, number, number, string][]) {
    const y = b.ground((u0 + u1) / 2, (a + z) / 2);
    main.box(u0, y - 0.3, a, u1, y + h, z, color, "cladding");
    main.box(
      u0 - 0.12,
      y + h,
      a - 0.12,
      u1 + 0.12,
      y + h + 0.14,
      z + 0.12,
      "#8f979a",
      "steel",
    );
  }
}

/** Practice courts: windscreens, lights, benches and bleachers around the city's fences. */
function practice(b: Builder) {
  const { main, fine } = b;
  // Fenced groups of courts, then the lines that divide them.
  const blocks: [number, number, number, number, number[]][] = [
    [-177.4, 59.7, -140.6, 125.6, [78.7, 87.7, 106.5]],
    [-134.3, 59.5, -97.8, 144.5, [78.4, 87.7, 106.5, 125.6]],
    [-59.9, 138.2, -23.3, 197.8, [156.1, 161.1, 179.5]],
  ];
  const tall = 3.7;
  const fence = (p: Plan, q: Plan, screen: boolean) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]),
      n = Math.max(1, Math.round(l / 3));
    const at = (t: number, h: number): Vec => {
      const u = p[0] + (q[0] - p[0]) * t,
        v = p[1] + (q[1] - p[1]) * t;
      return [u, b.ground(u, v) + h, v];
    };
    for (let i = 0; i <= n; i++)
      fine.beam(at(i / n, -0.1), at(i / n, tall), 0.07, 0.07, "#2f3536");
    for (let i = 0; i < n; i++) {
      const [s, t] = [i / n, (i + 1) / n];
      for (const h of [0.08, tall])
        fine.beam(at(s, h), at(t, h), 0.05, 0.05, "#2f3536");
      b.mesh.push([at(s, 0), at(t, 0), at(t, tall), at(s, tall)]);
      if (screen)
        main.quad(
          at(s, 0.15),
          at(t, 0.15),
          at(t, 2.75),
          at(s, 2.75),
          i % 6 === 2 ? "#1f3560" : "#1d3a2c",
          "printed",
        );
    }
  };
  for (const [u0, v0, u1, v1, splits] of blocks) {
    // Screens stand behind the baselines, where a ball has to be seen.
    fence([u0, v0], [u0, v1], true);
    fence([u1, v0], [u1, v1], true);
    for (const v of [v0, ...splits, v1])
      fence([u0, v], [u1, v], v === v0 || v === v1);
    const edges = [v0, ...splits, v1];
    for (let i = 1; i < edges.length; i++) {
      if (edges[i] - edges[i - 1] < 12) continue;
      const m = (edges[i] + edges[i - 1]) / 2,
        c = (u0 + u1) / 2,
        g = b.ground(c, m) + 0.03;
      umpire(b, c, m + 6.9, g);
      for (const s of [-3.2, 3.2]) {
        main.box(
          c + s - 0.9,
          g + 0.42,
          m + 7.9,
          c + s + 0.9,
          g + 0.48,
          m + 8.25,
          "#c5c8c4",
          "printed",
        );
        for (const e of [-0.7, 0.7])
          main.box(
            c + s + e - 0.03,
            g,
            m + 7.95,
            c + s + e + 0.03,
            g + 0.42,
            m + 8.2,
            "#4a5052",
            "steel",
          );
      }
    }
  }
  for (const [u0, u1, v0, v1, back] of [
    [-176.2, -157.6, 53.6, 57.6, -1],
    [-156, -139.4, 53.6, 57.6, -1],
    [-134.7, -115.5, 53.6, 57.6, -1],
    [-113.8, -96.4, 53.6, 57.6, -1],
    [-174.4, -142.1, 81, 86.2, 1],
    [-126.2, -103.4, 79.6, 83.6, -1],
    [-58, -42, 132.6, 136.8, -1],
    [-38, -22, 132.6, 136.8, -1],
    [-50, -33.5, 157.2, 160.4, 1],
  ])
    bleachers(b, u0, u1, v0, v1, back);
  // Every mast the laser survey found, with the height of its lamps.
  for (const [u, v, h, x, y] of [
    [-177.9, 56, 28.3, -158, 78],
    [-177.9, 81.4, 28.3, -158, 90],
    [-177.9, 126.3, 26.4, -158, 105],
    [-138.6, 55, 27.3, -118, 78],
    [-138.8, 81.6, 27.3, -118, 90],
    [-138.6, 127, 27.2, -158, 105],
    [-136.6, 146, 26.6, -116, 125],
    [-97.2, 56.2, 28.3, -116, 78],
    [-96.6, 81.8, 27.2, -116, 90],
    [-95.2, 126, 33.8, -116, 100],
    [-97, 146, 28.4, -116, 125],
    [-63, 137.4, 26.8, -41, 150],
    [-62, 158.6, 26.4, -41, 172],
    [-61.4, 199.2, 27, -41, 188],
    [-21.6, 158.6, 26.4, -41, 172],
    [-21.4, 199.2, 26.6, -41, 188],
    [-17.4, 137.6, 33.3, -41, 150],
  ])
    b.mast(u, v, b.ground(u, v) - 0.3, h, [x, y], false);
}

function bleachers(
  b: Builder,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  back: number,
) {
  const n = 6,
    deep = (v1 - v0) / n;
  const g = b.ground((u0 + u1) / 2, (v0 + v1) / 2);
  const v = (d: number) => (back < 0 ? v1 - d : v0 + d);
  const bays = Math.round((u1 - u0) / 2.4);
  for (let i = 0; i < n; i++) {
    const h = g + 0.45 + i * 0.36;
    const box = (d: number, w: number, y: number, t: number, color: string) =>
      b.main.box(
        u0,
        y - t,
        Math.min(v(d), v(d + w)),
        u1,
        y,
        Math.max(v(d), v(d + w)),
        color,
        "printed",
      );
    box(i * deep + deep * 0.5, 0.28, h, 0.05, "#c6cbcb");
    box(i * deep + deep * 0.05, 0.28, h - 0.36, 0.04, "#a5abac");
  }
  const top = g + 0.45 + (n - 1) * 0.36;
  for (const u of evenly(u0 + 0.1, u1 - 0.1, bays)) {
    b.fine.beam(
      [u, g, v(0.2)],
      [u, top - 0.05, v(n * deep - 0.2)],
      0.06,
      0.08,
      "#8f979a",
    );
    b.fine.beam(
      [u, g, v(n * deep)],
      [u, top + 1.05, v(n * deep)],
      0.06,
      0.06,
      "#8f979a",
    );
    b.fine.beam(
      [u, g, v(n * deep * 0.55)],
      [u, top * 0.55 + g * 0.45, v(n * deep * 0.55)],
      0.05,
      0.05,
      "#8f979a",
    );
  }
  for (const h of [0.35, 0.7, 1.05])
    b.fine.beam(
      [u0, top + h, v(n * deep)],
      [u1, top + h, v(n * deep)],
      0.05,
      0.05,
      "#8f979a",
    );
}

/** Every solid, pane, print and seat of the place, in its own measurements. */
export function drawStadium(ground: (u: number, v: number) => number) {
  const b = new Builder(ground);
  mainStands(b);
  endStand(b);
  horseshoe(b);
  towers(b);
  courtside(b, {
    u: 0,
    v: 0,
    floor: 0,
    box: [-20.4, axis - 12.95, 20.5, axis + 12.95],
    heights: [1.15, 1.65],
    gaps: [["east", [-20.3, -17.6]]],
  });
  scoreboards(b);
  for (const [u, v] of [
    [-39.2, 35.7],
    [-39.2, -35.7],
    [28, 33],
    [28, -33.2],
  ])
    b.mast(u, v, 3.2, 30.7, [0, 0]);
  rogersCourt(b);
  for (const [u, v] of [
    [-58.4, 62.2],
    [-58.4, 122.9],
    [4.6, 62.2],
    [4.6, 122.4],
  ])
    b.mast(u, v, b.ground(u, v) - 0.4, 34.8, [ru, rv]);
  indoorCourts(b);
  forecourt(b);
  practice(b);
  // Floors under the stands close the hole in the ground.
  b.main.slab(
    [
      [-50.9, axis - 45],
      [35.5, axis - 45],
      [35.5, axis - 27],
      [-50.9, axis - 27],
    ],
    2.9,
    0.2,
    worn,
    "concrete",
  );
  b.main.slab(
    [
      [-50.9, axis + 27],
      [35.5, axis + 27],
      [35.5, axis + 45],
      [-50.9, axis + 45],
    ],
    2.9,
    0.2,
    worn,
    "concrete",
  );
  b.main.slab(
    [
      [-50.9, axis - 27],
      [-32.5, axis - 27],
      [-32.5, axis + 27],
      [-50.9, axis + 27],
    ],
    2.9,
    0.2,
    worn,
    "concrete",
  );
  return b;
}

function sheets(faces: Vec[][], metres: number) {
  const position: number[] = [],
    uv: number[] = [];
  for (const [a, b, c, d] of faces) {
    const w = Math.hypot(b[0] - a[0], b[2] - a[2]) / metres,
      h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / metres;
    for (const [p, x, y] of [
      [a, 0, 0],
      [b, w, 0],
      [c, w, h],
      [a, 0, 0],
      [c, w, h],
      [d, 0, h],
    ] as [Vec, number, number][]) {
      position.push(...p);
      uv.push(x, y);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function weave(color: string, slanted: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const c = canvas.getContext("2d")!;
  c.strokeStyle = color;
  c.lineWidth = 5;
  if (slanted)
    for (let i = -64; i <= 128; i += 32) {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i + 64, 64);
      c.moveTo(i, 0);
      c.lineTo(i - 64, 64);
      c.stroke();
    }
  else c.strokeRect(0, 0, 64, 64);
  const map = new T.CanvasTexture(canvas);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return new T.MeshLambertMaterial({
    map,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  });
}

/** The stadium in the park, its second court, the practice courts and the indoor hall. */
export function stadium(
  heights: number[],
  snow: { value: number },
  grounds: T.Material[],
  phone: boolean,
) {
  const [x, z, angle] = site;
  const group = new T.Group();
  group.position.set(x, plan.level, z);
  group.rotation.y = angle;
  const drawn = drawStadium(
    (u, v) => pavementHeight(heights, ...parkOffset(site, u, v)) - plan.level,
  );
  const building = buildingMaterial(snow, [ru, rv], plan.round);
  const shown = (g: T.BufferGeometry, m: T.Material, shadow = true) => {
    const mesh = new T.Mesh(g, m);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  shown(drawn.main.geometry(), building);
  const fine = shown(drawn.fine.geometry(), building),
    summer = shown(drawn.summer.geometry(), building);
  shown(drawn.glass.geometry(), glassMaterial(snow), false);
  const printed = new T.MeshLambertMaterial({
    map: sheet.texture(),
    transparent: true,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  // Snow covers what is painted on the ground.
  printed.onBeforeCompile = (shader) => {
    shader.uniforms.snow = snow;
    shader.vertexShader =
      "uniform float snow;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nif(abs(normal.y)>.9) transformed.y-=.3*snow;",
      );
  };
  printed.customProgramCacheKey = () => "stadium-prints";
  const prints = shown(drawn.prints.geometry(), printed, false);
  const net = shown(
      sheets(drawn.netting, 0.09),
      weave("#22282a", false),
      false,
    ),
    fences = shown(sheets(drawn.mesh, 0.16), weave("#3a4142", true), false);
  const seating = new Seating(drawn.bays, seatMaterial(snow), phone);
  group.add(seating.group);
  for (const m of grounds)
    sinkGround(m, site, plan.sunk, plan.round as [number, number, number]);
  const eye = new T.Vector3();
  return Object.assign(group, {
    setWinter(on: boolean) {
      summer.visible = net.visible = !on;
    },
    /** Chooses what is worth drawing from where the camera stands. */
    follow(camera: T.Vector3) {
      group.updateMatrixWorld();
      eye.copy(camera);
      group.worldToLocal(eye);
      const far = Math.max(
        0,
        Math.hypot(eye.x + 25, eye.y - 5, eye.z - 20) - 110,
      );
      fine.visible = far < (phone ? 260 : 520);
      fences.visible = far < 600;
      prints.visible = far < 900;
      seating.follow(eye);
    },
    /** Where a walker cannot stand. */
    solid(px: number, pz: number) {
      const c = Math.cos(angle),
        s = Math.sin(angle);
      const p: Point = [
        c * (px - x) - s * (pz - z),
        s * (px - x) + c * (pz - z),
      ];
      return plan.closed.some((ring) => inside(p, [ring as Point[]]));
    },
  });
}

export const stadiumPlan = plan;
