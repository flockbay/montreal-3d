import type { Site } from "../index.ts";
import { facing, rect, type Finish, type Frame, type Kit, type Opening, type P2 } from "../kit.ts";
import { letters, shell, vent } from "../parts.ts";
import { canopy, datum, degrees, onMap } from "./marketSheds.ts";
import { awning, beam, board, cloths, counter, crate, dice, floor, flowers, level, picnic, pick, produce, sheet, umbrella } from "./marketStalls.ts";

const brick: Finish = ["brick", "#7f543f"];
const red: Finish = ["brick", "#76372c"];
const block: Finish = ["limestone", "#a59a86"];
const steel: Finish = ["paint", "#2b3136"];
const clad: Finish = ["metal", "#262b30"];
const ribbed: Finish = ["boards", "#23272b"];
const pale: Finish = ["metal", "#a9adac"];
const pane: Finish = ["glass", "#2c3a42"];
const light: Finish = ["glass", "#8fa6ad"];
const lamp: Finish = ["paint", "#dcdccf"];
const soffit: Finish = ["boards", "#3d444a"];
const membrane: Finish = ["gravel", "#70716d"];
const white: Finish = ["paint", "#c6c4bb"];
const band = ["#b9742a", "#b99a35", "#8f9f35", "#b9a53c", "#b45f28", "#a3a63a"];

/** The middle of the hall in the plan of the market. Its two halves mirror each other. */
const middle: P2 = [-8.8, -47];
const [front, edge] = [-22.7, -26.1],
  [south, gallery] = [4, 13.7],
  [inner, outer, rim] = [6.6, 49, 52.4],
  end = 25.3;
const eaves = 5.12;

const large = (a: number, w: number, y: number, h: number, columns: number, rows: number): Opening => ({
  loop: rect(a - w / 2, y, a + w / 2, y + h), depth: 0.12, glass: pane, frame: pale, frameWidth: 0.07, columns, rows, bar: 0.05,
});

/** The long brick front on place du Marché-du-Nord. */
function street(kit: Kit, y: number) {
  const F = facing(0, front, 180, y);
  // Seen from the street, the east half lies to the left.
  const strip = (a: number, w: number, n: number): Opening => ({ ...large(a, w, 3.35, 0.95, n, 1), frame: steel, glass: light });
  const east: Opening[] = [
    large(-6.7, 2.2, 0.55, 3.3, 2, 4), large(-11, 3.2, 0.35, 3.5, 3, 4),
    { loop: rect(-16.4, 0.7, -14.2, 4.2), depth: 0.1, glass: ["metal", "#6f716e"], frame: steel },
    { loop: rect(-22, 0.1, -19.2, 2.9), depth: 0.1, glass: ["paint", "#1d1f20"], frame: steel, columns: 2 },
    { loop: rect(-28, 0, -24.2, 2.9), depth: 1.2, open: true, reveal: steel },
    { loop: rect(-32.6, 0, -28.8, 2.9), depth: 0.25, glass: light, frame: pale, columns: 5, rows: 4 },
    strip(-20.5, 4.4, 5), strip(-28.4, 8.2, 8), strip(-35.6, 4.4, 5),
    large(-42.4, 5.6, 0.45, 3.6, 5, 4),
  ];
  const west: Opening[] = [
    large(6.4, 2, 0.55, 3.3, 2, 4), large(12.2, 6.6, 0.45, 3.6, 7, 4),
    strip(25.4, 15.6, 14), strip(39.6, 9.6, 9),
    ...[18.6, 20.4, 22.2, 24].map((a) => large(a, 0.62, 0.75, 1.8, 1, 2)),
  ];
  kit.wall(F, rect(-outer, -0.8, -4.4, eaves - 0.3), brick, east);
  kit.wall(F, rect(4.4, -0.8, outer, eaves - 0.3), brick, west);
  for (const [a, b] of [[-19.2, -4.4], [-24.2, -22], [-outer, -32.6], [4.4, outer]]) if (!kit.far) kit.block(F, (a + b) / 2, b - a, -0.6, 0.42, 0, 0.05, block, 0);
  // The ramp down to the parking.
  kit.face([F.at(-28, 0, -1.2), F.at(-24.2, 0, -1.2), F.at(-24.2, 2.9, -1.2), F.at(-28, 2.9, -1.2)], ["dark", "#0c0d0e"]);
  if (kit.far) return;
  for (const a of [-26.1, -30.7]) board(kit, F, a, 2.98, 3.6, 0.34, a > -28 ? "STATIONNEMENT" : "SORTIE", "#c2beb0", "#22211f");
  kit.slab(F.move(-23.2, 3.4, 0.1), rect(-0.45, -0.45, 0.45, 0.45), 0, 0.9, ["paint", "#c7cbc2"], { bevel: 0 });
  letters(kit, F.move(-23.2, 3.4, 1.0), "P", 0, -0.25, 0.5, 0.012, ["paint", "#1f6a3c"], { weight: 0.2 });
  if (kit.fine) {
    // Bricks stand out of the wall here and there.
    for (let a = 26; a < 48; a += 0.95) for (let k = 0; k < 4; k++) kit.block(F, a + (k % 2) * 0.45, 0.2, 0.85 + k * 0.62, 0.92 + k * 0.62, 0, 0.04, ["brick", "#6d3f2d"], 0);
  }
}

/** Shop fronts with glazed garage doors, along a wall from 0 to l. */
function shops(kit: Kit, wall: Frame, l: number, tones: readonly string[], y0: number, h: number, named: readonly string[]) {
  const n = Math.round(l / 5.4),
    each = l / n;
  const openings: Opening[] = [];
  for (let i = 0; i < n; i++) {
    const a = each * i;
    openings.push(
      { loop: rect(a + 0.45, y0, a + 1.45, y0 + 2.5), depth: 0.12, glass: pane, frame: pale, rows: 2 },
      { loop: rect(a + 1.65, y0 + 0.05, a + each - 0.45, y0 + 2.75), depth: 0.14, glass: i % 2 ? light : pane, frame: pale, columns: 4, rows: 4, bar: 0.06 },
    );
  }
  kit.wall(wall, rect(0, y0 - 0.5, l, h), ["paint", tones[0]], openings);
  if (kit.far) return;
  for (let i = 0; i < n; i++) {
    const a = each * (i + 0.5);
    kit.slab(wall, rect(a - each / 2 + 0.05, y0 + 2.85, a + each / 2 - 0.05, y0 + 3.6), 0, 0.12, ["paint", tones[i % tones.length]], { bevel: 0 });
    if (kit.fine) letters(kit, wall.move(0, 0, 0.12), named[i % named.length], a, y0 + 3.07, 0.3, 0.015, white, { weight: 0.15 });
    kit.block(wall, each * i + 0.2, 0.36, y0 - 0.4, h, 0, 0.16, i % 2 ? brick : ["paint", tones[(i + 1) % tones.length]], 0);
  }
}

/** One half of the hall, to the west (-1) or to the east (1) of the entrance. */
function half(kit: Kit, s: -1 | 1, y: number, roll: () => number) {
  const span = (a: number, b: number): P2 => (s > 0 ? [a, b] : [-b, -a]);
  // The wall along the side street and the glazed shops towards the gallery.
  const F = facing(s * outer, 0, s * 90, y);
  const [a, b] = s > 0 ? [-south, -front] : [front, south];
  const side = F.move(a, 0);
  shops(kit, side, b - a, s > 0 ? ["#33505c", "#3b2a24", "#2f3438"] : ["#2b3238", "#2b3238", "#5b2622"], 0.1, eaves - 0.3, s > 0 ? ["CHOCOLATS", "ÉPICES", "FROMAGERIE"] : ["POISSONNERIE", "PÂTES FRAÎCHES", "CRÊPERIE"]);
  const [g0, g1] = span(inner + 2.6, outer);
  shops(kit, facing(g0, south, 0, y), g1 - g0, ["#2b3238", "#5b2622", "#274a3e"], 0.15, eaves - 0.3, ["BOUCHERIE", "PÂTISSERIE", "FROMAGERIE", "CHARCUTERIE", "HUILES", "CAFÉ", "PÂTES"]);
  const [t0, t1] = span(4.4, inner);
  // The return beside the entrance.
  const R = facing(s * 4.4, 0, -s * 90, y);
  const [r0, r1] = s > 0 ? [front, -17.3] : [17.3, -front];
  kit.wall(R, rect(r0, -0.8, r1, eaves - 0.3), brick, [large((r0 + r1) / 2, 3.2, 0.3, 3, 4, 4)]);
  kit.panel(facing(0, -17.3, 180, y), rect(-t1, -0.8, -t0, eaves - 0.3), brick);

  // The low roof reaches out over the sidewalks on steel posts and over the gallery.
  const [c0, c1] = span(4, rim);
  const steelRoof = { cover: membrane, under: soffit, face: steel, edge: clad };
  canopy(kit, [c0, edge], [c1, -17.3], y + eaves, 0.34, steelRoof);
  const [d0, d1] = span(9.2, rim);
  canopy(kit, [d0, -17.3], [d1, gallery], y + eaves, 0.34, steelRoof);
  const [e0, e1] = span(inner, 9.2);
  level(kit, [e0, -17.3], [e1, south], y + eaves - 0.1, membrane);
  const post = (u: number, v: number) => {
    const foot = kit.ground(u, v);
    crate(kit, [u - 0.1, v - 0.1], [u + 0.1, v + 0.1], foot, y + eaves - 0.34, steel, { lid: null });
    if (!kit.fine) return;
    // Arms spread from the head of every post.
    for (const [du, dv] of [[1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1]]) beam(kit, [u, y + 4.1, v], [u + du, y + eaves - 0.36, v + dv], 0.08, 0.1, steel);
  };
  for (let u = 5.2; u <= rim - 1; u += 6.55) {
    post(s * u, edge + 1);
    if (u > 9) post(s * u, gallery - 0.9);
  }
  for (let v = edge + 7.4; v < gallery - 3; v += 6.5) post(s * (rim - 0.9), v);
  if (!kit.far) {
    for (let u = 11.75; u <= rim - 1; u += 6.55) beam(kit, [s * u, y + eaves - 0.34, south], [s * u, y + eaves - 0.34, gallery - 0.3], 0.14, 0.32, steel);
    beam(kit, [s * 9.4, y + eaves - 0.34, gallery - 0.9], [s * (rim - 0.4), y + eaves - 0.34, gallery - 0.9], 0.14, 0.3, steel);
    beam(kit, [s * 4.3, y + eaves - 0.34, edge + 1], [s * (rim - 0.4), y + eaves - 0.34, edge + 1], 0.14, 0.26, steel);
  }

  // The upper storey: a dark box towards the street and a tower of red brick beside the entrance.
  const [k0, k1] = span(18.4, 42.4);
  const box: P2[] = [[k0, -3], [k1, -3], [k1, -23.4], [k0, -23.4]];
  shell(kit, box, y + eaves - 0.12, y + 7, ribbed);
  kit.course(box, y + 6.9, [[0, 0], [0.06, 0.02], [0.06, 0.14], [-0.3, 0.14]], clad, { closed: true });
  level(kit, [k0 + 0.25, -23.15], [k1 - 0.25, -3.25], y + 7, membrane);
  const [q0, q1] = span(6.9, 18.3);
  const [n, m] = [-16.2, 3.3];
  const tower: P2[] = [[q0, m], [q1, m], [q1, n], [q0, n]];
  shell(kit, tower, eaves - 0.1 + y, y + 9.9, red, (i, l) => (i === 1 || i === 3 ? [{ ...large(l / 2, 5, y + 6.4, 2.2, 6, 2), glass: light }] : []));
  level(kit, [q0 + 0.3, n + 0.3], [q1 - 0.3, m - 0.3], y + 9.7, membrane);
  // Its front rises above its roof, with a window between two blocks of brick.
  const T = facing((q0 + q1) / 2, n, 180, y);
  for (const [a, b, h, d] of [[-5.7, -0.9, 10.75, 0.06], [1.9, 5.7, 10.75, 0.06], [-0.9, 1.9, 10.4, -0.1]]) {
    kit.slab(T, rect(a, eaves, b, h), -0.4, d, red, { bevel: 0, back: true });
    crate(kit, [(q0 + q1) / 2 - b, n - d - 0.05], [(q0 + q1) / 2 - a, n + 0.45], y + h, y + h + 0.12, clad);
  }
  kit.glazing(T, rect(-0.88, 6.4, 1.88, 10.35), -0.06, { glass: light, frame: pale, columns: 3, rows: 3 });
  for (const [u, turn] of [[q0, -90], [q1, 90]]) {
    const S = facing(u, (n + m) / 2, turn, y + 9.84);
    beam(kit, S.at(-9.6, 0.14, -0.1), S.at(9.6, 0.14, -0.1), 0.35, 0.16, clad, true);
  }
  crate(kit, [q0, m - 0.35], [q1, m + 0.04], y + 9.84, y + 9.98, clad);
  const [p0, p1] = span(12.6, 17);
  crate(kit, [p0, -0.6], [p1, 2.4], y + 9.7, y + 11.9, clad);
  if (kit.far) return;
  for (const [u, v, h] of [[24, -8, 7], [29, -14, 7], [36, -8, 7], [38, -17, 7], [22, -18, 7]]) crate(kit, [s * u - 0.7, v - 0.5], [s * u + 0.7, v + 0.5], y + h, y + h + 0.8, ["metal", "#8b8e8d"]);
  for (const [u, v] of [[27, -11], [33, -18], [40, -11], [31, -6]]) vent(kit, s * u, y + 7, v, pale);

  // Skylights over the gallery, seen from above as dark boxes and from below as bright wells.
  for (let i = 0; i < 8; i++) {
    const u = s * (15 + i * 4.4);
    crate(kit, [u - 1.1, 7.4], [u + 1.1, 8.9], y + eaves - 0.1, y + eaves + 0.32, clad, { lid: ["glass", "#2f3d46"] });
    level(kit, [u - 1, 7.5], [u + 1, 8.8], y + eaves - 0.36, lamp, true);
    if (kit.fine) kit.lathe([u + s * 2.2, y + 3.55, 8.2], [[0.24, 0], [0.2, 0.14], [0.06, 0.32], [0.02, 1.2]], 10, ["metal", "#9b9e9c"], { flat: false });
  }
  // Stands between the posts of the gallery.
  const g = (u: number) => kit.ground(u, gallery) + 0.17;
  for (let i = 0; i < 6; i++) {
    const u = s * (15.1 + i * 6.55);
    if (i === 3) continue;
    const kind = roll();
    if (kind < 0.25) flowers(kit, facing(u, gallery - 0.2, 0, g(u)), 4.6, roll);
    else if (kind < 0.8) counter(kit, facing(u, gallery - 0.3, 0, g(u)), 4.7, roll, { deep: 1.15 });
    else for (const dv of [0, -2.2]) kit.sheltered(() => picnic(kit, u, gallery - 1.6 + dv, 0));
    if (kind >= 0.25 && kind < 0.8) counter(kit, facing(u, gallery - 2.1, 180, g(u)), 4.7, roll, { deep: 0.95, skirt: ["boards", "#7d5637"] });
  }
}

/** The glazed entrance, the tall nave behind it and the name on both of its ends. */
function nave(kit: Kit, y: number, roll: () => number) {
  const top = 8.85;
  const F = facing(0, -17.3, 180, y);
  const wide = inner;
  // Five pairs of doors, of which the middle one stands open.
  const doors = [-3.5, -1.75, 0, 1.75, 3.5];
  kit.wall(F, rect(-4.4, -0.6, 4.4, 3.05), ["paint", "#24282b"], doors.map((a) => ({
    loop: rect(a - 0.78, 0.3, a + 0.78, 2.8), depth: 0.1, open: a === 0, glass: pane, frame: steel, columns: 2, rows: 1, frameWidth: 0.08,
  })));
  kit.glazing(F, rect(-wide, eaves - 0.3, wide, 8.35), 0, { glass: light, frame: pale, columns: 9, rows: 3, frameWidth: 0.1 });
  kit.glazing(F, rect(-4.4, 3.8, 4.4, eaves - 0.3), 0, { glass: light, frame: pale, columns: 6, frameWidth: 0.08 });
  // The name in dark letters on a band of orange, yellow and green.
  for (let i = 0; i < band.length; i++) {
    const [a, b] = [-4.4 + (8.8 * i) / band.length, -4.4 + (8.8 * (i + 1)) / band.length];
    kit.panel(F, rect(a, 3.05, b, 3.8), ["paint", band[i]], 0.3);
  }
  kit.rim(F, rect(-4.4, 3.05, 4.4, 3.8), 0, 0.3, steel);
  letters(kit, F.move(0, 0, 0.3), "MARCHÉ JEAN-TALON", 0, 3.24, 0.36, 0.03, ["paint", "#262420"], { spacing: 0.75, weight: 0.13 });
  if (!kit.far) for (const s of [-1, 1]) sheet(kit, [F.at(s * 0.75, 0.32, 0), F.at(s * 0.7, 0.32, -0.8), F.at(s * 0.7, 2.75, -0.8), F.at(s * 0.75, 2.75, 0)], pane);
  const floors: [P2, P2][] = [[[-4.4, -17.3], [4.4, -13.6]], [[-inner, -13.6], [inner, south]], [[-outer, south], [outer, gallery - 0.2]], [[-9.2, gallery - 0.2], [9.2, 11.9 + 0.05]]];
  for (const [p, q] of floors) if (q[1] > p[1]) kit.sheltered(() => floor(kit, p, q, ["limestone", "#77716a"], 0.17));
  floor(kit, [-rim, edge], [rim, front], ["limestone", "#8a877f"], 0.1);
  for (const s of [-1, 1]) floor(kit, s > 0 ? [outer, front] : [-rim, front], s > 0 ? [rim, gallery - 0.2] : [-outer, gallery - 0.2], ["limestone", "#8a877f"], 0.1);

  // The roof, on steel beams that are arched below.
  const roof = { cover: membrane, under: soffit, face: steel, edge: clad };
  canopy(kit, [-6.4, -19.9], [6.4, -13.4], y + top, 0.34, roof);
  canopy(kit, [-inner, -13.4], [inner, south - 1], y + top - 0.02, 0.34, roof);
  canopy(kit, [-9.4, south - 1], [9.4, end], y + top, 0.34, roof);
  const arched = (v: number, w: number) => {
    const k = kit.fine ? 10 : 5;
    const curve = Array.from({ length: k + 1 }, (_, i): P2 => {
      const t = -1 + (2 * i) / k;
      return [w * t, top - 0.62 - 0.75 * t * t];
    });
    const loop: P2[] = [...curve, [w, top - 0.34], [-w, top - 0.34]];
    for (const turn of [0, 180]) kit.panel(facing(0, v, turn, y).move(0, 0, 0.09), loop, steel);
    kit.rim(facing(0, v, 0, y), curve.slice().reverse(), -0.1, 0.1, ["paint", "#4a535a"], { closed: false, inward: true });
  };
  if (!kit.far) {
    for (const v of [-10.5, -6, -1.5]) arched(v, inner);
    for (const v of [4.4, 8.6, 12.8, 17, 21.2]) arched(v, 9);
  }
  // Tall windows stand on the low roofs along both sides of the nave.
  for (const s of [-1, 1]) {
    const W = facing(s * 9.2, 0, s * 90, y);
    const [a, b] = s > 0 ? [-end, -(south - 0.9)] : [south - 0.9, end];
    kit.glazing(W, rect(a, eaves - 0.35, b, top - 0.34), 0, { glass: light, frame: steel, columns: 12, rows: 2, frameWidth: 0.12, bar: 0.08 });
    const I = facing(s * 9.2, 0, -s * 90, y);
    kit.glazing(I, rect(-b, eaves - 0.35, -a, top - 0.34), 0, { glass: ["paint", "#aebcc4"], frame: steel, columns: 12, rows: 2, frameWidth: 0.12, bar: 0.08 });
    kit.panel(facing(0, south - 0.95, 180, y), s > 0 ? rect(-9.3, eaves, -inner, top - 0.34) : rect(inner, eaves, 9.3, top - 0.34), clad);
    for (const v of kit.far ? [end - 0.4] : [5.2, 12.2, 18.6, end - 0.4]) crate(kit, [s * 9 - 0.14, v - 0.14], [s * 9 + 0.14, v + 0.14], kit.ground(s * 9, v), y + top - 0.34, steel, { lid: null });
    // Shops look on the entrance hall below its brick towers.
    const T = facing(s * inner, 0, -s * 90, y);
    const [c, d] = s > 0 ? [-17.3, south] : [-south, 17.3];
    kit.wall(T, rect(c, -0.4, d, eaves - 0.1), red, [0.22, 0.55, 0.84].map((t) => large(c + (d - c) * t, 4.2, 0.25, 2.9, 4, 3)));
    kit.panel(T, rect(c, eaves - 0.1, d, top - 0.3), white, 0.01);
    kit.panel(facing(0, south, 0, y), s > 0 ? rect(inner, -0.4, 9.2, top - 0.34) : rect(-9.2, -0.4, -inner, top - 0.34), red);
  }
  if (!kit.far) {
    // A gangway with a glass rail crosses the hall.
    crate(kit, [-inner, -9], [inner, -6.8], y + 3.7, y + 4, steel, { under: true });
    for (const v of [-9, -6.8]) {
      sheet(kit, [[-inner, y + 4, v], [inner, y + 4, v], [inner, y + 5.05, v], [-inner, y + 5.05, v]], ["paint", "#59707a"]);
      kit.tube([[-inner, y + 5.1, v], [inner, y + 5.1, v]], 0.035, pale, 6);
    }
    for (const v of kit.fine ? [-14, -3.5, 6.5, 10.7, 14.9, 19.1] : []) for (const u of [-3.4, 3.4]) {
      kit.lathe([u, y + 6.7, v], [[0.28, 0], [0.24, 0.18], [0.07, 0.42], [0.02, 1.4]], 10, ["metal", "#a5a8a6"]);
      level(kit, [u - 0.16, v - 0.16], [u + 0.16, v + 0.16], y + 6.72, lamp, true);
    }
  }

  // The south end: the name on glass above a row of pictures of vegetables.
  const I = facing(0, end, 180, y),
    O = facing(0, end, 0, y);
  const k = kit.sides(12);
  const lunette: P2[] = [[-9.1, 5.75], [9.1, 5.75], ...Array.from({ length: k + 1 }, (_, i): P2 => {
    const t = 1 - (2 * i) / k;
    return [9.1 * t, 7.5 + 0.9 * (1 - t * t)];
  })];
  kit.panel(I, lunette, ["paint", "#c3d2c4"], 0.02);
  kit.panel(O, lunette, light, 0.02);
  for (const W of [I, O]) kit.panel(W, [[-9.2, 7.45], ...lunette.slice(2).reverse().slice(1, -1), [9.2, 7.45], [9.2, top - 0.34], [-9.2, top - 0.34]], steel, 0.03);
  if (!kit.far) {
    for (let i = 0; i <= 14; i++) {
      const a = -9.1 + 1.3 * i,
        h = 7.5 + 0.9 * (1 - (a / 9.1) ** 2);
      for (const W of [I, O]) kit.block(W, a, 0.05, 5.75, h, 0.02, 0.07, steel, 0);
      if (i < 14 && i % 3 === 1) kit.panel(I, rect(a + 0.05, 5.75, a + 1.25, h - 0.2), ["paint", i % 2 ? "#b2c680" : "#a9c9a0"], 0.03);
    }
    letters(kit, I.move(0, 0, 0.08), "MARCHÉ JEAN-TALON", 0, 6.35, 0.78, 0.03, ["paint", "#1c1d1c"], { spacing: 0.4, weight: 0.12 });
  }
  const shown = ["lettuce", "tomatoes", "cauliflowers", "herbs", "cabbages", "tomatoes", "greenPeppers", "peppers", "corn", "herbs", "cauliflowers", "courgettes"];
  const each = 18.2 / shown.length;
  shown.forEach((kind, i) => {
    const a = -9.1 + each * i,
      tones = produce[kind].colours;
    kit.panel(I, rect(a + 0.03, 4.3, a + each - 0.03, 5.6), ["gravel", tones[0]], 0.12);
    if (!kit.fine) return;
    for (let p = 0; p < 5; p++) for (let q = 0; q < 4; q++) {
      const [x, h, r] = [a + 0.2 + p * 0.28 + (q % 2) * 0.08, 4.5 + q * 0.3, 0.13];
      kit.panel(I, Array.from({ length: 6 }, (_, c): P2 => [Math.min(a + each - 0.04, x + r * Math.cos(c * 1.047)), h + r * Math.sin(c * 1.047)]), ["paint", pick(roll, tones)], 0.125 + 0.004 * ((p + q) % 3));
    }
  });
  kit.panel(I, rect(-9.2, 4.2, 9.2, 5.75), steel, 0.1);
  kit.panel(O, rect(-9.2, 5.35, 9.2, 5.75), steel, 0.02);
}

function hall(kit: Kit) {
  const y = datum(kit, ...middle),
    roll = dice(3);
  street(kit, y);
  for (const s of [-1, 1] as const) half(kit, s, y, roll);
  nave(kit, y, roll);
  if (kit.far) return;
  // The sign at the corner of avenue Casgrain, on the edge of the roof.
  for (const [W, a] of [[facing(-rim + 3.1, edge, 180, y), 0], [facing(-rim, edge + 3.1, -90, y), 0]] as const) {
    kit.slab(W, rect(-3, eaves - 0.32, 3, eaves + 0.42), 0.04, 0.12, ["paint", "#93a72e"], { bevel: 0, back: true });
    letters(kit, W.move(0, 0, 0.12), "MARCHÉ JEAN-TALON", a, eaves - 0.12, 0.34, 0.015, ["paint", "#1e2320"], { spacing: 0.45, weight: 0.13 });
  }
  // Tables under the nave and the stands that open on it.
  for (const [u, v, t] of [[-6.2, 7, 0], [-6.2, 10, 0], [-6.2, 13.4, 0], [6.2, 7, 0], [6.2, 10, 0]]) kit.sheltered(() => picnic(kit, u, v, t));
  for (const s of [-1, 1]) {
    const g = kit.ground(s * 6, 20) + 0.17;
    counter(kit, facing(s * 3.4, 20.6, -s * 90, g), 6.6, roll);
    counter(kit, facing(s * 8.9, 20.6, s * 90, g), 6.2, roll);
    awning(kit, facing(s * 8.9, 20.6, s * 90, g), -3.3, 3.3, 3.6, 2.5, 2.2, cloths.grey);
  }
  umbrella(kit, rim - 1.4, gallery + 1.2, "#b5a88c");
}

const w = outer,
  [a, b] = [front, south];
export const marketHall: Site = {
  name: "Marché Jean-Talon",
  roofs: [7, 2911],
  origin: onMap(...middle),
  degrees,
  radius: 60.5,
  closed: [
    [[-w, a], [-4.4, a], [-4.4, -17.3], [-inner, -17.3], [-inner, b], [-w, b]],
    [[w, b], [inner, b], [inner, -17.3], [4.4, -17.3], [4.4, a], [w, a]],
  ],
  build: hall,
};
