import type { Site } from "./index.ts";
import { arch, around, between, circle, facing, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "./kit.ts";
import {
  buttress,
  cross,
  door,
  figure,
  flatRoof,
  foils,
  handrail,
  louvres,
  plot,
  row,
  saddle,
  shell,
  steps,
} from "./parts.ts";

const pale: Finish = ["ashlar", "#b5b2ab"];
const dressed: Finish = ["limestone", "#bbb8b0"];
const carved: Finish = ["limestone", "#a8a59c"];
const grey: Finish = ["rockface", "#94938c"];
const greyTrim: Finish = ["limestone", "#a3a19a"];
const sheet: Finish = ["copper", "#789b8e"];
const trim: Finish = ["patina", "#729a8a"];
const slate: Finish = ["slate", "#5d6163"];
const pane: Finish = ["leaded", "#37424a"];
const lead: Finish = ["paint", "#5b5f60"];
const red: Finish = ["boards", "#4c2622"];
const bronze: Finish = ["paint", "#43594f"];
const iron: Finish = ["metal", "#1c1d1e"];
const felt: Finish = ["gravel", "#7d7c77"];
const membrane: Finish = ["gravel", "#c9c9c5"];
const slats: Finish = ["limestone", "#8f8d86"];

const axis = 35.5;
const core = 4.95;
const lower = 6.05;

const lancet = (kit: Kit, a: number, y: number, w: number, h: number, more: Partial<Opening> = {}): Opening => ({
  loop: arch(a, y, w, h, "pointed", kit.sides(16)),
  depth: 0.4,
  reveal: greyTrim,
  glass: pane,
  frame: lead,
  frameWidth: 0.06,
  sill: { finish: greyTrim },
  ...more,
});

/** Piers that lean back stage by stage, as [height at the top, how far out, width]. */
function pier(kit: Kit, wall: Frame, a: number, stages: P3[], f: Finish) {
  let from = -1.5;
  stages.forEach(([top, out, w], i) => {
    const [, next, narrow] = stages[i + 1] ?? [0, out - 0.9, w];
    const slope = Math.max(0.35, (out - next) * 1.4);
    kit.slab(wall, rect(a - w / 2, from, a + w / 2, top - slope), -1, out, f, { bevel: 0.03 });
    const low = plate(wall, a, w, out, top - slope),
      high = plate(wall, a, narrow, next, top);
    for (const [p, q] of [[0, 1], [1, 2], [3, 0]]) kit.face([low[p], low[q], high[q], high[p]], dressed);
    if (!kit.far) kit.slab(wall, rect(a - w / 2 - 0.07, top - slope - 0.18, a + w / 2 + 0.07, top - slope), -1, out + 0.08, dressed, { bevel: 0.03 });
    from = top;
  });
  const [top, out, w] = stages[stages.length - 1];
  kit.face(plate(wall, a, w, out - 0.9, top), dressed);
}
const plate = (wall: Frame, a: number, w: number, d: number, y: number): P3[] => [
  wall.at(a - w / 2, y, d),
  wall.at(a + w / 2, y, d),
  wall.at(a + w / 2, y, -1),
  wall.at(a - w / 2, y, -1),
];

/** A slender square spirelet with leaves up its edges. */
function spirelet(kit: Kit, [u, y, v]: P3, h: number, r: number, f: Finish) {
  kit.lathe([u, y, v], [[r, 0], [r, h * 0.28], [r * 1.35, h * 0.3], [r * 1.35, h * 0.34], [r * 0.9, h * 0.38], [r * 0.14, h * 0.94]], 4, f, { flat: true, phase: 45, soft: false });
  if (kit.fine)
    for (let i = 0; i < 4; i++)
      for (let k = 0; k < 5; k++) {
        const t = Math.PI / 4 + (i * Math.PI) / 2,
          at = 0.42 + k * 0.1,
          q = r * (0.9 - ((at - 0.38) / 0.56) * 0.76) + 0.04;
        kit.lathe([u + q * Math.sin(t), y + h * at, v + q * Math.cos(t)], [[0.03, 0], [0.08, 0.05], [0.03, 0.12]], 5, f);
      }
  if (!kit.far) kit.lathe([u, y + h * 0.92, v], [[0.05, 0], [0.13, 0.1], [0.05, 0.18], [0.11, 0.28], [0, 0.4]], 6, f);
}

/** An open eight-sided lantern of two stages under a slate cap. */
function lantern(kit: Kit, u: number, v: number) {
  const y = 38.9,
    r = 0.92,
    k = 1 / Math.cos(Math.PI / 8);
  kit.lathe([u, 0, v], [[1.12 * k, 21], [1.12 * k, 38.2], [1.22 * k, 38.3], [1.22 * k, 38.5], [0.98 * k, y]], 8, pale, { flat: true, phase: 22.5, soft: false });
  const top = y + 3.35;
  if (kit.far) kit.lathe([u, y, v], [[r * k, 0], [r * 0.95 * k, 3.35]], 8, carved, { flat: true, phase: 22.5 });
  else {
    kit.lathe([u, y, v], [[0.3, 0], [0.3, 3.3]], 8, ["dark", "#5a5852"], { flat: true });
    for (let i = 0; i < 8; i++) {
      const out = facing(u, v, i * 45 + 22.5, y).move(0, 0, r * k);
      kit.slab(out, rect(-0.15, 0, 0.15, 3.35), -0.24, 0.05, dressed);
      const wall = facing(u, v, i * 45, y).move(0, 0, r);
      const half = r * Math.tan(Math.PI / 8);
      for (const [b, t] of [[0, 0.3], [1.75, 2], [2.95, 3.35]]) kit.slab(wall, rect(-half, b, half, t), -0.16, 0, dressed, { bevel: 0 });
      if (kit.fine) kit.lathe(out.at(0, 3.3, 0), [[0.12, 0], [0.12, 0.25], [0, 0.5]], 4, dressed, { flat: true, phase: i * 45 });
    }
  }
  kit.lathe([u, top, v], [[1.02 * k, -0.08], [1.1 * k, 0], [1.1 * k, 0.14], [0.98 * k, 0.16], [0.1, 1.15]], 8, slate, { flat: true, phase: 22.5, soft: false });
  if (!kit.far) kit.lathe([u, top + 1.1, v], [[0.1, 0], [0.2, 0.12], [0.08, 0.24], [0.14, 0.36], [0, 0.55]], 8, carved);
}

/** A row of small foiled openings in a stone parapet. */
function balustrade(kit: Kit, wall: Frame, a0: number, a1: number, y: number, d: number) {
  const h = 1.35;
  const holes: P2[][] = [];
  if (!kit.far)
    row(a0 + 0.1, a1 - 0.1, 0.78, (a) => {
      holes.push(foils(a, y + 0.88, 0.27, 4, kit.fine ? 5 : 2, Math.PI / 4), arch(a, y + 0.18, 0.42, 0.42, "round", kit.sides(8)));
    });
  kit.slab(wall, rect(a0, y, a1, y + h), d - 0.22, d, dressed, { holes, back: true });
  kit.slab(wall, rect(a0, y + h, a1, y + h + 0.16), d - 0.32, d + 0.1, dressed);
}

/** A saint on a bracket under a small canopy. */
function saint(kit: Kit, wall: Frame, a: number, y: number, h: number, d: number, f: Finish = carved, crown = false) {
  const p = wall.at(a, y, d);
  kit.lathe(p, [[0.06, -1.05], [0.16, -0.75], [0.14, -0.55], [0.3, -0.3], [0.42, -0.14], [0.42, 0]], kit.sides(10), carved);
  kit.lathe(p, [[0.42, 0], [0, 0.01]], kit.sides(10), carved);
  figure(kit, wall.move(a, y, d), h, f, { crown });
  if (kit.far) return;
  const top = h + 0.18;
  kit.lathe([p[0], p[1] + top, p[2]], [[0.2, 0], [0.46, 0.12], [0.46, 0.5], [0.52, 0.55], [0.52, 0.68], [0, 0.72]], 8, dressed, { flat: true, phase: 22.5 });
  kit.slab(wall, rect(a - 0.25, y + top, a + 0.25, y + top + 0.6), 0, d, dressed);
}

/** Six pointed petals around a hub, with forked ribs between them. */
function petals(kit: Kit, wall: Frame, y: number, r: number, d: number) {
  if (kit.far) return;
  const at = (t: number, s: number): P2 => [r * s * Math.sin(t), y + r * s * Math.cos(t)];
  const rad = Math.PI / 180;
  const rib = (line: P2[], w: number) => kit.band(wall, line, -w / 2, w / 2, d, d + 0.2, dressed, { bevel: 0.03 });
  for (let i = 0; i < 6; i++) {
    const t = i * 60 * rad;
    for (const s of [-1, 1]) {
      const half: P2[] = [[0.16, 28], [0.3, 25], [0.42, 25], [0.54, 21], [0.64, 13], [0.72, 9], [0.82, 5], [0.95, 0]];
      rib(half.map(([q, a]) => at(t + s * a * rad, q)), 0.11);
      const fork: P2[] = [[0.42, 30], [0.56, 28], [0.72, 23], [0.86, 17], [1, 10]];
      rib(fork.map(([q, a]) => at(t + s * a * rad, q)), 0.09);
    }
    rib([at(t + 30 * rad, 0.14), at(t + 30 * rad, 1)], 0.12);
  }
  kit.slab(wall, circle(0, y, r * 0.16, kit.sides(24)), d, d + 0.28, dressed, { holes: [circle(0, y, r * 0.07, kit.sides(14))], bevel: 0.03 });
}

function belfryLight(kit: Kit, wall: Frame, a: number) {
  const w = 1.32,
    y = 25.3,
    h = 8;
  const loop = arch(a, y, w, h, "pointed", kit.sides(18));
  kit.rim(wall, loop, -0.75, 0, dressed, { inward: true });
  louvres(kit, wall, a, y + 1.4, w, h - 1.4, "pointed", -0.75, slats, 0.33);
  kit.band(wall, loop, 0.02, 0.26, -0.3, 0.05, dressed);
  kit.band(wall, arch(a, y + 5, w + 0.75, 4.05 - 0.4, "pointed", kit.sides(18)).slice(1, -1), 0.06, 0.24, 0, 0.24, dressed);
  if (kit.far) return;
  // A pierced panel at the foot, a cusped arch and a trefoil in the head.
  kit.slab(wall, rect(a - w / 2, y, a + w / 2, y + 1.35), -0.6, -0.4, dressed, {
    holes: [-0.42, 0, 0.42].map((x) => arch(a + x, y + 0.2, 0.26, 0.9, "pointed", 8)),
    bevel: 0.01,
  });
  const spring = y + h - w * 0.866;
  kit.band(wall, arch(a, spring - 1.9, w, 1.5, "pointed", kit.sides(14)).slice(1, -1), -0.16, 0.02, -0.55, -0.3, dressed, { bevel: 0.02 });
  const head = arch(a, spring - 0.6, w, h + y - spring + 0.6, "pointed", kit.sides(16));
  kit.slab(wall, head, -0.55, -0.32, dressed, { holes: [foils(a, spring + 0.28, 0.44, 3, kit.fine ? 8 : 4, Math.PI / 2), arch(a, spring - 0.6 + 0.02, 0.2, 0.32, "pointed", 6)], bevel: 0.01 });
}

function tower(kit: Kit) {
  for (const { wall: middle, turn } of around(0, axis, 0, 0)) {
    const seen = turn !== 180;
    const front = turn === 0;
    // The belfry stands back behind a balustrade over the lower walls.
    const high = middle.move(0, 0, core);
    kit.panel(high, rect(-core, 21, core, 38), pale, 0, [-1.43, 1.43].map((a) => [...arch(a, 25.3, 1.32, 8, "pointed", kit.sides(18))].reverse()).concat([-1.25, 0, 1.25].map((a) => rect(a - 0.16, 35.9, a + 0.16, 36.9))));
    for (const a of [-1.43, 1.43]) belfryLight(kit, high, a);
    for (const a of [-1.25, 0, 1.25]) kit.panel(high, rect(a - 0.16, 35.9, a + 0.16, 36.9), ["dark", "#2a2a28"], -0.12);
    if (!kit.far) {
      kit.slab(high, rect(-0.22, 23, 0.22, 31.5), 0, 0.3, dressed);
      kit.slab(high, rect(-3.6, 34.95, 3.6, 35.1), 0, 0.1, dressed);
      for (const a of [-1.43, 1.43]) kit.slab(high, rect(a - 0.45, 23.6, a + 0.45, 24.1), 0, 0.02, ["dark", "#3c3b38"], { bevel: 0 });
    }
    // The parapet steps up between the turrets to a carved cross.
    kit.slab(high, [[-core, 37.9], [core, 37.9], [core, 38.25], [2.3, 38.25], [2.3, 38], [1.7, 38], [1.7, 38.45], [-1.7, 38.45], [-1.7, 38], [-2.3, 38], [-2.3, 38.25], [-core, 38.25]], -0.4, 0.08, dressed, { back: true });
    if (!kit.far) {
      kit.slab(high, [[-0.7, 38.4], [0.7, 38.4], [0.45, 38.9], [0.6, 39.1], [0.25, 39.3], [0, 39.55], [-0.25, 39.3], [-0.6, 39.1], [-0.45, 38.9]], -0.35, 0, carved, { back: true });
    }
    const wall = middle.move(0, 0, lower);
    if (seen) {
      const small = [-2.8, -1.75, -0.58, 0.58, 1.75, 2.8].map((a) => lancet(kit, a, 9.95, 0.56, 1.6, { loop: arch(a, 9.95, 0.56, 1.6, "segment", kit.sides(8)), depth: 0.5, reveal: dressed, sill: undefined }));
      const eye = circle(0, 16.6, 2.02, kit.sides(52));
      const lights: Opening[] = front
        ? [...small, { loop: eye, depth: 0.7, reveal: dressed, glass: pane, frame: lead, frameWidth: 0.04 }, { loop: arch(0, 1.8, 4.2, 5.75, "pointed", kit.sides(28)), depth: 0.4, open: true, reveal: dressed }]
        : [-1.4, 1.4].map((a) => lancet(kit, a, 13.6, 0.9, 4.2, { reveal: dressed, depth: 0.5, rows: 4, sill: { finish: dressed } }));
      kit.wall(wall, rect(-lower, -1.5, lower, 21.4), pale, lights);
      if (front) {
        kit.band(wall, eye, 0.42, 0.66, 0, 0.22, dressed, { closed: true });
        kit.band(wall, eye, 0.18, 0.42, 0, 0.1, dressed, { closed: true });
        kit.band(wall, eye, 0, 0.18, -0.3, 0.02, carved, { closed: true });
        petals(kit, wall, 16.6, 2.0, -0.55);
        portal(kit, wall);
        kit.slab(wall, rect(-3.6, 9.0, 3.6, 9.3), 0, 0.22, dressed);
        kit.face([wall.at(-3.6, 9.3, 0.2), wall.at(3.6, 9.3, 0.2), wall.at(3.6, 9.9, 0), wall.at(-3.6, 9.9, 0)], dressed);
        kit.slab(wall, rect(-3.6, 11.85, 3.6, 12.05), 0, 0.14, dressed);
        if (!kit.far) {
          for (const s of [-1, 1])
            for (const y of [13.6, 19.7]) kit.slab(wall, [[s * 2.65 - 0.3, y + 0.7], [s * 2.65 - 0.3, y + 0.2], [s * 2.65, y - 0.1], [s * 2.65 + 0.3, y + 0.2], [s * 2.65 + 0.3, y + 0.7]], 0, 0.07, carved);
          row(-3.4, 3.4, 0.85, (a) => kit.slab(wall, rect(a - 0.13, 8.75, a + 0.13, 9), 0, 0.14, carved));
        }
      } else kit.slab(wall, rect(-3.6, 9.0, 3.6, 9.3), 0, 0.22, dressed);
      // The balcony on its corbels.
      kit.slab(wall, rect(-3.75, 21.2, 3.75, 21.6), -1.2, 0.42, dressed);
      if (!kit.far) row(-3.5, 3.5, 0.62, (a) => kit.slab(wall, rect(a - 0.14, 20.8, a + 0.14, 21.2), 0, 0.3, carved));
      balustrade(kit, wall, -3.75, 3.75, 21.6, 0.38);
      if (front) {
        kit.slab(wall, rect(-0.62, 21.2, 0.62, 23.7), 0, 0.5, dressed);
        saint(kit, wall, 0, 21.75, 2.05, 0.85, bronze);
        kit.lathe(wall.at(0, 20.2, 0.35), [[0.1, 0], [0.5, 0.6], [0.55, 1]], kit.sides(10), carved);
      }
    } else kit.wall(wall, rect(-lower, 14, lower, 21.4), pale);
    kit.face([wall.at(-lower, 21.5, 0), wall.at(lower, 21.5, 0), wall.at(lower, 21.5, -1.3), wall.at(-lower, 21.5, -1.3)], dressed);
    for (const s of [-1, 1]) {
      const a = s * 4.75;
      pier(kit, high, a, [[3.4, 2.95, 2.35], [14.9, 2.8, 2.2], [21.9, 2.65, 2.05], [30.6, 2.35, 1.95], [33.9, 1.95, 1.8], [35.6, 1.55, 1.6]], pale);
      if (!kit.far) kit.slab(high, rect(a - 1.2, 9.05, a + 1.2, 9.3), 0, 2.88, dressed);
      const top = high.at(a, 35.0, 0.95);
      spirelet(kit, top, 3.9, 0.3, carved);
      if (!seen) continue;
      saint(kit, high, a, 21.9, 1.75, 2.75);
      if (!front) continue;
      // Tall gabled niches with their saints on the front piers.
      const f = high.move(a, 0, 2.8);
      if (!kit.far) {
        kit.slab(f, [[-0.85, 10.6], [0.85, 10.6], [0.85, 13.5], [0, 14.9], [-0.85, 13.5]], 0, 0.12, dressed, { holes: [arch(0, 10.7, 1.05, 3.45, "pointed", kit.sides(14))], bevel: 0.03 });
        kit.panel(f, arch(0, 10.7, 1.05, 3.45, "pointed", kit.sides(14)), ["limestone", "#8f8c85"], 0.01);
      }
      saint(kit, f, 0, 10.7, 2.3, 0.35);
    }
  }
  for (const s of [-1, 1]) for (const t of [-1, 1]) lantern(kit, s * 4.45, axis + t * 4.45);
  kit.face(plot(-core, axis - core, core, axis + core).map(([u, v]): P3 => [u, 37.2, v]), felt);
}

function portal(kit: Kit, wall: Frame) {
  const n = kit.sides(28),
    floor = 1.8,
    inner = arch(0, floor, 4.2, 5.75, "pointed", n);
  // Stone orders step back towards the doors.
  kit.band(wall, inner, 0.6, 0.95, 0, 0.3, dressed);
  kit.panel(wall, inner, carved, -1.45);
  kit.rim(wall, inner, -1.5, 0.02, dressed, { inward: true });
  if (!kit.far) {
    kit.band(wall, inner, 0.0, 0.22, -0.2, 0.16, dressed);
    kit.band(wall, inner, 0.26, 0.5, -0.1, 0.22, carved);
    kit.band(wall, inner.slice(1, -1), -0.24, -0.04, -0.8, -0.25, dressed);
    kit.band(wall, inner.slice(1, -1), -0.46, -0.28, -1.2, -0.75, dressed);
  }
  for (const s of [-1, 1]) {
    kit.panel(wall, rect(s * 1.12 - 0.86, floor, s * 1.12 + 0.86, floor + 2.95), ["dark", "#201a18"], -1.44);
    door(kit, wall, s * 1.12, floor, 1.66, 2.8, -1.4, { leaves: 2, wood: red, lights: 0, panels: 3 });
    if (kit.far) continue;
    // Carved panels over the doors.
    kit.slab(wall, rect(s * 1.12 - 0.42, floor + 3.35, s * 1.12 + 0.42, floor + 4.25), -1.45, -1.32, dressed);
    kit.slab(wall, [[s * 1.12 - 0.22, floor + 4.05], [s * 1.12 - 0.22, floor + 3.7], [s * 1.12, floor + 3.45], [s * 1.12 + 0.22, floor + 3.7], [s * 1.12 + 0.22, floor + 4.05]], -1.32, -1.25, carved);
    if (kit.fine) kit.tube([wall.at(s * 0.3, floor + 2.95, -1.3), wall.at(s * 0.7, floor + 3.1, -1.28), wall.at(s * 1.12, floor + 3.28, -1.26), wall.at(s * 1.55, floor + 3.1, -1.28), wall.at(s * 1.95, floor + 2.95, -1.3)], 0.06, dressed, 6);
  }
  kit.slab(wall, rect(-0.26, floor, 0.26, floor + 3.3), -1.5, -1.15, dressed);
  kit.slab(wall, rect(-2.1, floor + 2.85, 2.1, floor + 3.12), -1.45, -1.25, dressed);
  saint(kit, wall, 0, floor + 3.5, 1.6, -1.05);
}

function entrance(kit: Kit) {
  const F = facing(0, axis + lower),
    floor = 1.8;
  const ground = kit.ground(0, 48) + 0.05,
    count = 10,
    rise = (floor - ground) / count;
  const stone: Finish = ["limestone", "#8f8c86"];
  kit.slab(F, rect(-3.7, -1.5, 3.7, floor), -1.6, 1.9, stone);
  kit.face([F.at(-3.7, floor, 1.9), F.at(3.7, floor, 1.9), F.at(3.7, floor, -1.6), F.at(-3.7, floor, -1.6)], stone);
  steps(kit, F.move(0, 0, 1.9), -3.7, 3.7, floor, count, rise, 0.34, stone, 0.22);
  for (const a of [-3.4, 3.4, 0]) handrail(kit, [F.at(a, floor, 1.6), F.at(a, floor, 1.9), F.at(a, ground, 1.9 + count * 0.34)], 0.92, iron, { every: 1.6, r: 0.026 });
}

/** The low aisles, with their own fronts beside the tower. */
function aisles(kit: Kit) {
  for (const s of [-1, 1]) {
    const out = 13.35,
      v0 = -1.7,
      v1 = 39.2,
      top = 13.9;
    const F = facing(s * 10.4, v1),
      half = 2.95;
    kit.wall(F, rect(-half - 0.4, -1.5, half, top), grey, [
      ...[-0.75, 0.75].map((a) => lancet(kit, a - s * 0.3, 9.3, 0.75, 1.5, { loop: arch(a - s * 0.3, 9.3, 0.75, 1.5, "flat") })),
      lancet(kit, -s * 0.3, 5, 1, 2.5),
      lancet(kit, -s * 0.3, 0.3, 0.8, 1.2, { loop: arch(-s * 0.3, 0.3, 0.8, 1.2, "flat") }),
    ]);
    kit.band(F, arch(-s * 0.3, 5, 1, 2.5, "pointed", kit.sides(14)), 0, 0.28, 0, 0.09, greyTrim);
    for (const y of [2.6, 4.35]) kit.slab(F, rect(-half, y, half, y + 0.22), 0, 0.12, greyTrim);
    const side = s < 0 ? between([s * out, v0], [s * out, v1]) : between([s * out, v1], [s * out, v0]);
    const l = v1 - v0,
      bays = 6;
    const tall = Array.from({ length: bays }, (_, i) => lancet(kit, ((i + 0.5) * l) / bays, 5, 2.1, 6, { columns: 2, rows: 5, depth: 0.5 }));
    const low = Array.from({ length: bays }, (_, i): Opening => lancet(kit, ((i + 0.5) * l) / bays, 0.35, 1.5, 1.4, { loop: arch(((i + 0.5) * l) / bays, 0.35, 1.5, 1.4, "flat"), columns: 2 }));
    kit.wall(side, rect(0, -1.5, l, top), grey, [...tall, ...low]);
    for (const o of tall) {
      kit.band(side, o.loop.slice(1, -1), 0, 0.3, 0, 0.1, greyTrim);
    }
    kit.slab(side, rect(0, 2.6, l, 2.85), 0, 0.12, greyTrim);
    row(0, l, l / bays, (a) => buttress(kit, side, Math.min(l - 0.6, Math.max(0.6, a)), 1.1, -1.5, [[3, 1.1], [8.5, 0.85], [12.6, 0.55]], grey, greyTrim), true);
    for (const [wall, a0, a1] of [[side, 0, l], [F, -half, half]] as const) {
      kit.slab(wall, rect(a0, top - 0.35, a1, top + 0.45), -0.35, 0.12, greyTrim, { back: true });
      kit.slab(wall, rect(a0, top + 0.45, a1, top + 0.6), -0.45, 0.24, trim);
    }
    // The corner piers of the front end in crocketed spirelets.
    buttress(kit, F, s * (half - 0.62), 1.2, -1.5, [[3, 1.15], [8.8, 0.9], [12.9, 0.6]], grey, greyTrim);
    spirelet(kit, [s * (out - 0.55), top + 0.5, v1 - 0.55], 3.2, 0.42, greyTrim);
    const p = (d: number, y: number, a: number) => side.at(a, y, d);
    kit.face([p(-0.35, top - 0.3, 0), p(-0.35, top - 0.3, l), p(-6.2, 14.75, l), p(-6.2, 14.75, 0)], felt);
    if (kit.fine) row(0, l, l / bays, (a) => kit.tube([p(-0.4, top - 0.22, a), p(-6, 14.8, a)], 0.06, trim, 5));
  }
}

function nave(kit: Kit) {
  const eave = 20,
    ridge = 24.9,
    half = 7.2;
  saddle(kit, facing(0, 0), half, eave, ridge, -29.2, 29.5, sheet, { over: 0.45, edge: trim, thick: 0.25, seams: 0.6 });
  for (const s of [-1, 1]) {
    for (const [v0, v1, bays] of [[-1.7, 30, 5], [-29.4, -13.7, 2]] as const) {
      const side = s < 0 ? between([s * half, v0], [s * half, v1]) : between([s * half, v1], [s * half, v0]);
      const l = v1 - v0;
      const lights = Array.from({ length: bays }, (_, i) => [-0.75, 0.75].map((a) => lancet(kit, ((i + 0.5) * l) / bays + a, 15.6, 0.95, 3.1, { rows: 3 }))).flat();
      kit.wall(side, rect(0, 10.5, l, eave), grey, lights);
      if (!kit.far) {
        for (const o of lights) kit.band(side, o.loop.slice(1, -1), 0, 0.2, 0, 0.08, greyTrim);
        row(0, l, l / bays, (a) => kit.slab(side, rect(a - 0.4, 14, a + 0.4, 19.4), 0, 0.35, grey), true);
      }
      kit.slab(side, rect(0, 19.45, l, 19.85), 0, 0.3, trim);
    }
  }
  const back = facing(0, -29.4, 180);
  const five: Opening[] = [0, -1.2, 1.2].map((a) => lancet(kit, a, 14.6, 0.85, a ? 2.4 : 3.2));
  kit.wall(back, [[-half, 8], [half, 8], [half, eave + 0.4], [0, ridge + 0.6], [-half, eave + 0.4]], grey, [...five, lancet(kit, 0, 21, 0.45, 1.5)]);
  kit.band(back, [[-half - 0.1, eave + 0.35], [0, ridge + 0.55], [half + 0.1, eave + 0.35]], 0, 0.22, -0.5, 0.16, trim);
  const gable = facing(0, 29.4);
  kit.wall(gable, [[-half, 14], [half, 14], [half, eave], [0, ridge], [-half, eave]], grey);
  if (!kit.far)
    for (const v of [22, 4, -20]) {
      kit.slab(facing(0, v, 90).move(0, 0, 3.4), [[-0.4, 22.3], [0.4, 22.3], [0, 23.3]], -1, 0.3, trim);
      kit.slab(facing(0, v, 270).move(0, 0, 3.4), [[-0.4, 22.3], [0.4, 22.3], [0, 23.3]], -1, 0.3, trim);
    }
}

function transept(kit: Kit) {
  const v = -7.7,
    half = 6,
    eave = 20,
    ridge = 24.7,
    out = 16.3;
  for (const s of [-1, 1]) {
    const wall = facing(s * out, v, s * 90);
    const group = [0, -1.75, 1.75].map((a) => lancet(kit, a, 9.6, 1.35, a ? 6.6 : 8, { columns: 2, rows: 6, depth: 0.55 }));
    const low = [-3, 0, 3].map((a) => lancet(kit, a, 4.4, 1.1, 2.4, { rows: 2 }));
    kit.wall(wall, [[-half, -1.5], [half, -1.5], [half, eave], [0, ridge + 0.4], [-half, eave]], grey, [...group, ...low, lancet(kit, 0, 20.6, 0.5, 1.6)]);
    for (const o of group) kit.band(wall, o.loop.slice(1, -1), 0, 0.3, 0, 0.1, greyTrim);
    for (const y of [2.6, 8.4]) kit.slab(wall, rect(-half, y, half, y + 0.25), 0, 0.12, greyTrim);
    kit.band(wall, [[-half - 0.2, eave - 0.1], [0, ridge + 0.45], [half + 0.2, eave - 0.1]], 0, 0.25, -0.5, 0.2, trim);
    if (!kit.far) cross(kit, wall.move(0, ridge + 0.6, -0.2), 1.6, trim, { span: 1 });
    for (const t of [-1, 1]) {
      buttress(kit, wall, t * (half - 0.6), 1.2, -1.5, [[3, 1.1], [10, 0.85], [17.6, 0.5]], grey, greyTrim);
      const side = facing(s * 7.2, v + t * half, t > 0 ? 0 : 180);
      const run = s * t * (out - 7.2);
      kit.wall(side, rect(Math.min(0, run), 8, Math.max(0, run), eave - 0.1), grey, [lancet(kit, run / 2, 15.6, 1, 3)]);
      kit.slab(side, rect(Math.min(0, run), 19.45, Math.max(0, run), 19.85), 0, 0.3, trim);
      const foot = facing(s * out, v + t * half, t > 0 ? 0 : 180);
      const back = -s * t * (out - 13.3);
      kit.wall(foot, rect(Math.min(0, back), -1.5, Math.max(0, back), 14), grey);
    }
    saddle(kit, facing(0, v, s * 90), half, eave, ridge, 0, out - 0.3, sheet, { over: 0.4, edge: trim, thick: 0.25, seams: 0.6 });
  }
}

/** Vestries on both sides of the choir and the long hall behind it. */
function hall(kit: Kit) {
  const sash = (a: number, y: number, w: number, h: number, columns = 1): Opening => lancet(kit, a, y, w, h, { loop: arch(a, y, w, h, "flat"), columns, rows: 2, frame: ["paint", "#c4c5c1"], glass: ["glass", "#262d31"] });
  for (const s of [-1, 1]) {
    const plan = s < 0 ? plot(-15.8, -29.5, -7, -13.6) : plot(7, -29.5, 16, -13.6);
    shell(kit, plan, -1.5, 11.2, grey, (i, l) => (i === 0 ? [] : Array.from({ length: Math.round(l / 3.2) }, (_, k) => (k + 0.5) * (l / Math.round(l / 3.2))).flatMap((a) => [sash(a, 1, 1.1, 2), sash(a, 5, 1.1, 2.2)])));
    flatRoof(kit, plan, 11.5, felt, trim, { parapet: 0.35, out: 0.1, h: 0.2 });
  }
  const [u0, u1, v0, v1] = [-10.4, 9.5, -58.4, -29.5];
  const middle = (u0 + u1) / 2,
    half = (u1 - u0) / 2;
  for (const s of [-1, 1]) {
    const u = s < 0 ? u0 : u1;
    const side = s < 0 ? between([u, v0], [u, v1]) : between([u, v1], [u, v0]);
    const l = v1 - v0,
      count = 8;
    kit.wall(side, rect(0, -1.5, l, 12), grey, Array.from({ length: count }, (_, i) => ((i + 0.5) * l) / count).flatMap((a) => [sash(a, 0.8, 1.2, 1.8), sash(a, 5.6, 1.4, 3, 2)]));
    kit.slab(side, rect(0, 4.2, l, 4.45), 0, 0.1, greyTrim);
    kit.slab(side, rect(0, 11.7, l, 12.1), -0.2, 0.18, trim);
  }
  const F = facing(middle, v0, 180);
  kit.wall(F, [[-half, -1.5], [half, -1.5], [half, 12.1], [0, 13.6], [-half, 12.1]], grey, [
    { loop: arch(0, 0.9, 5.4, 3.7, "segment", kit.sides(14)), depth: 0.7, open: true, reveal: greyTrim },
    ...[-3.1, -1.55, 1.55, 3.1].map((a) => sash(a, 6.6, 0.75, 1.6)),
    ...[-4.7, 4.7].map((a) => sash(a, 2.4, 0.7, 1.4)),
    ...[-7.9, 7.9].map((a) => sash(a, 6.6, 0.9, 1.6)),
  ]);
  kit.band(F, arch(0, 0.9, 5.4, 3.7, "segment", kit.sides(14)), 0, 0.45, 0, 0.14, greyTrim);
  kit.panel(F, arch(0, 0.9, 5.4, 3.7, "segment", kit.sides(14)), greyTrim, -0.7);
  for (const s of [-1, 1]) door(kit, F, s * 1.35, 0.9, 2.1, 2.7, -0.65, { leaves: 2, wood: red, lights: 0, panels: 3 });
  door(kit, F, -8, 0.4, 1.5, 2.5, 0.02, { leaves: 1, wood: red, lights: 0, panels: 3 });
  steps(kit, F, -3.4, 3.4, 0.9, 5, (0.9 - kit.ground(middle, v0 - 2.5)) / 5, 0.32, greyTrim);
  if (!kit.far) {
    kit.panel(F, arch(0, 6.4, 0.9, 2.3, "round", 12), ["limestone", "#7f7d77"], 0.01);
    kit.band(F, arch(0, 6.4, 0.9, 2.3, "round", 12), 0, 0.16, 0, 0.12, greyTrim);
  }
  saint(kit, F, 0, 6.5, 1.7, 0.35);
  kit.band(F, [[-half - 0.2, 12.05], [0, 13.6], [half + 0.2, 12.05]], 0, 0.24, -0.4, 0.18, trim);
  saddle(kit, facing(middle, 0), half, 12.05, 13.15, v0 + 0.3, v1, membrane, { over: 0.1, edge: trim, thick: 0.15 });
  kit.wall(facing(middle, v1 - 0.02), rect(-half, 8, half, 12), grey);
}

export const youville: Site = {
  name: "Église Saint-Alphonse-d'Youville",
  roofs: [112],
  origin: [-1136.193, -200.24],
  degrees: 114.303,
  radius: 62,
  build(kit) {
    tower(kit);
    entrance(kit);
    aisles(kit);
    nave(kit);
    transept(kit);
    hall(kit);
  },
};
