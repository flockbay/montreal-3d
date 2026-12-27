import type { Site } from "../index.ts";
import { arch, around, between, circle, facing, inset, rect, type Finish, type Frame, type Kit, type P2, type P3 } from "../kit.ts";
import { box, buttress, cross, door, figure, foils, handrail, hedge, plot, row, steps } from "../parts.ts";

const rock: Finish = ["rockface", "#756f67"];
const dressed: Finish = ["limestone", "#8f897f"];
const shaft: Finish = ["limestone", "#9d968a"];
// Rain has carried copper down the buttresses.
const washed: Finish = ["ashlar", "#7f7d74"];
const slate: Finish = ["shingle", "#3d4043"];
const roofing: Finish = ["shingle", "#54585b"];
const sheet: Finish = ["copper", "#74a08e"];
const trim: Finish = ["patina", "#659583"];
const deep: Finish = ["patina", "#4d7567"];
const patch: Finish = ["shingle", "#3c3a3a"];
const tracery: Finish = ["paint", "#c3c2ba"];
const rosewood: Finish = ["paint", "#927b6d"];
const pane: Finish = ["leaded", "#47545d"];
const milk: Finish = ["leaded", "#8f8f88"];
const iron: Finish = ["metal", "#1d1e20"];
const lamp: Finish = ["paint", "#c9c7ba"];
const bronze: Finish = ["metal", "#4c4a3a"];
const dark: Finish = ["dark", "#171c1a"];
const statue: Finish = ["limestone", "#787469"];
const felt: Finish = ["gravel", "#8a8b87"];
const leaves: Finish = ["leaves", "#33482a"];

const terrace = 2.65;
const eave = 21.8;
const ridge = 27.6;
const eighth = Math.tan(Math.PI / 8);

const eight = (u: number, v: number, r: number, each: (wall: Frame, half: number, i: number) => void) => {
  for (let i = 0; i < 8; i++) each(facing(u, v, i * 45).move(0, 0, r), r * eighth, i);
};
const octagon = (kit: Kit, u: number, v: number, profile: P2[], f: Finish) =>
  kit.lathe([u, 0, v], profile.map(([r, y]): P2 => [r / Math.cos(Math.PI / 8), y]), 8, f, { flat: true, phase: 22.5, soft: false });

/** Bars of a pointed window that parts in two under a rose, and each half again as often as asked. */
function bars(kit: Kit, wall: Frame, a: number, sill: number, spring: number, w: number, d: number, f: Finish, splits: number, rose?: Finish) {
  if (!splits || kit.far) return;
  const t = Math.max(0.045, w * 0.026);
  kit.block(wall, a, t * 2, sill, spring, d, d + 0.1, f, 0);
  for (const s of [-1, 1]) {
    const c = a + (s * w) / 4;
    kit.band(wall, arch(c, spring - 0.01, w / 2, (w / 2) * 0.866 + 0.01, "pointed", kit.sides(12)), -t * 1.4, 0, d, d + 0.1, f, { bevel: 0.01 });
    bars(kit, wall, c, sill, spring, w / 2, d, f, splits - 1);
  }
  const y = spring + w * 0.559,
    r = w / 4;
  if (rose) kit.panel(wall, circle(a, y, r, kit.sides(24)), rose, d + 0.02);
  if (kit.fine) {
    kit.slab(wall, circle(a, y, r, 24), d, d + 0.09, f, { bevel: 0, holes: [foils(a, y, r * 0.9, 8, 4, Math.PI / 8)] });
    const wheel = wall.move(a, y);
    for (let i = 0; i < 8; i++) {
      const [x, z] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)],
        e = t * 0.4;
      kit.panel(wheel, [[-z * e, x * e], [z * e, -x * e], [x * r * 0.86 + z * e, z * r * 0.86 - x * e], [x * r * 0.86 - z * e, z * r * 0.86 + x * e]], f, d + 0.06);
    }
    kit.panel(wheel, circle(0, 0, r * 0.14, 10), f, d + 0.07);
  } else kit.band(wall, circle(a, y, r, 10), -t * 1.5, 0, d, d + 0.09, f, { closed: true, bevel: 0 });
}
/** A pointed window with its glass, its frame and its tracery at depth d. */
function gothic(
  kit: Kit,
  wall: Frame,
  a: number,
  sill: number,
  w: number,
  h: number,
  d: number,
  { splits = 1, f = tracery, glass = pane, across = [] as number[], rose = undefined as Finish | undefined } = {},
) {
  const loop = arch(a, sill, w, h, "pointed", kit.sides(20));
  kit.panel(wall, loop, glass, d);
  if (kit.far) return;
  kit.band(wall, loop, -0.09, 0, d, d + 0.12, f, { bevel: 0.01 });
  bars(kit, wall, a, sill, sill + h - w * 0.866, w, d, f, splits, rose);
  for (const y of across) kit.slab(wall, rect(a - w / 2, y - 0.07, a + w / 2, y + 0.07), d, d + 0.13, f, { bevel: 0 });
}

type Hood = {
  a: number;
  sill: number;
  w: number;
  /** Top of the opening. */
  apex: number;
  /** Mouldings one in front of the other, each so many metres wide. */
  orders: number;
  step: number;
  /** How far the opening lies back, and how far the gable stands out. */
  back: number;
  out: number;
  /** The gable: half its width, where it begins and its peak. */
  half: number;
  foot: number;
  peak: number;
  fill: (d: number) => void;
};
const splayed = (kit: Kit, { a, sill, w, apex, orders, step }: Hood) => {
  const loop = arch(a, sill, w, apex - sill, "pointed", kit.sides(20));
  return { loop, outer: inset(loop, orders * step, false) };
};
/** The mouldings and the steep gable about a portal or a window. */
function hood(kit: Kit, wall: Frame, h: Hood) {
  const { a, sill, orders, step, back, out, half, foot, peak } = h;
  const { loop, outer } = splayed(kit, h);
  const legs: P2[] = [[a - half, sill], [a - half, foot], [a, peak], [a + half, foot], [a + half, sill]];
  if (kit.far) {
    kit.panel(wall, legs, dressed, 0.12);
    kit.panel(wall, loop, pane, 0.17);
    return;
  }
  h.fill(-back);
  const rise = (back + out) / (orders + 1);
  for (let k = 0; k < orders; k++) {
    kit.band(wall, loop, k * step, (k + 1) * step, -back + rise * Math.max(0, k - 1), -back + rise * (k + 1), k % 2 ? dressed : shaft, { bevel: 0.05 });
  }
  kit.slab(wall, [...legs, ...[...outer].reverse()], -back, out, dressed, { bevel: 0 });
  kit.band(wall, [[a - half - 0.12, foot - 0.2], [a, peak], [a + half + 0.12, foot - 0.2]], -0.02, 0.2, 0, out + 0.12, shaft, { bevel: 0.04 });
  finial(kit, wall.at(a, peak + 0.15, out * 0.5), 0.75);
  if (sill > terrace + 1) kit.slab(wall, rect(a - half - 0.1, sill - 0.3, a + half + 0.1, sill), -back, out + 0.12, shaft, { bevel: 0.04 });
}
/** A carved leaf cross on a stem. */
function finial(kit: Kit, [u, y, v]: P3, h: number, f = shaft) {
  if (kit.far) return;
  const r = h * 0.12;
  kit.lathe([u, y, v], [[r * 1.4, 0], [r * 0.8, h * 0.2], [r * 0.8, h * 0.45], [r * 2, h * 0.52], [r, h * 0.6], [r, h * 0.85], [0, h]], 4, f, { flat: true, phase: 45, soft: false });
  for (const [w, d] of [[h * 0.62, r * 2], [r * 2, h * 0.62]]) box(kit, [u, y + h * 0.6, v], [w, h * 0.2, d], f, { bevel: h * 0.04, under: true });
}
/** A steep square stone point. */
function pinnacle(kit: Kit, [u, y, v]: P3, r: number, h: number, f = washed, turn = 0) {
  const k = Math.SQRT2;
  kit.lathe([u, y, v], [[r * k, 0], [r * k * 0.28, h * 0.72], [0, h * 0.76]], 4, f, { flat: true, phase: 45 + turn, soft: false });
  if (!kit.far) finial(kit, [u, y + h * 0.7, v], h * 0.3, f);
}

type Pier = { w: number; stages: P2[]; gablets?: P2[]; point?: number; head?: number };
/** A buttress with set-offs that ends in a gabled shaft and a pinnacle. Gablets are given as [peak, how far out]. */
function pier(kit: Kit, wall: Frame, a: number, { w, stages, gablets = [], point = 0, head = 0 }: Pier) {
  buttress(kit, wall, a, w, -1.5, stages, washed, dressed, 0.12);
  if (!kit.far)
    for (const [peak, out] of gablets) {
      const g: P2[] = [[a - w / 2, peak - w * 1.15], [a, peak], [a + w / 2, peak - w * 1.15]];
      kit.slab(wall, [[a + w / 2, peak - w * 1.6], ...[...g].reverse(), [a - w / 2, peak - w * 1.6]], 0, out, washed, { bevel: 0 });
      kit.band(wall, g, 0, 0.13, 0, out + 0.08, shaft, { bevel: 0.02 });
    }
  if (!point) return;
  const r = Math.min(0.46, w * 0.34),
    d = 0.42,
    from = stages[stages.length - 1][0] - 0.8;
  const [u, , v] = wall.at(a, 0, d - r * 0.6);
  const turn = (Math.atan2(wall.n[0], wall.n[2]) * 180) / Math.PI;
  box(kit, [u, from, v], [r * 2, head - from, r * 2], washed, { turn, bevel: 0 });
  if (!kit.far)
    for (let k = 0; k < 4; k++) {
      const side = facing(u, v, turn + k * 90, head).move(0, 0, r);
      kit.slab(side, [[-r, -0.3], [r, -0.3], [r, 0], [0, r * 1.9], [-r, 0]], -r * 0.6, 0.07, dressed, { bevel: 0 });
    }
  pinnacle(kit, [u, head, v], r * 0.92, point - head, dressed, turn);
}
/** A row of small pointed niches between two strings. */
function arcade(kit: Kit, wall: Frame, a0: number, a1: number, y0: number, y1: number, d = 0.12) {
  if (kit.far) return kit.panel(wall, rect(a0, y0, a1, y1), dressed, 0.06);
  for (const y of [y0, y1]) kit.slab(wall, rect(a0, y - 0.1, a1, y + 0.1), 0, d + 0.1, shaft, { bevel: 0.04 });
  if (!kit.fine) return kit.panel(wall, rect(a0, y0, a1, y1), dressed, 0.05);
  const holes: P2[][] = [];
  row(a0 + 0.1, a1 - 0.1, 0.55, (a) => holes.push(arch(a, y0 + 0.2, 0.32, y1 - y0 - 0.38, "pointed", 6)));
  kit.panel(wall, rect(a0, y0, a1, y1), rock, 0.02);
  kit.slab(wall, rect(a0, y0 + 0.1, a1, y1 - 0.1), 0.02, d, dressed, { bevel: 0, holes });
}
const string = (kit: Kit, wall: Frame, a0: number, a1: number, y: number, d = 0.14) => {
  if (kit.far) return;
  kit.slab(wall, rect(a0, y - 0.13, a1, y + 0.13), 0, d, dressed, { bevel: 0.05 });
};
/** The copper gutter under a roof, h metres tall. */
const gutter = (kit: Kit, plan: P2[], y: number, h = 0.8, closed = false) =>
  kit.course(plan, y, [[0, 0], [0.18, 0.02], [0.22, h * 0.32], [0.45, h * 0.42], [0.5, h * 0.9], [0.42, h], [-0.1, h]], trim, { closed });

const tympanum = (kit: Kit, wall: Frame, a: number, w: number, spring: number, splits: number, d: number) =>
  gothic(kit, wall, a, spring, w, w * 0.866 + 0.01, d, { splits, f: rosewood, rose: milk, glass: ["leaded", "#39434a"] });

/** Double doors in the painted wood of the church under a pointed light. */
function portal(kit: Kit, wall: Frame, a: number, w: number, head: number, splits: number): Omit<Hood, "half" | "foot" | "peak" | "out" | "orders" | "step" | "back"> {
  return {
    a,
    sill: terrace,
    w,
    apex: head + w * 0.866,
    fill: (d) => {
      const pairs = splits > 1 ? [-w / 4, w / 4] : [0];
      for (const c of pairs) door(kit, wall, a + c, terrace, w / pairs.length - 0.06, head - terrace - 0.2, d, { leaves: 2, wood: rosewood, lights: 0, panels: 4 });
      kit.slab(wall, rect(a - w / 2, head - 0.2, a + w / 2, head), d, d + 0.16, rosewood, { bevel: 0.03 });
      if (splits > 1) kit.block(wall, a, 0.24, terrace, head, d, d + 0.2, rosewood, 0.04);
      tympanum(kit, wall, a, w, head, splits, d);
    },
  };
}

function tower(kit: Kit, side: number) {
  const [u, v] = [side * 9.75, -3.5];
  const half = 3.25,
    top = 24.1;
  for (const { wall, turn } of around(u, v, half * 2, 7)) {
    const outward = turn === (side > 0 ? 90 : 270),
      h = turn % 180 ? 3.5 : half;
    if (turn && !outward) {
      kit.panel(wall, rect(-h, turn === 180 ? 13 : 20, h, top), rock);
      string(kit, wall, -h, h, 22.2);
      continue;
    }
    const a = turn ? 0 : side * -0.35;
    const upper: Hood = {
      a, sill: 12.5, w: 2, apex: 18.2, orders: 2, step: 0.2, back: 0.5, out: 0.22, half: 1.7, foot: 17.4, peak: 21.3,
      fill: (d) => gothic(kit, wall, a, 12.5, 2, 5.7, d, { across: [14.1] }),
    };
    const lower: Hood = turn
      ? { ...upper, sill: 3.6, w: 2.5, apex: 8.6, half: 1.95, foot: 7.4, peak: 11.2, fill: (d) => gothic(kit, wall, a, 3.6, 2.5, 5, d, { splits: 2, across: [4.8] }) }
      : { ...portal(kit, wall, a, 2.15, 6.05, 1), orders: 2, step: 0.22, back: 0.6, out: 0.35, half: 1.8, foot: 7.3, peak: 10.7 };
    const hoods = [upper, lower];
    kit.panel(wall, rect(-h, -1.5, h, top), rock, 0, kit.far ? [] : hoods.map((o) => splayed(kit, o).outer));
    for (const o of hoods) hood(kit, wall, o);
    string(kit, wall, -h, h, turn ? 2.4 : 3.3, 0.2);
    arcade(kit, wall, -h, a - 0.05 - 0.4, 10.75, 11.7);
    arcade(kit, wall, a + 0.45, h, 10.75, 11.7);
    arcade(kit, wall, -h, h, 21.8, 22.7);
    // The inner buttress of the front stands between the tower and the nave.
    for (const s of turn ? [-1, 1] : [side])
      pier(kit, wall, s * (h - 0.62), {
        w: 1.45,
        stages: [[3.4, 1.55], [10.9, 1.35], [17.8, 1.1], [22.9, 0.8]],
        gablets: [[22.8, 0.72]],
        head: 24.6,
        point: 27.9,
      });
  }
  const square = plot(u - half, v - 3.5, u + half, v + 3.5);
  kit.course(square, top - 0.35, [[0, 0], [0.3, 0.1], [0.42, 0.25], [0.42, 0.45], [-0.5, 0.75]], deep, { closed: true });
  kit.face(plot(u - 2.75, v - 3, u + 2.75, v + 3).map(([a, b]): P3 => [a, top + 0.4, b]), deep);
  belfry(kit, u, v - 0.3, side);
}

/** Two open storeys of copper with a pair of lancets in each of eight sides, and the spire on their gablets. */
function belfry(kit: Kit, u: number, v: number, side: number) {
  const foot = 24.4,
    band = 33.2,
    floor = 35.5,
    springs = 40.4,
    peak = 44.1;
  const storey = (r: number, y0: number, y1: number, w: number, sill: number, head: number, gablet: boolean) =>
    eight(u, v, r, (wall, half) => {
      const holes = [-1, 1].map((s) => arch(s * (w / 2 + 0.08), sill, w, head - sill, "pointed", kit.sides(10)));
      const loop: P2[] = gablet ? [[-half, y0], [half, y0], [half, y1], [0, peak], [-half, y1]] : rect(-half, y0, half, y1);
      if (kit.far) {
        kit.panel(wall, loop, sheet);
        for (const h of holes) kit.panel(wall, h, dark, 0.05);
        return;
      }
      kit.panel(wall, loop, sheet, 0, holes);
      const inside = wall.move(0, 0, -0.28).turn(180);
      kit.panel(inside, rect(-half + 0.1, y0, half - 0.1, y1), deep, 0, holes);
      for (const h of holes) {
        kit.rim(wall, h, -0.28, 0, trim, { inward: true });
        kit.band(wall, h, 0, 0.09, 0, 0.07, trim, { bevel: 0.02 });
      }
      if (kit.fine) kit.tube([wall.at(0, sill, 0.05), wall.at(0, head - w * 0.8, 0.05)], 0.07, trim, 8);
    });
  storey(2.75, foot, band, 0.78, foot + 0.35, 32.9, false);
  storey(2.55, floor, springs, 0.72, floor + 0.1, 39.3, true);
  // The gallery between both storeys.
  octagon(kit, u, v, [[2.75, band], [2.95, band + 0.05], [2.95, band + 0.3], [2.78, band + 0.36], [2.78, floor - 0.35], [3, floor - 0.28], [3, floor - 0.02], [2.5, floor + 0.05]], trim);
  if (kit.fine)
    eight(u, v, 2.78, (wall, half) => {
      const holes = [-0.6, 0, 0.6].map((a) => foils(a, (band + floor) / 2, 0.27, 4, 4, Math.PI / 4));
      kit.panel(wall, rect(-half + 0.1, band + 0.4, half - 0.1, floor - 0.4), dark, 0.01);
      kit.slab(wall, rect(-half + 0.05, band + 0.36, half - 0.05, floor - 0.35), 0.01, 0.12, sheet, { bevel: 0, holes });
    });
  if (!kit.far) {
    const lid = (r: number, y: number, up: boolean) => {
      const ring = Array.from({ length: 8 }, (_, i): P3 => {
        const t = ((22.5 + i * 45) * Math.PI) / 180;
        return [u + r * Math.sin(t), y, v + r * Math.cos(t)];
      });
      kit.face(up ? ring : ring.reverse(), deep);
    };
    lid(2.7, floor + 0.02, true);
    lid(2.7, band + 0.1, false);
    lid(2.6, springs - 0.6, false);
    // The bells hang from beams.
    for (const [y, r] of [[27.4, 0.85], [36.4, 0.6]]) {
      kit.lathe([u, y, v], [[r, 0], [r * 0.96, r * 0.15], [r * 0.72, r * 0.6], [r * 0.6, r * 1.25], [r * 0.4, r * 1.55], [0, r * 1.62]], kit.sides(16), bronze);
      for (const t of [0, 90]) box(kit, [u, y + r * 1.62, v], [4.7, 0.22, 0.22], dark, { turn: t + 45, bevel: 0, under: true });
    }
  }
  for (let i = 0; i < 8; i++) {
    const corner = facing(u, v, 22.5 + i * 45);
    const [low, high] = [corner.move(0, 0, 2.75 / Math.cos(Math.PI / 8)), corner.move(0, 0, 2.55 / Math.cos(Math.PI / 8))];
    kit.block(low, 0, 0.42, foot - 0.3, 34.6, -0.2, 0.5, sheet, 0.03);
    kit.face([low.at(-0.21, 34.6, 0.5), low.at(0.21, 34.6, 0.5), high.at(0.21, 35.3, 0.1), high.at(-0.21, 35.3, 0.1)], trim);
    kit.block(high, 0, 0.32, 34.6, 41.6, -0.2, 0.26, sheet, 0.03);
    const [pu, , pv] = high.at(0, 0, 0.03);
    kit.lathe([pu, 41.6, pv], [[0.36, 0], [0.36, 0.1], [0.1, 1.9], [0.2, 2], [0.2, 2.15], [0, 2.4]], 4, trim, { flat: true, phase: 67.5 + i * 45, soft: false });
  }
  const [r0, r1, y1] = [2.5, 0.62, 52.2];
  const radius = (y: number) => r0 - ((r0 - r1) * (y - springs)) / (y1 - springs);
  octagon(kit, u, v, [[r0, springs], [r1, y1]], sheet);
  eight(u, v, 2.55, (wall, half) => {
    // The gablet runs back into the spire.
    const back = radius(peak) - 2.55 - 0.05;
    kit.face([wall.at(half, springs, 0), wall.at(0, peak, back), wall.at(0, peak, 0)], sheet);
    kit.face([wall.at(-half, springs, 0), wall.at(0, peak, 0), wall.at(0, peak, back)], sheet);
    if (kit.far) return;
    kit.band(wall, [[-half, springs], [0, peak], [half, springs]], -0.02, 0.16, -0.1, 0.14, trim, { bevel: 0.03 });
    const c = 40.55;
    if (kit.fine) {
      kit.slab(wall, circle(0, c, 0.74, 24), 0, 0.09, sheet, { bevel: 0, holes: [foils(0, c, 0.56, 4, 5, Math.PI / 4)] });
      kit.band(wall, circle(0, c, 0.74, 24), -0.02, 0.09, 0, 0.13, trim, { closed: true, bevel: 0.02 });
    } else kit.band(wall, circle(0, c, 0.74, 10), -0.05, 0.09, 0, 0.1, trim, { closed: true, bevel: 0 });
    finial(kit, wall.at(0, peak + 0.05, 0), 0.95, trim);
  });
  if (kit.fine)
    for (let i = 0; i < 8; i++) {
      const edge = (y: number): P3 => {
        const t = ((22.5 + i * 45) * Math.PI) / 180,
          r = radius(y) / Math.cos(Math.PI / 8);
        return [u + r * Math.sin(t), y, v + r * Math.cos(t)];
      };
      kit.tube([edge(springs + 1), edge(y1)], 0.06, trim, 6);
    }
  // Slates close a hole in the copper of one spire.
  if (side > 0) {
    const wall = facing(u, v, 45),
      at = (s: number, y: number): P3 => wall.at(s * radius(y) * eighth * 0.94, y, radius(y) + 0.03);
    kit.face([at(-1, 43.7), at(1, 43.7), at(1, 46.7), at(-1, 46.7)], patch);
  }
  octagon(kit, u, v, [[r1, y1 - 0.1], [0.95, y1 + 0.2], [0.95, y1 + 0.55], [0.6, y1 + 0.8], [0.36, 54.3], [0.62, 54.7], [0.5, 55.2], [0.22, 55.5], [0, 55.7]], trim);
  if (kit.fine) for (const t of [0, 90, 180, 270]) box(kit, [...facing(u, v, t).at(0, 54.35, 0.5)] as P3, [0.4, 0.55, 0.4], trim, { turn: t, bevel: 0.1, under: true });
  const at = facing(u, v, 0, 55.5);
  if (kit.far) cross(kit, at, 2.5, iron, { t: 0.07 });
  else {
    kit.tube([at.at(0, 0), at.at(0, 2.55)], 0.05, iron, 6);
    kit.tube([at.at(-0.72, 1.55), at.at(0.72, 1.55)], 0.05, iron, 6);
    kit.tube([at.at(0, 1.1), at.at(0.45, 1.55), at.at(0, 2), at.at(-0.45, 1.55), at.at(0, 1.1)], 0.035, iron, 5);
    for (const [a, b] of [[-0.72, 1.55], [0.72, 1.55], [0, 2.5]]) kit.tube([at.at(a - 0.16, b - 0.16), at.at(a, b), at.at(a + 0.16, b + 0.16)], 0.03, iron, 4);
  }
}

/** The gable of the front or of a transept with its copper coping, the pierced copper parapet beside it and its cross. */
function gable(kit: Kit, wall: Frame, half: number, holes: P2[][], { apex = 28.5, foot = 20.6, reach = 4.75 } = {}) {
  const slope = (apex - foot) / reach,
    shoulder = 22.8,
    at = (apex - shoulder) / slope;
  const top: P2[] = [[at, shoulder], [0, apex], [-at, shoulder]];
  kit.panel(wall, [[-half, -1.5], [half, -1.5], [half, shoulder], ...top, [-half, shoulder]], rock, 0, holes);
  const rear = wall.move(0, 0, -0.6).turn(180);
  kit.panel(rear, [[-half, eave - 1], [half, eave - 1], [half, shoulder], ...top, [-half, shoulder]], rock);
  kit.band(wall, [[-reach - 0.25, foot - 0.4], [0, apex], [reach + 0.25, foot - 0.4]], -0.3, 0.12, -0.62, 0.32, trim, { bevel: 0.05 });
  for (const s of [-1, 1]) {
    const [l, r] = s < 0 ? [-half, -at + 0.6] : [at - 0.6, half];
    const over = (a: number) => Math.min(25, apex - Math.abs(a) * slope);
    const strip: P2[] = s < 0 ? [[l, shoulder], [-at, shoulder], [-(apex - 25) / slope, 25], [l, 25]] : [[at, shoulder], [r, shoulder], [r, 25], [(apex - 25) / slope, over((apex - 25) / slope)]];
    kit.slab(wall, strip, -0.55, -0.12, sheet, { bevel: 0, back: true });
    kit.slab(wall, rect(Math.min(...strip.map((p) => p[0])), 24.85, Math.max(...strip.map((p) => p[0])), 25.05), -0.65, 0, trim, { bevel: 0.03, back: true });
    if (kit.fine)
      row(s < 0 ? l : at, s < 0 ? -at : r, 0.55, (a) => {
        if (over(a) > 24.6) return;
        kit.panel(wall, arch(a, 23.3, 0.3, 1.3, "pointed", 6), deep, -0.1);
      });
  }
  const [u, , v] = wall.at(0, 0, -0.1);
  kit.lathe([u, apex - 0.1, v], [[0.5, 0], [0.3, 0.35], [0.26, 0.6], [0.34, 0.7], [0.12, 0.8]], 8, trim, { flat: true });
  cross(kit, wall.move(0, apex + 0.6, -0.1), 1.95, trim, { t: 0.09, span: 1.75, at: 0.62, flare: 0.6 });
}

function front(kit: Kit) {
  const wall = facing(0, 0);
  const half = 6.5;
  const main: Hood = { ...portal(kit, wall, 0, 4.2, 6.1, 2), orders: kit.fine ? 4 : 2, step: kit.fine ? 0.21 : 0.42, back: 0.85, out: 0.75, half: 3.4, foot: 8.2, peak: 14.2 };
  const window = arch(0, 13.2, 5.1, 8, "pointed", kit.sides(24));
  gable(kit, wall, half, kit.far ? [] : [splayed(kit, main).outer, window]);
  hood(kit, wall, main);
  if (kit.far) kit.panel(wall, window, pane, 0.05);
  else {
    kit.rim(wall, window, -0.65, 0, dressed, { inward: true });
    gothic(kit, wall, 0, 13.2, 5.1, 8, -0.6, { splits: 2, across: [14.9] });
    kit.band(wall, window, 0, 0.42, 0, 0.16, shaft, { bevel: 0.06 });
    const outer = arch(0, 13.2, 9, 10.3, "pointed", kit.sides(24));
    kit.band(wall, outer, -0.28, 0, 0, 0.2, shaft, { bevel: 0.06 });
    kit.slab(wall, circle(0, 25.3, 0.72, kit.sides(24)), 0, 0.14, dressed, { holes: [foils(0, 25.3, 0.52, 4, kit.fine ? 5 : 2)], bevel: 0 });
    // Shafts with carved capitals on both sides of the portal.
    for (const s of [-1, 1])
      for (let k = 0; k < (kit.fine ? 4 : 2); k++) {
        const [u, , v] = wall.at(s * (2.24 + k * 0.23), 0, -0.45 + k * 0.33);
        kit.lathe([u, 3.45, v], [[0.17, 0], [0.17, 0.14], [0.1, 0.24], [0.1, 2.95], [0.13, 3], [0.19, 3.3], [0.19, 3.42]], kit.sides(10), shaft);
      }
    kit.slab(wall, rect(-half, 12.75, half, 13.15), 0, 0.42, shaft, { bevel: 0.1 });
  }
  arcade(kit, wall, -5.4, -1.35, 11.5, 12.8);
  arcade(kit, wall, 1.35, 5.4, 11.5, 12.8);
  for (const s of [-1, 1])
    pier(kit, wall, s * 6.35, {
      w: 2.05,
      stages: [[3.5, 2], [9.6, 1.85], [14.6, 1.6], [22, 1.05], [25.4, 0.85]],
      gablets: [[16.4, 1.35]],
      head: 26.2,
      point: 29.1,
    });
}

/** Three straight flights lead up to the terrace before the doors. */
function approach(kit: Kit) {
  const wall = facing(0, 4);
  const [l, r] = [-13.9, 13.6];
  kit.wall(wall, rect(l, -1.5, r, terrace), rock);
  kit.wall(between([r, 4], [r, 0]), rect(0, -1.5, 4, terrace), rock);
  kit.wall(between([l, 0], [l, 4]), rect(0, -1.5, 4, terrace), rock);
  kit.face([[l, terrace, 4], [r, terrace, 4], [r, terrace, -0.9], [l, terrace, -0.9]], dressed);
  const flights: P2[] = [[-9.8, 2.1], [0, 2.55], [9.8, 2.1]];
  const count = 16,
    tread = 0.3,
    foot = Math.min(...flights.map(([a]) => kit.ground(a, 8.8))),
    rise = (terrace - foot) / count,
    run = count * tread;
  for (const [a, w] of flights) {
    steps(kit, wall, a - w, a + w, terrace, count, rise, tread, dressed);
    for (const s of [-1, 1]) {
      // A sloping wall with a coping, and a post at its foot.
      const c = a + s * (w + 0.24);
      const side = between([c - 0.24, 4], [c - 0.24, 4 + run]),
        slope: P2[] = [[0, -1.5], [run, -1.5], [run, foot + 0.75], [0.35, terrace + 0.75], [0, terrace + 0.75]];
      for (const [d, back] of [[0, 180], [0.48, 0]]) {
        const face = back ? new (side.constructor as typeof Frame)(side.at(0, 0, 0), [0, 0, 1], [-1, 0, 0]) : new (side.constructor as typeof Frame)(side.at(0, 0, -d), [0, 0, 1], [1, 0, 0]);
        kit.panel(face, slope, rock);
      }
      const top = [[c - 0.32, 0], [c + 0.32, 0]].map(([x]) => x);
      const lid = (z: number, y: number): [P3, P3] => [[top[0], y, z], [top[1], y, z]];
      const [p, q] = lid(4 + run, foot + 0.82),
        [m, n] = lid(4.35, terrace + 0.82),
        [e, g] = lid(3.7, terrace + 0.82);
      kit.face([p, q, n, m], shaft);
      kit.face([m, n, g, e], shaft);
      for (const [x, y] of [[p, m], [m, e]] as const) kit.face([[x[0], x[1] - 0.18, x[2]], x, y, [y[0], y[1] - 0.18, y[2]]], shaft);
      for (const [x, y] of [[q, n], [n, g]] as const) kit.face([[y[0], y[1] - 0.18, y[2]], y, x, [x[0], x[1] - 0.18, x[2]]], shaft);
      box(kit, [c, -1.2, 4 + run + 0.25], [0.74, foot + 2.35, 0.74], dressed, { bevel: 0 });
      kit.lathe([c, foot + 1.15, 4 + run + 0.25], [[0.62, 0], [0.62, 0.12], [0, 0.42]], 4, shaft, { flat: true, phase: 45, soft: false });
      lantern(kit, c, terrace + 0.82, 3.95);
    }
  }
  const gaps: P2[] = [[-7.2, -3.05], [3.05, 7.2]];
  for (const [a, b] of [[l, -12.4], ...gaps, [12.4, r]]) {
    kit.slab(wall, rect(a, terrace, b, terrace + 0.75), -0.35, 0, rock, { bevel: 0, back: true });
    kit.slab(wall, rect(a, terrace + 0.68, b, terrace + 0.84), -0.42, 0.08, shaft, { bevel: 0, back: true });
    kit.face([[a, terrace + 0.84, 4.08], [b, terrace + 0.84, 4.08], [b, terrace + 0.84, 3.58], [a, terrace + 0.84, 3.58]], shaft);
  }
  // The way into the basement, under a small roof of boards.
  if (kit.far) return;
  door(kit, wall, 4.6, kit.ground(4.6, 4.5), 1, 2.05, 0.03, { leaves: 1, wood: ["paint", "#5d5a50"], lights: 0.3, panels: 1 });
  box(kit, [5, 2.05, 4.6], [2.9, 0.1, 1.2], ["boards", "#7d6646"], { under: true });
  for (const s of [-1, 1]) if (kit.fine) handrail(kit, [[s * 0.35, terrace, 4.3], [s * 0.35, foot, 4 + run]], 0.9, iron, { every: 1.7 });
}
/** Five lanterns on an iron stand. */
function lantern(kit: Kit, u: number, y: number, v: number) {
  if (kit.far) return;
  kit.lathe([u, y, v], [[0.2, 0], [0.12, 0.2], [0.07, 0.6], [0.1, 1.1], [0.06, 1.5], [0.06, 1.85]], kit.sides(8), iron);
  const heads: P3[] = [[0, 2.05, 0], ...[45, 135, 225, 315].map((t): P3 => [0.36 * Math.sin((t * Math.PI) / 180), 1.72, 0.36 * Math.cos((t * Math.PI) / 180)])];
  for (const [a, b, c] of kit.fine ? heads : heads.slice(0, 1)) {
    kit.lathe([u + a, y + b, v + c], [[0.05, 0], [0.1, 0.05], [0.11, 0.36]], 6, lamp, { flat: true, soft: false });
    kit.lathe([u + a, y + b + 0.36, v + c], [[0.14, 0], [0.05, 0.12], [0, 0.22]], 6, iron, { flat: true, soft: false });
    if (a && kit.fine) kit.tube([[u, y + 1.4, v], [u + a * 0.9, y + 1.45, v + c * 0.9], [u + a, y + 1.72, v + c]], 0.02, iron, 5);
  }
}

/** The roof over the nave, the transepts and the round end, with its square vents. */
function roof(kit: Kit) {
  const over = 0.35,
    k = (ridge - eave) / 7.45,
    low = eave - k * over + 0.75,
    top = ridge + 0.55;
  const w = 7.45 + over;
  const m = -26.5;
  const [R, L, F, B] = [16.6, -20.6, -0.6, -44.6];
  const c: P3 = [0, top, m];
  for (const s of [-1, 1]) {
    const face = (...p: P3[]) => kit.face(s > 0 ? p : p.reverse(), roofing);
    const end = s > 0 ? R : L;
    // The slopes of the nave, then of the choir, meet those of the transept in four valleys.
    face([s * w, low, F], [s * w, low, m + w], c, [0, top, F]);
    face([s * w, low, m - w], [s * w, low, -47], [0, top, B], c);
    face([end, low, m + w], [end, top, m], c, [s * w, low, m + w]);
    face([end, top, m], [end, low, m - w], [s * w, low, m - w], c);
    face([s * w, low, -47], [s * 3.25, low, -51.8], [0, top, B]);
    for (const [plan, flip] of [[[[7.45, -7.2], [7.45, m + 7.45], [Math.abs(end), m + 7.45]], false], [[[Math.abs(end), m - 7.45], [7.45, m - 7.45], [7.45, -46.9], [3.1, -51.4], [0, -51.4]], false]] as [P2[], boolean][]) {
      const line = plan.map(([a, b]): P2 => [s * a, b]);
      gutter(kit, s > 0 && !flip ? [...line] : line.reverse(), eave - 0.35, 0.9);
    }
  }
  kit.face([[3.25, low, -51.8], [-3.25, low, -51.8], [0, top, B]], roofing);
  if (kit.far) return;
  kit.tube([[0, top + 0.02, F], [0, top + 0.02, B]], 0.09, trim, 6);
  kit.tube([[L, top + 0.02, m], [R, top + 0.02, m]], 0.09, trim, 6);
  for (const [u, v] of [[1.6, -8], [1.6, -18.5], [8.5, m + 1.6], [-8.5, m + 1.6], [1.6, -36]]) {
    const y = top - 1.6 * k - 0.4;
    box(kit, [u, y, v], [0.75, 1.75, 0.75], trim, { bevel: 0 });
    box(kit, [u, y + 1.75, v], [1, 0.18, 1], sheet, { under: true, bevel: 0.05 });
    if (kit.fine) for (const t of [0, 90, 180, 270]) row(0.75, 1.65, 0.2, (b) => kit.panel(facing(u, v, t, y).move(0, 0, 0.375), rect(-0.28, b - 0.05, 0.28, b + 0.05), dark, 0.01));
  }
}

/** Two-light windows in a wall, given by their middles, with a moulding over each. */
function windowed(kit: Kit, wall: Frame, loop: P2[], f: Finish, middles: number[], sill: number, w: number, h: number, across: number[] = []) {
  const cuts = middles.map((a) => arch(a, sill, w, h, "pointed", kit.sides(14)));
  kit.panel(wall, loop, f, 0, kit.far ? [] : cuts);
  middles.forEach((a, i) => {
    if (kit.far) return kit.panel(wall, cuts[i], pane, 0.04);
    kit.rim(wall, cuts[i], -0.4, 0, dressed, { inward: true });
    gothic(kit, wall, a, sill, w, h, -0.36, { across });
    kit.band(wall, cuts[i], 0, 0.25, 0, 0.07, dressed, { bevel: 0.02 });
    kit.slab(wall, rect(a - w / 2 - 0.3, sill - 0.22, a + w / 2 + 0.3, sill), -0.3, 0.14, dressed, { bevel: 0.03 });
  });
}

function sides(kit: Kit) {
  const m = -26.5;
  for (const s of [-1, 1]) {
    const run = (a: P2, b: P2) => (s > 0 ? between(a, b) : between([-b[0], b[1]], [-a[0], a[1]]));
    // The aisle, and above its lead roof the slate wall of the nave.
    const aisle = run([12, -7], [12, m + 7.5]);
    windowed(kit, aisle, rect(0, -1.5, 12, 13.9), rock, [2, 6, 10], 4.3, 1.5, 6.2, [6]);
    for (const a of [0.35, 4, 8]) buttress(kit, aisle, a, 0.8, -1.5, [[2.2, 1.1], [7.5, 0.9], [11.5, 0.6]], washed, dressed);
    string(kit, aisle, 0, 12, 4);
    gutter(kit, s > 0 ? [[12, -7], [12, m + 7.5]] : [[-12, m + 7.5], [-12, -7]], 13.4, 0.9);
    const lead: P3[] = [[s * 12.1, 14.25, -6.5], [s * 12.1, 14.25, m + 7.6], [s * 7.4, 15, m + 7.6], [s * 7.4, 15, -6.5]];
    kit.face(s > 0 ? lead : lead.reverse(), felt);
    windowed(kit, run([7.45, -6.8], [7.45, m + 7.45]), rect(0, 13, -m - 14.25, eave), slate, [2.2, 6.2, 10.2], 16.2, 1.3, 3.9);

    // The transept: a gable between two piers over a wide window.
    const end = s > 0 ? 17 : 21,
      wall = facing(s * end, m, s * 90);
    const window = arch(0, 8.7, 6.2, 12.4, "pointed", kit.sides(24));
    gable(kit, wall, 7.5, kit.far ? [] : [window], { apex: 28.8, foot: 21.4, reach: 5.6 });
    if (kit.far) kit.panel(wall, window, pane, 0.04);
    else {
      kit.rim(wall, window, -0.6, 0, dressed, { inward: true });
      gothic(kit, wall, 0, 8.7, 6.2, 12.4, -0.55, { splits: 2, across: [11.4, 14.2] });
      kit.band(wall, window, 0, 0.5, 0, 0.14, dressed, { bevel: 0.05 });
      kit.slab(wall, rect(-3.7, 8.35, 3.7, 8.7), -0.4, 0.2, dressed, { bevel: 0.05 });
      kit.slab(wall, rect(-0.9, 2.55, 0.9, 3.5), 0, 0.06, shaft);
    }
    string(kit, wall, -7.5, 7.5, 4.1);
    string(kit, wall, -7.5, 7.5, 1.7, 0.22);
    if (s > 0 && !kit.far) {
      for (const [a, w] of [[-1.3, 0.95], [0, 1.15], [1.3, 0.95]]) {
        kit.panel(wall, rect(a - w / 2, -0.3, a + w / 2, 1.2), pane, 0.03);
        kit.slab(wall, rect(a - w / 2 - 0.08, -0.8, a + w / 2 + 0.08, 1.35), 0, 0.12, dressed, { bevel: 0.02, holes: [rect(a - w / 2, -0.3, a + w / 2, 0.55), rect(a - w / 2, 0.68, a + w / 2, 1.2)] });
      }
    }
    for (const t of [-1, 1]) {
      pier(kit, wall, t * 6.85, { w: 1.3, stages: [[1.9, 1.25], [11, 1.05], [18.8, 0.8], [23.6, 0.6]], gablets: [[20.6, 0.72]], head: 25, point: 28.9 });
      const flank = facing(s * (end - 0.65), m + t * 7.5, t > 0 ? 0 : 180);
      buttress(kit, flank, 0, 1.3, -1.5, [[1.9, 0.9], [11, 0.75], [19.5, 0.5]], washed, dressed, 0.1);
      // The long walls of the transept, slate above the lower roofs.
      const long = facing(s * (7.45 + (end - 7.45) / 2), m + t * 7.45, t > 0 ? 0 : 180),
        h = (end - 7.45) / 2;
      windowed(kit, long, rect(-h, 13, h, eave), slate, end > 20 ? [-2, 2] : [0], 16.4, 1.2, 3.6);
      kit.panel(long, rect(-h, -1.5, h, 13), rock);
    }
  }

  // Beside the choir on the right: a chapel with a small gabled door.
  const chapel = facing(15.2, -37.7, 90);
  windowed(kit, chapel, rect(-3.7, -1.5, 3.7, 13.9), rock, [-1.9, 1.7], 4.3, 1.75, 6.7, [6.3]);
  string(kit, chapel, -3.7, 3.7, 4);
  string(kit, chapel, -3.7, 3.7, 1.7, 0.2);
  const back = between([15.2, -41.4], [7.6, -41.4]);
  kit.wall(back, rect(0, -1.5, 7.6, 13.9), rock);
  gutter(kit, [[15.2, -34], [15.2, -41.4], [7.6, -41.4]], 13.4, 1);
  kit.face([[15.3, 14.35, -33.9], [15.3, 14.35, -41.5], [7.4, 14.9, -41.5], [7.4, 14.9, -33.9]], felt);
  const porch = chapel.move(-0.1, 0, 0);
  const ground = kit.ground(16, -37.7);
  const gate = arch(0, ground, 1.9, 2.9, "pointed", kit.sides(12));
  const shape: P2[] = [[-1.65, -1.5], [1.65, -1.5], [1.65, 2.5], [0, 3.9], [-1.65, 2.5]];
  kit.slab(porch, shape, 0, 0.9, dressed, { bevel: 0, holes: kit.far ? [] : [gate] });
  kit.band(porch, [[-1.9, 2.25], [0, 3.88], [1.9, 2.25]], 0, 0.16, -0.05, 1.05, trim, { bevel: 0.02 });
  if (kit.far) kit.panel(porch, gate, ["boards", "#80613c"], 0.93);
  else door(kit, porch, 0, ground, 1.9, 2.9, 0.1, { leaves: 2, wood: ["boards", "#80613c"], lights: 0.35, panels: 1 });

  // On the left the choir leans on lower rooms that join the house next door.
  const rooms = (u0: number, v0: number, u1: number, v1: number, y: number, skip: number[]) => {
    const plan = plot(u0, v0, u1, v1);
    plan.forEach((p, i) => {
      const q = plan[(i + 1) % 4];
      if (!skip.includes(i)) windowed(kit, between(p, q), rect(0, -1.5, Math.hypot(q[0] - p[0], q[1] - p[1]), y), rock, i === 2 && !kit.far ? [2.2, 5.4] : [], 1.6, 1.1, 2.6);
    });
    kit.course(plan, y - 0.5, [[0, 0], [0.2, 0.1], [0.25, 0.5], [-0.3, 0.55]], trim, { closed: true });
    kit.face(plan.map(([u, v]): P3 => [u, y - 0.02, v]), felt);
  };
  rooms(-21.4, -42.4, -7.5, -34, 13.7, [0, 1]);
  rooms(-15.4, -54.2, -4, -42.4, 10.6, [0]);
}

/** The round end of the choir. */
function choir(kit: Kit) {
  const plan: P2[] = [[7.6, -34], [7.6, -46.9], [3.1, -51.4], [-3.1, -51.4], [-7.6, -46.9], [-7.6, -34]];
  plan.slice(1).forEach((q, i) => {
    const p = plan[i],
      wall = between(p, q),
      l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const long = i === 0 || i === 4;
    windowed(kit, wall, rect(0, -1.5, l, eave), rock, long ? [i ? 2.6 : l - 2.6] : [], 7.2, 1.7, 9.8, [9.8, 12.8]);
    string(kit, wall, 0, l, 4.3);
    string(kit, wall, 0, l, 1.7, 0.2);
    if (i < 4) {
      const next = between(q, plan[i + 2] ?? q);
      const corner = facing(q[0], q[1], (Math.atan2(wall.n[0] + next.n[0], wall.n[2] + next.n[2]) * 180) / Math.PI);
      buttress(kit, corner, 0, 1.15, -1.5, [[1.9, 1.1], [9.6, 0.85], [18, 0.55]], washed, dressed, 0.05);
    }
  });
  // A side stair under a sloping copper roof.
  const wall = facing(7.6, -43.2, 90);
  kit.slab(wall, rect(-1.5, -1.5, 1.5, 4.2), 0, 2.2, dressed, { bevel: 0 });
  kit.face([wall.at(-1.6, 4.1, 2.35), wall.at(1.6, 4.1, 2.35), wall.at(1.6, 6, 0), wall.at(-1.6, 6, 0)], sheet);
  for (const s of [-1, 1]) {
    const cheek: P3[] = [wall.at(s * 1.5, 4.1, 0), wall.at(s * 1.5, 4.1, 2.2), wall.at(s * 1.5, 6, 0)];
    kit.face(s > 0 ? cheek.reverse() : cheek, dressed);
  }
  if (kit.far) return;
  const out = wall.move(0, 0, 2.2),
    ground = kit.ground(12, -43.2),
    count = Math.round((1.6 - ground) / 0.17);
  door(kit, out, 0, 1.6, 1.2, 2.2, 0.03, { leaves: 1, wood: iron, lights: 0.4 });
  kit.slab(out, rect(-1.4, -1.5, 1.4, 1.6), 0, 1.3, dressed, { bevel: 0 });
  kit.face([out.at(-1.4, 1.6, 1.3), out.at(1.4, 1.6, 1.3), out.at(1.4, 1.6, 0), out.at(-1.4, 1.6, 0)], dressed);
  steps(kit, out.move(0, 0, 1.3), -1.4, 1.4, 1.6, count, (1.6 - ground) / count, 0.29, dressed);
  for (const s of [-1, 1]) handrail(kit, [out.at(s * 1.35, 1.6, 0.05), out.at(s * 1.35, 1.6, 1.3), out.at(s * 1.35, ground, 1.3 + count * 0.29)], 0.95, iron, { bars: 0.16 });
}

/** The Sacred Heart on its gothic pedestal, on the lawn at the corner. */
function heart(kit: Kit) {
  const [u, v] = [16.6, -2.4],
    y = kit.ground(u, v);
  const turn = 25;
  box(kit, [u, y - 0.4, v], [2.1, 0.75, 2.1], dressed, { turn });
  box(kit, [u, y + 0.35, v], [1.55, 0.35, 1.55], shaft, { turn, bevel: 0.08 });
  box(kit, [u, y + 0.7, v], [1.15, 1.75, 1.15], shaft, { turn });
  for (const t of [0, 90, 180, 270]) {
    const wall = facing(u, v, turn + t, y).move(0, 0, 0.575);
    if (!kit.far) {
      kit.slab(wall, [[-0.62, 2], [0.62, 2], [0, 2.85]], -0.3, 0.1, dressed, { bevel: 0.02 });
      kit.panel(wall, arch(0, 0.85, 0.62, 1.15, "pointed", 8), dressed, 0.015);
    }
  }
  kit.lathe([u, y + 2.45, v], [[0.78, 0], [0.6, 0.3], [0.52, 0.7], [0.6, 0.75], [0.6, 0.9], [0, 0.95]], 8, shaft, { flat: true, phase: 22.5, soft: false });
  figure(kit, facing(u, v, turn, y + 3.38), 2.25, statue, { arms: "open" });
  hedge(kit, [[14.3, 7.4], [19.9, 7.4], [19.5, -5]], 0.9, 1.15, leaves);
}

/** Église Saint-Édouard, by Joseph-Ovide Turgeon, built from 1901 to 1909: two copper spires over a gothic front. */
export const edouard: Site = {
  name: "Église Saint-Édouard",
  roofs: [165],
  origin: [-572.28, 515.1],
  degrees: 32.47,
  radius: 57,
  party: [{ side: "left", at: -21.5 }, { side: "rear", at: -54.3 }],
  build(kit) {
    front(kit);
    for (const s of [-1, 1]) tower(kit, s);
    sides(kit);
    choir(kit);
    roof(kit);
    approach(kit);
    heart(kit);
  },
};
