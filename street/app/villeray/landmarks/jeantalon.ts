import type { Site } from "./index.ts";
import { between, facing, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "./kit.ts";
import { floor, lobby, shade, signpost, swingDoors } from "./metro.ts";
import { balcony, box, letters, parapet, plot, reach, row, shell, vent } from "./parts.ts";

const brown: Finish = ["brick", "#5f5653"];
const pale: Finish = ["metal", "#bdb8ae"];
const grey: Finish = ["metal", "#77797c"];
const seam: Finish = ["metal", "#8f8b83"];
const band: Finish = ["metal", "#a4a6a7"];
const groove: Finish = ["metal", "#4a4c4e"];
const orange: Finish = ["paint", "#813b2b"];
const dark: Finish = ["metal", "#2b2c2e"];
const frame: Finish = ["metal", "#9da09f"];
const concrete: Finish = ["limestone", "#a39d92"];
const plinth: Finish = ["limestone", "#b3aa9a"];
const membrane: Finish = ["gravel", "#c9c9c5"];
const soffit: Finish = ["paint", "#4b4a49"];
const red: Finish = ["paint", "#c3202c"];
const blue: Finish = ["paint", "#3f86bf"];
const white: Finish = ["paint", "#eceae6"];
const panes = ["#4c5b63", "#6c7b80", "#38444b", "#839094"];
const shopPanes = ["#54645f", "#46544f", "#66756d"];

const low = -1.3;
// Underside and top of the grey band, the brick parapet, the floor of the upper flats and the thin roof over them.
const [under, ledge, brickTop, upper, roof] = [4.5, 5.42, 15.55, 15.0, 21.5];
const [east, metalLine] = [19.4, 19.2];

/** The round corner, from the front to the side, r metres around its middle. */
const corner = (r: number, angles: number[]): P2[] => angles.map((t) => [16.2 + r * Math.sin((t * Math.PI) / 180), 17.7 + r * Math.cos((t * Math.PI) / 180)]);
const round = (kit: Kit) => Array.from({ length: kit.sides(24) / 4 + 1 }, (_, i, l = kit.sides(24) / 4) => (90 * i) / l);

/** A tall window with a small light at its foot, in the wall from depth zero. */
const tall = (a: number, y: number, n: number, w = 0.66, h = 2.05): Opening => ({
  loop: rect(a - w / 2, y, a + w / 2, y + h), depth: 0.16, glass: shade(n, panes), frame: dark, frameWidth: 0.06,
});
const wide = (a0: number, a1: number, y0: number, y1: number, columns: number, n: number): Opening => ({
  loop: rect(a0, y0, a1, y1), depth: 0.12, glass: shade(n, panes), frame, frameWidth: 0.07, columns, rows: 1, bar: 0.06,
});
/** An opening into the wall with the room behind it left dark. */
const hollow = (a0: number, a1: number, y0: number, y1: number): Opening => ({ loop: rect(a0, y0, a1, y1), depth: 1.3, glass: ["glass", "#23282b"], frame: grey, frameWidth: 0.08, columns: 2, rows: 1, bar: 0.08 });

/** The brick storeys: the round corner, the long wall along rue Berri and the pieces along rue Jean-Talon. */
function brick(kit: Kit) {
  const side = between([east, 17.7], [east, -9.7]),
    at = (v: number) => 17.7 - v;
  const holes: Opening[] = [];
  for (const [k, y] of [9.05, 12.05].entries()) {
    [16.85, 10.6, 9.3, 3.58, 1.9, -3.67, -5.35, -6.95, -8.6].forEach((v, i) => holes.push(tall(at(v), y, i + k * 9)));
    for (const [v0, v1] of [[14.83, 12.32], [8.26, 6.06], [0.95, -1.27]]) holes.push(hollow(at(v0), at(v1), y + 0.65, y + 2.1));
  }
  for (const [i, [v0, v1, w0, w1]] of [[14.73, 12.27, 11.73, 10.2], [8.2, 6.06, 5.37, 3.99], [0.95, -1.33, -1.93, -3.28]].entries()) {
    holes.push(wide(at(v0), at(v1), 5.5, 7.2, 3, i), wide(at(w0), at(w1), 5.5, 7.2, 2, i + 7));
    if (!kit.far) kit.panel(side, rect(at(v1), 5.5, at(w0), 7.2), grey, 0.01);
  }
  const lift = ledge - 0.3;
  kit.wall(side, rect(0, lift, 27.4, brickTop), brown, holes);
  const bend = corner(3.2, round(kit));
  bend.slice(1).forEach((q, i) => kit.wall(between(bend[i], q), rect(0, lift, reach(bend[i], q), brickTop), brown));
  const start: P2 = [9, 20.5],
    front = between(start, bend[0]),
    a = (x: number) => x - 9;
  kit.wall(front, rect(0, lift, reach(start, bend[0]), brickTop), brown, [
    ...[9.2, 12.1].flatMap((y, k) => [14, 15.35].map((x, i) => tall(a(x), y, 30 + i + 2 * k, 0.85, 1.95))),
    wide(a(12.5), a(15.1), 5.5, 7.3, 4, 41),
  ]);
  kit.wall(between([9, 17], start), rect(0, lift, 3.5, brickTop), brown);
  // Printed banner on the round corner.
  if (!kit.far) {
    const wrap = corner(3.24, [8, 22, 36, 50, 64, 78]);
    wrap.slice(1).forEach((q, i) => kit.panel(between(wrap[i], q), rect(0, 7.75, reach(wrap[i], q), 9.35), i < 2 ? ["paint", "#8f8a86"] : white, 0));
  }
  const rim: P2[] = [[9, 17], start, ...bend, [east, -9.7]];
  parapet(kit, rim, upper - 0.2, brickTop, brown, dark, { thick: 0.25, out: 0.04, h: 0.08 });
  kit.face([[2.2, upper - 0.2, 17], [9, upper - 0.2, 17], [9, upper - 0.2, 20.5], ...bend.map(([x, v]): P3 => [x, upper - 0.2, v]), [east, upper - 0.2, -9.7], [2.2, upper - 0.2, -9.7]], membrane);
  // The lower brick volume at the west end floats over a terrace.
  const west: P2[] = [[-0.3, 19.3], [4.9, 19.95], [4.9, 10], [0.2, 10]];
  shell(kit, west, 7.5, 12.6, brown, (i) => (i ? [] : [1.45, 2.65, 3.85].map((x, n) => tall(x, 9.1, 50 + n, 0.65, 1.7))));
  kit.face(west.map(([x, v]): P3 => [x, 7.5, v]).reverse(), soffit);
  kit.face(west.map(([x, v]): P3 => [x, 12.1, v]), membrane);
  parapet(kit, west, 12.1, 12.6, brown, dark, { thick: 0.25, out: 0.04, h: 0.08, closed: true });
  // Metal loggia between the two brick volumes.
  const gap = between([4.9, 19.95], [9, 20.4]),
    l = 4.12;
  kit.slab(gap, rect(0, 7.4, l, 9.7), -0.12, 0, grey, { bevel: 0.01, back: true });
  kit.slab(gap, rect(0, 12.35, l, 12.6), -0.2, 0, grey, { bevel: 0.01, back: true });
  kit.block(gap, l / 2, 0.12, 9.7, 12.35, -0.12, 0, grey, 0);
  kit.face([[4.9, 7.4, 17], [9, 7.4, 17], [9, 7.4, 20.4], [4.9, 7.4, 19.95]], soffit);
  kit.face([[4.9, 7.5, 19.95], [9, 7.5, 20.4], [9, 7.5, 17], [4.9, 7.5, 17]], concrete);
  if (!kit.far) {
    for (const x of [0.9, 4.7, 8.7]) kit.tube([[x, ledge - 0.2, 18.7], [x, 7.5, 18.7]], 0.2, concrete, 12);
    // Railing of the terrace on the band.
    const rail = between([0.5, 19.2], [9, 20.3]);
    kit.slab(rail, rect(0.2, ledge + 0.1, 8.3, ledge + 0.75), -0.03, 0, ["glass", "#8fa09f"], { bevel: 0, back: true });
    kit.block(rail, 4.25, 8.2, ledge + 0.75, ledge + 0.8, -0.05, 0.02, frame, 0);
    if (kit.fine) row(0.2, 8.4, 1.36, (x) => kit.block(rail, x, 0.05, ledge, ledge + 0.75, -0.04, 0.02, frame, 0));
  }
}

/** Upright seams that give a metal wall its folds. */
function folds(kit: Kit, wall: Frame, a0: number, a1: number, y0: number, y1: number) {
  if (kit.fine) row(a0, a1, 0.42, (a) => kit.panel(wall, rect(a - 0.02, y0, a + 0.02, y1), seam, 0.006));
}

/** Two storeys clad in pale metal, with loggias between them, under a thin roof that sticks out. */
function penthouse(kit: Kit) {
  const wall = between([metalLine, 16.6], [metalLine, -9.7]),
    at = (v: number) => 16.6 - v,
    top = roof - 0.05,
    mid = 18.72;
  const boxes: [number, number, number[]][] = [[16.6, 14.77, []], [11.95, 8.1, [10.24, 8.9]], [5.53, 0.57, [3.1, 1.4]], [-1.99, -9.7, [-4.2, -5.98, -7.57, -9.2]]];
  for (const [v0, v1, lights] of boxes) {
    const [a0, a1] = [at(v0), at(v1)];
    kit.wall(wall, rect(a0, upper - 0.3, a1, top), pale, lights.flatMap((v, i) => [15.95, 19.15].map((y, k) => tall(at(v), y, 60 + i * 2 + k + a0, 0.7, 1.4))));
    folds(kit, wall, a0, a1, brickTop, top);
    if (!kit.far) {
      for (const v of lights) for (const y of [17.38, 20.58]) kit.panel(wall, rect(at(v) - 0.36, y, at(v) + 0.36, y === 17.38 ? mid - 0.1 : top), grey, 0.012);
      kit.block(wall, (a0 + a1) / 2, a1 - a0, mid - 0.09, mid + 0.09, 0, 0.05, pale, 0.01);
    }
  }
  for (const [v0, v1] of [[14.77, 11.95], [8.1, 5.53], [0.57, -1.99]]) {
    const [a0, a1] = [at(v0), at(v1)],
      deep = 1.6;
    kit.panel(wall.move(0, 0, -deep), rect(a0, upper - 0.2, a1, top), pale);
    kit.panel(between([metalLine, v0], [metalLine - deep, v0]), rect(0, upper - 0.2, deep, top), pale);
    kit.panel(between([metalLine - deep, v1], [metalLine, v1]), rect(0, upper - 0.2, deep, top), pale);
    kit.slab(wall, rect(a0, 17.45, a1, mid), -0.1, 0, grey, { bevel: 0, back: true });
    kit.face([wall.at(a0, 17.5, 0), wall.at(a1, 17.5, 0), wall.at(a1, 17.5, -deep), wall.at(a0, 17.5, -deep)], concrete);
    kit.face([wall.at(a0, 17.45, -deep), wall.at(a1, 17.45, -deep), wall.at(a1, 17.45, 0), wall.at(a0, 17.45, 0)], soffit);
    if (!kit.far) for (const y of [15.05, 17.55]) kit.panel(wall.move(0, 0, -deep), rect(a0 + 0.4, y, a1 - 0.4, y + 2.1), shade(a0 + y, panes), 0.02);
  }
  // South, west and north walls.
  const south = between([2.2, 16.6], [metalLine, 16.6]);
  kit.wall(south, rect(0, ledge - 0.3, 17, top), pale, [
    ...[15.3, 18.4].flatMap((y, k) => [5.4, 9.8, 13.2].map((x, i) => wide(x - 1.1, x + 1.1, y, y + 2, 2, 80 + i + 4 * k))),
    wide(3.4, 5.4, 9.8, 11.9, 2, 90),
    wide(0.6, 2.2, 12.3, 14.3, 2, 91),
  ]);
  folds(kit, south, 0, 17, ledge, top);
  if (!kit.far) kit.block(south, 8.5, 17, mid - 0.09, mid + 0.09, 0, 0.05, pale, 0.01);
  // The roof.
  const lid = plot(2, -14.2, 20.35, 17.75);
  kit.course(lid, roof, [[-0.35, 0], [0, 0.12], [0, 0.4], [-0.25, 0.42], [-0.25, 0.3]], frame, { closed: true });
  kit.face(lid.map(([u, v]): P3 => [u, roof + 0.02, v]).reverse(), soffit);
  kit.face(lid.map(([u, v]): P3 => [u, roof + 0.3, v]), membrane);
}

/** The court side of the tall block, seen only from the air and through the gaps. */
function courtSide(kit: Kit) {
  const line: P2[] = [[5.6, -7.2], [2.9, -3.8], [2.2, 10], [2.2, 16.6]];
  for (let i = 0; i + 1 < line.length; i++) {
    const wall = between(line[i], line[i + 1]),
      l = reach(line[i], line[i + 1]);
    const n = Math.max(1, Math.floor(l / 3.2));
    kit.wall(wall, rect(0, low, l, roof), i ? brown : pale, Array.from({ length: 5 }, (_, k) => k).flatMap((k) => Array.from({ length: n }, (_, j) => wide((l * (j + 0.5)) / n - 0.6, (l * (j + 0.5)) / n + 0.6, 6.2 + k * 3, 7.9 + k * 3, 2, 100 + i * 20 + j * 5 + k))));
    if (i === 1 && !kit.far) for (let k = 0; k < 5; k++) for (const a of [2.3, 8.4]) balcony(kit, wall, a, 5.6 + k * 3, 1.7, 1.4, concrete, dark, { every: 0.16 });
  }
  const bay = between([5.6, -10.4], [5.6, -7.2]);
  kit.wall(bay, rect(0, low, 3.2, roof), pale);
  // Low deck along the court.
  shell(kit, [[2.9, -9.5], [0.9, 0], [-0.3, 19.2]].map((p) => p as P2).reverse().concat([[2.6, 19.2], [3.4, -9.5]]), low, 5.05, brown, undefined, [2, 3, 4]);
  const deck: P2[] = [[-0.3, 19.2], [3, 19.5], [5.8, -10.4], [2.9, -9.5], [0.9, 0]];
  kit.face(deck.map(([u, v]): P3 => [u, 5.05, v]), membrane);
  shell(kit, [[2.9, -9.5], [0.9, 0], [-0.3, 19.2]] as P2[], low, 5.05, brown, undefined, [2]);
  parapet(kit, [[2.9, -9.5], [0.9, 0], [-0.3, 19.2]], 5.05, 5.3, brown, dark, { thick: 0.2, out: 0.03, h: 0.06 });
}

/** Six storeys of brick with strips of orange, standing over the two entrances of the station. */
function stationBlock(kit: Kit) {
  const [s, n] = [-14.2, -28.5];
  const plan: P2[] = [[17.9, s], [22, s], [22.6, n], [-3.7, -26.8], [-3.3, -10.7], [5.6, -10.4]];
  const rows = [5.75, 8.95, 11.9, 14.95, 17.95];
  const south = between(plan[0], plan[1]),
    side = between(plan[1], plan[2]),
    rear = between(plan[2], plan[3]),
    at = (v: number) => s - v;
  // South face: a window, a panel, a window and a panel in every storey.
  kit.wall(south, rect(0, ledge - 0.3, 4.1, roof), brown, rows.flatMap((y, i) => [wide(1.95, 2.5, y, y + 1.9, 1, 130 + i), wide(2.95, 3.45, y, y + 1.9, 1, 140 + i)].map((o) => ({ ...o, frame: orange }))));
  if (!kit.far) for (const y of rows) for (const [a, b] of [[1.6, 1.95], [2.5, 2.95], [3.45, 4.1]]) kit.panel(south, rect(a, y, b, y + 1.95), orange, 0.012);
  else for (const y of rows) kit.panel(south, rect(3.4, y, 4.1, y + 1.95), orange, 0.02);
  kit.wall(side, rect(0, ledge - 0.3, reach(plan[1], plan[2]), roof), brown, [
    ...rows.flatMap((y, i) => [tall(at(-17.45), y, 150 + i, 0.75, 1.95), tall(at(-19.6), y, 160 + i, 0.75, 1.95)]),
    ...rows.map((y, i) => ({ ...wide(at(-26), at(-27.4), y, y + 1.9, 2, 170 + i), frame: orange })),
  ]);
  if (!kit.far) for (const y of rows) {
    kit.panel(side, rect(0, y, 0.35, y + 1.95), orange, 0.012);
    kit.panel(side, rect(at(-25.4), y, at(-26), y + 1.9), orange, 0.012);
  }
  // Toward the neighbours: windows, and balconies in three stacks.
  const l = reach(plan[2], plan[3]);
  kit.wall(rear, rect(0, low, l, roof), brown, rows.flatMap((y, i) => [2.2, 8, 10.6, 16.4, 22, 24.6].map((a, j) => wide(a - 0.75, a + 0.75, y, y + 1.6, 2, 180 + i * 7 + j))));
  if (!kit.far) for (const a of [5.3, 13.6, 19]) for (const y of rows) balcony(kit, rear, a, y - 0.4, 2, 1.5, concrete, dark, { every: 0.16 });
  // The second pair of station doors, on the street behind.
  const h = kit.ground(12.5, -30) + 0.1;
  kit.panel(rear, rect(0, low, 17.6, under), grey, 0.04);
  swingDoors(kit, rear, 10.1, h, 3.3, 2.5, 0.05, "JEAN-TALON", { leaves: 4 });
  for (const x of [9.3, 10.9]) kit.panel(rear, rect(x - 0.76, h + 2.6, x + 0.76, under - 0.1), lobby(x, shopPanes), 0.055);
  for (const [a0, a1] of [[1.2, 7.4], [12.8, 16.6]]) kit.panel(rear, rect(a0, 0.6, a1, 2.6), lobby(a0, shopPanes), 0.05);
  kit.wall(between(plan[3], plan[4]), rect(0, 14.8, 16.1, roof), pale, rows.slice(3).flatMap((y, i) => [4, 8, 12].map((a, j) => wide(a - 0.8, a + 0.8, y + 0.6, y + 2.1, 2, 220 + i * 3 + j))));
  kit.wall(between(plan[4], plan[5]), rect(0, low, 8.9, roof), pale, rows.flatMap((y, i) => [2.2, 6.4].map((a, j) => wide(a - 0.8, a + 0.8, y, y + 1.8, 2, 230 + i * 2 + j))));
  kit.face(plan.map(([u, v]): P3 => [u, roof - 0.1, v]), membrane);
  parapet(kit, [plan[0], plan[1], plan[2], plan[3], plan[4], plan[5]], roof - 0.1, roof, brown, dark, { thick: 0.3, out: 0.05, h: 0.1 });
  // Balconies of grey metal in the corner over the arcade.
  const back = between([17.9, -9.7], [17.9, s]),
    w = 4.5;
  kit.panel(back, rect(0, ledge - 0.2, w, roof), grey);
  kit.panel(between([east, -9.7], [17.9, -9.7]), rect(0, ledge - 0.2, 1.5, roof), brown);
  for (let k = 0; k < 5; k++) {
    const y = 5.6 + k * 3;
    if (k) {
      kit.slab(back, rect(0.02, y - 0.2, 3.3, y + 1.05), 1.35, 1.47, grey, { bevel: 0, back: true });
      kit.face([back.at(0, y, 1.4), back.at(w, y, 1.4), back.at(w, y, 0), back.at(0, y, 0)], concrete);
      kit.face([back.at(0, y - 0.15, 0), back.at(w, y - 0.15, 0), back.at(w, y - 0.15, 1.4), back.at(0, y - 0.15, 1.4)], soffit);
    }
    if (!kit.far) kit.panel(back, rect(0.5, y + 0.05, 2.8, y + 2.1), shade(250 + k, panes), 0.02);
  }
  if (!kit.far) kit.tube([[19.3, ledge, -11.3], [19.3, roof, -11.3]], 0.05, frame, 6);
  // Lift house and machines.
  shell(kit, plot(6, -19.2, 11.1, -11.1), roof - 0.2, 25.45, grey);
  kit.face(plot(6, -19.2, 11.1, -11.1).map(([u, v]): P3 => [u, 25.4, v]), membrane);
  parapet(kit, plot(6, -19.2, 11.1, -11.1), 25.4, 25.5, grey, dark, { closed: true, thick: 0.2, out: 0.04, h: 0.08 });
  if (kit.far) return;
  for (const [u, v, w1, h, d] of [[9.5, -7.6, 2.2, 1.2, 1.4], [13.8, -7.2, 2.6, 0.9, 1.2], [8.6, 2.6, 1.6, 1.4, 3.6], [8.3, 6.8, 1.4, 1.1, 1.4], [9.8, 9, 3, 1.3, 2.2], [9.6, -4.9, 1.8, 0.8, 1.2]]) box(kit, [u, roof + 0.3, v], [w1, h, d], frame);
  for (const [u, v] of [[3, -22], [8.8, -22.5], [14.5, -15.8], [20, -22.5], [4.6, 3], [4.6, 12.6], [14, -1], [15, 5.6], [15.4, 12]]) vent(kit, u, v < -14 ? roof - 0.1 : roof + 0.3, v, frame, 0.6, 0.16);
}

/** Four storeys of flats along the lane, with bays toward the court. */
function wing(kit: Kit) {
  const plan: P2[] = [[-52, -9.4], [-3.4, -11.6], [-3.7, -26.8], [-52.6, -23.9]];
  const top = 15.3,
    rows = [1, 3.9, 6.8, 9.7, 12.5];
  const windows = (at: number[], w: number, seed: number) => rows.flatMap((y, i) => at.map((a, j) => wide(a - w / 2, a + w / 2, y + 0.3, y + 1.9, 2, seed + i * 5 + j)));
  const [court, , lane, end] = plan.map((p, i) => between(p, plan[(i + 1) % 4]));
  kit.wall(court, rect(0, low, 48.65, top), pale, windows([6.4, 14.6, 20, 23, 31.6, 37, 40.6, 44.6], 1.5, 300));
  kit.wall(lane, rect(0, low, 49, top), brown, windows([1.4, 5.6, 7.9, 12.2, 15.4, 20, 23.4, 28.4, 31.8, 36.6, 40, 44, 47], 1.3, 400));
  kit.wall(end, rect(0, low, 14.5, top), brown, windows([3.4, 10.4], 1.2, 500));
  for (const [u0, u1] of [[-51, -47.6], [-44.4, -39], [-35, -29.7], [-28, -22.6], [-17.8, -12.7], [-10.2, -5]]) {
    const v = -9.4 - (u0 + 52) * 0.0453,
      loop = plot(u0, v - 0.4, u1, v + 1.6),
      l = u1 - u0;
    shell(kit, loop, low, 11.7, brown, (i) => (i ? [] : rows.slice(0, 4).map((y, k) => hollow(l * 0.52, l - 0.35, y + 0.2, y + 2.1)).concat(rows.slice(0, 4).map((y, k) => wide(0.4, l * 0.42, y + 0.3, y + 1.9, 2, 520 + k + u1)))), [2]);
    kit.face(loop.map(([u, w]): P3 => [u, 11.65, w]), concrete);
  }
  if (!kit.far) for (const a of [2.2, 10, 18.5, 27, 35.8]) for (const y of rows.slice(1)) balcony(kit, lane, a, y, 1.8, 1.4, concrete, dark, { every: 0.16 });
  kit.face(plan.map(([u, v]): P3 => [u, 15, v]), membrane);
  parapet(kit, [plan[2], plan[3], plan[0], plan[1]], 15, top, brown, dark, { thick: 0.3, out: 0.05, h: 0.08 });
  if (kit.far) return;
  for (const u of [-44, -27.6]) box(kit, [u, 15, -16.5], [2.6, 1.3, 1.6], frame);
  for (let u = -49; u < -6; u += 5.3) vent(kit, u, 15, -20 + ((u * 7) % 3), frame, 0.6, 0.15);
}

/** The painted sign of the pharmacy: a blue cone over red letters. */
function logo(kit: Kit, wall: Frame, a: number, y: number, h: number, d: number) {
  const w = h * 0.95,
    cone = (s: number): P2[] => [[a - (w / 2) * s, y + (h / 2) * (1 - s)], [a + (w / 2) * s, y + (h / 2) * (1 - s)], [a + w * 0.3 * s, y + (h / 2) * (1 + s)], [a - w * 0.3 * s, y + (h / 2) * (1 + s)]];
  kit.slab(wall, cone(1), d, d + 0.18, white, { bevel: 0.01 });
  kit.panel(wall, cone(0.9), blue, d + 0.186);
  letters(kit, wall, "JC", a, y + h * 0.1, h * 0.46, d + 0.19, red, { weight: 0.24, spacing: 0.3 });
}

/** Glass in a grey frame between two points, over a stone sill, with a transom. */
function shopfront(kit: Kit, p: P2, q: P2, seed: number, each = 1.7) {
  const wall = between(p, q),
    l = reach(p, q);
  kit.panel(wall, rect(0, low, l, 0.75), plinth, 0.04);
  kit.panel(wall, rect(0, 0.75, l, under), frame);
  const n = Math.max(1, Math.round(l / (kit.far ? each * 3 : each)));
  for (let i = 0; i < n; i++) {
    const [a, b] = [(l * i) / n + 0.05, (l * (i + 1)) / n - 0.05];
    kit.panel(wall, rect(a, 0.83, b, 2.35), lobby(seed + i, shopPanes), 0.012);
    kit.panel(wall, rect(a, 2.52, b, 3.42), lobby(seed + i + 30, shopPanes), 0.012);
    kit.panel(wall, rect(a, 3.5, b, under - 0.05), lobby(seed + i + 60, shopPanes), 0.012);
  }
  if (!kit.far) kit.block(wall, l / 2, l, 2.36, 2.52, 0, 0.12, frame, 0.02);
  return wall;
}

/** Ground floor: brick and shop windows along rue Jean-Talon, the pharmacy at the corner and the station past the arcade. */
function groundFloor(kit: Kit) {
  const [a, b, c] = [[-0.3, 19.2], [9.5, 20.45], [16.2, 21.05]] as P2[];
  const west = between(a, b),
    l = reach(a, b);
  const lights = [1.95, 4.05, 6.15, 8.3].flatMap((x, i) => [0.95, 2.95].map((y, k) => ({ ...tall(x, y, i * 2 + k, 0.6, k ? 1.4 : 1.7), frame })));
  kit.wall(west, rect(0, low, l, under), brown, lights);
  kit.panel(west, rect(0, low, l, 0.7), plinth, 0.03);
  if (!kit.far) {
    kit.block(west, l / 2 + 0.4, l - 0.8, 2.72, 2.86, 0, 0.08, plinth, 0.01);
    kit.panel(west, rect(0.15, 0.05, 1.1, 2.3), white, 0.035);
  }
  const front = shopfront(kit, b, c, 1);
  if (!kit.far) {
    logo(kit, front, 0.75, 2.75, 0.8, 0.13);
    letters(kit, front, "JEAN COUTU", 3.45, 2.85, 0.6, 0.18, red, { weight: 0.26, spacing: 0.22 });
  }
  const turn = corner(3.35, [0, 23, 67, 90]);
  shopfront(kit, turn[0], turn[1], 11, 1.3);
  shopfront(kit, turn[2], turn[3], 14, 1.3);
  const doors = between(turn[1], turn[2]),
    w = reach(turn[1], turn[2]);
  kit.panel(doors, rect(0, low, w, under), frame);
  kit.panel(doors, rect(0.1, 2.6, w - 0.1, under - 0.1), lobby(7, shopPanes), 0.012);
  for (let i = 0; i < 4; i++) kit.panel(doors, rect(0.12 + (i * (w - 0.2)) / 4, 0.2, 0.04 + ((i + 1) * (w - 0.2)) / 4, 2.35), lobby(i, ["#49565a", "#5a686b"]), 0.012);
  if (!kit.far) {
    for (const i of [0.5, 3.5]) kit.panel(doors, rect(w * i / 4 - 0.22, 0.45, w * i / 4 + 0.22, 0.95), ["paint", "#5c3a86"], 0.02);
    logo(kit, doors, w / 2, 2.62, 1.75, 0.15);
  } else kit.panel(doors, rect(0.7, 2.7, 1.9, 4.3), red, 0.03);
  const [p, q] = [turn[3], [20.8, -8.9]] as P2[];
  const long = shopfront(kit, p, q, 21, 1.65);
  if (!kit.far) {
    logo(kit, long, 9.25, 2.55, 1, 0.13);
    letters(kit, long, "JEAN COUTU", 14.7, 2.68, 0.78, 0.18, red, { weight: 0.26, spacing: 0.24 });
  } else kit.panel(long, rect(10.6, 2.6, 18.6, 3.4), red, 0.03);
  // The arcade and its round column.
  kit.panel(between(q, [18.2, -8.9]), rect(0, low, 2.6, under), frame);
  kit.panel(between([18.2, -8.9], [18.2, -14.2]), rect(0, low, 5.3, under), grey);
  kit.panel(between([18.2, -14.2], [21.7, -14.2]), rect(0, low, 3.5, under), grey);
  kit.tube([[21, low, -11.2], [21, under + 0.05, -11.2]], 0.32, concrete, kit.sides(20));
  kit.face([[18.2, under, -14.2], [22, under, -14.2], [20.9, under, -8.9], [18.2, under, -8.9]], soffit);
  const block = between([21.7, -14.2], [22.3, -28.5]);
  kit.panel(block, rect(0, low, 14.3, under), grey);
  const g = kit.ground(22, -16) + 0.1;
  swingDoors(kit, block, 1.95, g, 3.3, 2.5, 0.01, "JEAN-TALON", { leaves: 4 });
  for (const x of [1.15, 2.75]) kit.panel(block, rect(x - 0.76, g + 2.6, x + 0.76, under - 0.1), lobby(x, shopPanes), 0.015);
  kit.panel(block, rect(6.2, 0.6, 13.9, 2.4), lobby(3, shopPanes), 0.015);
  if (!kit.far) {
    kit.block(block, 10, 7.9, 2.45, 2.62, 0, 0.1, frame, 0.01);
    row(6.2, 13.9, 1.54, (x) => kit.block(block, x, 0.06, 2.62, under, 0, 0.05, frame, 0));
    for (let x = 6.2; x < 14; x += 1.54) kit.block(block, x, 0.06, 0.6, 2.45, 0.01, 0.05, frame, 0);
  }
}

/** The grey metal band that ties the ground floor together all along both streets. */
function ledgeBand(kit: Kit) {
  const line: P2[] = [[0.8, 9.9], [-0.15, 19.4], [9.5, 20.6], ...corner(3.5, round(kit)), [22.1, -14.2], [22.7, -28.6], [5, -27.5]];
  const run = line.slice(1);
  kit.course(run, under, [[-0.3, 0], [0.1, 0], [0.18, 0.06], [0.18, 0.4], [0.08, 0.42], [0.08, 0.5], [0.3, 0.52], [0.3, 0.86], [0.38, 0.88], [0.38, 0.94], [-0.4, 0.94]], band);
  if (!kit.far) kit.course(run, under + 0.42, [[0.085, 0], [0.085, 0.08]], groove);
  const inner: P3[] = [[east, ledge - 0.02, 17.7], [22.1, ledge - 0.02, -14.2], [17.8, ledge - 0.02, -14.2], [17.8, ledge - 0.02, -9.7], [east, ledge - 0.02, -9.7]];
  kit.face([inner[0], inner[1], inner[4]], membrane);
  kit.face([inner[4], inner[1], inner[2], inner[3]], membrane);
  kit.face([[-0.1, ledge - 0.03, 19.3], [9.2, ledge - 0.03, 20.5], [9.2, ledge - 0.03, 16.6], [2.2, ledge - 0.03, 16.6]], concrete);
}

function build(kit: Kit) {
  groundFloor(kit);
  ledgeBand(kit);
  brick(kit);
  penthouse(kit);
  stationBlock(kit);
  courtSide(kit);
  wing(kit);
  signpost(kit, 23.6, -12.6, 0, { foot: false, bottom: 2.95, w: 0.95 });
  if (kit.far) return;
  floor(kit, [[-0.3, 19.2], [9.5, 20.4], [16.3, 21], [19.6, 17.7], [21.4, 20], [20.6, 22], [-0.3, 22]], concrete);
  floor(kit, [[19.4, 18], [21.5, 19.8], [23.1, -7.3], [23.2, -28], [18, -14.2], [18, -8.9]], concrete);
}

export const jeantalon: Site = {
  name: "Métro Jean-Talon, rue Berri",
  roofs: [270],
  origin: [547.7275, 682.824],
  degrees: 26.005,
  radius: 60,
  build,
};
