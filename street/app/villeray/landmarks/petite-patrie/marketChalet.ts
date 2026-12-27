import type { Site } from "../index.ts";
import { arch, between, facing, reach, rect, type Finish, type Frame, type Kit, type Opening, type P2 } from "../kit.ts";
import { chamfered, flatRoof, letters, shell } from "../parts.ts";
import { datum, degrees, onMap } from "./marketSheds.ts";
import { awning, beam, cloths, crate, level } from "./marketStalls.ts";

const brick: Finish = ["brick", "#5d4730"];
const dark: Finish = ["brick", "#4c3926"];
const stone: Finish = ["limestone", "#96907f"];
const trim: Finish = ["paint", "#24483a"];
const edge: Finish = ["metal", "#3a5a48"];
const plaster: Finish = ["paint", "#8f7f69"];
const felt: Finish = ["gravel", "#77756e"];
const pane: Finish = ["glass", "#2c3a42"];
const middle: P2 = [-8.55, 74.6];
const band = ["#b98a3a", "#8f9a38", "#b9a04a", "#b87a35", "#a3a045", "#b9a53c", "#b45f28"];

const sash = (a: number, y: number, w: number, h: number, rows: number, columns = 1): Opening => ({
  loop: rect(a - w / 2, y, a + w / 2, y + h), depth: 0.24, glass: pane, frame: trim, frameWidth: 0.11, rows, columns, bar: 0.09,
});

/** Upright ribs of brick beside the openings. */
function ribs(kit: Kit, wall: Frame, a: number, y0: number, y1: number) {
  if (kit.far) return;
  for (const [d, w] of [[0.07, 1.0], [0.14, 0.62], [0.21, 0.26]]) kit.block(wall, a, w, y0, y1 - d, 0, d, brick, 0);
}
/** The oval sign of the bakery. */
function oval(kit: Kit, wall: Frame, a: number, y: number, w: number) {
  if (kit.far) return;
  const h = w * 0.66,
    n = kit.sides(26);
  const ring = (k: number) => Array.from({ length: n }, (_, i): P2 => [a + (w / 2) * k * Math.cos((2 * Math.PI * i) / n), y + (h / 2) * k * Math.sin((2 * Math.PI * i) / n)]);
  kit.slab(wall, ring(1), 0.05, 0.24, ["paint", "#26282a"], { back: true });
  kit.panel(wall, ring(0.92), ["paint", "#c6c4bb"], 0.245);
  const ink: Finish = ["paint", "#1f2022"];
  letters(kit, wall.move(0, 0, 0.245), "P", a, y + h * 0.02, h * 0.36, 0.012, ink, { weight: 0.15 });
  letters(kit, wall.move(0, 0, 0.245), "PREMIÈRE", a, y - h * 0.18, h * 0.13, 0.012, ink, { weight: 0.15 });
  letters(kit, wall.move(0, 0, 0.245), "MOISSON", a, y - h * 0.36, h * 0.13, 0.012, ink, { weight: 0.15 });
}

/** The brick chalet of 1932 on the square, now a bakery, under the same wide eaves as the sheds. */
function chalet(kit: Kit) {
  const y = datum(kit, ...middle);
  const foot = y - 0.9;
  // The low wings and the roof that reaches far over the sidewalk all around.
  const body = [[-15.2, 6.2], [15.2, 6.2], [15.2, -6.2], [-15.2, -6.2]] as P2[];
  shell(kit, body, foot, y + 3.7, brick, (i, l) =>
    i === 0
      ? [-12.6, -9.6, 9.6, 12.6].map((a) => sash(a + l / 2, y + 1.35, 1, 1.6, 2)).concat([-7.4, 7.4].map((a) => sash(a + l / 2, y + 0.25, 1.05, 2.6, 2)))
      : i === 2 ? [5, 8, 22.4, 25.4].map((a) => sash(a, y + 1.2, 1.7, 1.75, 2, 2)) : [2.6, 6.2, 9.8].map((a) => sash(a, y + 1.2, 1.6, 1.7, 2, 2)));
  kit.course(body, foot, [[0.1, 0], [0.1, 1.75], [0, 1.85]], stone, { closed: true });
  const eaves = chamfered(0, 0, 37.7, 18.9, 2.2);
  kit.course(eaves, y, [[-0.08, 3.68], [0, 3.72], [0, 4.0]], plaster, { closed: true });
  kit.course(eaves, y, [[0, 4], [0.07, 4.02], [0.07, 4.18], [-0.2, 4.18]], edge, { closed: true });
  kit.face(eaves.map(([u, v]) => [u, y + 4.14, v]), felt);
  kit.face(eaves.map(([u, v]): [number, number, number] => [u, y + 3.69, v]).reverse(), plaster);
  if (!kit.far) {
    // Tapered beams carry the eaves.
    for (const u of [-13, -10.2, 10.2, 13]) for (const s of [-1, 1]) beam(kit, [u, y + 3.68, s * 6.2], [u, y + 3.68, s * 9], 0.3, 0.32, plaster, true);
    for (const v of [-4, 0, 4]) for (const s of [-1, 1]) beam(kit, [s * 15.2, y + 3.68, v], [s * 18.4, y + 3.68, v], 0.3, 0.32, plaster, true);
  }
  for (const [u0, u1] of [[-14, -8.9], [8.5, 13.6]]) crate(kit, [u0, -5.4], [u1, 4.6], y + 4.1, y + 4.72, plaster, { lid: felt });
  if (!kit.far)
    // White slats hide the machines on the east wing.
    for (let k = 0; k < 6; k++) for (const [p, q] of [[[9, 5], [14.4, 5]], [[14.4, 5], [14.4, -5.5]], [[14.4, -5.5], [9, -5.5]]] as const) {
      const F = between(p as P2, q as P2, y + 4.8 + k * 0.3);
      beam(kit, F.at(0, 0.18, 0), F.at(reach(p as P2, q as P2), 0.18, 0), 0.05, 0.18, ["paint", "#b9bbb7"], true);
    }

  // The front pavilion with a door and two tall windows between ribbed piers.
  const [w, d] = [6.35, 10];
  const F = facing(0, d, 0, y);
  const wall: P2[] = [[-w, -0.9], [w, -0.9], [w, 6.55], [5.1, 6.55], [5.1, 6.85], [3.3, 6.85], [3.3, 7.15], [-3.3, 7.15], [-3.3, 6.85], [-5.1, 6.85], [-5.1, 6.55], [-w, 6.55]];
  kit.wall(F, wall, brick, [{ ...sash(-3.05, 0.2, 1.55, 4.7, 4), columns: 2 }, sash(0, 1.05, 1.5, 3.85, 5), sash(3.05, 1.05, 1.5, 3.85, 5)]);
  kit.panel(facing(0, d - 0.35, 180, y), wall.map(([a, b]): P2 => [-a, b]), dark);
  const top = wall.slice(2);
  for (let i = 0; i + 1 < top.length; i++) {
    const [p, q] = [top[i], top[i + 1]];
    if (p[1] !== q[1]) {
      const [lo, hi] = [Math.min(p[1], q[1]), Math.max(p[1], q[1])];
      kit.face([F.at(p[0], lo, 0), F.at(p[0], lo, -0.35), F.at(p[0], hi, -0.35), F.at(p[0], hi, 0)].slice()[p[0] > 0 ? "slice" : "reverse"](), brick);
      continue;
    }
    crate(kit, [q[0] - 0.02, d - 0.4], [p[0] + 0.02, d + 0.07], y + p[1], y + p[1] + 0.12, edge, { under: true });
  }
  if (!kit.far) {
    for (const a of [-4.65, -1.52, 1.52, 4.65]) ribs(kit, F, a, 0.7, 6.4);
    for (const a of [-5.7, 5.7]) {
      kit.slab(F, rect(a - 0.4, 5.6, a + 0.4, 6.62), 0, 0.12, stone);
      kit.slab(F, rect(a - 0.2, 5, a + 0.2, 5.7), 0, 0.09, stone);
    }
    kit.slab(F, rect(-w - 0.08, -0.9, -4, 0.75), 0, 0.14, stone);
    kit.slab(F, rect(-2.1, -0.9, w + 0.08, 0.75), 0, 0.14, stone);
    kit.slab(F, rect(-2.1, 0.75, w, 1.02), 0, 0.08, stone);
    for (const a of [0, 3.05]) for (const [b, c] of [[1.95, "#4a5fa0"], [2.75, "#9c4a5a"], [3.4, "#b88a30"]] as const) kit.panel(F, rect(a - 0.6, b, a + 0.6, b + 0.5), ["paint", c], -0.225);
  }
  oval(kit, F, 0, 5.75, 2.5);
  oval(kit, facing(-9.8, 9.45, 0, y), 0, 3.85, 1.1);
  for (const s of [-1, 1]) {
    const S = facing(s * w, 0, s * 90, y);
    kit.wall(S, s > 0 ? rect(-d, -0.9, d, 6.55) : rect(-d, -0.9, d, 6.55), brick, []);
    if (!kit.far) kit.slab(S, s > 0 ? rect(-d, -0.9, -6.2, 0.75) : rect(6.2, -0.9, d, 0.75), 0, 0.08, stone);
  }
  kit.wall(facing(0, -d, 180, y), rect(-w, -0.9, w, 6.55), brick);
  flatRoof(kit, [[-w, d - 0.35], [w, d - 0.35], [w, -d], [-w, -d]], y + 6.55, felt, edge, { parapet: 0.9 });

  // The taller hall behind it, with the name of the market in letters on coloured panels.
  const [a0, a1, b0, b1] = [-8.9, 8.5, -2.6, 5.2];
  const hall: P2[] = [[a0, b1], [a1, b1], [a1, b0], [a0, b0]];
  shell(kit, hall, y + 4, y + 9.9, brick);
  flatRoof(kit, hall, y + 9.9, felt, edge, { parapet: 0.5 });
  const H = facing(0, b1, 0, y);
  kit.slab(H, [[-6.9, 9.7], [6.7, 9.7], [6.7, 10.45], [3.2, 10.45], [3.2, 10.8], [-3.4, 10.8], [-3.4, 10.45], [-6.9, 10.45]], -0.4, 0.06, brick, { back: true, bevel: 0 });
  if (!kit.far) kit.slab(H, [[3.2, 10.8], [3.2, 10.92], [-3.4, 10.92], [-3.4, 10.8]], -0.45, 0.12, stone, { bevel: 0 });
  band.forEach((colour, i) => kit.panel(H, rect(-6 + (12 * i) / band.length, 8.75, -6 + (12 * (i + 1)) / band.length, 9.6), ["paint", colour], 0.12));
  kit.rim(H, rect(-6, 8.75, 6, 9.6), 0, 0.12, dark);
  letters(kit, H.move(0, 0, 0.12), "MARCHÉ JEAN-TALON", 0, 8.98, 0.42, 0.03, ["paint", "#262420"], { spacing: 0.95, weight: 0.13 });
  const N = facing(0, b0, 180, y);
  if (!kit.far) for (const a of [-5.4, -1.8, 1.8, 5.4]) kit.glazing(N, arch(a, 7.2, 1.7, 1.7, "flat"), 0.02, { glass: pane, frame: trim, columns: 2, rows: 2 });
  // The chimney.
  crate(kit, [5.2, 2.6], [6.7, 4], y + 9, y + 12.4, brick);
  crate(kit, [5.08, 2.48], [6.82, 4.12], y + 12.4, y + 12.7, stone, { under: true });

  // A glazed terrace looks on the sheds.
  const terrace: P2[] = [[-3.85, -d], [5.95, -d], [5.95, -15.8], [-3.85, -15.8]];
  shell(kit, terrace, foot, y + 3.6, brick, (i, l) => i === 0 ? [] : i === 2
    ? [1.4, 3.7, 6.1, 8.4].map((a) => sash(a, y + 1, 2, 2.1, 1, 2))
    : [sash(l * 0.3, y + 1, 2, 2.1, 1, 2), sash(l * 0.72, y + (i === 1 ? 0.05 : 1), i === 1 ? 1.6 : 2, i === 1 ? 2.9 : 2.1, i === 1 ? 2 : 1, 2)]);
  kit.course(terrace.slice(1).concat([terrace[0]]), y, [[0, 3.1], [0.14, 3.12], [0.14, 3.6], [0.2, 3.66], [0.2, 4.0], [-0.2, 4.0]], trim);
  level(kit, [-3.9, -15.85], [6, -d], y + 3.98, felt);
  const T = facing(1.05, -15.8, 180, y);
  oval(kit, T, 0, 3.75, 1.2);
  if (!kit.far) {
    letters(kit, T.move(0, 0, 0.14), "PREMIÈRE MOISSON", -2.9, 3.25, 0.2, 0.012, ["paint", "#c6c4bb"], { weight: 0.14 });
    awning(kit, facing(-9, -6.2, 180, y), -4, 4, 3.4, 2.6, 2.6, cloths.white);
  }
}

export const marketChalet: Site = {
  name: "Chalet du marché Jean-Talon",
  roofs: [623],
  origin: onMap(...middle),
  degrees,
  radius: 21.5,
  build: chalet,
};
