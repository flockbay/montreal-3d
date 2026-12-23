import type { Site } from "./index.ts";
import { arch, between, circle, facing, reach, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "./kit.ts";
import { box, door, handrail, mouldings, parapet, row, steps, vent, way } from "./parts.ts";

const wallStone: Finish = ["brick", "#949089"];
const cut: Finish = ["limestone", "#959390"];
const dark: Finish = ["limestone", "#7f7b74"];
const sash: Finish = ["metal", "#4d4f51"];
const pane: Finish = ["glass", "#74818b"];
const dim: Finish = ["glass", "#2b3338"];
const blind: Finish = ["glass", "#a9adab"];
const clear: Finish = ["glass", "#8ea09c"];
const fascia: Finish = ["metal", "#3b3d40"];
const steel: Finish = ["metal", "#8c9092"];
const iron: Finish = ["metal", "#2c2e30"];
const felt: Finish = ["gravel", "#8f948f"];
const paver: Finish = ["limestone", "#a39d90"];
const asphalt: Finish = ["gravel", "#696a6b"];
const lamp: Finish = ["paint", "#e9e6da"];

const base = -1.2;
// Window sills and heights of the five storeys of the wings.
const storeys: P2[] = [[3.75, 2.1], [7.45, 2.02], [11.35, 2.05], [15.2, 2.1], [19.93, 1.97]];
const [belt, ledge, cornice, deck, wingTop] = [6.4, 18.95, 23.25, 23.2, 24.7];

const chance = (n: number) => Math.abs((Math.sin(n * 91.7 + 1.3) * 9973.7) % 1);
const lit = (n: number): Finish => (chance(n) < 0.5 ? pane : chance(n) < 0.68 ? blind : dim);

/** Double hung sashes centred on the places given, one above the other on every storey. */
const sashes = (at: number[], w: number, seed: number, from = 0, to = storeys.length): Opening[] =>
  storeys.slice(from, to).flatMap(([y, h], k) =>
    at.map((a, i): Opening => ({
      loop: rect(a - w / 2, y, a + w / 2, y + h),
      depth: 0.32,
      glass: lit(seed + i * 5 + k * 23),
      frame: sash,
      frameWidth: 0.07,
      rows: 2,
      bar: 0.08,
      sill: { finish: cut, out: 0.1, h: 0.18 },
    })),
  );

/** The outline of the right wing from the centre around its end to the rear. The left one is its mirror. */
const wing: P2[] = [[10.2, 3.9], [35.4, 3.9], [37, 3.72], [38.5, 3.1], [39.35, 3.95], [43.05, 0.25], [42.25, -0.6], [42.85, -2.0], [43, -3.6], [43, -13.1], [10.4, -13.1]];
const singles = [12.1, 14.8, 18.2, 21.5, 24.9];
const pairs = [29.15, 30.4, 33.5, 34.8];

/** The wings: five storeys of grey stone, with two ledges, a cornice and a balustrade. */
function wings(kit: Kit) {
  for (const s of [-1, 1]) {
    const line: P2[] = s > 0 ? wing : wing.map(([u, v]): P2 => [-u, v]).reverse();
    line.slice(1).forEach((q, i) => {
      const p = line[i],
        l = reach(p, q),
        k = s > 0 ? i : wing.length - 2 - i;
      const wall = between(p, q);
      const place = (list: number[]) => list.map((a) => (s > 0 ? a : l - a));
      const at =
        k === 0 ? place([...singles, ...pairs].map((u) => u - 10.2))
        : k === 4 ? place([1.95, 3.3])
        : k === 8 ? place([1.2, 2.45, 6.1, 7.35])
        : k === 9 ? place([2.4, 3.65, 7, 10.5, 14.1, 17.7, 21.3, 24.9, 28.5, 31.2])
        : [];
      kit.wall(wall, rect(0, base, l, wingTop - 0.2), wallStone, sashes(at, k === 4 ? 0.85 : 1.15, 100 * k + s * 40));
      if (k === 0 || k === 9) {
        // Piers and balusters take turns on the roof edge.
        const piers = Math.round(l / 4.3);
        for (let n = 0; n <= piers; n++) kit.block(wall, Math.min(l - 0.4, Math.max(0.4, (l * n) / piers)), 0.75, 23.75, wingTop + 0.12, -0.35, 0.16, cut);
      }
      if (kit.fine) row(0.1, l - 0.1, 0.42, (a) => kit.block(wall, a, 0.17, 23.8, 24.45, 0, 0.09, cut, 0));
    });
    kit.course(line, belt, mouldings.string(0.2, 0.3), dark);
    kit.course(line, ledge, [[0, 0], [0.12, 0.05], [0.2, 0.22], [0.42, 0.3], [0.42, 0.48], [0, 0.6]], dark);
    kit.course(line, cornice, [[0, -0.2], [0.14, -0.12], [0.3, 0.1], [0.62, 0.2], [0.62, 0.42], [0, 0.55]], dark);
    kit.course(line, base, [[0.1, 0], [0.1, 3.05], [0, 3.15]], cut);
    parapet(kit, line, deck, wingTop - 0.22, dark, cut, { thick: 0.35, out: 0.1, h: 0.22 });
    const flat = line.map(([u, v]): P3 => [u, deck, v]);
    kit.face(flat, felt);
  }
}

/** The glass storey set back on the roof of each wing, with its dark roof edge and machines. */
function penthouse(kit: Kit, s: number) {
  const [a, b, front, back] = [10.4, 37.8, -1.7, -12.6];
  const [u0, u1] = s > 0 ? [a, b] : [-b, -a];
  const plan: P2[] = [[u0, front], [u1, front], [u1, back], [u0, back]];
  plan.forEach((p, i) => {
    const q = plan[(i + 1) % 4],
      l = reach(p, q),
      wall = between(p, q);
    kit.panel(wall, rect(0, deck, l, 25.8), clear);
    if (!kit.far) row(0, l, 1.35, (x, n) => kit.block(wall, x, n % 6 ? 0.06 : 1.1, deck, 25.8, 0, 0.06, n % 6 ? sash : cut, 0), true);
  });
  const o = 0.7;
  const eave: P2[] = [[u0, front + o], [u1 + (s > 0 ? o : 0), front + o], [u1 + (s > 0 ? o : 0), back - 0.3], [u0 - (s < 0 ? o : 0), back - 0.3]];
  if (s < 0) eave[0][0] -= o;
  kit.course(eave, 25.8, [[-0.75, 0], [0, 0], [0, 0.45], [-0.2, 0.45]], fascia, { closed: true });
  kit.face(eave.map(([u, v]): P3 => [u, 26.24, v]), ["gravel", "#a2a8a6"]);
  if (kit.far) return;
  for (const [u, n] of [[15.6, 3], [27.5, 2], [32.5, 3]])
    for (let i = 0; i < n; i++)
      for (const v of [-10.8, -8.8]) {
        box(kit, [s * (u + i * 1.25), 26.24, v], [0.95, 0.95, 0.95], steel, { bevel: 0.04 });
        kit.lathe([s * (u + i * 1.25), 27.19, v], [[0.38, 0], [0.38, 0.06], [0, 0.03]], kit.sides(12), iron, { soft: false });
      }
  for (const [u, v] of [[22, -6], [25, -11], [35.5, -5]]) vent(kit, s * u, 26.24, v, steel, 0.7, 0.18);
  // Screens and planters of the terraces in front.
  for (const u of [17.2, 24.4, 31.6]) {
    kit.slab(between([s * u - 0.05, -1.7], [s * u + 0.05, -1.7]), rect(0, deck, 0.1, 25), 0, 4.4, clear, { bevel: 0 });
    box(kit, [s * (u + 2.4), deck, 2.6], [1.8, 0.7, 0.6], fascia);
    box(kit, [s * (u + 2.4), deck + 0.7, 2.6], [1.6, 0.35, 0.45], ["boards", "#5d6b3f"], { bevel: 0.1 });
  }
}

const [half, face] = [11.3, 11.2];
const [attic, atticTop] = [26.5, 27.55];

/** The tall middle: two more storeys over the portico, with a gable and square shoulders. */
function middle(kit: Kit) {
  const front = facing(0, face);
  const upper = (a: number, y: number, h: number, w = 0.85): Opening => ({
    loop: rect(a - w / 2, y, a + w / 2, y + h), depth: 0.3, glass: lit(a * 7 + y), frame: sash, rows: 2, bar: 0.08,
  });
  const two = [-4.65, -3.45, -0.6, 0.6, 3.45, 4.65];
  // Below the ledge the wall stands behind the columns.
  const bays: Opening[] = [];
  for (const [y, h] of [[6.05, 3.0], [10.75, 2.75], [14.95, 2.35]] as P2[]) {
    for (const s of [-1, 1]) bays.push({ loop: rect(s * 4.05 - 1.25, y + 0.55, s * 4.05 + 1.25, y + h), depth: 0.3, glass: pane, frame: ["paint", "#c4c1b8"], columns: 2, rows: 2, bar: 0.1 });
    bays.push({ loop: rect(-1.35, y, 1.35, y + h), depth: 0.35, glass: dim, frame: ["paint", "#c4c1b8"], columns: 3, rows: 3, bar: 0.1 });
    for (const s of [-1, 1]) bays.push({ loop: rect(s * 9.95 - 0.4, y + 1, s * 9.95 + 0.4, y + 2.4), depth: 0.3, glass: dim, frame: sash });
  }
  kit.wall(front, rect(-half, base, half, 19.4), wallStone, bays);
  kit.wall(front, rect(-half, 19.4, half, atticTop - 0.2), wallStone, [
    ...two.map((a) => upper(a, 20.1, 1.85)),
    ...[-8.6, -7.4, 7.4, 8.6].map((a) => upper(a, 20.1, 1.85)),
    ...two.map((a) => upper(a, 23.9, 1.8)),
  ]);
  // Pilasters, the ledge between the two storeys and framed panels.
  for (const a of [-10.75, -5.75, 5.75, 10.75]) kit.block(front, a, 0.95, 19.6, 23.2, 0, 0.32, cut);
  if (!kit.far) for (const a of [-2.05, 2.05]) kit.block(front, a, 0.9, 19.6, 22.9, 0, 0.12, cut);
  for (const [a, b] of [[-half, -10], [-6.4, 6.4], [10, half]]) kit.course([[a, face], [b, face]], 22.95, [[0, 0], [0.2, 0.08], [0.42, 0.16], [0.42, 0.36], [0, 0.5]], dark);
  const frame = (wall: Frame, a: number) => {
    if (kit.far) return;
    const ring = [rect(a - 1.35, 24.0, a + 1.35, 25.9), rect(a - 1.2, 24.15, a + 1.2, 25.75)];
    kit.slab(wall, ring[0], 0, 0.07, cut, { holes: [ring[1]], bevel: 0.01 });
    kit.block(wall, a, 1.5, 23.75, 24.0, 0, 0.12, cut);
    kit.block(wall, a, 2.9, 22.95, 23.2, 0, 0.22, dark);
  };
  for (const s of [-1, 1]) frame(front, s * 8.4);
  // The gable stands a little in front.
  kit.slab(front, [[-5.2, 25.95], [5.2, 25.95], [5.2, 26.45], [0, 28.95], [-5.2, 26.45]], -0.5, 0.18, wallStone, { back: true });
  kit.slab(front, [[-3.4, 26.5], [3.4, 26.5], [0, 28.1]], 0.18, 0.2, cut, { bevel: 0 });
  for (const s of [-1, 1]) {
    const run = Math.hypot(5.9, 2.85),
      slope = Math.atan2(2.85, 5.9);
    const c = Math.cos(slope), k = Math.sin(slope);
    const p = (along: number, up: number): P2 => [s * (-5.9 + along * c - up * k), 26.2 + along * k + up * c];
    const plank = [p(0, 0), p(run, 0), p(run, 0.42), p(0, 0.42)];
    kit.slab(front, s > 0 ? plank : plank.reverse(), -0.6, 0.55, dark, { bevel: 0.05, back: true });
  }
  kit.block(front, 0, 1.15, 28.9, 29.75, -0.75, 0.35, cut, 0.05);
  kit.block(front, 0, 0.85, 29.75, 30.15, -0.6, 0.2, cut, 0.05);
  kit.block(front, 0, 1.2, 30.15, 31.25, -0.75, 0.35, dark, 0.14);
  if (!kit.far) kit.block(front, 0, 0.08, 31.25, 31.9, -0.24, -0.16, iron, 0);

  for (const s of [-1, 1]) {
    const mirror = (p: P2, q: P2) => (s > 0 ? between(p, q) : between([-q[0], q[1]], [-p[0], p[1]]));
    const side = mirror([half, face], [half, 5]),
      l = 6.2;
    kit.wall(side, rect(0, base, l, atticTop - 0.2), wallStone, [
      ...sashes([3.1], 0.95, 700 + s, 0, 4),
      upper(2.45, 20.1, 1.85), upper(3.75, 20.1, 1.85),
    ]);
    frame(side, 3.1);
    for (const a of [0.45, l - 0.45]) kit.block(side, a, 0.9, 19.6, 23.2, 0, 0.3, cut);
    kit.wall(mirror([half, 5], [10.2, 5]), rect(0, base, 1.1, atticTop - 0.2), wallStone);
    kit.wall(mirror([10.2, 5], [10.2, 3.9]), rect(0, base, 1.1, atticTop - 0.2), wallStone, sashes([0.55], 0.62, 720 + s));
    kit.wall(mirror([10.4, 3.9], [10.4, -13.1]), rect(0, deck, 17, atticTop - 0.2), wallStone);
  }
  // At the rear the windows run up beside a tall strip of glass.
  const rear = facing(0, -13.1, 180);
  kit.wall(rear, rect(-10.4, base, 10.4, atticTop - 0.2), wallStone, [
    ...sashes([-8.4, -5, 5, 8.4], 1.15, 760),
    ...[-8.4, -5, 5, 8.4].map((a) => upper(a, 23.9, 1.8, 1.1)),
    { loop: rect(-2.6, 2, 2.6, 21.5), depth: 0.2, glass: clear, frame: sash, columns: 4, rows: 10, bar: 0.07 },
    upper(-0.75, 23.9, 1.8, 1.1), upper(0.75, 23.9, 1.8, 1.1),
  ]);
  kit.course([[10.4, -13.1], [-10.4, -13.1]], ledge, [[0, 0], [0.2, 0.22], [0.42, 0.3], [0.42, 0.48], [0, 0.6]], dark);
  kit.slab(rear, [[-5.2, 26.3], [5.2, 26.3], [0, 28.8]], -0.5, 0.2, wallStone, { back: true });

  const around: P2[] = [[-10.4, -13.1], [-10.2, 3.9], [-10.2, 5], [-half, 5], [-half, face], [half, face], [half, 5], [10.2, 5], [10.2, 3.9], [10.4, -13.1]];
  const low = around.slice(2, 8);
  kit.course(low, belt, mouldings.string(0.2, 0.3), dark);
  kit.course(around, atticTop - 0.75, [[0, 0], [0.12, 0.05], [0.24, 0.24], [0.55, 0.34], [0.55, 0.55], [0, 0.66]], dark);
  parapet(kit, around, attic, atticTop - 0.15, dark, cut, { closed: true, thick: 0.4, out: 0.08, h: 0.16 });
  kit.face(around.map(([u, v]): P3 => [u, attic, v]), felt);
  for (const side of [low.slice(0, 3), low.slice(3)]) kit.course(side, ledge, [[0, -0.55], [0.12, -0.5], [0.12, 0], [0.3, 0.22], [0.62, 0.3], [0.62, 0.5], [0, 0.7]], dark);
  if (kit.far) return;
  for (const [u, v, w, h, d] of [[-5.2, 0.5, 2.6, 1.3, 4], [5.0, 0.5, 2.6, 1.3, 4], [0, -9.5, 4.6, 1.7, 3], [0, 3.5, 1.4, 0.9, 6], [6.5, -8, 2, 1.1, 2]]) box(kit, [u, attic, v], [w, h, d], steel, { bevel: 0.05 });
  for (const [u, v] of [[-7.6, -4], [8, 7], [-3, 8], [3, -5]]) vent(kit, u, attic, v, steel, 0.8, 0.2);
}

const porch = 5.9;

/** An Ionic column on its square pedestal. */
function pillar(kit: Kit, u: number, v: number) {
  const foot = 8.0,
    head = 17.3,
    r = 0.62;
  box(kit, [u, base, v], [1.66, foot - base - 0.18, 1.7], cut);
  box(kit, [u, foot - 0.18, v], [1.78, 0.18, 1.8], cut);
  if (kit.far) {
    box(kit, [u, foot, v], [1.1, head - foot, 1.1], cut, { bevel: 0 });
    return;
  }
  kit.lathe(
    [u, foot, v],
    [[r * 1.32, 0], [r * 1.36, 0.12], [r * 1.28, 0.24], [r * 1.08, 0.3], [r * 1.12, 0.42], [r, 0.52], [r * 0.98, 3], [r * 0.86, head - foot - 0.75], [r * 0.95, head - foot - 0.68], [r * 0.88, head - foot - 0.6], [r * 1.1, head - foot - 0.32]],
    kit.sides(24),
    cut,
  );
  box(kit, [u, head - 0.2, v], [1.55, 0.2, 1.4], cut);
  // Scrolls on both sides of the capital.
  for (const s of [-1, 1]) {
    const roll = facing(u + s * 0.62, v, 0, head - 0.5);
    kit.slab(roll, circle(0, 0, 0.3, kit.sides(14)), -0.62, 0.62, cut, { bevel: 0.03, back: true });
  }
}

/** Six giant columns, the balconies between them and the long stair. */
function portico(kit: Kit) {
  const depth = 15.35,
    w = 8.9;
  const front = facing(0, depth);
  for (const u of [-7.75, -6.1, -2.05, 2.05, 6.1, 7.75]) pillar(kit, u, 14.45);
  // The entablature over the columns.
  const line: P2[] = [[-w, face], [-w, depth], [w, depth], [w, face]];
  kit.course(line, 17.3, [[-1.7, 0], [0, 0], [0, 0.5], [0.07, 0.52], [0.07, 1.3], [0.3, 1.5], [0.3, 1.62], [0.75, 1.75], [0.75, 2.1], [0, 2.35]], cut);
  kit.course(line, 19.6, [[0, 0], [0, 0.35], [-1.2, 0.4]], cut);
  kit.face([[-w, 19.7, depth], [w, 19.7, depth], [w, 19.7, face], [-w, 19.7, face]], felt);
  kit.face([[-w, 17.7, face], [w, 17.7, face], [w, 17.7, depth], [-w, 17.7, depth]], dark);
  // The porch floor on its stone base with a small arched door on either side.
  kit.face([[-w, porch, depth], [w, porch, depth], [w, porch, face], [-w, porch, face]], paver);
  for (const s of [-1, 1]) {
    const side = facing(s * w, (face + depth) / 2, s * 90);
    const loop = arch(0, 1.75, 1.15, 2.5, "segment", kit.sides(8));
    kit.wall(side, rect(-2.075, base, 2.075, porch), wallStone, [{ loop, depth: 0.6, open: true }]);
    kit.panel(side, loop, dim, -0.55);
    kit.slab(side, rect(-2.075, porch - 0.3, 2.075, porch), 0, 0.12, cut);
    handrail(kit, [[s * 8.75, porch, 13.3], [s * 8.75, porch, 11.4]], 1.05, iron, { bars: 0.13 });
  }
  // Balconies hang between the columns on two storeys.
  for (const y of [10.45, 14.65]) {
    kit.slab(facing(0, face), rect(-6.1, y - 0.28, 6.1, y), 0, 2.5, cut, { bevel: 0.03 });
    kit.face([[-6.1, y, face + 2.5], [6.1, y, face + 2.5], [6.1, y, face], [-6.1, y, face]], paver);
    kit.face([[-6.1, y - 0.28, face], [6.1, y - 0.28, face], [6.1, y - 0.28, face + 2.5], [-6.1, y - 0.28, face + 2.5]], cut);
    handrail(kit, [[-6, y, face], [-6, y, face + 2.42], [6, y, face + 2.42], [6, y, face]], 1.0, iron, { bars: 0.14, every: 2 });
    if (kit.fine) for (const a of [-5.4, -2.05, 2.05, 5.4]) kit.block(facing(0, face), a, 0.35, y - 0.75, y - 0.28, 0, 1.3, cut, 0.08);
  }
  // The stair, between stepped cheek walls that carry the lamps.
  const ground = kit.ground(0, 24) + 0.03;
  const count = 24;
  steps(kit, front, -7.1, 7.1, porch, count, (porch - ground) / count, 0.355, paver);
  for (const s of [-1, 1]) {
    const cheek = facing(s * 8, depth, s * 90);
    const shape: P2[] = [[0, base], [4.2, base], [4.2, 3.95], [2.5, 4.75], [1.2, porch + 0.35], [0, porch + 0.35]];
    const outer = s > 0 ? shape.map(([a, b]): P2 => [-a, b]).reverse() : shape;
    kit.slab(cheek.move(0, 0, -0.9), outer, 0, 1.8, cut, { back: true, bevel: 0.04 });
    box(kit, [s * 8.3, base, 20.6], [2.6, 3.9 - base, 2.2], cut);
    box(kit, [s * 8.3, 3.9, 20.6], [2.8, 0.25, 2.4], cut);
    if (!kit.far) {
      const at = (y: number, o = 0): P3 => [s * 8.3 + o, y, 20.6];
      kit.lathe(at(4.15), [[0.34, 0], [0.3, 0.25], [0.16, 0.5], [0.12, 0.9], [0.09, 3.1], [0.16, 3.2], [0, 3.25]], kit.sides(12), iron);
      for (const o of [-0.5, 0, 0.5]) {
        const y = o ? 7.35 : 7.6;
        if (o) kit.tube([at(7.15), at(7.05, o * 0.7), at(7.35, o)], 0.035, iron, 6);
        kit.lathe(at(y, o), Array.from({ length: 8 }, (_, i): P2 => [0.21 * Math.sin((Math.PI * i) / 7), 0.21 - 0.21 * Math.cos((Math.PI * i) / 7)]), kit.sides(14), lamp);
      }
    }
    // The foot of the stair spreads beyond the lamps.
    const spread = facing(s * 8.3, 21.7);
    steps(kit, spread, -1.3, 1.3, ground + 0.9, 6, 0.15, 0.36, paver);
  }
  for (const u of [-2.4, 2.4]) handrail(kit, [[u, porch, depth + 0.2], [u, ground, depth + count * 0.355]], 0.95, steel, { every: 1.7 });
  const doors = facing(0, face);
  if (!kit.far) door(kit, doors, 0, porch, 1.9, 2.3, -0.3, { wood: sash, lights: 0.9, panels: 0, glass: pane });
}

/** Steel galleries at the back, with glass railings. */
function galleries(kit: Kit) {
  for (const y of [6.2, 10.25, 14.35]) {
    const rear = facing(0, -13.1, 180);
    kit.slab(rear, rect(-27.3, y - 0.22, 27.3, y), 0, 2.4, steel, { bevel: 0 });
    kit.face([[-27.3, y, -13.1], [27.3, y, -13.1], [27.3, y, -15.5], [-27.3, y, -15.5]], paver);
    if (kit.far) continue;
    kit.slab(rear, rect(-27.3, y + 0.08, 27.3, y + 1.05), 2.32, 2.36, clear, { bevel: 0, back: true });
    row(-27.3, 27.3, 5.46, (a) => kit.block(rear, a, 0.16, y - 4, y, 2.15, 2.31, steel, 0), true);
  }
  // Frames of the sun shades stand over the back of the roof.
  if (kit.far) return;
  for (const s of [-1, 1])
    row(11.5, 37.5, 2.6, (u) => kit.tube([[s * u, 26.3, -12.4], [s * u, 26.3, -14.6], [s * u, 23.5, -13.2]], 0.05, steel, 4), true);
}

/** The forecourt, the half circle of the drive and the glass rails along the sunken gardens. */
function forecourt(kit: Kit) {
  if (!kit.far)
    for (const s of [-1, 1]) {
      const y = 1.75;
      for (const [p, q] of [[[12.4, 9.4], [35.5, 9.4]], [[35.5, 9.4], [35.5, 4]]] as [P2, P2][]) {
        const wall = s > 0 ? between(p, q) : between([-q[0], q[1]], [-p[0], p[1]]);
        const l = reach(p, q);
        kit.slab(wall, rect(0, y, l, y + 1.1), -0.02, 0.02, ["glass", "#93aaa5"], { bevel: 0, back: true });
        kit.slab(wall, rect(0, -0.6, l, y), -0.15, 0.1, cut);
        row(0, l, 1.9, (a) => kit.block(wall, a, 0.05, y, y + 1.12, -0.05, 0.05, steel, 0), true);
      }
      if (kit.fine) row(37, 41, 1.1, (u) => kit.lathe([s * u, 1.5, 7.2], [[0.5, 0], [0.62, 0.5], [0.4, 0.95], [0, 1.05]], 7, ["boards", "#59623c"]));
    }
  const arc: P2[] = [[-33.5, 45.5], [-29.5, 38], [-24, 32.8], [-17, 29.4], [-9, 27.9], [0, 27.6], [9, 27.9], [17, 29.4], [24, 32.8], [29.5, 38], [33.5, 45.5]];
  way(kit, arc, 5.4, asphalt, { lift: 0.09 });
  way(kit, [[-8.6, 25.6], [8.6, 25.6]], 5.6, paver, { lift: 0.13 });
  for (const u of [-5.9, -2, 2, 5.9]) way(kit, [[u, 31], [u, 42]], 0.7, paver, { lift: 0.08 });
}

function build(kit: Kit) {
  wings(kit);
  for (const s of [-1, 1]) penthouse(kit, s);
  middle(kit);
  portico(kit);
  galleries(kit);
  forecourt(kit);
}

export const sourds: Site = {
  name: "Institut des sourds",
  roofs: [224],
  origin: [9.862, 1040.417],
  degrees: -147.25,
  radius: 60,
  build,
};
