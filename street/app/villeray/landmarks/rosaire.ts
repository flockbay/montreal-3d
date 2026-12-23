import type { Site } from "./index.ts";
import {
  arch,
  around,
  between,
  circle,
  facing,
  rect,
  type Finish,
  type Frame,
  type Kit,
  type Opening,
  type P2,
  type P3,
} from "./kit.ts";
import {
  buttress,
  column,
  corbels,
  cross,
  door,
  figure,
  flatRoof,
  handrail,
  letters,
  mouldings,
  pave,
  plot,
  row,
  saddle,
  shell,
  steps,
  windows,
} from "./parts.ts";

const rock: Finish = ["rockface", "#898885"];
const stone: Finish = ["ashlar", "#91908d"];
const dressed: Finish = ["limestone", "#93928f"];
const patina: Finish = ["copper", "#66a898"];
// Broad roofs have weathered duller than the towers.
const roofing: Finish = ["copper", "#719b8d"];
const verdigris: Finish = ["limestone", "#5c9b8b"];
// Higher up the stone has darkened.
const sooty: Finish = ["ashlar", "#817e7c"];
const worn: Finish = ["limestone", "#85817e"];
const washed: Finish = ["ashlar", "#87998f"];
const bronze: Finish = ["paint", "#4a6f63"];
const wood: Finish = ["boards", "#814d21"];
const iron: Finish = ["metal", "#1c1d1e"];
const pane: Finish = ["leaded", "#2c3b46"];
const clear: Finish = ["glass", "#1d272c"];
const felt: Finish = ["gravel", "#65625c"];

const middle = -10.4;
const front = 20;

/** Both towers rise alike as far as their belfries. */
function tower(
  kit: Kit,
  u: number,
  v: number,
  half: number,
  top: number,
  hidden: number,
) {
  const bottom = -1.5;
  const body = half - 0.35;
  for (const { wall, turn } of around(u, v, body * 2, body * 2)) {
    const slits: Opening[] = [];
    if (turn !== hidden && turn !== 180) {
      const slit = { depth: 0.42, reveal: stone, frame: bronze, glass: pane, frameWidth: 0.05 };
      for (const a of [-1.15, 0, 1.15])
        slits.push({ ...slit, loop: arch(a, 17.1, 0.62, 1.55, "flat") });
      slits.push(
        { ...slit, loop: arch(0, 13.1, 0.72, 2.65, "round", 12) },
        { ...slit, loop: arch(0, 9.05, 0.72, 2.95, "flat") },
        { ...slit, loop: arch(0, 6, 0.75, 1.5, "flat") },
        { ...slit, loop: arch(0, 1.6, 0.8, 1.1, "flat"), glass: clear },
      );
    }
    kit.wall(wall, rect(-body, bottom, body, 19.2), rock, slits);
    if (slits.length) {
      kit.band(wall, arch(0, 14.9, 0.72, 0.85, "round", 12), 0.02, 0.5, 0, 0.1, stone);
      if (!kit.far) {
        kit.slab(wall, rect(-0.62, 12, 0.62, 13.1), 0, 0.05, stone);
        for (const s of [-1, 1])
          kit.slab(wall, rect(s * 1.4 - 0.8, 14.9, s * 1.4 + 0.8, 15.06), 0, 0.12, dressed);
        kit.slab(wall, rect(-1.75, 16.86, 1.75, 17.1), 0, 0.12, dressed);
      }
    }
    // Broad piers at the corners lean back in three stages.
    for (const s of [-1, 1])
      buttress(kit, wall, s * (body - 0.72), 1.5, bottom, [[4.6, 0.62], [9.7, 0.46], [19.2, 0.34]], stone, washed, 0.06);
    corbels(kit, wall, -body + 1.6, body - 1.6, 19.3, 0.72, [0.26, 0.4, 0.3], dressed);
  }
  const square = (h: number) => plot(u - h, v - h, u + h, v + h);
  kit.course(square(body), 4.45, mouldings.string(0.36, 0.34), stone, { closed: true });
  kit.course(square(body), 18.85, mouldings.string(0.4, 0.45), dressed, { closed: true });
  kit.course(square(body + 0.12), 19.3, mouldings.cornice(0.55, 0.78), dressed, { closed: true });
  // The attic under the belfry, with three roundels a side and a copper apron.
  const attic = half - 0.2;
  shell(kit, square(attic), 19.9, 22.3, stone);
  for (const { wall } of around(u, v, attic * 2, attic * 2)) {
    for (const s of [-1, 1])
      kit.slab(wall, rect(s * (attic - 0.62) - 0.72, 20.05, s * (attic - 0.62) + 0.72, 22.3), 0, 0.12, washed);
    if (kit.far) continue;
    for (const a of [-1.05, 0, 1.05]) {
      kit.band(wall, circle(a, 20.95, 0.4, kit.sides(24)), 0, 0.12, 0, 0.1, dressed, { closed: true });
      kit.slab(wall, circle(a, 20.95, 0.33, kit.sides(24)), 0, 0.05, dressed);
    }
    corbels(kit, wall, -1.75, 1.75, 21.95, 0.5, [0.24, 0.34, 0.16], dressed);
    kit.slab(wall, rect(-attic, 21.95, attic, 22.12), 0, 0.16, dressed);
  }
  kit.course(square(attic), 22.1, [[0, 0], [0.2, 0.04], [0.2, 0.16], [-0.35, 0.82]], washed, { closed: true });
  belfry(kit, u, v, half - 0.42, 22.75, top);
}

/** Two open arches on each side between clustered columns. */
function belfry(kit: Kit, u: number, v: number, half: number, y: number, top: number) {
  const spring = top - 2.55,
    wide = half * 0.62,
    at = half * 0.38;
  for (const { wall } of around(u, v, half * 2, half * 2)) {
    const holes = [-at, at].map((a) => ({
      loop: arch(a, y + 0.35, wide, spring - y - 0.35 + wide / 2, "round", kit.sides(20)),
      depth: 0.75,
      open: true,
      reveal: worn,
    }));
    kit.wall(wall, rect(-half, y - 0.5, half, top - 0.6), sooty, holes);
    // The inside of the wall, dark behind the openings.
    kit.panel(inner(wall, 0.75), rect(-half, y - 0.5, half, top - 0.6), ["limestone", "#4a4742"], 0, holes.map(({ loop }) => loop.map(([a, b]): P2 => [-a, b]).reverse()));
    for (const { loop } of holes) {
      kit.band(wall, loop.slice(1, -1), 0.0, 0.2, 0, 0.12, worn);
      kit.band(wall, loop.slice(1, -1), 0.24, 0.44, 0, 0.2, worn);
    }
    const foot = y + 0.35,
      tall = spring - foot;
    const post = (a: number, d: number, r = 0.15) => {
      const p = wall.at(a, foot, d);
      column(kit, p, tall, r, worn);
    };
    for (const s of [-1, 1]) {
      post(s * (at + wide / 2 + 0.12), 0.06);
      if (kit.fine) post(s * (at + wide / 2 + 0.05), -0.3);
      kit.slab(wall, rect(s * (half - 0.3) - 0.3, y, s * (half - 0.3) + 0.3, top - 0.75), 0, 0.16, sooty);
      kit.lathe(wall.at(s * half * 0.985, y, -0.02), [[0.17, 0], [0.17, top - 0.8 - y]], kit.sides(12), worn);
    }
    post(-0.13, 0.06);
    post(0.13, 0.06);
    if (kit.fine) post(0, -0.4, 0.17);
    kit.slab(wall, rect(-half, y - 0.05, half, foot), -0.3, 0.2, worn);
    corbels(kit, wall, -half + 0.5, half - 0.5, top - 0.55, 0.85, [0.24, 0.36, 0.26], worn);
  }
  const square = plot(u - half, v - half, u + half, v + half);
  kit.course(square, top - 0.75, mouldings.cornice(0.5, 0.75), worn, { closed: true });
  // Floor and ceiling of the bell chamber, and one great bell.
  for (const [h, up] of [[y + 0.1, true], [top - 0.7, false]] as const) {
    const p = square.map(([a, b]): P3 => [a, h, b]);
    kit.face(up ? p : p.reverse(), ["limestone", "#57544e"]);
  }
  if (!kit.far) {
    const b = y + 1.3;
    kit.lathe([u, b, v], [[0.85, 0], [0.8, 0.1], [0.62, 0.45], [0.5, 0.95], [0.38, 1.15], [0, 1.25]], kit.sides(24), ["metal", "#5a4a2e"]);
    kit.block(facing(u, v), 0, half * 2, b + 1.25, b + 1.5, -0.15, 0.15, ["boards", "#4a3a2a"]);
  }
  kit.face(square.map(([a, b]): P3 => [a, top, b]), patina);
}
const inner = (wall: Frame, d: number) => wall.move(0, 0, -d).turn(180);

/** Colonnettes under a ringed copper cone, one on each corner of a tower. */
function pinnacle(kit: Kit, u: number, v: number, y: number, h: number) {
  const shaft = h * 0.5,
    r = 0.5;
  kit.lathe([u, y, v], [[r * 0.62, 0], [r * 0.62, shaft]], kit.sides(12), worn);
  if (!kit.far)
    for (let i = 0; i < 8; i++) {
      const t = (i * Math.PI) / 4;
      column(kit, [u + r * 0.8 * Math.sin(t), y, v + r * 0.8 * Math.cos(t)], shaft, 0.12, worn, { plain: true });
    }
  kit.lathe([u, y + shaft, v], [[r, 0], [r * 1.35, 0.06], [r * 1.35, 0.2], [r * 1.18, 0.24]], kit.sides(20), verdigris);
  const cone: P2[] = [];
  const rings = kit.far ? 3 : 7,
    tall = h - shaft - 0.24;
  for (let i = 0; i < rings; i++) {
    const t = i / rings,
      w = r * 1.3 * (1 - t ** 1.35);
    cone.push([w, t * tall], [w * 0.93, (t + 0.45 / rings) * tall], [w * 0.86, (t + 0.96 / rings) * tall]);
  }
  cone.push([0.05, tall], [0.09, tall + 0.08], [0, tall + 0.2]);
  kit.lathe([u, y + shaft + 0.24, v], cone, kit.sides(20), verdigris, { soft: false });
}

/** An eight-sided stage between two heights with ribs on its edges and a gabled light on every side. */
function octagon(
  kit: Kit,
  u: number,
  v: number,
  y0: number,
  y1: number,
  r0: number,
  r1: number,
  lights: { y: number; w: number; h: number; every?: number } | undefined,
) {
  const k = 1 / Math.cos(Math.PI / 8);
  kit.lathe([u, y0, v], [[r0 * k, 0], [r1 * k, y1 - y0]], 8, patina, { flat: true, phase: 22.5 });
  const lean = (r0 - r1) / (y1 - y0);
  const reach = (y: number) => r0 - lean * (y - y0);
  if (!kit.far)
    for (let i = 0; i < 8; i++) {
      const t = ((i + 0.5) * Math.PI) / 4;
      const p = (y: number): P3 => [u + reach(y) * k * Math.sin(t), y, v + reach(y) * k * Math.cos(t)];
      kit.tube([p(y0), p(y1)], 0.07, verdigris, 6);
    }
  for (let i = 0; i < 8; i++) {
    const wall = facing(u, v, i * 45);
    const tan = Math.tan(Math.PI / 8);
    // Flat ribs give each side its panels.
    if (kit.fine)
      for (const s of [-0.52, 0.52]) {
        const p = (y: number, d = 0) => wall.at(s * reach(y) * tan, y, reach(y) + d);
        kit.tube([p(y0 + 0.1), p(y1 - 0.1)], 0.045, verdigris, 5);
      }
    if (!lights || i % (lights.every ?? 1)) continue;
    const { y, w, h } = lights;
    const d = reach(y) + 0.1;
    const f = wall.move(0, 0, d);
    const gable: P2[] = [[-w / 2, y], [w / 2, y], [w / 2, y + h * 0.78], [0, y + h], [-w / 2, y + h * 0.78]];
    kit.slab(f, gable, -0.1 - lean * h - 0.15, 0.06, verdigris, { bevel: 0.02 });
    if (kit.far) continue;
    const slot = arch(0, y + h * 0.1, w * 0.42, h * 0.62, "round", kit.sides(10));
    kit.panel(f, slot, ["dark", "#1b2a26"], 0.065);
    kit.band(f, slot, 0, w * 0.08, 0.05, 0.11, verdigris, { bevel: 0.01 });
    kit.band(f, [[-w * 0.62, y + h * 0.7], [0, y + h * 1.0], [w * 0.62, y + h * 0.7]], 0, 0.09, -0.3, 0.14, verdigris, { bevel: 0.01 });
    kit.lathe(f.at(0, y + h + 0.05, 0.02), [[0.05, 0], [0.09, 0.09], [0.03, 0.18], [0, 0.34]], 8, verdigris);
  }
}
function belt(kit: Kit, u: number, v: number, y: number, r: number, out: number, h: number) {
  const k = 1 / Math.cos(Math.PI / 8);
  kit.lathe(
    [u, y, v],
    [[r, 0], [r + out * 0.35, 0.05 * h], [r + out * 0.35, h * 0.42], [r + out, h * 0.62], [r + out, h * 0.86], [r + out * 0.1, h * 1.12]].map(([a, b]) => [a * k, b] as P2),
    8,
    verdigris,
    { flat: true, phase: 22.5, soft: false },
  );
  if (kit.fine)
    for (let i = 0; i < 8; i++) {
      const wall = facing(u, v, i * 45).move(0, 0, r + out * 0.3);
      const half = r * Math.tan(Math.PI / 8);
      row(-half, half, 0.24, (a) => kit.block(wall, a, 0.09, y + h * 0.4, y + h * 0.66, 0, out * 0.5, verdigris, 0));
    }
}

function spire(kit: Kit, u: number, v: number, y: number) {
  kit.lathe([u, y, v], [[3.5, 0], [3.35, 0.1], [3.1, 0.55]], 8, patina, { flat: true, phase: 22.5 });
  octagon(kit, u, v, y + 0.3, 35.35, 2.85, 2.2, { y: y + 1.0, w: 1.15, h: 3.5 });
  belt(kit, u, v, 35.1, 2.2, 0.42, 0.95);
  octagon(kit, u, v, 36, 40.95, 2.05, 1.55, { y: 36.5, w: 0.86, h: 2.6 });
  belt(kit, u, v, 40.8, 1.55, 0.4, 0.95);
  octagon(kit, u, v, 41.7, 44.7, 1.42, 1.18, { y: 42, w: 0.56, h: 1.9 });
  belt(kit, u, v, 44.5, 1.18, 0.36, 0.65);
  octagon(kit, u, v, 45.1, 50.5, 1.05, 0.6, undefined);
  belt(kit, u, v, 50.3, 0.6, 0.26, 0.45);
  octagon(kit, u, v, 50.7, 55.4, 0.55, 0.2, undefined);
  kit.lathe([u, 55.3, v], [[0.2, 0], [0.34, 0.15], [0.2, 0.3], [0.42, 0.62], [0.42, 0.8], [0.16, 1.1], [0.05, 1.3]], kit.sides(16), ["metal", "#5b4a35"]);
  cross(kit, facing(u, v, 0, 56.5), 2.5, ["metal", "#4d3b2c"], { t: 0.07, span: 1.35, ring: 0.36 });
}

function dome(kit: Kit, u: number, v: number, y: number) {
  const k = 1 / Math.cos(Math.PI / 8);
  octagon(kit, u, v, y, 32.75, 2.62, 2.42, { y: y + 0.65, w: 1.1, h: 3.3 });
  belt(kit, u, v, 32.5, 2.42, 0.46, 0.75);
  const curve: P2[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = (i / 8) * 1.42;
    curve.push([2.55 * Math.cos(t) * k, 33.25 + 4.35 * Math.sin(t)]);
  }
  // Copper sheets lap down the dome in rings.
  curve.forEach(([r, h], i) => {
    if (!i) return;
    const [r0, h0] = curve[i - 1];
    kit.lathe([u, 0, v], [[r0, h0], [r + 0.02, h + 0.03], [r - 0.05, h + 0.03]], 8, patina, { flat: true, phase: 22.5, soft: false });
  });
  for (let i = 0; i < 8; i += 2) {
    const f = facing(u, v, i * 45).move(0, 0, 2.36);
    kit.slab(f, [[-0.55, 33.3], [0.55, 33.3], [0.55, 35.2], [0, 35.9], [-0.55, 35.2]], -1.3, 0.12, verdigris);
    if (kit.far) continue;
    kit.panel(f, arch(0, 33.7, 0.42, 1.4, "round", 10), ["dark", "#1b2a26"], 0.13);
    kit.band(f, arch(0, 33.7, 0.42, 1.4, "round", 10), 0, 0.09, 0.1, 0.18, verdigris, { bevel: 0.01 });
    kit.band(f, [[-0.68, 35.1], [0, 35.95], [0.68, 35.1]], 0, 0.1, -1.3, 0.2, verdigris, { bevel: 0.01 });
  }
  kit.lathe([u, 37.35, v], [[0.75, 0], [0.6, 0.35], [0.42, 0.9], [0.55, 1.1], [0.55, 1.3], [0.36, 1.45], [0.34, 1.9]], 8, verdigris, { flat: true, phase: 22.5 });
  figure(kit, facing(u, v, 0, 39.15), 3.05, verdigris, { child: true, crown: true });
}

function gable(kit: Kit) {
  const F = facing(middle, front);
  const half = 5.45;
  const roofline: P2[] = [[-half, 20.3], [half, 20.3], [half, 23.15], [0, 26.2], [-half, 23.15]];
  const niches = [
    { a: 0, y: 22.05, w: 1.15, h: 2.6 },
    { a: -1.95, y: 21.75, w: 1, h: 2.05 },
    { a: 1.95, y: 21.75, w: 1, h: 2.05 },
    { a: -3.85, y: 21, w: 1, h: 2 },
    { a: 3.85, y: 21, w: 1, h: 2 },
  ].map((n) => ({ ...n, loop: arch(n.a, n.y, n.w, n.h, "round", kit.sides(16)) }));
  kit.panel(F, roofline, sooty, 0, niches.map((n) => n.loop).map((l) => [...l].reverse()));
  for (const { a, y, w, h, loop } of niches) {
    const deep = Math.abs(a) > 3 ? 0.16 : 0.62;
    kit.rim(F, loop, -deep, 0, sooty, { inward: true });
    kit.panel(F, loop, sooty, -deep);
    kit.band(F, loop.slice(1, -1), 0.04, 0.34, 0, 0.14, worn);
    if (kit.far) continue;
    for (const s of [-1, 1])
      column(kit, F.at(a + s * (w / 2 + 0.14), y - 0.02, 0.08), h - w / 2, 0.1, worn);
    kit.slab(F, rect(a - w / 2 - 0.35, y - 0.16, a + w / 2 + 0.35, y), -deep, 0.26, worn);
    if (Math.abs(a) > 3) continue;
    const bottom = 20.75;
    kit.slab(F, rect(a - w / 2 - 0.2, bottom, a + w / 2 + 0.2, y - 0.16), 0, 0.08, ["limestone", "#a59e92"]);
    kit.band(F, circle(a, (bottom + y - 0.16) / 2, 0.34, 20), -0.06, 0.05, 0.08, 0.16, ["limestone", "#a59e92"], { closed: true, bevel: 0.02 });
    figure(kit, F.move(a, y, -0.12), a ? 1.7 : 2.25, ["metal", "#3d5a4c"], a ? {} : { arms: "raised" });
  }
  for (const s of [-1, 1])
    kit.slab(F, rect(s * (half - 0.55) - 0.55, 20.4, s * (half - 0.55) + 0.55, 23.1), 0, 0.16, sooty);
  // The copper coping steps out over its own stone moulding.
  const line: P2[] = [[-half - 0.2, 23.02], [0, 26.12], [half + 0.2, 23.02]];
  kit.band(F, line, -0.28, 0, -0.7, 0.22, worn);
  kit.band(F, line, 0, 0.2, -0.75, 0.32, verdigris);
  for (const s of [-1, 1]) {
    const wall = facing(middle + s * half, front, s * 90);
    kit.wall(wall, rect(-0.75, 20, 0.75, 23.2), sooty);
    kit.slab(F, rect(s * half - 0.45, 23.05, s * half + 0.45, 23.42), -0.7, 0.36, verdigris);
    if (!kit.far) kit.lathe(F.at(s * half, 23.4, -0.15), [[0.22, 0], [0.16, 0.12], [0.24, 0.35], [0.16, 0.52], [0, 0.66]], 14, verdigris);
    // The low copper roofs between the gable and the towers.
    const u0 = s < 0 ? -17.3 : -4.95,
      u1 = s < 0 ? -15.85 : -3.5;
    kit.block(facing(0, front), (u0 + u1) / 2, u1 - u0, 20.5, 22.45, -1.4, -0.1, patina, 0.05);
  }
  kit.block(F, 0, 0.7, 26.15, 26.75, -0.42, 0.1, verdigris);
  cross(kit, F.move(0, 26.7, -0.16), 1.85, verdigris, { t: 0.13, span: 1.75, at: 0.54, flare: 0.5 });
  if (kit.fine)
    for (const [x, y] of [[-0.42, 0.56], [0.42, 0.56], [-0.42, 1.42], [0.42, 1.42]] as P2[])
      kit.block(F.move(x, 26.7 + y, -0.16), 0, 0.2, -0.1, 0.1, -0.06, 0.06, verdigris, 0.01);
}

function portal(kit: Kit) {
  const F = facing(middle, front);
  const floor = 3.4;
  // The arched wall around the three doors stands a little proud.
  const great = arch(0, floor, 2.5, 4.35, "round", kit.sides(28));
  const small = [-3.55, 3.55].map((a) => arch(a, floor, 1.3, 3.7, "round", kit.sides(18)));
  for (const [loop, w, a] of [[great, 2.5, 0], [small[0], 1.3, -3.55], [small[1], 1.3, 3.55]] as [P2[], number, number][]) {
    const spring = a ? 6.45 : 6.5;
    kit.slab(F, rect(a - w / 2, spring - 0.42, a + w / 2, spring), -0.72, -0.3, dressed);
    kit.panel(F, arch(a, spring, w, w / 2, "round", kit.sides(28)), ["limestone", "#a39c8c"], -0.62);
    door(kit, F, a, floor, w, spring - 0.42 - floor, -0.68, {
      leaves: a ? 1 : 2,
      wood,
      lights: 0.36,
      round: true,
      panels: 2,
    });
    if (kit.fine) relief(kit, F.move(a, spring, -0.6), w / 2 - 0.12, !a);
  }
  const outer = great.slice(1, -1);
  kit.band(F, outer, 0.02, 0.3, -0.5, 0.16, dressed);
  kit.band(F, outer, 0.34, 0.62, 0, 0.34, dressed);
  // The white arch that carries the name.
  kit.band(F, arch(0, 6.55, 2.5, 1.2, "round", kit.sides(28)).slice(1, -1), 0.7, 1.12, 0.3, 0.4, ["paint", "#cfd6d3"], { bevel: 0.01 });
  letters(kit, F, "NOTRE-DAME DU ROSAIRE", 0, 6.5, 0.27, 0.4, ["paint", "#4f8f80"], { bend: 2.03, weight: 0.14, spacing: 0.2, width: 0.86 });
  for (const loop of small) {
    kit.band(F, loop.slice(1, -1), 0.02, 0.26, -0.3, 0.12, dressed);
    kit.band(F, loop.slice(1, -1), 0.3, 0.56, 0, 0.26, dressed);
  }
  for (const s of [-1, 1]) {
    for (const [a, d, r] of [[1.45, 0.2, 0.19], [1.86, 0.28, 0.21], [2.32, 0.2, 0.17], [2.72, 0.08, 0.15], [4.38, 0.1, 0.16]])
      column(kit, F.at(s * a, floor, d), 3.02, r, dressed);
    if (!kit.far) {
      kit.slab(F, rect(s > 0 ? 1.25 : -2.95, 6.42, s > 0 ? 2.95 : -1.25, 6.66), -0.3, 0.56, dressed);
      kit.slab(F, rect(s > 0 ? 4.1 : -4.65, 6.42, s > 0 ? 4.65 : -4.1, 6.66), -0.3, 0.42, dressed);
      // Lanterns beside the great door.
      const p = F.at(s * 2.12, 6.05, 0.62);
      lantern(kit, p, 0.75);
      kit.tube([F.at(s * 2.12, 6.4, 0.5), F.at(s * 2.12, 6.95, 0.62), p.map((c, i) => c + (i === 1 ? 0.75 : 0)) as P3], 0.03, iron);
    }
  }
}
/** Three figures and rays under the arch. */
function relief(kit: Kit, frame: Frame, r: number, full: boolean) {
  const f: Finish = ["limestone", "#b0a68f"];
  for (let i = 0; i <= 14; i++) {
    const t = (Math.PI * (i + 0.5)) / 15,
      w = 0.06 * r;
    const dir: P2 = [Math.cos(t), Math.sin(t)];
    const p = (l: number, s: number): P2 => [dir[0] * l * r - dir[1] * s * w, dir[1] * l * r + dir[0] * s * w];
    kit.slab(frame, [p(0.55, -1), p(0.97, -1.7), p(0.97, 1.7), p(0.55, 1)], 0, 0.05, f, { bevel: 0.012 });
  }
  const people = full ? [[0, 0.95, 0], [-0.58, 0.66, 14], [0.58, 0.66, -14]] : [[0, 0.8, 0]];
  for (const [a, h, turn] of people)
    figure(kit, frame.move(a * r, 0.03, 0.04).turn(turn), h * r, f, { child: !a && full });
}
function lantern(kit: Kit, [u, y, v]: P3, h: number) {
  const r = h * 0.2;
  kit.lathe([u, y, v], [[r * 0.3, 0], [r, h * 0.12]], 6, iron, { flat: true });
  kit.lathe([u, y, v], [[r * 0.95, h * 0.12], [r * 1.15, h * 0.62]], 6, ["paint", "#b9b08a"], { flat: true });
  kit.lathe([u, y, v], [[r * 1.4, h * 0.62], [r * 0.9, h * 0.8], [r * 0.2, h * 0.9], [r * 0.15, h]], 6, iron, { flat: true });
  if (kit.fine)
    for (let i = 0; i < 6; i++) {
      const t = ((i + 0.0) * Math.PI) / 3;
      kit.tube([[u + r * 0.95 * Math.sin(t), y + h * 0.12, v + r * 0.95 * Math.cos(t)], [u + r * 1.17 * Math.sin(t), y + h * 0.62, v + r * 1.17 * Math.cos(t)]], 0.012, iron, 4);
    }
}
/** A tall iron stand that carries five lanterns. */
function candelabrum(kit: Kit, [u, y, v]: P3) {
  if (kit.far) return;
  for (let i = 0; i < 6; i++) {
    const t = (i * Math.PI) / 3,
      p = (r: number, h: number): P3 => [u + r * Math.sin(t), y + h, v + r * Math.cos(t)];
    kit.tube([p(0.2, 0), p(0.12, 0.5), p(0.13, 1.4), p(0.24, 2.3)], 0.022, iron, 5);
  }
  if (kit.fine) row(0.2, 2.2, 0.32, (h) => kit.lathe([u, y + h, v], [[0.14, 0], [0.16, 0.02], [0.14, 0.04]], 12, iron));
  kit.lathe([u, y + 2.3, v], [[0.24, 0], [0.28, 0.05], [0.1, 0.12]], 12, iron);
  for (const [a, b] of [[0.42, 0], [-0.42, 0], [0, 0.42], [0, -0.42]]) {
    kit.tube([[u, y + 2.25, v], [u + a * 0.7, y + 2.2, v + b * 0.7], [u + a, y + 2.45, v + b]], 0.022, iron, 5);
    lantern(kit, [u + a, y + 2.42, v + b], 0.62);
  }
  lantern(kit, [u, y + 2.7, v], 0.72);
}

function parvis(kit: Kit) {
  const F = facing(middle, front);
  const granite: Finish = ["limestone", "#83817b"];
  const foot = Math.min(kit.ground(middle, 28), kit.ground(middle - 4, 28)) + 0.05;
  const floor = 3.4,
    landing = 1.3,
    count = 21,
    upper = 9,
    lower = count - upper,
    tread = 0.33,
    rise = (floor - foot) / count,
    mid = floor - upper * rise,
    out = landing + upper * tread,
    half = 4.55;
  kit.slab(F, rect(-half - 1, -1.5, half + 1, floor), -0.2, landing, granite);
  kit.face([F.at(-half, floor, landing), F.at(half, floor, landing), F.at(half, floor, -0.7), F.at(-half, floor, -0.7)], granite);
  steps(kit, F.move(0, 0, landing), -half, half, floor, upper, rise, tread, granite);
  const spread = 0.24;
  const wide = half + 0.9;
  kit.slab(F, rect(-wide, -1.5, wide, mid), 0, out + 0.45, granite);
  kit.face([F.at(-wide, mid, out + 0.45), F.at(wide, mid, out + 0.45), F.at(wide, mid, landing), F.at(-wide, mid, landing)], granite);
  steps(kit, F.move(0, 0, out + 0.45), -wide, wide, mid, lower, rise, tread, granite, spread);
  for (const s of [-1, 1]) {
    const a = s * (half + 0.5);
    // A curled cheek falls from the wall to the pier that carries the lamp.
    const shape: P2[] = [[0, -1], [0, floor + 1.05], [0.7, floor + 1.02], [1.1, floor + 0.8]];
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      shape.push([1.1 + (out - 1.5) * t, floor + 0.8 - (floor - mid - 0.25) * t - 0.16 * Math.sin(t * Math.PI)]);
    }
    shape.push([out - 0.35, -1]);
    for (const side of [-1, 1]) {
      const wall = facing(middle + a + side * 0.42, front, side * 90);
      kit.panel(wall, shape.map(([d, y]): P2 => [-side * d, y]), dressed);
    }
    for (let i = 1; i + 2 < shape.length; i++) {
      const [d0, y0] = shape[i],
        [d1, y1] = shape[i + 1];
      const p = (x: number, y: number, d: number) => F.at(a + x, y, d);
      const nose = 0.09;
      kit.face([p(-0.5, y1 + nose, d1), p(0.5, y1 + nose, d1), p(0.5, y0 + nose, d0), p(-0.5, y0 + nose, d0)], dressed);
      for (const x of [-0.5, 0.5]) {
        const edge = [p(x, y1 - nose, d1), p(x, y0 - nose, d0), p(x, y0 + nose, d0), p(x, y1 + nose, d1)];
        kit.face(x > 0 ? edge : edge.reverse(), dressed);
      }
    }
    const top = mid + 1.35;
    kit.block(F, a, 1.35, -1.2, top, out - 0.75, out + 0.75, dressed, 0.04);
    kit.block(F, a, 1.55, top, top + 0.2, out - 0.85, out + 0.85, dressed, 0.05);
    candelabrum(kit, F.at(a, top + 0.2, out));
    // Low walls fan out along the ends of the wide flight.
    const from = F.at(s * (wide + 0.1), 0, out + 0.75),
      to = F.at(s * (wide + lower * spread + 0.35), 0, out + 0.45 + lower * tread + 0.3);
    const ends: P2[] = s > 0 ? [[to[0], to[2]], [from[0], from[2]]] : [[from[0], from[2]], [to[0], to[2]]];
    const wall = between(ends[0], ends[1]),
      l = Math.hypot(ends[1][0] - ends[0][0], ends[1][1] - ends[0][1]);
    const high = mid + 0.55,
      low = foot + 0.4;
    const lean: P2[] = s > 0 ? [[0, -1.5], [l, -1.5], [l, high], [0, low]] : [[0, -1.5], [l, -1.5], [l, low], [0, high]];
    kit.slab(wall, lean, -0.2, 0.2, dressed, { back: true, bevel: 0.03 });
    const cap = lean.slice(2);
    kit.band(wall, [cap[1], cap[0]], 0, 0.14, -0.28, 0.28, dressed);
    const at = (x: number, y: number) => wall.at(x, y, 0);
    handrail(kit, [at(cap[1][0], cap[1][1] + 0.1), at(cap[0][0], cap[0][1] + 0.1)], 0.42, iron, { every: 1.6, r: 0.028 });
    const rail = (x: number, start: number, end: number, y0: number, y1: number) =>
      handrail(kit, [F.at(x, y0, start), F.at(x, y1, end)], 0.92, iron, { every: 1.5, r: 0.028 });
    rail(s * 1.75, landing + 0.1, out, floor, mid);
    rail(s * 2.6, out + 0.5, out + 0.45 + lower * tread, mid, foot);
  }
}

function centre(kit: Kit) {
  const F = facing(middle, front);
  const half = 6.95;
  const great = arch(0, 10.45, 3.7, 6.8, "round", kit.sides(36));
  const holes: P2[][] = [
    arch(0, 3.4, 2.5, 4.35, "round", kit.sides(28)),
    arch(-3.55, 3.4, 1.3, 3.7, "round", kit.sides(18)),
    arch(3.55, 3.4, 1.3, 3.7, "round", kit.sides(18)),
  ];
  const narrow = [-6.15, 6.15].flatMap((a): Opening[] =>
    [[12, 1.2], [5.2, 1.3]].map(([y, h]) => ({
      loop: arch(a, y, 0.6, h, "flat"),
      depth: 0.35,
      frame: bronze,
      glass: pane,
      reveal: stone,
    })),
  );
  kit.wall(F, rect(-half, -1.5, half, 19.3), rock, [
    {
      loop: great,
      depth: 0.75,
      reveal: dressed,
      frame: bronze,
      glass: pane,
      border: 0.42,
      columns: 4,
      rows: 5,
      bar: 0.06,
      frameWidth: 0.09,
    },
    ...narrow,
    ...holes.map((loop): Opening => ({ loop, depth: 0.7, open: true, reveal: dressed })),
  ]);
  const curve = great.slice(1, -1);
  kit.band(F, great, 0.02, 0.36, -0.35, 0.12, dressed);
  kit.band(F, curve, 0.95, 1.5, 0, 0.16, stone);
  kit.band(F, curve, 1.5, 1.72, 0, 0.28, dressed);
  if (!kit.far) {
    for (const s of [-1, 1]) {
      column(kit, F.at(s * 2.55, 10.35, 0.12), 5.1, 0.13, dressed);
      kit.slab(F, rect(s > 0 ? 3.35 : -4.35, 15.1, s > 0 ? 4.35 : -3.35, 15.32), 0, 0.2, dressed);
      kit.slab(F, rect(s * 3.6 - 0.36, 17.6, s * 3.6 + 0.36, 18.3), 0, 0.1, dressed);
    }
    corbels(kit, F, -2.75, 2.75, 9.5, 0.92, [0.3, 0.55, 0.5], dressed);
  }
  kit.slab(F, rect(-3.05, 9.48, 3.05, 9.72), 0, 0.72, dressed);
  kit.face([F.at(-3, 9.72, 0.7), F.at(3, 9.72, 0.7), F.at(2.7, 10.4, 0), F.at(-2.7, 10.4, 0)], dressed);
  for (const s of [-1, 1])
    buttress(kit, F, s * 4.85, 1.25, -1.5, [[4.6, 0.78], [16.9, 0.6], [19.3, 0.36]], stone, washed, 0.03);
  const across = between([middle - half, front], [middle + half, front]);
  corbels(kit, across, 2.7, half * 2 - 2.7, 19.35, 0.8, [0.26, 0.4, 0.3], dressed);
  const u = (a: number) => middle + a;
  const jog = 0.42;
  const line: P2[] = [
    [u(-half), front], [u(-5.55), front], [u(-5.55), front + jog], [u(-4.15), front + jog], [u(-4.15), front],
    [u(4.15), front], [u(4.15), front + jog], [u(5.55), front + jog], [u(5.55), front], [u(half), front],
  ];
  kit.course(line, 19.3, mouldings.cornice(0.5, 0.78), dressed);
  kit.face([F.at(-half, 20.1, 0.4), F.at(half, 20.1, 0.4), F.at(half, 20.45, 0), F.at(-half, 20.45, 0)], washed);
  portal(kit);
  gable(kit);
}

function nave(kit: Kit) {
  const eave = 19.9,
    half = 9.05;
  const base = facing(middle, 0);
  saddle(kit, base, half, eave, 25.85, -38.4, 19.4, roofing, { over: 0.6, edge: verdigris, thick: 0.3 });
  const hood: Finish = stone;
  for (const s of [-1, 1]) {
    const u = middle + s * half;
    for (const [v0, v1, count] of [[-14.8, 14.2, 5], [-38, -29.2, 1]] as const) {
      const wall = s < 0 ? between([u, v0], [u, v1]) : between([u, v1], [u, v0]);
      const l = v1 - v0;
      const lights = windows(0.4, l - 0.4, count, 11.6, count > 1 ? 2.1 : 0.8, count > 1 ? 5.4 : 3.6, "round", {
        depth: 0.55,
        reveal: stone,
        glass: pane,
        frame: bronze,
        columns: count > 1 ? 3 : 1,
        rows: 5,
        frameWidth: 0.1,
        sill: { finish: dressed },
      }, kit.sides(20));
      kit.wall(wall, rect(0, 8, l, 19.6), rock, lights);
      if (count > 1) {
        for (const o of lights) {
          kit.band(wall, o.loop.slice(1, -1), 0.3, 0.72, 0, 0.12, hood);
          kit.band(wall, o.loop.slice(1, -1), 0.72, 0.9, 0, 0.22, dressed);
        }
        row(0.4, l - 0.4, (l - 0.8) / count, (a) => {
          kit.slab(wall, rect(a - 0.55, 8, a + 0.55, 19.3), 0, 0.26, stone, { bevel: 0.04 });
        }, true);
        if (!kit.far)
          row(0.4, l - 0.4, (l - 0.8) / count, (a) => {
            const w = (l - 0.8) / count;
            for (const t of [-1, 1])
              kit.slab(wall, rect(a + t * (w / 2 - 0.55) - 0.62 + (t > 0 ? 0.15 : 0), 15.75, a + t * (w / 2 - 0.55) + 0.62 - (t > 0 ? 0 : 0.15), 15.93), 0, 0.14, dressed, { bevel: 0.02 });
          });
      }
      corbels(kit, wall, 0, l, 19.75, 0.62, [0.22, 0.34, 0.45], verdigris);
      kit.slab(wall, rect(0, 19.2, l, 19.42), 0, 0.14, dressed);
    }
    // The low aisle leans against the nave.
    const out = middle + s * 12.85,
      v0 = -14.8,
      v1 = s < 0 ? 13.8 : 14.5;
    const wall = s < 0 ? between([out, v0], [out, v1]) : between([out, v1], [out, v0]);
    const l = v1 - v0;
    const low = windows(0.8, l - 0.8, 7, 1.2, 1.15, 2.3, "flat", { depth: 0.4, reveal: stone, columns: 2, rows: 3, frame: bronze, sill: { finish: dressed } });
    const high = windows(0.8, l - 0.8, 7, 5, 1, 2, "round", { depth: 0.4, reveal: stone, glass: pane, columns: 2, rows: 2, frame: bronze, sill: { finish: dressed } }, kit.sides(14));
    kit.wall(wall, rect(0, -2.5, l, 8.4), rock, [...low, ...high]);
    kit.slab(wall, rect(0, 4.25, l, 4.5), 0, 0.12, dressed);
    kit.slab(wall, rect(0, 8.0, l, 8.45), 0, 0.3, verdigris);
    const p = (d: number, y: number, a: number) => wall.at(a, y, d);
    kit.face([p(0.4, 8.42, 0), p(0.4, 8.42, l), p(-3.85, 10, l), p(-3.85, 10, 0)], roofing);
    if (!kit.far) kit.slab(wall.move(0, 0, -3.8), rect(0, 9.85, l, 10.15), 0, 0.12, verdigris);
  }
}

function transept(kit: Kit) {
  const v = -22,
    half = 7.05;
  for (const s of [-1, 1]) {
    const wall = facing(middle + s * 16.35, v, s * 90);
    const eave = 19.95;
    const face: P2[] = [[-half, -2.5], [half, -2.5], [half, eave], [0, 24.5], [-half, eave]];
    const rose = circle(0, 15.4, 2.15, kit.sides(44));
    const slits = [-5.5, 5.5].map((a): Opening => ({ loop: arch(a, 13.4, 0.4, 2.2, "round", 8), depth: 0.35, reveal: stone, glass: pane }));
    const low = [-4.6, -2.3, 2.3, 4.6].map((a): Opening => ({ loop: arch(a, 1.2, 1.2, 2.4, "flat"), depth: 0.42, reveal: stone, frame: bronze, columns: 2, rows: 3, sill: { finish: dressed } }));
    kit.wall(wall, face, rock, [
      { loop: rose, depth: 0.7, reveal: dressed, glass: pane, frame: bronze, columns: 3, rows: 3, bar: 0.08, frameWidth: 0.12 },
      ...slits,
      ...low,
      { loop: arch(0, 22, 0.35, 1.3, "round", 8), depth: 0.3, reveal: stone, glass: ["dark", "#141414"] },
    ]);
    kit.band(wall, rose, 0.02, 0.62, 0, 0.2, stone, { closed: true });
    // A second arch frames the round window and rests on a string course.
    const over = arch(0, 11.2, 6.1, 8.0, "round", kit.sides(36));
    kit.band(wall, over, 0.05, 0.68, 0, 0.16, stone);
    kit.band(wall, over.slice(1, -1), 0.68, 0.86, 0, 0.28, dressed);
    for (const t of [-1, 1]) {
      kit.slab(wall, rect(t > 0 ? 3.75 : -6, 15.95, t > 0 ? 6 : -3.75, 16.15), 0, 0.2, dressed);
      buttress(kit, wall, t * (half - 0.7), 1.4, -2.5, [[4.4, 0.7], [11, 0.5], [18.9, 0.3]], stone, washed, 0.05);
      const side = facing(middle + s * 9, v + t * half, t > 0 ? 0 : 180);
      const run = s * t * 7.35;
      kit.wall(side, rect(Math.min(0, run), 8, Math.max(0, run), eave - 0.2), stone);
      corbels(kit, side, Math.min(0, run), Math.max(0, run), eave - 0.15, 0.62, [0.22, 0.34, 0.45], verdigris);
    }
    kit.slab(wall, rect(-half, 4.35, half, 4.6), 0, 0.14, dressed);
    const line: P2[] = [[-half - 0.35, eave - 0.1], [0, 24.62], [half + 0.35, eave - 0.1]];
    kit.band(wall, line, -0.3, 0, -0.5, 0.18, dressed);
    kit.band(wall, line, 0, 0.18, -0.55, 0.3, verdigris);
    for (const t of [-1, 1]) kit.slab(wall, rect(t * half - 0.4, eave - 0.45, t * half + 0.4, eave + 0.12), -0.5, 0.34, verdigris);
    saddle(kit, facing(middle, v, s * 90), half, eave, 24.55, 0, 16.2, roofing, { over: 0.5, edge: verdigris, thick: 0.28 });
  }
}

function chancel(kit: Kit) {
  const v = -38.2,
    r = 9.05,
    n = kit.sides(40);
  kit.lathe([middle, 8, v], [[r, 0], [r, 11.7]], n, rock, { from: 90, to: 270 });
  kit.lathe([middle, 19.3, v], [[r, 0], [r + 0.15, 0], [r + 0.15, 0.25], [r + 0.42, 0.3], [r + 0.62, 0.48], [r + 0.62, 0.72], [r + 0.45, 0.78]], n, verdigris, { from: 90, to: 270, soft: false });
  kit.lathe([middle, 19.95, v], [[r + 0.6, 0], [0, 5.9]], n, roofing, { from: 90, to: 270 });
  if (!kit.far)
    for (let i = 0; i < 9; i++) {
      const f = facing(middle, v, 90 + (i + 0.5) * 20).move(0, 0, r - 0.05);
      kit.slab(f, rect(-0.5, 8, 0.5, 19.2), 0, 0.22, stone);
      if (i % 2) {
        const slit = arch(1.6, 13.6, 0.4, 2, "round", 8);
        const g = facing(middle, v, 90 + (i + 0.5) * 20 + 10).move(-1.6, 0, r - 0.02);
        kit.panel(g, slit, ["dark", "#20262a"], 0.02);
        kit.band(g, slit, 0, 0.16, 0, 0.1, dressed);
      }
    }
  if (kit.fine)
    for (let i = 0; i < 44; i++) {
      const f = facing(middle, v, 90 + (i + 0.5) * (180 / 44)).move(0, 0, r);
      kit.block(f, 0, 0.22, 19.38, 19.62, 0, 0.42, verdigris, 0);
    }
  // Stone piers stand where the apse meets the choir, and a cross under a little arch crowns the ridge.
  for (const s of [-1, 1]) {
    const u = middle + s * (r + 0.1);
    shell(kit, plot(u - 0.75, v - 0.6, u + 0.75, v + 0.6), 8, 22.3, stone);
    const rim = plot(u - 0.75, v - 0.6, u + 0.75, v + 0.6).map(([a, b]): P3 => [a, 22.3, b]);
    const tip = plot(u - 0.3, v - 0.25, u + 0.3, v + 0.25).map(([a, b]): P3 => [a, 23.4, b]);
    rim.forEach((p, i) => kit.face([p, rim[(i + 1) % 4], tip[(i + 1) % 4], tip[i]], dressed));
    kit.face(tip, dressed);
  }
  const ridge = facing(middle, v + 0.2, 0, 25.6);
  for (const turn of [0, 180])
    kit.slab(ridge.turn(turn), [[-0.75, 0], [0.75, 0], [0.55, 2.2], [0.3, 2.5], [-0.3, 2.5], [-0.55, 2.2]], 0, 0.3, verdigris, {
      holes: [arch(0, 0.35, 0.5, 1.6, "round", 10)],
    });
  cross(kit, ridge.move(0, 2.5), 1.9, verdigris, { t: 0.09, span: 1.05 });
}

function sacristy(kit: Kit) {
  const top = 12;
  const plan = plot(-26.6, -52.3, 6.5, -37.6);
  const arched = { depth: 0.5, reveal: stone, glass: pane, frame: bronze, columns: 2, rows: 4, sill: { finish: dressed } };
  const plain = { depth: 0.42, reveal: stone, frame: bronze, columns: 2, rows: 3, sill: { finish: dressed } };
  shell(kit, plan, -2.5, top - 0.5, rock, (i, l) => {
    if (i === 0) return [];
    if (i === 2)
      return [
        ...windows(2, l - 2, 9, 0.7, 1.1, 2.7, "flat", plain),
        ...windows(2, 12, 3, 6.2, 1, 1.8, "flat", plain),
        ...windows(l - 14, l - 4, 3, 6.4, 1, 1.8, "flat", plain),
      ];
    return [
      ...windows(1.6, l - 1.6, 4, 0.7, 1.35, 2.9, "flat", plain),
      ...windows(1.6, l - 1.6, 4, 5.9, 1.45, 3.7, "round", arched, kit.sides(18)),
    ];
  });
  plan.forEach((p, i) => {
    if (!i) return;
    const q = plan[(i + 1) % 4],
      wall = between(p, q),
      l = i === 2 ? 33.1 : 14.7;
    kit.slab(wall, rect(0, 4.35, l, 4.7), 0, 0.12, dressed);
    corbels(kit, wall, 1.4, l - 1.4, 10.5, 0.42, [0.2, 0.3, 0.14], dressed);
    kit.slab(wall, rect(0, 10.5, l, 10.72), 0, 0.16, dressed);
    for (const a of [0.7, l - 0.7]) kit.slab(wall, rect(a - 0.7, 4.7, a + 0.7, 10.5), 0, 0.14, stone);
    if (i !== 2)
      for (const o of windows(1.6, l - 1.6, 4, 5.9, 1.45, 3.7, "round", {}, kit.sides(18))) {
        kit.band(wall, o.loop.slice(1, -1), 0.02, 0.38, 0, 0.1, stone);
        kit.band(wall, o.loop.slice(1, -1), 0.38, 0.52, 0, 0.18, dressed);
      }
  });
  kit.course(plan, 11.2, mouldings.string(0.22, 0.34), dressed, { closed: true });
  flatRoof(kit, plan, top, felt, verdigris, { parapet: 0.5, thick: 0.4, out: 0.16, h: 0.2 });
  // The links to the transept, with a columned side door on the avenue.
  for (const [u0, u1] of [[-26.6, -19.4], [-1.3, 5.7]]) {
    const link = plot(u0, -37.8, u1, -29);
    const outer = u0 < -20 ? 3 : 1;
    shell(kit, link, -2.5, 10, rock, (i, l) =>
      i === outer ? windows(4.4, l - 0.6, 2, 6, 1, 2.3, "round", arched, kit.sides(14)) : [],
    );
    flatRoof(kit, link, 10.3, felt, verdigris, { parapet: 0.4, thick: 0.35, out: 0.14, h: 0.18 });
    if (outer !== 3) continue;
    const wall = between([u0, -37.8], [u0, -29]);
    kit.slab(wall, rect(1.3, -1, 4, 4.1), 0, 0.5, stone);
    door(kit, wall, 2.65, -0.4, 1.5, 2.7, 0.52, { leaves: 1, wood: ["boards", "#5a2a20"], lights: 0.3 });
    for (const a of [1.55, 3.75]) column(kit, wall.at(a, -0.9, 0.85), 3.6, 0.17, dressed);
    kit.slab(wall, rect(1.1, 2.75, 4.2, 3.5), 0, 1.15, dressed);
    kit.slab(wall, rect(1, -1.5, 4.3, -0.42), 0, 1.4, dressed);
  }
  // The boiler chimney.
  shell(kit, plot(0.9, -39.6, 3.3, -37.9), 9.5, 27.9, ["brick", "#8f7a64"]);
  flatRoof(kit, plot(0.9, -39.6, 3.3, -37.9), 28.2, ["dark", "#151515"], dressed, { parapet: 0.3, thick: 0.25, out: 0.12, h: 0.25 });
}

/** The presbytery beside the church. */
function presbytery(kit: Kit) {
  const red: Finish = ["brick", "#7a4536"];
  const u0 = 8.4,
    u1 = 22.5,
    top = 13.9;
  const sash = { depth: 0.24, reveal: dressed, frame: ["paint", "#d5d2c8"] as Finish, rows: 2, columns: 1, bar: 0.06, frameWidth: 0.08, sill: { finish: dressed } };
  const plan = plot(u0, -2.9, u1, 19.2);
  shell(kit, plan, -1.5, top, red, (i, l) => {
    if (i === 2) return [1, 4.4, 7.8].flatMap((y) => windows(1, l - 1, 4, y + 1.2, 1.1, 2, "segment", sash, 6));
    return [1, 4.4, 7.8].flatMap((y) => windows(1, l - 1, 6, y + 1.2, 1.1, 2, "segment", sash, 6));
  }, [0]);
  const F = facing((u0 + u1) / 2, 19.2);
  const half = (u1 - u0) / 2;
  const bays = [-4.9, 4.9];
  kit.wall(F, rect(-half, -1.5, half, top), rock, [
    ...bays.flatMap((a) => [1.6, 5.4, 9.2].map((y): Opening => ({ ...sash, loop: arch(a, y, 2.1, 2.1, "flat"), columns: 3 }))),
    ...[5.4, 9.2].map((y): Opening => ({ ...sash, loop: arch(0, y, 1.5, 2.1, "flat"), columns: 2 })),
    { loop: arch(0, 1.2, 1.5, 2.9, "round", 12), depth: 0.5, reveal: dressed, open: true },
  ]);
  for (const s of [-1, 1]) kit.slab(F, rect(s * (half - 0.35) - 0.35, -1.5, s * (half - 0.35) + 0.35, top), 0, 0.14, stone);
  for (const y of [4.6, 8.4, 12.2]) kit.slab(F, rect(-half, y, half, y + 0.25), 0, 0.14, dressed);
  door(kit, F, 0, 1.2, 1.5, 2.9, -0.45, { leaves: 1, wood: ["boards", "#4a2e1c"] });
  // A low curved crest over the middle of the parapet.
  const crest: P2[] = [[-half, top - 0.6], [half, top - 0.6], [half, top + 0.75], [3.4, top + 0.75]];
  for (let i = 1; i < 12; i++) {
    const a = 3.4 - (6.8 * i) / 12;
    crest.push([a, top + 0.75 + 1.1 * Math.cos((a / 3.4) * (Math.PI / 2))]);
  }
  crest.push([-3.4, top + 0.75], [-half, top + 0.75]);
  kit.slab(F, crest, -0.4, 0.16, stone, { back: true });
  kit.band(F, crest.slice(2).reverse(), 0, 0.16, -0.46, 0.26, dressed);
  flatRoof(kit, plan, top + 0.75, ["gravel", "#b9b8b3"], dressed, { parapet: 0.75, thick: 0.3, out: 0.06, h: 0.12 });
  steps(kit, F.move(0, 0, 1.4), -1.4, 1.4, 1.2, 7, 0.19, 0.3, dressed);
  kit.block(F, 0, 2.8, -1.2, 1.2, 0, 1.4, dressed);
  for (const s of [-1, 1]) column(kit, F.at(s * 1.15, 1.2, 1.05), 2.9, 0.16, dressed);
  kit.slab(F, rect(-1.6, 4.1, 1.6, 4.55), 0, 1.45, dressed);
  // The rear wing and the passage to the church.
  const wing = plot(u0, -9.3, 20.1, -2.9);
  shell(kit, wing, -1.5, 9, red, (i, l) => (i ? [1, 4.6].flatMap((y) => windows(0.6, l - 0.6, i === 2 ? 4 : 2, y, 1.1, 1.9, "segment", sash, 6)) : []));
  flatRoof(kit, wing, 9.1, felt, dressed, { parapet: 0.4 });
  const link = plot(2.4, 6, 8.5, 14.9);
  shell(kit, link, -1.5, 6, rock, (i, l) => (i === 0 ? windows(0.6, l - 0.6, 3, 1.6, 1.1, 2.4, "round", { ...sash, glass: pane }, 12) : i === 2 ? windows(0.6, l - 0.6, 3, 1.6, 1.1, 2, "flat", sash) : []));
  flatRoof(kit, link, 6.2, felt, dressed, { parapet: 0.35 });
}

/** Concrete from the church doors to the sidewalk. */
function forecourt(kit: Kit) {
  pave(kit, [-25.5, 21.6, 7.4, 35], ["limestone", "#8d8a83"], [3, 3]);
}

export const rosaire: Site = {
  name: "Église Notre-Dame-du-Rosaire",
  roofs: [119],
  origin: [49.544, 9.466],
  degrees: 32.066,
  radius: 58,
  build(kit) {
    const west = { u: -20.8, v: 17.45 },
      east = { u: -0.35, v: 17.95 };
    centre(kit);
    tower(kit, west.u, west.v, 3.6, 29, 90);
    tower(kit, east.u, east.v, 3.2, 28.2, 270);
    spire(kit, west.u, west.v, 29);
    dome(kit, east.u, east.v, 28.2);
    for (const s of [-1, 1])
      for (const t of [-1, 1]) {
        pinnacle(kit, west.u + s * 2.75, west.v + t * 2.75, 29, 4.7);
        pinnacle(kit, east.u + s * 2.45, east.v + t * 2.45, 28.2, 4.5);
      }
    nave(kit);
    transept(kit);
    chancel(kit);
    sacristy(kit);
    parvis(kit);
    forecourt(kit);
    presbytery(kit);
  },
};
