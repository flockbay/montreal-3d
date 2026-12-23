import type { Site } from "./index.ts";
import { arch, around, between, circle, facing, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "./kit.ts";
import { box, buttress, column, corbels, cross, door, figure, handrail, pave, plot, row, steps, tiers, vent } from "./parts.ts";

const brick: Finish = ["brick", "#5f5049"];
const pale: Finish = ["limestone", "#b9b0a2"];
const carved: Finish = ["limestone", "#aaa194"];
const block: Finish = ["ashlar", "#98948b"];
const sheet: Finish = ["copper", "#7ca08f"];
const trim: Finish = ["patina", "#719587"];
const plum: Finish = ["paint", "#4c3035"];
const pane: Finish = ["leaded", "#4b555b"];
const white: Finish = ["paint", "#c6c6c1"];
const clear: Finish = ["glass", "#2a3237"];
const iron: Finish = ["metal", "#1c1c1d"];
const felt: Finish = ["gravel", "#8e8d89"];

const front = 23.5;
const half = 9.28;
const top = 10.75;

function tower(kit: Kit, side: number) {
  const u = side * 7.55,
    v = 21.75,
    w = 1.76;
  for (const { wall, turn } of around(u, v, w * 2, w * 2)) {
    const seen = turn === 0;
    const slits = seen
      ? [-1, 1].map((s): Opening => ({ loop: arch(s * 0.95, 1.85, 0.42, 2.75, "flat"), depth: 0.2, frame: plum, glass: pane, frameWidth: 0.05, sill: { finish: pale, h: 0.3, wide: 0.06, out: 0.05 } }))
      : [];
    kit.wall(wall, rect(-w, -1.5, w, 12.1), brick, slits);
    if (seen && kit.fine)
      for (const s of [-1, 1])
        for (let i = 0; i < 4; i++) {
          // Diamond bars fill the narrow lights.
          const y = 1.95 + i * 0.65,
            a = s * 0.95;
          for (const t of [-1, 1]) kit.tube([wall.at(a - t * 0.17, y, -0.17), wall.at(a + t * 0.17, y + 0.62, -0.17)], 0.018, plum, 4);
        }
    if (seen || (turn === 90 && side > 0) || (turn === 270 && side < 0)) {
      cross(kit, wall.move(0, 6.95, -0.03), 2.5, pale, { t: 0.115, span: 1.6, at: 0.67 });
      if (!kit.far) for (const [a, y] of [[0, 10.05], [0, 5.55], [-1.32, 8.65], [1.32, 8.65]]) kit.slab(wall, rect(a - 0.33, y - 0.33, a + 0.33, y + 0.33), 0, 0.05, pale);
      kit.slab(wall, rect(-w - 0.05, -1.5, w + 0.05, 0.75), 0, 0.12, block);
      kit.slab(wall, rect(-w - 0.05, 0.75, w + 0.05, 0.9), 0, 0.08, pale);
    }
    // Three open arches on slim piers.
    const r = 1.62;
    const open = wall.move(0, 0, r - w);
    const holes = [-0.86, 0, 0.86].map((a) => arch(a, 13.05, 0.62, 2.1, "round", kit.sides(14)));
    kit.panel(open, rect(-r, 12.3, r, 16), brick, 0, holes);
    kit.panel(open.move(0, 0, -0.32).turn(180), rect(-r, 12.3, r, 16), ["brick", "#463a35"], 0, holes);
    for (const [i, loop] of holes.entries()) {
      kit.rim(open, loop, -0.32, 0, pale, { inward: true });
      kit.band(open, loop.slice(1, -1), 0, 0.22, 0, 0.06, pale);
      if (i && !kit.far) column(kit, open.at((i - 1.5) * 0.86, 13.05, -0.02), 1.75, 0.1, pale, { plain: true });
    }
    kit.slab(open, rect(-r, 12.85, r, 13.05), -0.32, 0.1, trim);
  }
  const square = (h: number) => plot(u - h, v - h, u + h, v + h);
  tiers(
    kit,
    ([[w, 12.0], [w + 0.16, 12.05], [w + 0.16, 12.22], [w + 0.1, 12.24], [1.63, 12.9]] as P2[]).map(([h, y]) => ({ y, plan: square(h) })),
    trim,
    { lid: false },
  );
  for (const [y, up] of [[12.95, true], [15.7, false]] as const) {
    const p = square(1.6).map(([a, b]): P3 => [a, y, b]);
    kit.face(up ? p : p.reverse(), ["limestone", "#5a554e"]);
  }
  if (!kit.far) kit.lathe([u, 13.5, v], [[0.55, 0], [0.5, 0.1], [0.36, 0.5], [0.28, 0.85], [0, 0.98]], kit.sides(18), ["metal", "#4d4634"]);
  const under = square(2.02).map(([a, b]): P3 => [a, 15.95, b]);
  kit.face(under.reverse(), trim);
  tiers(
    kit,
    ([[2.02, 15.95], [2.08, 16], [2.08, 16.14], [2, 16.18], [0.12, 17.45]] as P2[]).map(([h, y]) => ({ y, plan: square(h) })),
    sheet,
  );
  if (kit.fine)
    for (const { wall } of around(u, v, 0, 0)) {
      for (const a of [-1.2, -0.4, 0.4, 1.2]) kit.tube([wall.at(a, 16.2, 1.98), wall.at(a, 16.2 + (1.98 - Math.abs(a)) * 0.67, Math.abs(a))], 0.022, trim, 4);
      kit.tube([wall.at(-1.98, 16.2, 1.98), wall.at(0, 17.47, 0)], 0.035, trim, 5);
    }
  cross(kit, facing(u, v, 0, 17.35), 1.75, trim, { t: 0.15, span: 1.15, at: 0.62 });
}

function centre(kit: Kit) {
  const F = facing(0, front),
    w = 5.8;
  const eye = circle(0, 8.12, 1.2, kit.sides(44));
  const portal = arch(0, 0.75, 1.95, 3.75, "round", kit.sides(26));
  const slits = [-2.87, 2.87].map((a): Opening => ({ loop: arch(a, 7.1, 0.28, 2.05, "flat"), depth: 0.2, frame: plum, glass: pane, frameWidth: 0.04 }));
  kit.wall(F, [[-w, -1.5], [w, -1.5], [w, 11.15], [4, 11.15], [0, 13.1], [-4, 11.15], [-w, 11.15]], brick, [
    { loop: eye, depth: 0.35, reveal: pale, frame: plum, glass: ["leaded", "#667078"], frameWidth: 0.08 },
    ...slits,
    { loop: portal, depth: 0.6, open: true, reveal: pale },
  ]);
  kit.band(F, eye, 0, 0.14, -0.1, 0.05, pale, { closed: true });
  kit.band(F, eye, 0.14, 0.44, 0, 0.12, pale, { closed: true });
  if (!kit.far) {
    // Eight spokes bow into round-ended petals about a small hub.
    for (let i = 0; i < 8; i++) {
      const t = ((i + 0.5) * Math.PI) / 4,
        c = Math.cos(t),
        s = Math.sin(t);
      const p = (r: number, x: number): P2 => [r * c - x * s, 8.12 + r * s + x * c];
      kit.slab(F, [p(0.2, -0.045), p(0.8, -0.06), p(1.18, -0.2), p(1.18, 0.2), p(0.8, 0.06), p(0.2, 0.045)], -0.35, -0.24, plum, { bevel: 0.015 });
    }
    kit.slab(F, circle(0, 8.12, 0.24, kit.sides(20)), -0.35, -0.2, plum);
    for (const a of [-2.87, 2.87]) {
      kit.slab(F, rect(a - 0.3, 9.15, a + 0.3, 9.4), 0, 0.07, pale);
      kit.slab(F, rect(a - 0.3, 6.85, a + 0.3, 7.1), 0, 0.09, pale);
    }
    kit.slab(F, rect(-0.36, 9.7, 0.36, 10.05), 0, 0.08, pale);
  }
  for (const s of [-1, 1]) {
    for (const [l, r] of [[1.6, 2.72], [3.02, 3.98]]) kit.slab(F, rect(s > 0 ? l : -r, 7.78, s > 0 ? r : -l, 8.42), 0, 0.05, pale);
    // Broad piers stand beside the towers.
    kit.slab(F, rect(s * 4.9 - 0.88, -1.5, s * 4.9 + 0.88, 10.35), 0, 0.3, brick, { bevel: 0.01 });
    kit.slab(F, rect(s * 4.9 - 0.62, -1.5, s * 4.9 + 0.62, 10.1), 0.3, 0.42, brick, { bevel: 0.01 });
    kit.slab(F, rect(s * 4.9 - 0.95, -1.5, s * 4.9 + 0.95, 0.75), 0, 0.55, block);
    kit.slab(F, rect(s * 4.9 - 0.95, 10.75, s * 4.9 + 0.95, 11.2), 0, 0.34, pale);
    if (!kit.far) {
      kit.slab(F, rect(s * 4.9 - 0.42, 9.45, s * 4.9 + 0.42, 9.95), 0.3, 0.47, pale);
      if (kit.fine) for (const a of [-0.24, 0, 0.24]) kit.panel(F, arch(s * 4.9 + a, 9.53, 0.15, 0.3, "round", 8), ["limestone", "#8f877a"], 0.472);
      kit.slab(F, rect(s * 4.9 - 0.48, 0.95, s * 4.9 + 0.48, 1.35), 0.3, 0.48, pale);
    }
    // A carved band runs from the piers to the capitals of the door.
    const [l, r] = s > 0 ? [1.35, 4] : [-4, -1.35];
    kit.slab(F, rect(l, 1.95, r, 3.3), 0, 0.12, pale);
    kit.slab(F, rect(l, 3.3, r, 3.45), 0, 0.2, pale);
    kit.slab(F, rect(l, -1.5, r, 0.75), 0, 0.14, block);
    if (kit.fine)
      row(l, r, 0.38, (a) => {
        kit.band(F, arch(a, 2.45, 0.24, 0.6, "round", 8), 0, 0.05, 0.12, 0.17, carved, { bevel: 0.01 });
      });
    column(kit, F.at(s * 1.22, 0.75, 0.2), 2.55, 0.17, pale);
    if (!kit.far) kit.lathe(F.at(s * 1.22, 2.6, 0.2), [[0.18, 0], [0.24, 0.2], [0.2, 0.3], [0.32, 0.62]], 10, carved, { lobes: (t, y) => 1 + 0.12 * Math.sin(t * 6 + y * 8) });
  }
  kit.band(F, arch(0, 3.3, 1.95, 1.2, "round", kit.sides(26)), 0, 0.2, -0.2, 0.12, pale);
  kit.band(F, arch(0, 3.3, 1.95, 1.2, "round", kit.sides(26)), 0.2, 0.55, 0, 0.3, pale);
  door(kit, F, 0, 0.75, 1.95, 2.3, -0.55, { leaves: 2, wood: plum, lights: 0.3, panels: 3, glass: pane });
  kit.slab(F, rect(-0.98, 3.05, 0.98, 3.52), -0.55, -0.42, plum);
  kit.panel(F, arch(0, 3.52, 1.95, 0.98, "round", kit.sides(22)), clear, -0.55);
  if (!kit.far)
    for (let i = 1; i < 5; i++) {
      const t = (Math.PI * i) / 5;
      kit.tube([F.at(0, 3.52, -0.5), F.at(0.94 * Math.cos(t), 3.52 + 0.94 * Math.sin(t), -0.5)], 0.03, plum, 5);
    }
  // Stepped stones climb under the copper edge of the gable.
  if (!kit.far)
    for (const s of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const a = 0.35 + i * 0.75,
          y = 13.1 - ((a + 0.4) / 4) * 1.95;
        const [l, r] = s > 0 ? [a, a + 0.42] : [-a - 0.42, -a];
        kit.slab(F, rect(l, y - 0.42, r, y + 0.05), 0, 0.07, pale);
      }
  const line: P2[] = [[-w - 0.15, 11.2], [-4.05, 11.2], [0, 13.18], [4.05, 11.2], [w + 0.15, 11.2]];
  kit.band(F, line, -0.24, 0, -0.1, 0.1, pale);
  kit.band(F, line, 0, 0.24, -0.6, 0.4, trim);
  kit.slab(F, rect(-0.4, 13.25, 0.4, 13.55), -0.45, 0.2, trim, { back: true });
  cross(kit, F.move(0, 13.5, -0.12), 1.6, trim, { t: 0.16, span: 1.08, at: 0.62 });
  // The roof behind the gable slopes down to the flat one.
  for (const s of [-1, 1]) {
    const p = [F.at(s * 4.05, 11.2, -0.4), F.at(0, 13.15, -0.4), F.at(0, 10.7, -7)];
    kit.face(s > 0 ? p : p.reverse(), felt);
  }
}

function entrance(kit: Kit) {
  const F = facing(0, front),
    ground = kit.ground(0, front + 3) + 0.05,
    floor = 0.75,
    count = 4,
    rise = (floor - ground) / count;
  kit.slab(F, rect(-2.3, -1.5, 2.3, floor), 0, 1.25, block);
  kit.face([F.at(-2.3, floor, 1.25), F.at(2.3, floor, 1.25), F.at(2.3, floor, -0.6), F.at(-2.3, floor, -0.6)], block);
  steps(kit, F.move(0, 0, 1.25), -2.3, 2.3, floor, count, rise, 0.36, block);
  for (const s of [-1, 1]) {
    kit.block(F, s * 2.65, 0.7, -1.5, floor - 0.15, 0, 2.1, block, 0.04);
    if (kit.far) continue;
    const p = F.at(s * 2.65, floor - 0.15, 1.6);
    box(kit, p, [0.6, 0.45, 0.6], iron);
    const [u, y, v] = p;
    kit.lathe([u, y + 0.45, v], [[0.2, 0], [0.1, 0.12], [0.06, 0.3], [0.05, 1.75], [0.12, 1.85], [0.14, 1.95]], kit.sides(12), iron);
    kit.lathe([u, y + 2.4, v], [[0.13, 0], [0.16, 0.55]], 6, ["paint", "#c9c5b4"], { flat: true });
    kit.lathe([u, y + 2.95, v], [[0.22, 0], [0.16, 0.12], [0.04, 0.2], [0.03, 0.34]], 6, iron, { flat: true });
    handrail(kit, [F.at(s * 2.2, floor, 0.9), F.at(s * 2.2, floor, 1.25), F.at(s * 2.2, ground, 1.25 + count * 0.36)], 0.9, iron, { every: 1.2 });
  }
  pave(kit, [-5.4, front + 1.2, 5.4, front + 4.3], ["limestone", "#8c8983"], [1.8, 1.55]);
  // A white Virgin stands on the lawn by the side street.
  const [u, v] = [11.4, 25.4],
    y = kit.ground(u, v);
  const stone: Finish = ["limestone", "#c3beb2"];
  box(kit, [u, y - 0.2, v], [1.15, 0.45, 1.15], stone);
  box(kit, [u, y + 0.25, v], [0.8, 1.1, 0.8], stone);
  figure(kit, facing(u, v, 0, y + 1.35), 1.75, ["paint", "#d6d4cd"], { arms: "open" });
}

const light = (kit: Kit, a: number, y: number, w: number, h: number, more: Partial<Opening> = {}): Opening => ({
  loop: arch(a, y, w, h, "round", kit.sides(12)),
  depth: 0.25,
  frame: white,
  glass: clear,
  frameWidth: 0.06,
  columns: 2,
  rows: 4,
  bar: 0.035,
  ...more,
});
/** Three arched lights under one wavy hood of stone. */
function trio(kit: Kit, wall: Frame, a: number, y: number, h: number) {
  const lights = [-0.62, 0, 0.62].map((d) => light(kit, a + d, y, 0.52, h));
  for (const o of lights) kit.band(wall, o.loop.slice(1, -1), 0, 0.19, 0, 0.08, pale, { bevel: 0.015 });
  if (!kit.far) kit.slab(wall, rect(a - 1, y - 0.32, a + 1, y), 0, 0.1, pale);
  return lights;
}
const sash = (a: number, y: number, w = 1, h = 2.2): Opening => ({
  loop: arch(a, y, w, h, "flat"),
  depth: 0.25,
  frame: white,
  glass: clear,
  columns: 2,
  rows: 3,
  sill: { finish: pale },
});

function body(kit: Kit) {
  for (const s of [-1, 1]) {
    const u = s * half,
      v0 = -19.4,
      v1 = 20,
      l = v1 - v0;
    const wall = s < 0 ? between([u, v0], [u, v1]) : between([u, v1], [u, v0]);
    const along = (v: number) => (s < 0 ? v - v0 : v1 - v);
    const bays = [16.6, 11.2, 5.8, 0.4, -4.4, ...(s < 0 ? [-10, -15.6] : [])];
    const lights = bays.flatMap((v) => trio(kit, wall, along(v), 5.3, 2.9));
    const low = bays.map((v) => sash(along(v), 1.15, 1, 1.8));
    kit.wall(wall, rect(0, -1.5, l, top), brick, [...lights, ...low]);
    for (const v of [19.3, 13.9, 8.5, 3.1, -2, -6.7, ...(s < 0 ? [-12.8, -18.6] : [])]) buttress(kit, wall, along(v), 0.85, -1.5, [[0.9, 0.5], [8.6, 0.36]], brick, pale);
    kit.slab(wall, rect(0, -1.5, l, 0.75), 0, 0.12, block, { holes: [], bevel: 0.02 });
    corbels(kit, wall, 0, l, top - 0.35, 0.7, [0.22, 0.24, 0.1], brick);
    kit.slab(wall, rect(0, top - 0.02, l, top + 0.14), -0.35, 0.12, trim);
    kit.panel(wall.move(0, 0, -0.35).turn(180), rect(-l, 10.3, 0, top), brick);
  }
  const roof: P2[] = [[-half + 0.3, 23.2], [half - 0.3, 23.2], [half - 0.3, -19.4], [4.6, -19.4], [4.6, -23.6], [-4.6, -23.6], [-4.6, -19.4], [-half + 0.3, -19.4]];
  kit.face(roof.map(([a, b]): P3 => [a, 10.4, b]), felt);
  for (const [u, v] of [[-5.5, 12], [4.6, 13.5], [-1, 6], [6.4, 2], [-6, -3], [2.2, -5], [6, -11], [-3.4, -13]]) vent(kit, u, 10.4, v, ["metal", "#6e6e6a"], 0.7, 0.16);
  box(kit, [-5.6, 10.3, -18], [0.9, 2.6, 0.9], brick, { top: pale });
}

function rear(kit: Kit) {
  const F = facing(0, -24, 180),
    w = 4.72;
  const tall = arch(0, 5.95, 1.55, 3.5, "round", kit.sides(24));
  const holes: Opening[] = [
    { loop: tall, depth: 0.25, frame: white, glass: clear, frameWidth: 0.09 },
    ...[-2.45, 2.5].map((a): Opening => ({ ...sash(a, 6, 0.46, 2.1), columns: 1, rows: 5 })),
    sash(0.2, 0.95),
  ];
  kit.wall(F, [[-half, -1.5], [half, -1.5], [half, 7.35], [w, 9.45], [w, 11.35], [3.4, 11.35], [3.4, 11.55], [0, 12.7], [-3.4, 11.55], [-3.4, 11.35], [-w, 11.35], [-w, 9.45], [-half, 7.35]], brick, [
    ...holes,
    ...trio(kit, F, -6.7, 5.3, 2),
    ...trio(kit, F, 6.7, 5.3, 2),
    sash(-7.2, 0.95),
    sash(7.4, 0.95),
  ]);
  if (!kit.far) {
    // A ring over two lights, all in white wood.
    kit.slab(F, rect(-0.77, 7.9, 0.77, 8.05), -0.25, -0.16, white);
    kit.band(F, circle(0, 8.68, 0.22, kit.sides(18)), 0, 0.07, -0.25, -0.17, white, { closed: true });
    kit.block(F, 0, 0.12, 8, 9.42, -0.25, -0.2, white, 0);
    kit.block(F, 0, 1.5, 8.64, 8.72, -0.25, -0.2, white, 0);
    kit.block(F, 0, 0.3, 5.95, 7.9, -0.25, -0.17, white, 0.01);
    for (const s of [-1, 1]) kit.band(F, arch(s * 0.42, 6, 0.55, 1.85, "round", kit.sides(12)), 0, 0.07, -0.25, -0.18, white, { bevel: 0.01 });
    for (const s of [-1, 1]) kit.slab(F, rect(s * 1.05 - 0.28, 8.5, s * 1.05 + 0.28, 8.76), 0, 0.06, pale);
    kit.slab(F, rect(-1, 5.75, 1, 5.95), 0, 0.12, block);
  }
  for (const [l, r] of [[-half, -7.75], [-6.65, -0.35], [0.75, 2.3], [3.45, 6.85], [7.95, half]]) kit.slab(F, rect(l, -1.5, r, 1.5), 0, 0.12, block);
  door(kit, F, 2.88, -0.1, 1.05, 2.3, 0.02, { leaves: 1, wood: plum, lights: 0, panels: 2 });
  for (const s of [-1, 1]) kit.slab(F, rect(s * (w - 0.4) - 0.4, 1.5, s * (w - 0.4) + 0.4, 11.3), 0, 0.12, brick, { bevel: 0.01 });
  const line: P2[] = [[-w - 0.12, 11.4], [-3.5, 11.4], [-3.4, 11.62], [0, 12.78], [3.4, 11.62], [3.5, 11.4], [w + 0.12, 11.4]];
  kit.band(F, line, -0.12, 0.2, -0.45, 0.28, trim);
  kit.panel(F.move(0, 0, -0.4).turn(180), [[-w, 9], [w, 9], [w, 11.35], [0, 12.7], [-w, 11.35]], brick);
  // Copper roofs lean down over both corners.
  for (const s of [-1, 1]) {
    const p = (a: number, y: number, d: number) => F.at(s * a, y, d);
    const flip = (q: P3[]) => (s > 0 ? q : q.reverse());
    kit.face(flip([p(half + 0.3, 7.25, 0.3), p(half + 0.3, 7.25, -4.6), p(w, 9.6, -4.6), p(w, 9.6, 0.3)]), sheet);
    kit.band(F, s > 0 ? [[w, 9.6], [half + 0.3, 7.25]] : [[-half - 0.3, 7.25], [-w, 9.6]], -0.3, 0.02, 0, 0.32, trim);
    const side = facing(s * half, -21.7, s * 90);
    kit.wall(side, rect(-2.3, -1.5, 2.3, 7.35), brick, trio(kit, side, 0, 4.4, 1.9));
    kit.slab(side, rect(-2.3, -1.5, 2.3, 1.5), 0, 0.12, block);
    kit.slab(side, rect(-2.4, 7, 2.4, 7.25), 0, 0.3, trim);
    const inner = facing(s * w, -21.7, s * 90);
    kit.wall(inner, rect(-2.3, 9, 2.3, 11.35), brick);
    kit.wall(facing(s * 7, -19.4, 180), rect(-2.4, 7, 2.4, top), brick);
  }
}

/** The side chapel on the side street, under two low wings of copper. */
function chapel(kit: Kit) {
  const v = -12.4;
  const wall = facing(12.1, v, 90);
  kit.wall(wall, rect(-5.4, -1.5, 5.4, 4.9), brick, [...trio(kit, wall, 0, 2, 2.2), sash(-3.8, 1.8, 0.9, 1.8), sash(3.8, 1.8, 0.9, 1.8)]);
  kit.wall(wall, rect(-3.9, 4.9, 3.9, 9.2), brick, trio(kit, wall, 0, 5.8, 2.4));
  kit.slab(wall, rect(-5.4, -1.5, 5.4, 0.75), 0, 0.12, block);
  for (const s of [-1, 1]) {
    const end = (a: number, y0: number, y1: number) => {
      const f = facing(10.7, v - s * a, s > 0 ? 180 : 0);
      kit.wall(f, rect(-1.45, y0, 1.45, y1), brick);
    };
    end(5.4, -1.5, 4.9);
    end(3.9, 4.9, 9.2);
    const p = (a: number, y: number, d: number) => wall.at(s * a, y, d);
    const low = [p(5.7, 4.8, 0.25), p(5.7, 4.8, -2.9), p(3.9, 5.7, -2.9), p(3.9, 5.7, 0.25)];
    kit.face(s > 0 ? low : low.reverse(), sheet);
    kit.band(wall, s > 0 ? [[3.9, 5.7], [5.7, 4.8]] : [[-5.7, 4.8], [-3.9, 5.7]], -0.2, 0.03, 0, 0.27, trim);
  }
  kit.face([wall.at(-4.1, 9.15, 0.3), wall.at(4.1, 9.15, 0.3), wall.at(4.1, 9.75, -2.9), wall.at(-4.1, 9.75, -2.9)], sheet);
  kit.slab(wall, rect(-4.1, 8.95, 4.1, 9.17), -2.8, 0.3, trim);
}

export const therese: Site = {
  name: "Église Sainte-Thérèse-de-l'Enfant-Jésus",
  roofs: [162],
  origin: [-529.138, -206.507],
  degrees: 201.96,
  radius: 28,
  // The rectory and the shops further along share its mapped roof.
  party: { side: "left", at: -half, next: { above: 9.5, h: 8.3, floors: 2 } },
  build(kit) {
    centre(kit);
    tower(kit, -1);
    tower(kit, 1);
    entrance(kit);
    body(kit);
    rear(kit);
    chapel(kit);
  },
};
