import type { Site } from "./index.ts";
import { between, facing, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "./kit.ts";
import { bed, emblem, floor, lobby, shade, swingDoors } from "./metro.ts";
import { box, letters, parapet, plot, row, shell, vent } from "./parts.ts";

const red: Finish = ["brick", "#6f564b"];
const pale: Finish = ["limestone", "#b9b4aa"];
const concrete: Finish = ["limestone", "#918b80"];
const under: Finish = ["paint", "#5d5952"];
const cap: Finish = ["metal", "#3b3a3a"];
const steel: Finish = ["metal", "#aab0ae"];
const white: Finish = ["paint", "#e9e7e1"];
const dark: Finish = ["metal", "#26282a"];
const smoked: Finish = ["glass", "#343b40"];
const membrane: Finish = ["gravel", "#a7a5a0"];
const yellow: Finish = ["paint", "#d9a51f"];
const ink: Finish = ["paint", "#2c2f63"];
const panes = ["#56636b", "#6e7a7f", "#434e55", "#8a9190", "#38434a"];

const low = -1.3;
// The terrace over the ground floor, its parapet, the roof and the lift house.
const [terrace, rim, roof, top] = [4.55, 5.6, 28.8, 34.2];
const storey = 2.61;
/** Middle of the windows and floor of the balconies of a storey. */
const pane = (i: number) => 6.15 + i * storey;
const deck = (i: number) => 7.28 + i * storey;

const tower: P2[] = [
  [-18.8, 9.5], [-12, 9.5], [-12, 7.8], [11.7, 7.8], [11.7, 9.5], [18.8, 9.5],
  [18.8, 2.1], [22.4, 2.1], [22.4, -4.3], [18.8, -4.3], [18.8, -11.6],
  [11.7, -11.6], [11.7, -10], [-12, -10], [-12, -11.6], [-18.8, -11.6],
  [-18.8, -2.7], [-21.1, -2.7], [-21.1, 0.8], [-18.8, 0.8],
];
/** Columns of windows on the walls of the tower: the distance from the left end and the width. */
const columns: Record<number, P2[]> = {
  0: [[4.7, 1.05]],
  2: [[0.85, 1.05], [10.8, 1.05], [13.2, 1.05], [23, 1.05]],
  4: [[2.2, 1.05]],
  9: [[5.2, 1.5]],
  10: [[4.9, 1.05]],
  12: [[0.7, 1.05], [10.5, 1.05], [12.9, 1.05], [22.85, 1.05]],
  14: [[2.1, 1.05]],
  15: [[7.15, 0.75]],
  19: [[1.15, 0.75]],
};

/** Stacked balconies with concrete sides, smoked glass and a slab over the last one. */
function balconies(kit: Kit, wall: Frame, a: number, w: number, d: number, doors: number, seed: number) {
  const [l, r] = [a - w / 2, a + w / 2];
  for (let i = 0; i < 9; i++) {
    const y = deck(i),
      last = i === 8,
      h = last ? 0.55 : 1.12;
    if (kit.far) {
      kit.block(wall, a, w, y - 0.2, y + (last ? 0 : 0.12), 0, d, pale, 0);
      if (!last) kit.block(wall, a, w - 0.1, y + 0.12, y + h, 0, d - 0.03, smoked, 0);
      kit.panel(wall, rect(l, y - 0.2, r, y), under, 0.01);
      continue;
    }
    kit.slab(wall, rect(l, y - 0.2, r, y + 0.06), 0, d, pale, { bevel: 0.015 });
    kit.face([wall.at(l, y - 0.2, 0), wall.at(r, y - 0.2, 0), wall.at(r, y - 0.2, d), wall.at(l, y - 0.2, d)], pale);
    kit.face([wall.at(l, y + 0.06, d), wall.at(r, y + 0.06, d), wall.at(r, y + 0.06, 0), wall.at(l, y + 0.06, 0)], last ? membrane : concrete);
    for (const s of [l + 0.07, r - 0.07]) kit.block(wall, s, 0.14, y - 0.2, y + h, 0, d + 0.02, pale, 0.012);
    if (last) continue;
    // Glass between steel posts.
    const [x0, x1] = [l + 0.14, r - 0.14];
    kit.slab(wall, rect(x0, y + 0.14, x1, y + 1.04), d - 0.09, d - 0.05, smoked, { bevel: 0, back: true });
    kit.block(wall, a, x1 - x0, y + 1.04, y + 1.09, d - 0.1, d - 0.04, dark, 0);
    if (kit.fine) row(x0, x1, 1.2, (x) => kit.block(wall, x, 0.04, y + 0.06, y + 1.04, d - 0.05, d - 0.02, dark, 0));
    if (doors > 1) kit.block(wall, a, 0.06, y + 0.06, y + storey - 0.2, 0, d - 0.12, dark, 0);
    for (let j = 0; j < doors; j++) {
      const c = l + (w * (j + 0.5)) / doors + (doors > 1 ? (j ? -0.25 : 0.25) : 0);
      kit.panel(wall, rect(c - 0.88, y + 0.06, c + 0.88, y + 2.12), dark, 0.012);
      kit.panel(wall, rect(c - 0.82, y + 0.14, c - 0.03, y + 2.06), shade(seed + i * 3 + j, panes), 0.02);
      kit.panel(wall, rect(c + 0.03, y + 0.14, c + 0.82, y + 2.06), shade(seed + i * 3 + j + 40, panes), 0.02);
    }
  }
}

function flats(kit: Kit) {
  tower.forEach((p, i) => {
    const q = tower[(i + 1) % tower.length],
      wall = between(p, q),
      l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const shaft = i >= 6 && i <= 8,
      stair = i >= 16 && i <= 18;
    const loop = rect(0, shaft || stair ? low : terrace - 0.2, l, shaft ? top : roof);
    const at = (columns[i] ?? []).flatMap(([a, w], c) => Array.from({ length: 9 }, (_, k) => ({ a, w, y: pane(k), n: i * 40 + c * 10 + k })));
    if (kit.far) {
      kit.panel(wall, loop, red);
      for (const { a, w, y, n } of at) kit.panel(wall, rect(a - w / 2, y - 0.6, a + w / 2, y + 0.6), shade(n, panes), 0.03);
      return;
    }
    const openings = at.map(
      ({ a, w, y, n }): Opening => ({
        loop: rect(a - w / 2, y - 0.6, a + w / 2, y + 0.6),
        depth: 0.13,
        glass: shade(n, panes),
        frame: dark,
        frameWidth: 0.06,
        columns: 2,
        rows: 1,
        bar: 0.05,
      }),
    );
    if (i === 16 || i === 18)
      for (let k = 0; k < 4; k++) openings.push({ loop: rect(l / 2 - 0.2, 8 + k * 5.2, l / 2 + 0.2, 9.1 + k * 5.2), depth: 0.12, glass: smoked, frame: dark, frameWidth: 0.05 });
    kit.wall(wall, loop, red, openings);
    // Expansion joints under the windows of every storey.
    if (kit.fine) for (let k = 1; k < 9; k++) kit.panel(wall, rect(0, pane(k) - 0.93, l, pane(k) - 0.905), ["brick", "#4d352d"], 0.004);
  });
  // A stripe of dog-tooth brick up the stair tower.
  if (kit.fine) {
    const stair = between(tower[17], tower[18]);
    for (let y = 1; y < roof - 0.5; y += 0.34) for (const [n, a] of [1.05, 1.45].entries()) kit.block(stair, a, 0.2, y + n * 0.17, y + n * 0.17 + 0.12, 0, 0.035, red, 0);
  }
  const front = facing(0, 7.8),
    rear = facing(0, -10, 180);
  balconies(kit, front, -6.2, 7.4, 1.55, 2, 3);
  balconies(kit, front, 6.05, 7.4, 1.55, 2, 57);
  balconies(kit, rear, -6.05, 7.4, 1.4, 2, 109);
  balconies(kit, rear, 6.2, 7.4, 1.4, 2, 151);
  const left = facing(-18.8, 0, 270),
    right = facing(18.8, 0, 90);
  balconies(kit, left, -7.75, 3.6, 1.5, 1, 203);
  balconies(kit, left, 5.85, 3.6, 1.5, 1, 251);
  balconies(kit, right, -5.9, 3.6, 1.35, 1, 307);
  // Roof, its dark metal edge and the brick lift house.
  kit.face(tower.map(([u, v]): P3 => [u, roof - 0.15, v]), membrane);
  kit.course(tower, roof, [[0, -0.05], [0.09, 0], [0.09, 0.28], [-0.25, 0.28], [-0.25, -0.15]], cap, { closed: true });
  shell(kit, [[5.8, 2.1], [18.8, 2.1]], roof - 0.2, top, red, undefined, [1]);
  shell(kit, [[18.8, -4.3], [16.6, -4.3], [16.6, -7], [11.8, -7], [11.8, -4.3], [5.8, -4.3], [5.8, 2.1]], roof - 0.2, top, red, undefined, [6]);
  const house: P2[] = [[5.8, 2.1], [22.4, 2.1], [22.4, -4.3], [16.6, -4.3], [16.6, -7], [11.8, -7], [11.8, -4.3], [5.8, -4.3]];
  kit.face(house.map(([u, v]): P3 => [u, top - 0.1, v]), membrane);
  kit.course(house, top, [[0, -0.05], [0.07, 0], [0.07, 0.24], [-0.25, 0.24], [-0.25, -0.1]], cap, { closed: true });
  const door = facing(5.8, 0, 270);
  kit.panel(door, rect(-0.5, roof - 0.1, 0.5, roof + 2), dark, 0.02);
  // Antennas in brick-coloured cases, ducts and pipes.
  if (kit.far) return;
  for (const [u, v] of [[-15.9, 8.7], [-13.6, 8.8], [-18.2, 1.2], [-17.9, -10.6], [14.6, 8.7], [17.6, -10.4]]) {
    kit.tube([[u, roof, v], [u, roof + 1.9, v]], 0.05, steel, 6);
    box(kit, [u, roof + 0.6, v + 0.12], [0.36, 1.5, 0.2], red, { under: true });
  }
  box(kit, [-8, roof - 0.15, -1.5], [2.6, 1.2, 1.6], steel);
  box(kit, [-1.5, roof - 0.15, 1.2], [1.4, 0.8, 1.4], steel);
  for (const [u, v] of [[-15, -6], [-15, 4], [-10, 3.5], [-4, -6], [2, -5.5], [3.5, 4.5], [9, 5], [9, -7.5], [15, 5.5]]) vent(kit, u, roof - 0.15, v, steel, 0.7, 0.16);
}

/** A window with a rolled white shutter over it. */
function shutter(kit: Kit, wall: Frame, a: number, w: number, y0 = 0.35) {
  kit.opening(wall, { loop: rect(a - w / 2, y0, a + w / 2, 2.75), depth: 0.12, glass: smoked, frame: dark, frameWidth: 0.07, columns: 2, rows: 1, bar: 0.05 }, red);
  kit.block(wall, a, w + 0.16, 2.72, 3.1, 0, 0.24, white, 0.03);
}
const hole = (a: number, w: number, y0 = 0.35) => rect(a - w / 2, y0, a + w / 2, 2.75);

// Two passages lead under the building to the doors of the station.
const passages: P2[] = [[-12.6, -5.2], [5.6, 12.6]];
const [street, inside, ceiling] = [14.1, 8.4, 3.05];

function groundFloor(kit: Kit) {
  const [l, r, back] = [-18.95, 18.7, -16.3];
  const front = facing(0, street);
  // Street front: brick at the corners, glass between the passages.
  const corner = (u0: number, u1: number, at: number, w: number) => {
    kit.panel(front, rect(u0, low, u1, ceiling), red, 0, [hole(at, w)]);
    shutter(kit, front, at, w);
  };
  corner(l, passages[0][0], -14.2, 1.5);
  corner(passages[1][1], r, 15.6, 3.2);
  const shop = [passages[0][1], passages[1][0]];
  kit.panel(front, rect(shop[0], low, shop[1], ceiling), red, 0, [rect(shop[0] + 0.5, 0.4, shop[1] - 0.5, 2.8)]);
  kit.opening(front, { loop: rect(shop[0] + 0.5, 0.4, shop[1] - 0.5, 2.8), depth: 0.1, glass: ["glass", "#3d4a4c"], frame: white, frameWidth: 0.08, columns: 7, rows: 2, bar: 0.05 }, red);
  kit.panel(front, rect(l, ceiling, r, 4.3), red);
  kit.block(front, 0, passages[1][1] - passages[0][0], ceiling, ceiling + 0.32, 0, 0.06, pale, 0.01);
  for (const [a, b] of [[l, -12.4], [12, r]]) kit.panel(front, rect(a, 4.3, b, rim), red);
  for (const [n, [a, b]] of passages.entries()) {
    const deep = street - inside,
      m = (a + b) / 2;
    kit.panel(between([a, street], [a, inside]), rect(0, low, deep, ceiling), red);
    kit.panel(between([b, inside], [b, street]), rect(0, low, deep, ceiling), red);
    kit.face([[a, ceiling, inside], [b, ceiling, inside], [b, ceiling, street], [a, ceiling, street]], white);
    const wall = facing(m, inside);
    kit.panel(wall, rect((a - b) / 2, low, (b - a) / 2, ceiling), dark);
    swingDoors(kit, wall, 0, kit.ground(m, inside) + 0.1, 3.9, 2.5, 0.02, "JARRY", { leaves: 4 });
    for (const s of [-1, 1]) kit.panel(wall, rect(s * 2.78 - 0.68, 0.2, s * 2.78 + 0.68, 2.7), lobby(n * 2 + s, panes), 0.02);
    if (!kit.far) for (const s of [-1, 1]) box(kit, [m + s * 1.05, kit.ground(m, 15.6) + 0.05, 15.6], [0.14, 1.15, 1.5], yellow);
  }
  // Side toward rue Jarry: a restaurant, the door of the flats and three shuttered windows.
  const north = between([l, back], [l, street]),
    along = (v: number) => v - back;
  const [grill, entry] = [rect(along(-13), 0.5, along(-10), 2.75), rect(along(-8.8), 0, along(-6.7), 2.75)];
  kit.wall(north, rect(0, low, street - back, rim), red, [
    { loop: grill, depth: 0.12, glass: smoked, frame: dark, frameWidth: 0.07, columns: 3, rows: 1, bar: 0.05 },
    { loop: entry, depth: 0.5, open: true },
    ...[-3.9, 7.7, 10.2].map((v): Opening => ({ loop: hole(along(v), 1.3), depth: 0.12, glass: smoked, frame: dark, frameWidth: 0.07, columns: 2, rows: 1, bar: 0.05 })),
  ]);
  swingDoors(kit, north, along(-7.75), 0.02, 2.1, 2.73, -0.45, "", { board: 0.5 });
  for (const v of [-3.9, 7.7, 10.2]) kit.block(north, along(v), 1.46, 2.72, 3.1, 0, 0.24, white, 0.03);
  for (const [v, f] of [[-12.25, ["paint", "#b7402b"]], [-10.75, ["paint", "#caa67c"]]] as [number, Finish][]) kit.block(north, along(v), 1.45, 2.85, 3.35, 0, 0.12, f, 0.01);
  if (!kit.far) {
    kit.block(north, along(7.7), 1.1, 3.75, 4.45, 0, 0.05, dark, 0.01);
    if (kit.fine) for (let y = 3.82; y < 4.42; y += 0.1) kit.block(north, along(7.7), 1, y, y + 0.03, 0.05, 0.08, steel, 0);
  }
  // Rear and far side.
  kit.wall(facing(0, back, 180), rect(-r, low, -l, rim), red);
  const south = between([r, street], [r, back]);
  kit.wall(south, rect(0, low, street - back, rim), red, [{ loop: rect(1.2, 0.4, 4.2, 2.75), depth: 0.12, glass: smoked, frame: white, frameWidth: 0.07, columns: 3, rows: 1, bar: 0.05 }]);
  kit.block(south, 2.7, 3.2, 2.85, 3.5, 0, 0.14, white, 0.02);
  shell(kit, plot(r, 2.1, 22.3, 8.2), low, 3.2, red, undefined, [3]);
  parapet(kit, plot(r, 2.1, 22.3, 8.2), 3, 3.2, red, cap, { closed: true, thick: 0.25 });
  kit.face(plot(r, 2.1, 22.3, 8.2).map(([u, v]): P3 => [u, 3, v]), membrane);
  kit.panel(facing(22.3, 5, 90), rect(-1.1, 0, 1.1, 2.3), dark, 0.02);
  // Terrace, its parapet, and the open stretch with the curved steel railing.
  kit.face(plot(l, back, r, street).map(([u, v]): P3 => [u, terrace, v]), membrane);
  parapet(kit, [[12, street], [r, street], [r, back], [l, back], [l, street], [-12.4, street]], terrace, rim, red, cap, { thick: 0.3 });
  kit.panel(between([-12.4, street], [-12.4, street - 0.3]), rect(0, 4.3, 0.3, rim), red);
  kit.panel(between([12, street - 0.3], [12, street]), rect(0, 4.3, 0.3, rim), red);
  kit.block(front, -0.2, 24.4, 4.3, 4.62, -0.3, 0.05, dark, 0.02);
  const [a, b] = [-12.4, 12];
  if (kit.far) {
    kit.block(front, -0.2, b - a, 5.42, 5.5, -0.2, -0.12, steel, 0);
    return;
  }
  const curve: P2[] = [[4.05, 0.08], [4.6, 0.2], [5, 0.18], [5.35, 0.02], [5.6, -0.25], [5.68, -0.4]];
  const n = 15;
  for (let i = 0; i <= n; i++) kit.tube(curve.map(([y, d]) => front.at(a + 0.15 + ((b - a - 0.3) * i) / n, y, d)), 0.035, steel, 6);
  for (const [y, d] of [curve[2], curve[4]]) kit.tube([front.at(a + 0.1, y, d), front.at(b - 0.1, y, d)], 0.03, steel, 6);
  if (kit.fine)
    for (let i = 0; i < n; i++) {
      const [p, q] = [a + 0.15 + ((b - a - 0.3) * i) / n, a + 0.15 + ((b - a - 0.3) * (i + 1)) / n];
      kit.tube([front.at(p, 4.65, 0.19), front.at(q, 5.55, -0.2)], 0.012, steel, 4);
      kit.tube([front.at(q, 4.65, 0.19), front.at(p, 5.55, -0.2)], 0.012, steel, 4);
    }
}

/** A flat band w metres wide along a path, seen from the front. */
function ribbon(path: P2[], w: number): P2[] {
  const side = (s: number) =>
    path.map(([x, y], i): P2 => {
      const [a, b] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [x - ((b[1] - a[1]) / l) * s, y + ((b[0] - a[0]) / l) * s];
    });
  return [...side(-w / 2), ...side(w / 2).reverse()];
}
const bend = (x: number, y: number, r: number, h: number, from: number, to: number, n: number): P2[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = ((from + ((to - from) * i) / n) * Math.PI) / 180;
    return [x + r * Math.cos(t), y + h * Math.sin(t)];
  });

/** The name of the station in deep painted letters standing on the canopy. */
function name(kit: Kit, y: number) {
  const wall = facing(0, 20.15),
    n = kit.sides(20);
  const stroke = (color: string, path: P2[], w = 0.15) => kit.slab(wall, ribbon(path.map(([a, b]) => [a, b + y]), w), -0.6, 0, ["paint", color], { bevel: 0.015, back: true });
  stroke("#c9ab22", [[0.98, 2.45], [0.98, 0.72], ...bend(0.42, 0.68, 0.56, 0.6, -8, -176, n)]);
  stroke("#cf8f4c", [[1.4, 0], [1.93, 2.1]], 0.2);
  stroke("#cf8f4c", [[1.68, 1.06], [2.08, 1.06], [2.33, 0]], 0.15);
  for (const [x, color] of [[2.62, "#c29f1d"], [3.92, "#c4b387"]] as [number, string][]) {
    stroke(color, [[x, 0], [x, 2]], 0.18);
    stroke(color, [[x, 1.92], [x + 0.45, 1.92], ...bend(x + 0.45, 1.44, 0.46, 0.48, 78, -78, n), [x, 0.96]]);
    stroke(color, [[x + 0.45, 0.93], [x + 1.12, 0]], 0.17);
  }
  stroke("#7fc0ba", [[5.55, 0], [5.55, 0.98]], 0.26);
  stroke("#7fc0ba", [[5.6, 0.85], [5.06, 1.72]], 0.24);
  stroke("#7fc0ba", [[5.5, 0.85], [6.0, 2.05]], 0.22);
}

function canopy(kit: Kit) {
  const [l, r, back, edge, soffit, lid] = [-12.8, 12.6, 16.5, 20.4, 2.55, 3.18];
  const plan = plot(l, back, r, edge);
  kit.course(plan, soffit, [[0, 0], [0, lid - soffit], [-0.3, lid - soffit], [-0.3, lid - soffit - 0.12]], concrete, { closed: true });
  kit.face(plan.map(([u, v]): P3 => [u, soffit, v]).reverse(), under);
  kit.face(plan.map(([u, v]): P3 => [u, lid - 0.1, v]), membrane);
  for (const [u, w] of [[-11.5, 0.75], [-5.7, 0.45], [0, 0.42], [5.7, 0.45], [11.6, 0.75]]) {
    const g = kit.ground(u, 18.6);
    kit.block(facing(u, 0), 0, w, g - 0.5, soffit, 17.3, 19.9, concrete, 0.03);
  }
  name(kit, lid - 0.02);
  for (const u of [-9, 9.9]) {
    const sign = facing(u, 19.6, 90);
    if (!kit.far) kit.tube([[u, lid - 0.1, 19.6], [u, lid + 0.5, 19.6]], 0.09, dark, 8);
    kit.slab(sign, rect(-0.6, lid + 0.35, 0.6, lid + 1.85), -0.14, 0.14, steel, { bevel: 0.02, back: true });
    for (const f of [sign, sign.turn(180)]) emblem(kit, f, 0, lid + 0.35, 1.18, 0.142);
  }
  if (kit.far) return;
  // Bicycle racks between the piers.
  for (const [a, b] of [[-4.6, -1.2], [1.1, 4.6]])
    row(a, b, 0.42, (u) => {
      const g = kit.ground(u, 18.6) + 0.1;
      kit.tube([[u, g, 18], [u, g + 0.75, 18], [u, g + 0.85, 18.15], [u, g + 0.85, 18.75], [u, g + 0.75, 18.9], [u, g, 18.9]], 0.025, steel, 6);
    });
}

function build(kit: Kit) {
  groundFloor(kit);
  flats(kit);
  canopy(kit);
  // The sign of the corner shop.
  const front = facing(-16, street);
  kit.block(front, 0, 3.4, 3.2, 3.95, 0, 0.12, white, 0.02);
  letters(kit, front, "COUCHE-TARD", -0.27, 3.45, 0.27, 0.122, ink, { weight: 0.18, spacing: 0.24 });
  kit.panel(front, rect(1.24, 3.28, 1.64, 3.87), ["paint", "#c8332b"], 0.125);
  if (kit.far) return;
  floor(kit, [[-24.6, 20], [18.7, 20], [18.7, 8.2], [-24.6, 8.2]], concrete);
  floor(kit, [[18.7, 20], [25.3, 19.8], [26, 14], [26, 8.2], [18.7, 8.2]], concrete);
  floor(kit, [[-24.6, 8.2], [-18.9, 8.2], [-18.9, -16.3], [-24.6, -12.5]], concrete);
  bed(kit, [[-23.9, 5.5], [-21.9, 5.5], [-21.9, -1.5], [-23.9, -1.5]], 0.3);
}

export const jarry: Site = {
  name: "Métro Jarry",
  roofs: [375],
  origin: [-518.724, 165.629],
  degrees: 112.335,
  radius: 42,
  build,
};
