import type { Site } from "./index.ts";
import {
  Frame,
  arch,
  around,
  between,
  circle,
  facing,
  rect,
  type Finish,
  type Kit,
  type Opening,
  type P2,
  type P3,
} from "./kit.ts";
import {
  chamfered,
  column,
  corbels,
  cross,
  door,
  figure,
  flatRoof,
  handrail,
  laps,
  letters,
  mouldings,
  pave,
  plot,
  quoins,
  row,
  shell,
  splay,
  steps,
  tiers,
  windows,
} from "./parts.ts";

const stone: Finish = ["ashlar", "#a7a3a0"];
const dressed: Finish = ["limestone", "#b0aca5"];
const rock: Finish = ["rockface", "#928b80"];
const footing: Finish = ["rockface", "#837e77"];
const patina: Finish = ["limestone", "#82b0a0"];
const shade: Finish = ["limestone", "#6a9284"];
const sheet: Finish = ["copper", "#83ad9f"];
const iron: Finish = ["metal", "#1b1d1d"];
const rust: Finish = ["metal", "#49291c"];
const oak: Finish = ["boards", "#50301f"];
const pane: Finish = ["leaded", "#27374a"];
const clear: Finish = ["glass", "#20282d"];
const sash: Finish = ["paint", "#45433f"];
const felt: Finish = ["gravel", "#6a6660"];
const brick: Finish = ["brick", "#6a5444"];
const trim: Finish = ["limestone", "#a69c8a"];
const white: Finish = ["paint", "#cfccc2"];

const wing = 7.2;
const face = 15.2;
const deep = 14.05;
const front = 14.2;
const floor = 2.55;

/** Copper stage, belfry and dome on an oblong plan. */
function crown(kit: Kit, u: number) {
  const v = 11.7;
  const plan = (w: number, d = w - 1.18) => plot(u - w, v - d, u + w, v + d);
  kit.course(plan(3.62), 21.95, mouldings.cornice(0.42, 0.42), shade, { closed: true });
  laps(kit, plan(3.6), 22.4, 25, 0.37, patina);
  for (const { wall, half, turn } of around(u, v, 7.2, 4.84)) {
    if (kit.far || turn === 180) continue;
    const eye = circle(0, 23.75, 0.5, kit.sides(24));
    kit.slab(wall, circle(0, 23.75, 0.72, kit.sides(28)), 0, 0.12, patina, { bevel: 0.05 });
    kit.glazing(wall, eye, 0.125, { glass: clear, frame: sash, columns: 4, rows: 4, bar: 0.035, frameWidth: 0.05 });
    kit.slab(wall, rect(-half, 22.4, half, 22.85), 0, 0.05, patina);
  }
  kit.course(plan(3.6), 24.95, mouldings.cornice(0.34, 0.36), shade, { closed: true });
  tiers(kit, [{ y: 25.3, plan: plan(3.62) }, { y: 25.85, plan: plan(3.5) }], patina);
  belfry(kit, u, v);
  // The attic with its small blind arches.
  kit.course(plan(3.5), 30.2, [[0.05, 0], [0.12, 0.05], [0.12, 0.5], [0.18, 0.56], [0.18, 0.95]], patina, { closed: true });
  kit.course(plan(3.6), 31.05, mouldings.cornice(0.42, 0.5), patina, { closed: true });
  shell(kit, plan(3.55), 31.5, 32.95, patina);
  for (const { wall, half } of around(u, v, 7.1, 4.74)) {
    kit.slab(wall, rect(-half, 31.5, half, 31.85), 0, 0.12, patina);
    if (!kit.far) {
      const middle = half > 3 ? 1.05 : 0.62;
      kit.slab(wall, rect(-middle, 32, middle, 32.72), 0, 0.09, patina, { bevel: 0.04 });
      for (const s of [-1, 1])
        for (const a of half > 3 ? [1.48, 2.06, 2.95] : [1.05, 2]) {
          const niche = arch(s * a, 32.02, 0.36, 0.68, "round", kit.sides(12));
          kit.panel(wall, niche, shade, 0.012);
          kit.band(wall, niche.slice(1, -1), 0, 0.09, 0, 0.07, patina, { bevel: 0.02 });
        }
    }
  }
  kit.course(plan(3.55), 32.82, mouldings.string(0.16, 0.24), patina, { closed: true });
  kit.face(plan(3.5).map(([a, b]): P3 => [a, 33.02, b]), sheet);
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      const [x, z] = [u + s * 3.15, v + t * 1.97];
      const base = (h: number, y: number) => ({ y, plan: plot(x - h, z - h, x + h, z + h) });
      tiers(kit, [base(0.38, 33), base(0.34, 33.55), base(0.42, 33.6), base(0.22, 33.8)], patina);
      cross(kit, facing(x, z, 0, 33.75), 0.92, patina, { t: 0.13, span: 0.86, at: 0.54, flare: 0.35 });
      if (kit.fine) cross(kit, facing(x, z, 90, 33.75), 0.92, patina, { t: 0.13, span: 0.86, at: 0.54, flare: 0.35 });
    }
  dome(kit, u, v);
}

function belfry(kit: Kit, u: number, v: number) {
  const y = 25.85,
    top = 30.35,
    spring = 28.75;
  for (const { wall, half } of around(u, v, 7, 4.64)) {
    const wide = half > 3;
    const count = wide ? 3 : 2,
      field = wide ? 4.86 : 3.04,
      each = field / count,
      w = each - 0.3;
    const at = Array.from({ length: count }, (_, i) => -field / 2 + each * (i + 0.5));
    const holes = at.map((a): Opening => ({
      loop: arch(a, y, w, spring - y + w / 2, "round", kit.sides(18)),
      depth: 0.4,
      open: true,
      reveal: patina,
    }));
    kit.wall(wall, rect(-half, y, half, top), patina, holes);
    kit.panel(
      new Frame(wall.at(0, 0, -0.4), wall.dir(-1, 0, 0), wall.dir(0, 0, -1)),
      rect(-half, y, half, top),
      shade,
      0,
      holes.map(({ loop }) => loop.map(([a, b]): P2 => [-a, b]).reverse()),
    );
    for (const { loop } of holes) kit.band(wall, loop.slice(1, -1), 0.02, 0.2, 0, 0.1, patina);
    for (const s of [-1, 1]) {
      // Panelled piers at the corners.
      const a = s * (half - 0.42);
      kit.slab(wall, rect(a - 0.42, y, a + 0.42, top - 0.1), 0, 0.13, patina, {
        holes: kit.fine ? [rect(a - 0.24, y + 0.55, a + 0.24, top - 0.62)] : [],
      });
      if (!kit.far) {
        kit.slab(wall, rect(a - 0.5, top - 0.4, a + 0.5, top - 0.1), 0, 0.22, patina);
        kit.slab(wall, rect(a - 0.48, y, a + 0.48, y + 0.32), 0, 0.2, patina);
      }
    }
    for (let i = 0; i <= count; i++) {
      const a = -field / 2 + each * i;
      column(kit, wall.at(a, y, i % count ? -0.12 : 0.02), spring - y + 0.05, 0.165, patina, { plain: true });
    }
    if (kit.fine)
      for (const a of at) handrail(kit, [wall.at(a - w / 2, y, -0.2), wall.at(a + w / 2, y, -0.2)], 0.85, iron, { every: 3, r: 0.02, bars: 0.13 });
  }
  const plan = plot(u - 3.4, v - 2.25, u + 3.4, v + 2.25);
  kit.face(plan.map(([a, b]): P3 => [a, y + 0.02, b]), shade);
  kit.face(plan.map(([a, b]): P3 => [a, top - 0.1, b]).reverse(), ["paint", "#6c6b5a"]);
  if (!kit.far)
    for (const [a, r] of u < 0 ? [[-1.1, 0.5], [1.1, 0.62]] : [[-1.4, 0.55], [0.1, 0.7], [1.6, 0.45]])
      kit.lathe([u + a, y + 0.6, v], [[r, 0], [r * 0.94, 0.12 * r], [r * 0.73, 0.55 * r], [r * 0.58, 1.1 * r], [r * 0.44, 1.35 * r], [0, 1.45 * r]], kit.sides(20), ["metal", "#3b3426"]);
}

/** An oblong ribbed dome under an open lantern and an iron cross. */
function dome(kit: Kit, u: number, v: number) {
  const profile: [y: number, w: number, d: number][] = [
    [33, 3.02, 1.95], [33.6, 3.04, 1.97], [34.3, 3.02, 1.96], [35, 2.92, 1.9], [35.7, 2.72, 1.78], [36.3, 2.46, 1.62],
    [36.9, 2.14, 1.43], [37.5, 1.76, 1.22], [38, 1.4, 1.03], [38.5, 1.0, 0.8], [38.85, 0.68, 0.64],
  ];
  const at = (y: number): P2 => {
    const i = Math.max(1, profile.findIndex((p) => p[0] >= y - 1e-6));
    const [a, b] = [profile[i - 1], profile[i]],
      t = (y - a[0]) / (b[0] - a[0]);
    return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };
  const ring = (y: number, lip = 0) => {
    const [w, d] = at(y);
    return { y, plan: chamfered(u, v, 2 * (w + lip), 2 * (d + lip), (w + d) * 0.2) };
  };
  const heights = kit.far
    ? profile.filter((_, i) => i % 2 === 0).map((p) => p[0])
    : Array.from({ length: 17 }, (_, i) => 33 + (5.85 * i) / 16);
  for (let i = 0; i + 1 < heights.length; i++)
    tiers(kit, [...(kit.far ? [] : [ring(heights[i])]), ring(heights[i], kit.far ? 0 : 0.035), ring(heights[i + 1])], sheet, { lid: false });
  if (!kit.far)
    for (let k = 0; k < 8; k++)
      kit.tube(heights.map((y): P3 => {
        const [a, b] = ring(y, 0.02).plan[k];
        return [a, y, b];
      }), 0.085, patina, 6);
  // A louvred light on each side of the dome.
  for (const { wall, turn } of around(u, v, 5.9, 3.76)) {
    const f = wall.move(0, 33.05, 0.2);
    if (kit.far) continue;
    kit.slab(f, rect(-0.62, 0, 0.62, 0.35), -0.5, 0.12, patina);
    kit.slab(f, [[-0.42, 0.3], [0.42, 0.3], [0.42, 1.85], [0.3, 2.12], [0, 2.26], [-0.3, 2.12], [-0.42, 1.85]], -0.9, 0.04, patina);
    const slot = arch(0, 0.5, 0.4, 1.42, "round", kit.sides(12));
    kit.panel(f, slot, ["dark", "#2c4c42"], 0.05);
    if (kit.fine) row(0.55, 1.75, 0.13, (b) => kit.block(f, 0, 0.4, b, b + 0.05, 0.05, 0.1, patina, 0));
    kit.band(f, slot.slice(1, -1), 0.02, 0.16, 0.03, 0.16, patina);
    for (const s of [-1, 1]) {
      kit.slab(f, rect(s * 0.33 - 0.11, 0.35, s * 0.33 + 0.11, 1.62), 0, 0.14, patina);
      if (kit.fine && turn % 180 === 0) {
        // Scrolls run along the foot of the dome.
        const curl: P3[] = Array.from({ length: 13 }, (_, i) => {
          const t = i / 12;
          return f.at(s * (0.75 + 1.7 * t), 0.12 + 0.16 * Math.abs(Math.sin(t * Math.PI * 3)), 0.18);
        });
        kit.tube(curl, 0.05, patina, 5);
      }
    }
    kit.lathe(f.at(0, 2.2, 0), [[0.05, 0], [0.12, 0.1], [0.05, 0.22], [0, 0.42]], 8, patina);
  }
  const k = 1 / Math.cos(Math.PI / 8);
  const lantern = (list: P2[], f = patina) =>
    kit.lathe([u, 0, v], list.map(([r, y]) => [r * k, y] as P2), 8, f, { flat: true, phase: 22.5, soft: false });
  lantern([[0.85, 38.6], [0.7, 39.1], [0.62, 39.35], [0.85, 39.62], [0.95, 39.72], [0.95, 39.85], [0.66, 40]]);
  if (kit.far) lantern([[0.5, 40], [0.5, 41.2]], shade);
  else {
    lantern([[0.3, 40], [0.3, 41.2]], ["dark", "#1d332c"]);
    for (let i = 0; i < 8; i++) {
      const wall = facing(u, v, i * 45).move(0, 0, 0.6),
        half = 0.6 * Math.tan(Math.PI / 8);
      kit.wall(wall, rect(-half, 40, half, 41.25), patina, [{ loop: arch(0, 40.12, 0.27, 0.95, "round", kit.sides(10)), depth: 0.09, open: true }]);
    }
  }
  lantern([[0.62, 41.2], [0.72, 41.3], [0.98, 41.5], [0.98, 41.62], [0.75, 41.78], [0.62, 42.05], [0.3, 42.3], [0.16, 42.75], [0.13, 43.05]]);
  kit.lathe([u, 43, v], [[0.1, 0], [0.24, 0.1], [0.3, 0.26], [0.2, 0.44], [0.08, 0.55]], kit.sides(14), rust);
  cross(kit, facing(u, v, 0, 43.5), 2.65, rust, { t: 0.075, span: 1.35, at: 0.72, flare: 0.5 });
  if (kit.fine)
    for (const s of [-1, 1])
      kit.tube([[u, 43.6, v], [u + s * 0.26, 43.75, v], [u + s * 0.3, 43.95, v], [u + s * 0.16, 44, v]], 0.025, rust, 5);
}

function tower(kit: Kit, s: number) {
  const inside = s * 6.3,
    outside = s * 13.72,
    back = 9.2;
  const [u0, u1] = [Math.min(inside, outside), Math.max(inside, outside)];
  const F = facing(0, front);
  const strips = [8.72, 10.13, 11.63];
  const lights = [
    [[17.3, 1.25], [9.85, 1.6], [3.75, 1.35]],
    [[17.3, 1.25], [10.85, 1.65], [4.7, 1.3]],
    [[17.3, 1.25], [11.8, 1.6]],
  ];
  const recess = (wall: Frame, at: number[], w: number, sizes: number[][][]) => {
    const holes = at.map((a): Opening => ({ loop: rect(a - w / 2, 4.1, a + w / 2, 20.3), depth: 0.24, open: true, reveal: stone }));
    const behind = wall.move(0, 0, -0.24);
    at.forEach((a, i) => {
      kit.wall(behind, rect(a - w / 2, 3, a + w / 2, 20.3), rock, sizes[i].map(([y, h]) => ({
        loop: rect(a - 0.31, Math.max(3.05, y), a + 0.31, y + h),
        depth: 0.22,
        reveal: dressed,
        glass: clear,
        frame: sash,
        columns: 2,
        rows: 3,
        frameWidth: 0.05,
        bar: 0.03,
        sill: { finish: dressed, out: 0.06, wide: 0.15, h: 0.12 },
      })));
      if (!kit.far) row(a - w / 2, a + w / 2, w / 3, (b) => kit.block(behind, b, 0.17, 20.02, 20.3, 0, 0.23, dressed));
    });
    return holes;
  };
  kit.wall(F, rect(u0, 3.2, u1, 22), stone, recess(F, strips.map((a) => a * s), 1.04, lights));
  const side = facing(outside, (front + back) / 2, s * 90),
    half = (front - back) / 2;
  kit.wall(side, rect(-half, 3.2, half, 22), stone, recess(side, [-0.98, 0.98], 1.04, [[[17.3, 1.25], [11.2, 1.6], [4.6, 1.4]], [[17.3, 1.25], [10.2, 1.6], [4.6, 1.4]]]));
  kit.wall(facing((u0 + u1) / 2, back, 180), rect(-(u1 - u0) / 2, -1.5, (u1 - u0) / 2, 22), stone);
  kit.wall(facing(inside, (front + back) / 2, -s * 90), rect(-half, 20, half, 22), stone);
  // The rough base below the string course.
  const base = plot(u0, back, u1, front);
  shell(kit, base.map(([a, b], i): P2 => [a + (Math.sign(a) === s && Math.abs(a) > 10 ? s * 0.14 : 0), b + (i < 2 ? 0.14 : 0)]), -1.5, 3.2, footing, undefined, [2]);
  kit.course(s > 0 ? [[u0, front], [u1, front], [u1, back]] : [[u0, back], [u0, front], [u1, front]], 3.1, [[0.14, 0], [0.2, 0.04], [0.2, 0.2], [0, 0.36]], dressed);
  if (s > 0) {
    door(kit, side, 0.3, 0.2, 1.3, 2.3, 0.16, { leaves: 2, wood: ["boards", "#5b1d1a"], lights: 0 });
    kit.slab(side, rect(-0.55, 2.5, 1.15, 2.78), 0, 0.3, dressed);
  } else {
    // An iron canopy shelters the door of the left tower.
    door(kit, F, -10.2, 0.45, 1.4, 2.3, 0.16, { leaves: 2, wood: ["boards", "#4d2a1a"], lights: 0.4 });
    kit.slab(F, rect(-11.45, 3.55, -8.95, 3.95), 0, 1.3, ["paint", "#23211f"]);
    if (kit.fine)
      for (const a of [-11.4, -9]) {
        kit.tube([F.at(a, 3.5, 1.2), F.at(a, 3, 0.6), F.at(a, 2.6, 0.18)], 0.03, iron);
        kit.tube([F.at(a + (a < -10 ? 0.5 : -0.5), 5, 0.1), F.at(a, 3.95, 1.25)], 0.02, iron);
      }
  }
  if (!kit.far) kit.tube([F.at(s * 7.75, 0.4, 0.1), F.at(s * 7.75, 21.6, 0.1)], 0.07, ["paint", "#8f9a90"]);
  crown(kit, s * 10.08);
}

/** The great arched recess between the towers. */
function centre(kit: Kit) {
  const F = facing(0, face);
  const eave = 21.55,
    peak = 24.4,
    bend = 5.7;
  const spring = 14.85,
    n = kit.sides(48);
  const outer = arch(0, floor, 10.9, spring - floor + 5.45, "round", n),
    back = arch(0, floor, 10.2, spring - floor + 5.1, "round", n);
  kit.wall(
    F,
    [[-wing, -1.5], [wing, -1.5], [wing, eave], [bend, eave], [0, peak], [-bend, eave], [-wing, eave]],
    stone,
    [{ loop: outer, open: true, depth: 0.001 }, ...[-1.72, 1.72].map((a): Opening => ({ loop: rect(a - 0.14, 21.35, a + 0.14, 21.62), depth: 0.3, glass: ["dark", "#17171a"] }))],
  );
  splay(kit, F, outer, 0, back, deep - face, stone);
  kit.band(F, arch(0, spring, 10.9, 5.45, "round", n).slice(1, -1), 0, 0.88, 0, 0.035, stone, { bevel: 0.02 });
  for (const s of [-1, 1]) {
    const side = facing(s * wing, front + (face - front) / 2, s * 90);
    kit.wall(side, rect(-0.5, -1.5, 0.5, 22), stone);
    kit.slab(F, rect(s * 6.3 - 0.95, -1.4, s * 6.3 + 0.95, 3.25), 0, 0.1, stone);
  }
  // The raking cornice turns level over both ends.
  const line: P2[] = [[-wing - 0.1, eave], [-bend, eave], [0, peak], [bend, eave], [wing + 0.1, eave]];
  kit.band(F, line, -0.95, -0.72, 0, 0.09, dressed);
  kit.band(F, line, -0.35, -0.1, 0, 0.42, dressed);
  kit.band(F, line, -0.1, 0.28, -1, 0.62, dressed, { bevel: 0.08 });
  kit.band(F, line, 0.28, 0.5, -1.1, 0.78, dressed);
  kit.band(F, line, 0.5, 0.58, -1.2, 0.82, patina);
  if (!kit.far) {
    for (const s of [-1, 1]) {
      const run = Math.hypot(bend, peak - eave);
      const dentils = (from: P2, to: P2, l: number) =>
        row(0, l, 0.3, (t) => {
          const p = [from[0] + ((to[0] - from[0]) * t) / l, from[1] + ((to[1] - from[1]) * t) / l];
          kit.block(F, p[0], 0.15, p[1] - 0.56, p[1] - 0.3, 0, 0.3, dressed, 0.012);
        });
      dentils([s * bend, eave], [0, peak], run);
      dentils([s * wing, eave], [s * bend, eave], wing - bend);
      // Iron cresting over the level ends.
      if (kit.fine) handrail(kit, [F.at(s * 5.75, eave + 0.55, 0.3), F.at(s * (wing + 0.1), eave + 0.55, 0.3)], 0.32, iron, { every: 0.5, r: 0.015, bars: 0.1 });
    }
  }
  for (const s of [-1, 1]) {
    const p = (a: number, y: number, d: number) => F.at(s * a, y, d);
    const lid = (list: P3[]) => kit.face(s > 0 ? list : list.reverse(), sheet);
    lid([p(0, peak + 0.5, 0.7), p(bend, eave + 0.5, 0.7), p(bend, eave + 0.5, -3.5), p(0, peak + 0.5, -3.5)]);
    lid([p(bend, eave + 0.5, 0.7), p(wing, eave + 0.5, 0.7), p(wing, eave + 0.5, -1), p(bend, eave + 0.5, -1)]);
  }
  kit.lathe(F.at(0, peak + 0.5, 0.2), [[0.16, 0], [0.1, 0.12], [0.14, 0.24], [0.04, 0.36]], 10, patina);
  cross(kit, F.move(0, peak + 0.8, 0.2), 1.15, iron, { t: 0.03, span: 0.72, at: 0.6 });
  recess(kit);
}

function recess(kit: Kit) {
  const R = facing(0, deep);
  const n = kit.sides(24);
  const high = arch(0, 14.7, 10.2, 5.25, "round", kit.sides(48));
  const great = arch(0, 12.9, 2.54, 5.05, "round", n);
  const slits = [-3.75, 3.75].map((a) => arch(a, 14, 0.3, 1.95, "round", kit.sides(10)));
  const doors = [
    { a: 0, w: 2.1, h: 5.05, spring: 6.55 },
    { a: -3.62, w: 1.75, h: 4.5, spring: 6.15 },
    { a: 3.62, w: 1.75, h: 4.5, spring: 6.15 },
  ].map((d) => ({ ...d, loop: arch(d.a, floor, d.w, d.h, "round", n) }));
  const pairs = [-4.22, -3.06, -0.6, 0.6, 3.06, 4.22];
  const small = pairs.map((a) => arch(a, 9.9, 0.72, 1.82, "round", kit.sides(16)));
  const upper = [[5.1, 12.4], ...high.slice(1, -1).reverse(), [-5.1, 12.4]] as P2[];
  kit.wall(R, upper, rock, [
    { loop: great, depth: 0.7, reveal: dressed, glass: pane, frame: ["paint", "#3f4a47"], columns: 4, rows: 6, bar: 0.045 },
    ...slits.map((loop): Opening => ({ loop, depth: 0.3, reveal: dressed, glass: pane, sill: { finish: dressed, wide: 0.22, h: 0.2 } })),
  ]);
  kit.band(R, great, 0.02, 1.02, 0, 0.09, stone, { bevel: 0.02 });
  for (const loop of slits) kit.band(R, loop, 0.02, 0.26, 0, 0.08, dressed);
  kit.wall(R, rect(-5.1, floor, 5.1, 12.4), stone, [
    ...small.map((loop): Opening => ({ loop, depth: 0.45, reveal: dressed, glass: pane, frame: sash, columns: 2, rows: 3, frameWidth: 0.05, bar: 0.03 })),
    ...doors.map(({ loop }): Opening => ({ loop, depth: 0.6, open: true, reveal: dressed })),
  ]);
  for (const loop of small) kit.band(R, loop.slice(1, -1), 0.02, 0.24, 0, 0.12, dressed);
  if (!kit.far)
    for (const [a, r] of [[-4.72, 0.1], [-3.64, 0.13], [-2.56, 0.1], [-1.08, 0.1], [0, 0.13], [1.08, 0.1], [2.56, 0.1], [3.64, 0.13], [4.72, 0.1]])
      column(kit, R.at(a, 9.85, 0.06), 1.45, r, dressed, { plain: true });
  // Two string courses, the upper with a line of dentils and shells at the window's foot.
  const across = (y: number, h: number, out: number, f = dressed) => kit.slab(R, rect(-5.1, y, 5.1, y + h), 0, out, f, { bevel: 0.05 });
  across(12.35, 0.14, 0.24);
  across(12.49, 0.12, 0.36);
  across(12.61, 0.05, 0.38, patina);
  corbels(kit, R, -5, 5, 12.36, 0.4, [0.13, 0.14, 0.2], dressed);
  across(9.35, 0.18, 0.42);
  across(9.53, 0.16, 0.56);
  across(9.69, 0.05, 0.58, patina);
  across(8.12, 0.2, 0.14);
  for (const s of [-1, 1]) {
    kit.slab(R, rect(s * 1.9 - 0.42, 9.7, s * 1.9 + 0.42, 12.35), 0, 0.2, dressed);
    kit.lathe(R.at(s * 1.9, 12.65, 0.1), [[0.3, 0], [0.26, 0.2], [0.12, 0.42], [0, 0.55]], kit.sides(12), dressed);
    kit.block(R, s * 1.9, 0.62, 9.7, 10.1, 0.2, 1.05, dressed);
    figure(kit, R.move(s * 1.9, 10.1, 0.62), 1.68, ["metal", "#48301f"], s > 0 ? { arms: "raised" } : {});
  }
  for (const { a, w, spring, loop } of doors) {
    const tall = spring - 0.18 - floor;
    kit.band(R, loop, 0.02, 0.5, -0.1, 0.16, stone, { bevel: 0.05 });
    door(kit, R, a, floor, w, tall, -0.55, { leaves: 2, wood: oak, lights: 0, panels: 5 });
    kit.slab(R, rect(a - w / 2, spring - 0.18, a + w / 2, spring), -0.58, -0.38, oak);
    kit.panel(R, arch(a, spring, w, w / 2, "round", n), ["glass", "#17191b"], -0.5);
    if (!kit.far) {
      // Iron rays fan out in the light over the door.
      const c = R.at(a, spring + 0.05, -0.42);
      for (let i = 1; i < 12; i++) {
        const t = (Math.PI * i) / 12,
          r = w / 2 - 0.06;
        kit.tube([c, R.at(a + r * Math.cos(t), spring + 0.05 + r * Math.sin(t) * 0.96, -0.42)], 0.014, iron, 4);
      }
      for (const r of [0.2, 0.62, 0.92])
        kit.tube(Array.from({ length: 13 }, (_, i) => R.at(a + (r * w * Math.cos((Math.PI * i) / 12)) / 2, spring + 0.05 + (r * w * Math.sin((Math.PI * i) / 12)) / 2, -0.42)), 0.012, iron, 4);
    }
    if (!kit.far) kit.slab(R, [[a - 0.13, loop[Math.floor(loop.length / 2)][1] - 0.05], [a + 0.13, loop[Math.floor(loop.length / 2)][1] - 0.05], [a + 0.2, loop[Math.floor(loop.length / 2)][1] + 0.55], [a - 0.2, loop[Math.floor(loop.length / 2)][1] + 0.55]], 0, 0.26, dressed);
  }
  // Two columns carry a curved pediment before the middle door.
  for (const s of [-1, 1]) {
    kit.block(R, s * 1.9, 0.86, floor, floor + 0.62, 0.15, 1.15, dressed);
    column(kit, R.at(s * 1.9, floor + 0.62, 0.66), 4.95, 0.28, dressed);
    kit.block(R, s * 1.9, 0.7, 8.1, 9.35, 0, 1, dressed, 0.04);
    kit.block(R, s * 1.9, 0.98, 9.35, 9.72, 0, 1.2, dressed, 0.06);
  }
  const rise = 0.86,
    half = 1.9,
    R0 = (half * half + rise * rise) / (2 * rise);
  const bow = (y: number, wide = half): P2[] =>
    Array.from({ length: 17 }, (_, i) => {
      const a = -wide + (2 * wide * i) / 16;
      return [a, y + Math.sqrt(R0 * R0 - a * a) - R0 + rise];
    });
  const curve = bow(9.05);
  kit.band(R, curve, 0, 0.3, 0, 0.95, dressed, { bevel: 0.05 });
  kit.band(R, curve, 0.3, 0.55, 0, 1.08, dressed, { bevel: 0.05 });
  kit.band(R, curve, 0.55, 0.72, 0, 1.24, dressed, { bevel: 0.05 });
  kit.band(R, curve, 0.72, 0.77, 0, 1.27, patina, { bevel: 0.01 });
  kit.panel(R, [[-1.5, 8.35], [1.5, 8.35], ...bow(9.0, 1.5).reverse()], dressed, 0.17);
  if (!kit.far) {
    kit.slab(R, rect(-1.32, 8.55, 1.32, 9.05), 0.17, 0.24, dressed);
    letters(kit, R, "SAINT", 0, 9.16, 0.2, 0.18, ["paint", "#6d5433"]);
    letters(kit, R, "VINCENT FERRIER", 0, 8.67, 0.24, 0.24, ["paint", "#8a6a3a"], { width: 0.86, spacing: 0.2 });
  }
}

function lampstand(kit: Kit, [u, y, v]: P3) {
  if (kit.far) return;
  kit.lathe([u, y, v], [[0.22, 0], [0.2, 0.1], [0.08, 0.3], [0.07, 1.1], [0.12, 1.2], [0.05, 1.3]], 10, iron);
  const lamp = (a: number, b: number, h: number, s = 1) => {
    kit.lathe([a, h, b], [[0.05, 0], [0.12 * s, 0.06], [0.14 * s, 0.34 * s]], 6, ["paint", "#8d8a78"], { flat: true });
    kit.lathe([a, h + 0.34 * s, b], [[0.19 * s, 0], [0.1 * s, 0.14 * s], [0.02, 0.24 * s]], 6, iron, { flat: true });
  };
  for (const [a, b] of [[0.42, 0], [-0.42, 0], [0, 0.42], [0, -0.42]]) {
    kit.tube([[u, y + 1.05, v], [u + a * 0.7, y + 1, v + b * 0.7], [u + a, y + 1.25, v + b]], 0.022, iron, 5);
    lamp(u + a, v + b, y + 1.25);
  }
  lamp(u, v, y + 1.3, 1.25);
}

function stairs(kit: Kit) {
  const F = facing(0, face);
  const foot = Math.max(0, kit.ground(0, 20.6)) + 0.06;
  const mid = 1.5;
  const tread = 0.31;
  kit.block(F, 0, 11, -1.4, floor, deep - face - 0.6, -0.1, dressed);
  kit.face([F.at(-5.45, floor, 0), F.at(5.45, floor, 0), F.at(5.1, floor, deep - face - 0.6), F.at(-5.1, floor, deep - face - 0.6)], dressed);
  steps(kit, F.move(0, 0, -0.1), -5.6, 5.6, floor, 6, (floor - mid) / 6, tread, dressed, 0.07);
  const out = 1.75 + 1.05;
  kit.slab(F, rect(-6.35, -1.4, 6.35, mid), 0, out, dressed);
  kit.face([F.at(-6.35, mid, out), F.at(6.35, mid, out), F.at(6.35, mid, 0.1), F.at(-6.35, mid, 0.1)], dressed);
  steps(kit, F.move(0, 0, out), -6.35, 6.35, mid, 7, (mid - foot) / 7, tread, dressed, 0.2);
  for (const s of [-1, 1]) {
    // A low wall slopes down beside the steps.
    const from: P2 = [s * 6.25, face + 0.1],
      to: P2 = [s * 8.1, face + out + 7 * tread + 0.35];
    const wall = s < 0 ? between(from, to) : between(to, from);
    const l = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const high = 2.85,
      low = 0.95;
    const shape: P2[] = s < 0 ? [[0, -1.4], [l, -1.4], [l, low], [l - 1, low], [0, high]] : [[0, -1.4], [l, -1.4], [l, high], [1, low], [0, low]];
    kit.slab(wall, shape, -0.24, 0.24, stone, { back: true });
    kit.band(wall, s < 0 ? [shape[4], shape[3], shape[2]] : [shape[4], shape[3], shape[2]].slice(), 0, 0.16, -0.32, 0.32, dressed);
    kit.block(F, s * 7.05, 0.8, 0, 2.62, 1.0, 1.8, dressed);
    lampstand(kit, F.at(s * 7.05, 2.62, 1.4));
    for (const a of [2.35])
      handrail(kit, [F.at(s * a, floor, 0.1), F.at(s * a, mid, 1.8), F.at(s * a, mid, out), F.at(s * a, foot, out + 7 * tread)], 0.95, iron, { every: 1.3, bars: 0.16 });
  }
}

const arched = (glass = pane): Omit<Opening, "loop"> => ({
  depth: 0.4,
  reveal: dressed,
  glass,
  frame: ["paint", "#4c4f4b"],
  columns: 3,
  rows: 5,
  frameWidth: 0.07,
  bar: 0.05,
  sill: { finish: dressed, h: 0.24 },
});

/** Aisles, the taller nave behind them and the wider block at the rear. */
function body(kit: Kit) {
  const top = 14.15;
  const n = kit.sides(20);
  const surround = (wall: Frame, loop: P2[]) => {
    kit.band(wall, loop.slice(1, -1), 0.02, 0.44, 0, 0.06, dressed);
    const [x0, y0] = loop[0],
      x1 = loop[loop.length - 1][0],
      up = loop[1][1];
    quoins(kit, wall, x0 - 0.02, -1, y0, up, dressed, { long: 0.62, short: 0.4, h: 0.62 });
    quoins(kit, wall, x1 + 0.02, 1, y0, up, dressed, { long: 0.62, short: 0.4, h: 0.62 });
  };
  const plaque = (wall: Frame, a: number, y: number, i: number) => {
    if (kit.far) return;
    if (i) kit.slab(wall, [[-0.16, -0.36], [0.16, -0.36], [0.16, -0.16], [0.36, -0.16], [0.36, 0.16], [0.16, 0.16], [0.16, 0.36], [-0.16, 0.36], [-0.16, 0.16], [-0.36, 0.16], [-0.36, -0.16], [-0.16, -0.16]].map(([p, q]): P2 => [a + p, y + q]), 0, 0.05, dressed);
    else kit.slab(wall, circle(a, y, 0.38, 16), 0, 0.05, dressed);
  };
  for (const s of [-1, 1]) {
    const run = (u: number, near: number, far: number) =>
      s > 0 ? between([u, near], [u, far]) : between([u, far], [u, near]);
    // Three bays between the tower and the rear block.
    const u = s * 13.1,
      l = 22.8,
      wall = run(u, 9.2, -13.6);
    const where = (a: number) => (s > 0 ? a : l - a);
    const bays = [3.8, 11.4, 19].map(where);
    const lights = bays.map((a) => arch(a, 5, 2.3, 5.3, "round", n));
    const cellar = [2.8, 4.8, 10.4, 12.4].map(where).map((a): Opening => ({ loop: rect(a - 0.55, 1.2, a + 0.55, 2.35), depth: 0.12, glass: ["limestone", "#77716a"], frame: dressed }));
    kit.wall(wall, rect(0, 3.4, l, top), rock, lights.map((loop) => ({ loop, ...arched() })));
    kit.wall(wall.move(0, 0, 0.14), rect(0, -1.5, l, 3.3), footing, cellar);
    kit.slab(wall, rect(0, 3.22, l, 3.44), 0, 0.2, dressed);
    lights.forEach((loop, i) => {
      surround(wall, loop);
      plaque(wall, bays[i], 12.35, s > 0 ? i : 2 - i);
    });
    const belt = (w: Frame, length: number, y: number, h: number, gaps: number[], half: number) => {
      if (kit.far) return;
      let from = 0;
      for (const g of [...gaps].sort((a, b) => a - b).concat(length + half)) {
        if (g - half > from) kit.slab(w, rect(from, y, Math.min(length, g - half), y + h), 0, 0.045, dressed, { bevel: 0.01 });
        from = g + half;
      }
    };
    belt(wall, l, 9.25, 0.28, bays, 1.55);
    belt(wall, l, 5.1, 0.28, bays, 1.45);
    for (const a of [7.6, 15.2].map(where)) {
      kit.slab(wall, rect(a - 0.45, 3.4, a + 0.45, 14.75), 0, 0.3, dressed);
      kit.slab(wall, rect(a - 0.53, 14.75, a + 0.53, 14.95), -0.3, 0.38, dressed);
      if (kit.fine) row(4, 14.4, 0.95, (y) => kit.block(wall, a, 0.4, y - 0.24, y + 0.24, 0.3, 0.33, rock, 0.012));
    }
    kit.slab(wall, rect(0, top - 0.05, l, top + 0.3), -0.35, 0.1, dressed);
    if (s > 0) {
      door(kit, wall, 17.7, 0.15, 0.95, 2.3, 0.16, { leaves: 1, wood: ["boards", "#5b1d1a"], lights: 0 });
      door(kit, wall, 19.6, 0.15, 0.95, 2.3, 0.16, { leaves: 1, wood: ["boards", "#5b1d1a"], lights: 0 });
    }
    // The rear block stands further out.
    const U = s * 16.55,
      L = 32.9,
      out = run(U, -13.6, -46.5);
    const place = (a: number) => (s > 0 ? a : L - a);
    const two = [4.3, 12.2].map(place).map((a) => arch(a, 4.9, 2.4, 5.8, "round", n));
    const tall = place(20),
      last = place(28.3);
    const brown: Finish = ["boards", "#4a2a22"];
    kit.wall(out, rect(0, 3.4, L, top + 0.35), rock, [
      ...two.map((loop): Opening => ({ loop, ...arched() })),
      { loop: rect(tall - 1.35, 4.7, tall + 1.35, 10.2), depth: 0.35, reveal: dressed, glass: clear, frame: ["paint", "#241f1d"], columns: 2, sill: { finish: dressed, h: 0.3 } },
      { loop: rect(last - 1.1, 10.2, last + 1.1, 11.9), depth: 0.35, reveal: dressed, glass: clear, frame: sash, columns: 5, rows: 4, bar: 0.03, sill: { finish: dressed, h: 0.25 } },
      { loop: rect(last - 1.1, 4.8, last + 1.1, 8.6), depth: 0.16, reveal: dressed, glass: ["paint", "#aaa59d"], frame: dressed, sill: { finish: dressed, h: 0.3 } },
    ]);
    for (const y of [4.72, 7.15]) kit.slab(out, rect(tall - 1.28, y, tall + 1.28, y + 1.3), -0.34, -0.24, brown);
    for (const [a, half, y0, y1] of [[tall, 1.35, 4.7, 10.2], [last, 1.1, 10.2, 11.9], [last, 1.1, 4.8, 8.6]]) {
      for (const t of [-1, 1]) quoins(kit, out, a + t * half, t, y0, y1, dressed, { long: 0.5, short: 0.3, h: 0.5 });
      kit.slab(out, rect(a - half - 0.5, y1, a + half + 0.5, y1 + 0.42), 0, 0.06, dressed);
    }
    two.forEach((loop, i) => {
      surround(out, loop);
      plaque(out, [4.3, 12.2].map(place)[i], 12.8, 1);
      // A copper spandrel where a floor crosses the window.
      const a = [4.3, 12.2].map(place)[i];
      kit.slab(out, rect(a - 1.16, 7.35, a + 1.16, 8.1), -0.38, -0.2, shade);
    });
    plaque(out, tall, 12.3, 1);
    for (const a of [16.2, 23.1].map(place)) quoins(kit, out, a - 0.2, 1, 3.4, top + 0.3, dressed, { long: 0.42, short: 0.42, d: 0.12, h: 0.6 });
    quoins(kit, out, 0, 1, 3.4, top + 0.3, dressed, { long: 0.6, short: 0.35, h: 0.45 });
    quoins(kit, out, L, -1, 3.4, top + 0.3, dressed, { long: 0.6, short: 0.35, h: 0.45 });
    belt(out, L, 9.75, 0.28, [4.3, 12.2, 20].map(place), 1.95);
    belt(out, L, 5.25, 0.28, [4.3, 12.2, 20, 28.3].map(place), 1.9);
    kit.wall(out.move(0, 0, 0.14), rect(0, -1.5, L, 3.3), footing, [2.9, 5, 11.4, 13.4, 20.4, 26.2, 31].map(place).map((a) => ({ loop: rect(a - 0.55, 1.15, a + 0.55, 2.5), depth: 0.12, glass: ["limestone", "#77716a"] as Finish, frame: dressed })));
    kit.slab(out, rect(0, 3.22, L, 3.44), 0, 0.2, dressed);
    for (const a of [22.6, 28.6].map(place)) door(kit, out, a, 0.2, 1.5, 2.3, 0.16, { leaves: 2, wood: ["boards", "#2a1f1b"], lights: 0 });
    const step = facing(s * 14.83, -13.6);
    kit.wall(step, rect(-1.73, -1.5, 1.73, top + 0.35), rock);
    const roof = s > 0 ? plot(7.2, -46.5, U, -13.6) : plot(U, -46.5, -7.2, -13.6);
    flatRoof(kit, roof, top + 0.35, felt, dressed, { parapet: 0.65, thick: 0.4, out: 0.08, h: 0.12 });
    const low = s > 0 ? plot(7.2, -13.8, 13.1, 9.2) : plot(-13.1, -13.8, -7.2, 9.2);
    kit.face(low.map(([a, b]): P3 => [a, 13.65, b]), felt);
    kit.wall(facing(s * 11.9, -46.5, 180), rect(-4.7, 8, 4.7, top + 0.35), rock);
    // The clerestory between flat piers.
    const nave = run(s * 7.3, 9.2, -47.1),
      N = 56.3;
    const high = Array.from({ length: 12 }, (_, i) => (N * (i + 0.5)) / 12);
    kit.wall(nave, rect(0, 13, N, 21.7), rock, high.map((a) => ({ loop: arch(a, 14.9, 2.1, 2.6, "segment", kit.sides(12)), ...arched(), rows: 3 })));
    if (!kit.far) for (const a of high) kit.band(nave, arch(a, 14.9, 2.1, 2.6, "segment", kit.sides(12)).slice(1, -1), 0.02, 0.35, 0, 0.05, dressed);
    row(0, N, N / 12, (a) => {
      kit.slab(nave, rect(a - 0.27, 13.4, a + 0.27, 22.05), 0, 0.18, dressed);
      kit.slab(nave, rect(a - 0.34, 22.05, a + 0.34, 22.2), -0.3, 0.25, patina);
    }, true);
    kit.slab(nave, rect(0, 21.45, N, 21.8), -0.35, 0.1, dressed);
    kit.slab(nave, rect(0, 21.8, N, 21.88), -0.42, 0.16, patina);
  }
  // A low vault of green roofing.
  const curve = (t: number): P2 => [t * 6.95, 23.27 - 2.1 * Math.abs(t) ** 1.9];
  const cuts = kit.far ? 8 : 20;
  for (let i = 0; i < cuts; i++) {
    const [a, b] = [curve(-1 + (2 * i) / cuts), curve(-1 + (2 * (i + 1)) / cuts)];
    kit.face([[a[0], a[1], 14.4], [b[0], b[1], 14.4], [b[0], b[1], -46.8], [a[0], a[1], -46.8]], ["gravel", "#3d5249"]);
  }
  if (!kit.far) for (const [z, r] of [[6.4, 0.5], [-34, 0.5]]) kit.lathe([0, 23.1, z], [[r * 0.6, 0], [r * 0.6, 0.5], [r, 0.55], [r * 0.8, 0.95], [0, 1.1]], 14, ["metal", "#8b9793"]);
  const E = facing(0, -47.1, 180);
  const gable: P2[] = [[-7.3, 8], [7.3, 8], [7.3, 21.9]];
  for (let i = 1; i < 12; i++) {
    const [a, y] = curve(1 - (2 * i) / 12);
    gable.push([a, y + 0.55]);
  }
  gable.push([-7.3, 21.9]);
  kit.slab(E, gable, -0.35, 0, rock, { back: true, bevel: 0 });
  kit.band(E, gable.slice(2).reverse(), 0, 0.14, -0.42, 0.08, patina);
  shell(kit, plot(-5.9, -47, -4.4, -45.6), 13, 24.8, brick);
  flatRoof(kit, plot(-5.9, -47, -4.4, -45.6), 24.9, ["dark", "#161514"], dressed, { parapet: 0.4, thick: 0.25 });
  // The low sacristy across the rear.
  const rear = plot(-16.55, -52.95, 16.55, -46.5);
  const plain: Omit<Opening, "loop"> = { depth: 0.3, reveal: dressed, glass: clear, frame: sash, columns: 2, rows: 3, sill: { finish: dressed } };
  shell(kit, rear, -1.5, 8.25, rock, (i, l) =>
    i === 2 ? [...windows(1, l - 1, 9, 4.7, 1.3, 2, "flat", plain), ...windows(1, l - 1, 9, 1, 1.2, 1.2, "flat", plain)] : windows(0.8, l - 0.8, 2, 4.7, 1.2, 2, "flat", plain), [0]);
  kit.course(rear, 3.25, [[0.1, 0], [0.16, 0.05], [0.16, 0.16], [0, 0.26]], dressed, { closed: true });
  flatRoof(kit, rear, 8.3, felt, dressed, { parapet: 0.5, thick: 0.35 });
}

/** The brick presbytery to the left, its garage and the link to the church. */
function presbytery(kit: Kit) {
  const u0 = -30.6,
    u1 = -19.9,
    v0 = -6,
    v1 = 13.1,
    top = 12.35;
  const F = facing((u0 + u1) / 2, v1);
  const light: Omit<Opening, "loop"> = { depth: 0.2, reveal: trim, glass: clear, frame: white, rows: 2, frameWidth: 0.07, bar: 0.05, sill: { finish: trim, h: 0.14 } };
  const L = facing(u0, (v0 + v1) / 2, -90),
    half = (v1 - v0) / 2;
  type Hole = { a: number; y: number; w: number; h: number; columns?: number };
  const face = (wall: Frame, w: number, y0: number, holes: Hole[]) => {
    kit.wall(wall, rect(-w, y0, w, top - 0.2), brick, holes.map(({ a, y, w, h, columns = 1 }) => ({ loop: rect(a - w / 2, y, a + w / 2, y + h), columns, ...light })));
    for (const { a, y, w: wide, h } of holes) {
      for (const t of [-1, 1]) quoins(kit, wall, a + (t * wide) / 2, t, y - 0.14, y + h, trim, { long: 0.42, short: 0.25, h: 0.3 });
      kit.slab(wall, rect(a - wide / 2 - 0.42, y + h, a + wide / 2 + 0.42, y + h + 0.3), 0, 0.06, trim);
    }
    for (const t of [-1, 1]) quoins(kit, wall, t * w, -t, y0 < 0 ? 0.6 : y0, top - 0.2, trim, { long: 0.42, short: 0.25, h: 0.3 });
  };
  // Seen from the lane, a runs from the rear to the street.
  const at = (s: number) => s - 7 - half;
  face(L, half, -1.5, [
    ...[9.6, 12.7, 15.8, 21.6, 25.3].flatMap((s) => [{ a: at(s), y: 9, w: 0.95, h: 1.85 }, { a: at(s), y: 5.85, w: 0.95, h: 1.75 }]),
    { a: at(18.6), y: 9.3, w: 0.62, h: 1.5 }, { a: at(18.6), y: 6.1, w: 0.62, h: 1.45 }, { a: at(18.6), y: 2.3, w: 0.62, h: 1.55 },
    { a: at(9.6), y: 2, w: 1.9, h: 2, columns: 2 }, { a: at(15.9), y: 2, w: 1.9, h: 2, columns: 2 },
    { a: at(21.5), y: 2, w: 1, h: 2 }, { a: at(25.3), y: 2, w: 1, h: 2 },
  ]);
  face(F, (u1 - u0) / 2, 5, [
    ...[-3.55, 3.55].flatMap((a) => [{ a, y: 9, w: 1.75, h: 1.8, columns: 3 }, { a, y: 5.95, w: 1.75, h: 1.65, columns: 3 }]),
    { a: 0, y: 9, w: 1, h: 1.8 }, { a: 0, y: 5.95, w: 1, h: 1.65 },
  ]);
  for (const s of [-1, 1]) quoins(kit, F, s * 1.65 - 0.22, 1, 5.4, 12.6, trim, { long: 0.44, short: 0.34, h: 0.3, d: 0.1 });
  const rearHoles = [-3.4, 0, 3.4].flatMap((a) => [{ a, y: 9, w: 0.95, h: 1.8 }, { a, y: 5.9, w: 0.95, h: 1.7 }]);
  face(facing((u0 + u1) / 2, v0, 180), (u1 - u0) / 2, 3, rearHoles);
  face(facing(u1, (v0 + v1) / 2, 90), half, -1.5, [-7.5, -4, 0, 4].flatMap((a) => [{ a, y: 9, w: 0.95, h: 1.8 }, { a, y: 5.9, w: 0.95, h: 1.7 }]));
  const plan = plot(u0, v0, u1, v1);
  kit.course(plan, 11.45, mouldings.string(0.16, 0.24), trim, { closed: true });
  kit.course([[u0, v0], [u0, v1]], 5.05, mouldings.string(0.12, 0.22), trim);
  kit.course([[u0, v0], [u0, v1]], 5.6, mouldings.string(0.1, 0.18), trim);
  flatRoof(kit, plan, top, felt, trim, { parapet: 0.5, thick: 0.35, out: 0.06, h: 0.12 });
  if (!kit.far) {
    kit.lathe([-24, top - 0.5, 0.5], [[0.3, 0], [0.3, 0.9], [0.5, 0.95], [0.4, 1.2]], 10, ["metal", "#73777a"]);
    shell(kit, plot(-24.6, -1.6, -23.2, -0.4), top - 0.6, top + 0.9, brick);
    // Stone tablets rise through the parapet of the long side.
    for (const s of [12.7, 18.6, 21.6, 25.3]) kit.slab(L, rect(at(s) - 0.5, 11.7, at(s) + 0.5, top + (s === 12.7 ? 0.55 : 0.32)), -0.2, 0.1, trim);
  }
  const crest: P2[] = [[-1.9, 11.7], [1.9, 11.7], [1.9, 12.7], [1.35, 12.7]];
  for (let i = 0; i <= 10; i++) {
    const a = 1.05 - 0.21 * i;
    crest.push([a, 12.75 + 0.35 * Math.sqrt(Math.max(0, 1 - (a / 1.06) ** 2))]);
  }
  crest.push([-1.35, 12.7], [-1.9, 12.7]);
  kit.slab(F, crest, -0.35, 0.12, trim, { back: true });
  // Ground floor bays and a porch on paired columns towards the street.
  const bay = plot(-30.2, v1, -20, 14.6);
  shell(kit, bay, -1.5, 5, brick, (i) =>
    i === 0 ? [
      ...[1.5, 8.7].map((a): Opening => ({ loop: rect(a - 0.8, 2.1, a + 0.8, 4.2), columns: 2, ...light })),
      { loop: rect(4.35, 1.2, 5.85, 3.9), depth: 0.2, open: true, reveal: trim },
    ] : [], [2]);
  door(kit, facing(-25.1, 14.6), 0, 1.2, 1.5, 2.7, -0.18, { leaves: 2, wood: ["boards", "#4c2a1c"], lights: 0.6, panels: 1 });
  kit.course(bay, 4.75, mouldings.cornice(0.25, 0.4), trim);
  flatRoof(kit, bay, 5.5, felt, trim, { parapet: 0.3, thick: 0.25 });
  const P = facing(-25.1, 14.6);
  kit.block(P, 0, 4.7, -1, 1.2, 0, 1.5, dressed);
  steps(kit, P.move(0, 0, 1.5), -1.4, 1.4, 1.2, 5, 0.16, 0.3, dressed);
  for (const a of [-2, -1.15, 1.15, 2]) column(kit, P.at(a, 1.2, 1.15), 3, 0.19, trim, { plain: true });
  kit.slab(P, rect(-2.4, 4.2, 2.4, 4.95), 0, 1.5, trim);
  kit.slab(P, rect(-2.5, 4.95, 2.5, 5.15), 0, 1.65, trim);
  // The side porch.
  const S = L.move(at(12.7), 0);
  kit.block(S, 0, 3.7, -1, 1.15, 0, 1.75, dressed);
  steps(kit, S.move(0, 0, 1.75), -1.5, 1.5, 1.15, 5, 0.19, 0.3, dressed);
  door(kit, S, 0, 1.15, 1.35, 2.5, 0.03, { leaves: 1, wood: ["boards", "#53321f"], lights: 0.6, panels: 1 });
  for (const a of [-1.55, 1.55]) column(kit, S.at(a, 1.15, 1.45), 3.2, 0.17, trim, { plain: true });
  kit.slab(S, rect(-1.85, 4.35, 1.85, 5), 0, 1.75, trim);
  kit.slab(S, rect(-1.95, 5, 1.95, 5.2), 0, 1.9, trim);
  // The garage wing.
  const garage = plot(u0, -12.8, -23.6, v0);
  shell(kit, garage, -1.5, 5.2, brick, (i) => (i === 3 ? [{ loop: rect(2.2, 2.9, 4.4, 4.6), columns: 2, ...light }] : i === 2 ? [{ loop: rect(2, 2.9, 4.4, 4.6), columns: 2, ...light }] : []), [0]);
  flatRoof(kit, garage, 5.25, felt, trim, { parapet: 0.35, thick: 0.3 });
  const G = facing(u0, -9.4, -90);
  for (const a of [-1.55, 1.75]) {
    kit.panel(G, rect(a - 1.3, 0, a + 1.3, 1.95), ["paint", "#2c2725"], 0.04);
    if (kit.fine) row(0.2, 1.9, 0.42, (y) => kit.block(G, a, 2.6, y - 0.012, y + 0.012, 0.04, 0.06, ["paint", "#171413"], 0));
  }
  kit.face([G.at(-3.2, 2, 0.75), G.at(3.3, 2, 0.75), G.at(3.3, 2.65, 0), G.at(-3.2, 2.65, 0)], ["shingle", "#4c3a30"]);
  const lean = plot(-23.6, -8.4, -17.6, v0);
  shell(kit, lean, -1.5, 4.3, brick, undefined, [0]);
  flatRoof(kit, lean, 4.35, ["shingle", "#7a4a38"], trim, { parapet: 0.2, thick: 0.2 });
  // The annex along the church and the passage between them.
  const annex = plot(u1, v0, -17, 6.8);
  shell(kit, annex, -1.5, 8.2, brick, (i, l) => (i === 1 ? [2.2, 5.6].flatMap((y) => windows(0.8, l - 0.8, 4, y, 0.95, 1.7, "flat", light)) : []), [3]);
  kit.face([[u1, 8.5, 6.8], [-16.8, 8.15, 6.8], [-16.8, 8.15, v0], [u1, 8.5, v0]], felt);
  const link = plot(u1, 6.6, -13.7, 14.2);
  shell(kit, link, -1.5, 5.9, stone, (i) => (i === 0 ? [{ loop: rect(1.2, 1.9, 2.5, 4.1), ...light }, { loop: rect(3.6, 1.9, 4.9, 4.1), ...light }] : i === 2 ? windows(0.6, 5.6, 2, 2, 1, 1.9, "flat", light) : []), [1]);
  kit.course([[u1, 14.2], [-13.7, 14.2]], 5.2, mouldings.string(0.16, 0.25), dressed);
  flatRoof(kit, link, 5.95, felt, dressed, { parapet: 0.3, thick: 0.3 });
}

export const ferrier: Site = {
  name: "Église Saint-Vincent-Ferrier",
  roofs: [139],
  origin: [-671.36, 336.7],
  degrees: -67.584,
  radius: 56,
  build(kit) {
    centre(kit);
    for (const s of [-1, 1]) tower(kit, s);
    stairs(kit);
    body(kit);
    presbytery(kit);
    pave(kit, [-8.6, 20.6, 8.6, 28], ["gravel", "#6f6c67"], [4.3, 3.7]);
  },
};
