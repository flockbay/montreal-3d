import type { Site } from "../index.ts";
import { between, facing, reach, rect, type Finish, type Kit, type Opening, type P2, type P3 } from "../kit.ts";
import { facade, strip } from "../frontage.ts";
import { box, cross, door, flatRoof, handrail, letters, masonry, plot, shell, tiers, type Light } from "../parts.ts";
import { terrace } from "./trim.ts";

const brick: Finish = ["yellowbrick", "#7c7265"];
const pattern: Finish = ["yellowbrick", "#706350"];
const stone: Finish = ["limestone", "#8d8c88"];
const rough: Finish = ["rockface", "#8c8b88"];
const steps: Finish = ["limestone", "#8e8a81"];
const copper: Finish = ["copper", "#566f64"];
const trim: Finish = ["patina", "#4c7566"];
const eaves: Finish = ["patina", "#3d5248"];
const boards: Finish = ["boards", "#748679"];
const motif: Finish = ["paint", "#3f7c7c"];
const wood: Finish = ["boards", "#694027"];
const mullion: Finish = ["paint", "#8f9391"];
const sash: Finish = ["paint", "#9b9789"];
const amber: Finish = ["glass", "#3c2f2c"];
const pane: Finish = ["glass", "#48535a"];
const dusk: Finish = ["glass", "#1d2426"];
const leaded: Finish = ["leaded", "#3a4240"];
const night: Finish = ["dark", "#171b1a"];
const glazed: Finish = ["brick", "#5f7462"];
const deep: Finish = ["paint", "#1f4a3e"];
const felt: Finish = ["gravel", "#5c5d5c"];
const sheet: Finish = ["metal", "#3b4240"];
const iron: Finish = ["metal", "#23272a"];
const gold: Finish = ["gilt", "#a98a4d"];
const plaster: Finish = ["paint", "#aaa593"];
const white: Finish = ["paint", "#c4c5c0"];

const low = -1.2;
/** The nave between its side walls, its flat roof and its back wall. */
const [nl, nr, roof, back] = [6.9, 22.3, 13.5, -48.8];
const [mid, floor] = [14.6, 1.5];
/** The outer wall of the low aisle along rue Jean-Talon. */
const aisle = 0.9;

/** The great stone frame of the front with the glazed wall that hangs in it over the open porch. */
function front(kit: Kit) {
  const wall = facing(mid, 0.9),
    w = 7.7;
  const [shoulder, apex, inner, crown] = [13.9, 15.15, 12.75, 14.3];
  const [foot, head] = [6.95, 6.35];
  const frame: P2[] = [[-w, low], [-foot, low], [-foot, floor], [-head, inner], [0, crown], [head, inner], [foot, floor], [foot, low], [w, low], [w, shoulder], [0, apex], [-w, shoulder]];
  kit.slab(wall, frame, -1.5, 0, stone, { bevel: kit.far ? 0 : 0.03, back: true });
  if (kit.fine)
    for (const s of [-1, 1]) for (let y = 2.7; y < 13; y += 1.25) {
      const a = foot - ((foot - head) * (y - floor)) / (inner - floor);
      kit.panel(wall, s < 0 ? rect(-w, y, -a, y + 0.03) : rect(a, y, w, y + 0.03), ["paint", "#7f7a72"], 0.004);
    }
  for (const s of [-1, 1]) {
    const [p, q]: P2[] = s < 0 ? [[-w - 0.06, shoulder], [0, apex]] : [[0, apex], [w + 0.06, shoulder]];
    kit.slab(wall, [p, q, [q[0], q[1] + 0.12], [p[0], p[1] + 0.12]], -1.55, 0.08, trim, { bevel: 0, back: true });
  }

  // Nine tall bays: boards, glass, boards again up to the slope of the frame.
  const hung = wall.move(0, 0, -0.85),
    [sill, low1, high] = [5.3, 7.8, 11.6];
  const side = (y: number) => foot - ((foot - head) * (y - floor)) / (inner - floor);
  const top = (a: number) => crown - ((crown - inner) * Math.abs(a)) / head;
  const step = 1.44,
    edges = Array.from({ length: 10 }, (_, i) => (i - 4.5) * step);
  for (let i = 0; i < 9; i++) {
    const [l, r] = [edges[i], edges[i + 1]];
    const x = (at: number, y: number) => (Math.abs(at) > 6 ? Math.sign(at) * side(y) : at);
    const m = (l + r) / 2;
    kit.panel(hung, [[x(l, sill), sill], [x(r, sill), sill], [x(r, low1), low1], [x(l, low1), low1]], boards);
    kit.panel(hung, [[x(l, low1), low1], [x(r, low1), low1], [x(r, high), high], [x(l, high), high]], amber, -0.1);
    const t = [[x(l, high), high], [x(r, high), high], [x(r, inner), top(x(r, inner))], ...(i === 4 ? [[0, crown]] : []), [x(l, inner), top(x(l, inner))]] as P2[];
    kit.panel(hung, t, boards);
    if (kit.far) continue;
    for (const y of [low1, high]) strip(kit, hung, x(l, y), y - 0.05, x(r, y), y + 0.05, 0.05, mullion, -0.1);
    strip(kit, hung, m - 0.035, low1, m + 0.035, high, 0, mullion, -0.1);
    strip(kit, hung, l + 0.1, 9.15, m, 9.21, -0.02, mullion, -0.1);
    strip(kit, hung, m, 10.35, r - 0.1, 10.41, -0.02, mullion, -0.1);
    // A slender cross on the boards above and below the glass.
    const peak = Math.min(top(l), top(r));
    for (const [y0, y1] of [[5.65, 7.5], [high + 0.2, peak - 0.2]]) {
      const h = y1 - y0;
      kit.panel(hung, rect(m - 0.03, y0, m + 0.03, y1), motif, 0.012);
      for (const s of [-1, 1]) kit.panel(hung, rect(m + s * 0.17 - 0.025, y1 - h * 0.45, m + s * 0.17 + 0.025, y1 - h * 0.2), motif, 0.012);
      kit.panel(hung, rect(m - 0.17, y1 - h * 0.34, m + 0.17, y1 - h * 0.34 + 0.05), motif, 0.014);
    }
  }
  for (const a of edges.slice(1, 9)) kit.block(hung, a, 0.2, sill - 0.12, top(a) + 0.05, -0.1, 0.6, stone, 0);

  // The porch behind two round columns, its ceiling on beams, its back a wall of dark glass and wooden doors.
  const depth = -3.4,
    rear = wall.move(0, 0, depth);
  const lid = [wall.at(-7.1, sill, -0.85), wall.at(7.1, sill, -0.85), wall.at(7.1, sill, depth), wall.at(-7.1, sill, depth)];
  kit.face(lid.slice().reverse(), plaster);
  const ground = [wall.at(-7, floor, 0), wall.at(7, floor, 0), wall.at(7, floor, depth), wall.at(-7, floor, depth)];
  kit.face(ground, steps);
  for (const s of [-1, 1]) kit.panel(facing(mid + s * 6.95, 0.9, -s * 90), rect(...((s > 0 ? [depth, floor, 0, sill] : [0, floor, -depth, sill]) as [number, number, number, number])), stone);
  for (const a of [edges[1], edges[8]]) {
    const [u, , v] = hung.at(a, 0, 0.25);
    kit.lathe([u, 0, v], [[0.24, floor], [0.24, sill]], kit.sides(16), white);
  }
  if (!kit.far) for (const a of edges.slice(2, 8)) kit.block(wall, a, 0.18, sill - 0.24, sill, depth, -0.85, plaster, 0);
  kit.panel(rear, rect(-6.95, floor, 6.95, sill), leaded);
  strip(kit, rear, -6.95, 4.95, 6.95, sill, 0.1, wood);
  strip(kit, rear, -6.95, 3.95, 6.95, 4.07, 0.08, wood);
  const doors = [-3.4, 0, 3.4];
  for (const a of doors) door(kit, rear, a, floor, 1.9, 2.45, 0.08, { wood, panels: 1 });
  for (const a of [...doors.flatMap((m) => [m - 1.05, m + 1.05]), -5.7, 5.7, -4.75, 4.75]) strip(kit, rear, a - 0.06, floor, a + 0.06, 4.95, 0.1, wood);

  terrace(kit, [nl - 0.6, 0.9, nr + 0.6, 1.9], floor, 8, 0.17, 0.34, steps, [1, 0.6]);
  if (!kit.far) kit.face([[nl - 0.6, floor - 0.002, 0.9], [nl - 0.6, floor - 0.002, 1.9], [nr + 0.6, floor - 0.002, 1.9], [nr + 0.6, floor - 0.002, 0.9]], steps);
  for (const a of [-5, -1.7, 1.7, 5]) {
    handrail(kit, [[mid + a, floor, 1.7], [mid + a, 0.3, 4.4]], 0.9, iron, { every: 0.75, bars: 1, r: 0.03 });
    if (kit.fine) kit.tube([[mid + a, floor + 0.9, 1.7], [mid + a, floor + 0.75, 1.5], [mid + a, floor + 0.55, 1.6]], 0.03, iron, 8);
  }
}

/** The square tower: stone uprights with brick between, lit by a tall cross of glass on every side. */
function tower(kit: Kit) {
  const [u, v, w, top] = [3.65, -3.85, 2.65, 19.4];
  const [arm, bar] = [15.4, 16.6];
  for (const turn of [0, 90, 180, 270]) {
    const wall = facing(u, v, turn).move(0, 0, w);
    kit.panel(wall, rect(-w, low, w, top), stone);
    // The sides towards the church show only above its roofs.
    const from = turn === 180 ? 8 : turn === 90 ? 14.6 : 1.6;
    const lights: P2[] = [[1.9, 4.2], [4.55, 6.9], [7.3, 10.2], [10.6, 13.5], [13.9, 15.1], [15.5, 16.5], [17, 19]];
    kit.panel(wall, rect(-0.3, from, 0.3, 19), night, 0.012);
    for (const [y0, y1] of lights) if (y0 > from) kit.panel(wall, rect(-0.28, y0, 0.28, y1), amber, 0.03);
    for (const s of [-1, 1]) {
      const field = (y0: number, y1: number, f: Finish, d: number, slope = 0) => {
        const [a, b] = [0.46, 1.78];
        kit.panel(wall, s > 0 ? [[a, y0], [b, y0], [b, y1 - slope], [a, y1]] : [[-b, y0], [-a, y0], [-a, y1], [-b, y1 - slope]], f, d);
      };
      if (from < arm) field(from, arm - 0.25, brick, 0.012);
      field(arm + 0.1, bar - 0.05, amber, 0.012);
      field(bar + 0.25, 18.95, brick, 0.012, 0.25);
      if (kit.far) continue;
      strip(kit, wall, Math.min(s * 0.3, s * 0.46), from, Math.max(s * 0.3, s * 0.46), 19.1, 0.24, stone);
      const [l, r] = [Math.min(s * 0.46, s * 1.95), Math.max(s * 0.46, s * 1.95)];
      strip(kit, wall, l, arm - 0.2, r, arm + 0.1, 0.16, stone);
      strip(kit, wall, l, bar - 0.05, r, bar + 0.25, 0.16, stone);
      strip(kit, wall, Math.min(s * 1.78, s * w), Math.max(from, 0.9), Math.max(s * 1.78, s * w), 19.1, 0.12, stone);
      if (kit.fine) strip(kit, wall, s * 1.12 - 0.03, arm + 0.1, s * 1.12 + 0.03, bar - 0.05, 0.05, mullion);
    }
    if (kit.far) continue;
    for (let i = 0; i + 1 < lights.length; i++) if (lights[i][0] > from) strip(kit, wall, -0.3, lights[i][1], 0.3, lights[i + 1][0], 0.1, stone);
    if (turn === 270) door(kit, wall, 0, 0.7, 0.95, 2.1, 0.06, { wood, leaves: 1, panels: 2 });
  }
  strip(kit, facing(u, v, 0).move(0, 0, w), -w, low, w, 0.9, 0.16, rough);
  strip(kit, facing(u, v, 270).move(0, 0, w), -w, low, w, 0.7, 0.16, rough);

  // A flat pyramid with wide eaves carries the needle.
  const square = (r: number) => plot(u - r, v - r, u + r, v + r);
  const [r, out] = [1.95, 3.75];
  kit.face(square(out).slice().reverse().map(([x, z]): P3 => [x, top, z]), eaves);
  tiers(kit, [{ y: top, plan: square(out) }, { y: top + 0.22, plan: square(out + 0.04) }], eaves, { lid: false });
  tiers(kit, [{ y: top + 0.22, plan: square(out + 0.04) }, { y: top + 1.35, plan: square(r - 0.1) }], copper, { lid: false });
  // Every side of the needle is folded along its middle.
  const star = (h: number, bulge = 1.13): P2[] => square(h).flatMap(([x, z], i, all): P2[] => {
    const [p, q] = all[(i + 1) % 4];
    return [[x, z], [u + ((x + p) / 2 - u) * bulge, v + ((z + q) / 2 - v) * bulge]];
  });
  const [y0, y1, joint, tip] = [top + 1, 34.6, 34.4, 37.4];
  tiers(kit, [{ y: y0, plan: star(r) }, { y: y1, plan: star(0.36) }], copper, { lid: false });
  tiers(kit, [{ y: joint, plan: star(0.5) }, { y: 36.6, plan: star(0.22) }, { y: 36.6, plan: star(0.27) }, { y: tip, plan: star(0.12) }], copper);
  if (!kit.far) kit.face(star(0.5).slice().reverse().map(([x, z]): P3 => [x, joint, z]), eaves);
  if (!kit.far) kit.lathe([u, tip + 0.18, v], [[0, -0.24], [0.17, -0.17], [0.24, 0], [0.17, 0.17], [0, 0.24]], 14, gold);
  cross(kit, facing(u, v, 0, tip + 0.35), 2.15, gold, { t: 0.13, span: 1.05, at: 0.7 });
  // On every side a pointed hood leans out over its louvres.
  const slope = (y: number) => ((r + (0.36 - r) * ((y - y0) / (y1 - y0))) * 1.13);
  for (const turn of [0, 90, 180, 270]) {
    const wall = facing(u, v, turn);
    const [b, h, a, t] = [1.0, 20.75, 3.1, 25.2];
    const left = wall.at(-b, h, 2.25),
      right = wall.at(b, h, 2.25),
      peak = wall.at(0, t, a),
      root = wall.at(0, t - 0.5, slope(t - 0.5) - 0.05);
    const [bl, br] = [wall.at(-b - 0.25, h, 1.4), wall.at(b + 0.25, h, 1.4)];
    kit.face([left, right, peak], night);
    kit.face([right, br, root, peak], copper);
    kit.face([bl, left, peak, root], copper);
    if (kit.far) continue;
    const mix = (p: P3, q: P3, k: number) => p.map((x, i) => x + (q[i] - x) * k) as P3;
    for (let k = 1; k < 10; k++) {
      const [p, q] = [mix(left, peak, k / 11), mix(right, peak, k / 11)];
      kit.tube([p, q], 0.045, eaves, 4);
    }
    kit.tube([left, peak], 0.06, trim, 6);
    kit.tube([right, peak], 0.06, trim, 6);
  }
}

/** The high brick walls of the nave under nine small gables, and the flat roofs around it. */
function nave(kit: Kit) {
  const count = 9,
    [from, to] = [-6.6, back + 0.3],
    bay = (from - to) / count;
  const [valley, peak, line] = [12.95, 13.85, 12.05];
  for (const s of [-1, 1]) {
    const u = s < 0 ? nl : nr,
      wall = facing(u, 0, s * 90),
      at = (v: number) => -s * v;
    const middles = Array.from({ length: count }, (_, i) => at(from - bay * (i + 0.5))).sort((a, b) => a - b);
    const [l, r] = [at(0), at(back)].sort((a, b) => a - b);
    const windows = middles.flatMap((m) => [-0.62, 0.62].map((k): Opening => ({ loop: rect(m + k - 0.26, 7.75, m + k + 0.26, 11.1), depth: 0.18, glass: amber, frame: sash, frameWidth: 0.06, rows: 2 })));
    const crest: P2[] = middles.flatMap((m): P2[] => [[m - bay / 2, valley], [m, peak]]);
    const end: P2 = [middles[count - 1] + bay / 2, valley];
    facade(kit, wall, [[l, low], [r, low], [r, valley], ...[...crest, end].reverse(), [l, valley]], brick, windows);
    kit.panel(facing(u - s * 0.3, 0, -s * 90), rect(-r, 13.2, -l, valley), brick);
    const caps: P2[] = [[l, valley], ...crest, end, [r, valley]];
    for (let i = 0; i + 1 < caps.length; i++) {
      const [p, q] = [caps[i], caps[i + 1]];
      if (q[0] - p[0] < 0.05) continue;
      kit.slab(wall, [p, q, [q[0], q[1] + 0.13], [p[0], p[1] + 0.13]], -0.3, 0.14, trim, { bevel: 0, back: true });
    }
    if (kit.far) continue;
    for (const m of middles) {
      kit.panel(wall, [[m - bay / 2 + 0.2, line], [m + bay / 2 - 0.2, line], [m + bay / 2 - 0.2, valley], [m, peak - 0.08], [m - bay / 2 + 0.2, valley]], pattern, 0.012);
      strip(kit, wall, m - bay / 2 + 0.2, line - 0.07, m + bay / 2 - 0.2, line + 0.02, 0.05, brick);
      if (kit.fine) {
        for (let k = -3; k < 4; k++) kit.block(wall, m + k * 0.52, 0.1, line + 0.12, line + 0.32, 0, 0.06, brick, 0);
        kit.panel(wall, rect(m - 0.03, line + 0.45, m + 0.03, line + 1.35), motif, 0.02);
        kit.panel(wall, rect(m - 0.2, line + 0.95, m + 0.2, line + 1.01), motif, 0.021);
      }
    }
    for (const m of [...middles.map((x) => x - bay / 2), end[0]]) kit.slab(wall, [[m - 0.12, 11.9], [m + 0.12, 11.9], [m + 0.26, valley + 0.1], [m - 0.26, valley + 0.1]], 0, 0.3, stone, { bevel: 0 });
  }
  kit.face(plot(nl, back, nr, 0).map(([u, v]): P3 => [u, roof, v]), felt);
  const rear = facing((nl + nr) / 2, back, 180);
  kit.panel(rear, rect(-(nr - nl) / 2, low, (nr - nl) / 2, valley), brick);
  strip(kit, rear, -(nr - nl) / 2, valley, (nr - nl) / 2, valley + 0.13, 0.12, trim, -0.3);
  for (const v of [-16.5, -32.5]) kit.block(facing(mid, v), 0, nr - nl - 0.8, roof, roof + 0.14, -0.2, 0.2, trim, 0);
  for (const [u, v] of [[12, -14], [17, -36], [10, -43]]) box(kit, [u, roof, v], [1, 0.6, 1], sheet);
}

function aisles(kit: Kit) {
  const top = 7.1,
    v0 = -6.5;
  const plan = plot(aisle, back, nl, v0);
  const wall = facing(aisle, 0, -90),
    [l, r] = [back, v0];
  const squares = [-40.9, -36.4, -31.8, -27.3, -22.9, -18.4, -13.9, -9.4];
  const cellar = squares.map((v) => v + (v > -20 ? 0 : 0.8));
  masonry(kit, wall, rect(l, 2.2, r, top), brick, squares.map((v): Light => ({ at: [v, 4.5, 1.3, 1.35], leaves: 2 })), { frame: sash, glass: dusk, reveal: stone, depth: 0.25 });
  if (!kit.far) for (const v of squares) kit.band(wall, rect(v - 0.65, 4.5, v + 0.65, 5.85), 0, 0.16, 0, 0.1, stone, { closed: true, bevel: 0 });
  masonry(kit, wall.move(0, 0, 0.08), rect(l, low, r, 2.2), rough, cellar.map((v): Light => ({ at: [v, 1.05, 2, 1.05], leaves: 4, bare: true })), { frame: mullion, glass: pane, depth: 0.15 });
  kit.face([wall.at(l, 2.2, 0.08), wall.at(r, 2.2, 0.08), wall.at(r, 2.2, 0), wall.at(l, 2.2, 0)], stone);
  letters(kit, wall, "NOTRE-DAME DE LA CONSOLATA", -17.2, 3.85, 0.3, 0.02, iron, { weight: 0.16, spacing: 0.24 });
  // The side door under a group of three windows.
  strip(kit, wall, -48.3, 3.55, -43.6, 6.1, 0.14, stone);
  for (const [v, w] of [[-47.35, 1], [-45.95, 1.4], [-44.55, 1]]) {
    kit.panel(wall, rect(v - w / 2, 4.75, v + w / 2, 5.95), pane, 0.15);
    if (!kit.far) kit.panel(wall, rect(v - w / 2, 3.7, v + w / 2, 4.6), boards, 0.15);
  }
  kit.slab(wall, rect(-48.8, 3.3, -43.2, 3.5), 0, 1.5, white, { bevel: 0, back: true });
  const under = [wall.at(-48.8, 3.3, 1.5), wall.at(-43.2, 3.3, 1.5), wall.at(-43.2, 3.3, 0), wall.at(-48.8, 3.3, 0)];
  kit.face(under.slice().reverse(), white);
  kit.face(under.map(([x, , z]): P3 => [x, 3.5, z]), white);
  strip(kit, wall, -47.2, 0.55, -44.7, 3.3, 0.12, stone);
  door(kit, wall, -45.95, 0.55, 1.8, 2.3, 0.14, { wood, panels: 1, lights: 0.5, glass: dusk });
  terrace(kit, [aisle - 1.5, -47.6, aisle, -44.3], 0.5, 3, 0.17, 0.3, steps, [1, 0]);
  const behind = between([nl, back], [aisle, back]);
  kit.panel(behind, rect(0, low, nl - aisle, top), brick);
  flatRoof(kit, plan, top, felt, trim, { parapet: 0.2 });

  // The aisle on the garden side.
  const garden = facing(26.9, 0, 90);
  masonry(kit, garden, rect(13, low, -back, top), brick, [16.5, 21, 25.5, 30, 34.5, 39, 43.5].flatMap((a): Light[] => [{ at: [a, 4.5, 1.3, 1.35], leaves: 2 }, { at: [a, 1.05, 1.6, 0.95], leaves: 2 }]), { frame: sash, glass: dusk, sill: stone, depth: 0.2 });
  kit.panel(between([26.9, back], [nr, back]), rect(0, low, 26.9 - nr, top), brick);
  if (!kit.far) door(kit, between([26.9, back], [nr, back]), 2.3, 0.6, 1, 2.1, 0.04, { wood: sheet, leaves: 1, panels: 2 });
  flatRoof(kit, plot(nr, back, 26.9, -13), top, felt, trim, { parapet: 0.2 });
}

/** The presbytery: two storeys between thin stone ribs under a dark flat roof with wide eaves. */
function presbytery(kit: Kit) {
  const [l, r, b, f, top] = [nr, 54.6, -13.3, 0, 7.45];
  const plan = plot(l, b, r, f),
    rib = 1.92;
  const dressing = { frame: sash, glass: pane, sill: stone, depth: 0.14 };
  const pair = (a: number, y: number): Light => ({ at: [a, y, 1.55, 1.3], leaves: 2 });
  plan.forEach((p, i) => {
    if (i === 3) return;
    const q = plan[(i + 1) % 4],
      wall = between(p, q),
      w = reach(p, q);
    const n = Math.floor((w - 0.7) / rib);
    const start = (w - n * rib) / 2,
      middle = (k: number) => start + rib * (k + 0.5);
    const above = i === 2 ? [0, 1, 2, 3, 5, 7, 9, 11, 13, 14] : i === 1 ? [1, 3, 5] : [1, 3, 4, 6, 8, 10, 11, 13],
      below = i === 2 ? [0, 1, 2, 3, 7, 8, 9, 11, 13, 14] : above;
    const street = i === 2;
    masonry(kit, wall, rect(0, 1.5, w, top), brick, [...above.map((k) => pair(middle(k), 5.3)), ...below.map((k) => pair(middle(k), 2.55))], dressing);
    masonry(kit, wall.move(0, 0, 0.1), rect(0, low, w, 1.5), rough, (street ? [7, 8, 9, 11, 13, 14] : above).map((k): Light => ({ at: [middle(k), 0.65, 1.4, 0.6], bare: true, leaves: 2 })), { frame: mullion, glass: dusk, depth: 0.12 });
    kit.face([wall.at(0, 1.5, 0.1), wall.at(w, 1.5, 0.1), wall.at(w, 1.5, 0), wall.at(0, 1.5, 0)], stone);
    if (!kit.far) for (let k = 0; k <= n; k++) strip(kit, wall, start + k * rib - 0.07, 1.5, start + k * rib + 0.07, top, 0.12, stone);
  });
  const wide = plot(l - 0.02, b - 0.65, r + 0.65, f + 0.7);
  tiers(kit, [{ y: top, plan: wide }, { y: 7.9, plan: wide }], sheet, { lid: false });
  kit.face(wide.map(([u, v]): P3 => [u, 7.9, v]), felt);
  kit.face(wide.slice().reverse().map(([u, v]): P3 => [u, top, v]), plaster);
  box(kit, [24, 7.8, -7.6], [1.5, 7.3, 1.5], brick, { top: stone });
  for (const [u, v] of [[33, -5], [44, -8]]) box(kit, [u, 7.9, v], [0.9, 0.5, 0.9], sheet);

  // The entrance between two walls of green glazed brick under a white slab.
  const wall = facing(33.6, 0),
    [a, h, d] = [3, 3.75, 1.3];
  for (const s of [-1, 1]) {
    strip(kit, wall, Math.min(s * 1.25, s * a), low, Math.max(s * 1.25, s * a), h, d, glazed);
    if (kit.fine) for (let k = 0; k < 11; k++) kit.panel(wall, rect(s * 2.1 - 0.75 + ((k * 0.53) % 1.4), 0.5 + k * 0.29, s * 2.1 - 0.5 + ((k * 0.53) % 1.4), 0.58 + k * 0.29), deep, d + 0.004);
  }
  kit.panel(wall, rect(-1.25, 0.3, 1.25, h), dusk, 0.3);
  strip(kit, wall, -1.25, 2.55, 1.25, h, 0.5, sheet);
  letters(kit, wall, "PRESBYTÈRE", 0, 2.75, 0.22, 0.5, gold, { weight: 0.16 });
  door(kit, wall, 0.7, 0.3, 1, 2.2, 0.32, { wood, leaves: 1, panels: 1 });
  strip(kit, wall, -1.25, low, 1.25, 0.3, d + 0.4, steps);
  const slab = plot(33.6 - 3.9, -0.02, 33.6 + 3.1, 1.75);
  tiers(kit, [{ y: h, plan: slab }, { y: h + 0.3, plan: slab }], white);
  kit.face(slab.slice().reverse().map(([u, v]): P3 => [u, h, v]), white);

  // A small brick shrine stands on the lawn.
  if (kit.far) return;
  const [u, v] = [26.6, 2.2];
  box(kit, [u - 0.85, low, v], [0.5, 3.6, 1.1], brick);
  box(kit, [u + 0.85, low, v], [0.5, 3.6, 1.1], brick);
  box(kit, [u, low, v], [1.2, 1.9, 1.1], brick);
  kit.panel(facing(u, v - 0.5), rect(-0.6, 0.7, 0.6, 2.4), brick);
  kit.panel(facing(u, v - 0.55, 180), rect(-0.6, 0.7, 0.6, 2.4), brick);
  const cap = facing(u, v);
  kit.slab(cap, [[-1.35, 2.35], [1.35, 2.35], [1.35, 2.5], [0, 2.95], [-1.35, 2.5]], -0.75, 0.75, trim, { bevel: 0, back: true });
}

export const consolata: Site = {
  name: "Église Notre-Dame-de-la-Consolata",
  roofs: [319],
  origin: [-709.3, -977.56],
  degrees: 122.7,
  radius: 62,
  build(kit) {
    front(kit);
    tower(kit);
    nave(kit);
    aisles(kit);
    presbytery(kit);
  },
};
