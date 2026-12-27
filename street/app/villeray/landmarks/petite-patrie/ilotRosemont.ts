import type { Site } from "../index.ts";
import { between, facing, reach, rect, type Finish, type Frame, type Kit, type P2 } from "../kit.ts";
import { box, plot, row, shell } from "../parts.ts";
import { rosemont } from "./rosemont.ts";

const pale: Finish = ["brick", "#ddd8ca"],
  charcoal: Finish = ["brick", "#474651"],
  cast: Finish = ["limestone", "#cac7bf"],
  gold: Finish = ["metal", "#d88b2c"],
  roof: Finish = ["gravel", "#c6c4ba"],
  rail: Finish = ["metal", "#686c70"],
  edge: Finish = ["metal", "#b8bab7"],
  steel: Finish = ["metal", "#31363d"];
const glass: Finish[] = [["glass", "#58707c"], ["glass", "#455c69"], ["glass", "#657982"]];

// The pale wing turns with the bus loop. The upper five floors overhang the drop-off on Saint-Denis.
const east: P2[] = [[-39.4, -8.2], [-7.5, -8.2], [13.2, -17], [13.2, -27.3], [9.3, -38.5], [-9.2, -29.8], [-37.4, -29.8], [-37.4, -23.6], [-39.4, -23.6]];
const west: P2[] = [[13.2, 27.3], [23, 27.3], [34.7, 22.7], [34.7, -38], [30, -48.5], [9.3, -38.5], [13.2, -27.3]];
const offices: P2[] = [[13.1, 27.38], [23, 27.38], [34.71, 22.74], [34.71, -14], [13.1, -14]];
const lobby: P2[] = [[15, 22], [29, 22], [29, -13], [15, -13]];

function volume(kit: Kit, plan: P2[], bottom: number, top: number, finish: Finish) {
  shell(kit, plan, bottom, top, finish);
  kit.face(plan.map(([u, v]) => [u, top, v]), roof);
  if (bottom > 0) kit.face(plan.map(([u, v]): [number, number, number] => [u, bottom, v]).reverse(), cast);
}

function side(plan: P2[], index: number) {
  const a = plan[index], b = plan[(index + 1) % plan.length];
  return { wall: between(a, b), width: reach(a, b) };
}

/** Deep loggias alternate with pairs of windows. The ochre recesses wrap around the corners. */
// s, d, r and b denote single and double lights, recessed loggias and projecting balconies.
function flats(kit: Kit, plan: P2[], index: number, pattern: string, from: number, levels: number) {
  const { wall, width } = side(plan, index);
  const dark = plan === west;
  const pitch = width / pattern.length;
  const trim = dark ? steel : edge;
  const paint = (x: number, w: number, low: number, h: number, material: Finish, depth: number) =>
    kit.panel(wall, rect(x - w / 2, low, x + w / 2, low + h), material, depth);
  for (let i = 0; i < pattern.length; i++) {
    const x = (i + 0.5) * pitch, bay = pattern[i];
    const recessed = bay === "r";
    const balcony = bay === "b";
    if (kit.far && !recessed && !balcony) continue;
    for (let j = 0; j < levels; j++) {
      const y = from + j * 3.1;
      // The glazed link occupies the lowest bay on the courtyard return.
      if (plan === east && index === 1 && !j) continue;
      const pane = glass[(i + j * 2) % 3];
      if (recessed) {
        const w = pitch - 0.35;
        const warm = dark && i % 2 === 1 && (j === 2 || j === (i % 3 ? 1 : 3));
        paint(x, w, y + 0.12, 2.84, warm ? gold : ["dark", "#303136"], 0.055);
        paint(x, w, y + 0.12, 1.03, warm ? gold : rail, 0.095);
        if (!kit.far) {
          paint(x, w * 0.68, y + 1.15, 1.35, pane, 0.08);
          paint(x, w, y + 1.15, 0.07, trim, 0.12);
        }
        if (kit.fine) {
          kit.block(wall, x, w, y, y + 0.14, 0, 0.22, trim, 0);
          for (let n = -6; n <= 6; n++) paint(x + n * w / 14, 0.043, y + 0.15, 0.96, warm ? ["metal", "#8b541d"] : steel, 0.12);
        }
      } else {
        const w = bay === "s" ? 0.98 : Math.min(pitch - 0.7, 2.25);
        paint(x, w, y + 0.41, 2.24, pane, 0.045);
        if (kit.fine) {
          paint(x, w + 0.12, y + 0.33, 0.09, trim, 0.075);
          if (w > 1.3) paint(x, 0.09, y + 0.41, 2.24, trim, 0.08);
        }
        if (balcony) {
          const size = 2.45;
          if (!kit.far) kit.block(wall, x, size, y, y + 0.17, 0, 1.41, trim, 0);
          paint(x, size, y + 0.16, 1.02, dark ? rail : edge, kit.far ? 0.12 : 1.4);
          if (!kit.far) {
            for (const dir of [-1, 1]) {
              const frame = wall.move(x + dir * size / 2, y, 0.7).turn(90 * dir);
              kit.panel(frame, rect(-0.7, 0.16, 0.7, 1.18), trim);
            }
            paint(x, size, y + 1.18, 0.065, steel, 1.42);
          }
        }
      }
    }
  }
}

/** The tall office lights and the curtain wall above the métro doors. */
function ribbon(kit: Kit, wall: Frame, width: number, bottom: number, top: number, spacing: number) {
  row(0, width, spacing, (x, i) => {
    const w = width / Math.round(width / spacing) * (spacing < 2 ? 0.94 : 0.63);
    kit.panel(wall, rect(x - w / 2, bottom, x + w / 2, top), glass[i % 3], 0.045);
    if (kit.fine) kit.block(wall, x, 0.065, bottom, top, 0.05, 0.11, edge, 0);
  });
}

function pier(kit: Kit, u: number, v: number, turn: number, top: number, spread: number) {
  const frame = facing(u, v, turn);
  const foot = kit.ground(u, v) - 0.3;
  for (const dir of [-1, 1]) {
    const x = dir * spread;
    kit.slab(frame, [[-0.5, foot], [0.5, foot], [x + 0.5, top], [x - 0.5, top]], -0.5, 0.5, cast, { bevel: 0, back: true });
  }
}

export const ilotRosemont: Site = {
  name: "Îlot Rosemont",
  roofs: [],
  origin: rosemont.origin,
  degrees: rosemont.degrees,
  radius: 60,
  build(kit) {
    const podium = west.map(([x, z]): P2 => [Math.min(x, 32.7), Math.max(z, -46)]);
    volume(kit, east, 9.2, 30.6, pale);
    volume(kit, plot(-36.8, -24.6, 11, -10.5), 5.65, 9.23, edge);
    volume(kit, podium, 5.65, 20.9, pale);
    volume(kit, west, 20.9, 36.85, charcoal);
    volume(kit, lobby, -1, 5.7, steel);
    volume(kit, offices, 5.65, 17.76, charcoal);
    box(kit, [23, 36.85, -8], [8, 3.4, 48], edge, { top: roof });
    box(kit, [-18, 30.6, -20], [24, 2.4, 8], pale, { top: roof });
    for (const x of [-30, -20, -10]) pier(kit, x, -28, 0, 9.24, 3.7);
    for (const x of [-29, -18, -6]) pier(kit, x, -9.5, 0, 9.24, 3.55);
    for (const z of [-17, -26, -35]) pier(kit, 31.4, z, 90, 5.68, 2.25);
    for (const x of [15, 32]) box(kit, [x, -0.5, 21.9], [0.9, 6.2, 0.9], steel);
    const shutters = facing(-36.8, -10.5);
    if (!kit.far) {
      ribbon(kit, shutters, 26, 6.62, 8.95, 1.65);
      ribbon(kit, facing(11, -24.6, 180), 47.8, 6.62, 8.95, 1.65);
      ribbon(kit, facing(-36.8, -24.6, -90), 14.1, 6.62, 8.95, 1.65);
    }
    const bridge = facing(-18, -7.96);
    kit.slab(bridge, [[0, 9.2], [31.3, 9.2], [31.3, 17.7], [8.5, 17.7]], -8.9, 0, edge, { bevel: 0, back: true });
    kit.panel(bridge, [[1.8, 10.3], [31.25, 10.3], [31.25, 17.36], [8.86, 17.36]], ["glass", "#7c959c"], 0.06);
    if (!kit.far) {
      for (let x = 3; x < 31; x += 1.25)
        kit.block(bridge, x, 0.095, 10.3, Math.min(17.36, 8.5 + x), 0.08, 0.18, edge, 0);
      kit.block(bridge, 18.55, 25.4, 14, 14.09, 0.09, 0.17, edge, 0);
      kit.slab(bridge, [[-11, 9.2], [-5, 9.2], [3, 0], [-3, 0]], -3, -0.15, edge, { back: true });
    }
    flats(kit, east, 0, "srdrrdrd", 14.7, 5);
    flats(kit, east, 1, "bbssbb", 14.7, 5);
    flats(kit, west, 2, "sbrrssrrssrrssrr", 20.9, 5);
    flats(kit, west, 6, "ssbdsbbsdbsbs", 14.7, 7);
    flats(kit, west, 0, "sds", 20.9, 5);
    flats(kit, west, 1, "dsdr", 20.9, 5);
    if (kit.far) return;
    flats(kit, east, 5, "bsbbsbbs", 14.7, 5);
    flats(kit, east, 4, "bbsbb", 14.7, 5);
    flats(kit, east, 8, "sdsds", 14.7, 5);
    flats(kit, east, 6, "ss", 14.7, 5);
    flats(kit, west, 3, "sdss", 20.9, 5);
    flats(kit, west, 4, "rbssdr", 20.9, 5);
    flats(kit, podium, 0, "sds", 17.8, 1);
    flats(kit, podium, 1, "dsds", 17.8, 1);
    flats(kit, podium, 3, "sds", 14.7, 2);
    flats(kit, podium, 4, "sdsdds", 14.7, 2);
    flats(kit, podium, 2, "ssbbsdssbbsdssss", 14.7, 2);
    for (const index of [0, 4, 5, 6, 8]) {
      const { wall, width } = side(east, index);
      ribbon(kit, wall, index === 0 ? 17 : width, 10.5, 13.87, 3.2);
    }
    for (const index of [2, 3, 4]) {
      const { wall, width } = side(podium, index);
      for (const y of [7.15, 10.5]) ribbon(kit, wall, width, y, y + (y < 10 ? 2.05 : 3.4), 3.1);
    }
    for (const index of [0, 1, 2, 3]) {
      const { wall, width } = side(lobby, index);
      ribbon(kit, wall, width, 0.24, 5.46, 1.45);
      kit.block(wall, width / 2, width, 2.55, 2.67, 0, 0.18, rail, 0);
    }
    for (const index of [0, 1, 2, 4]) {
      const { wall, width } = side(offices, index);
      ribbon(kit, wall, width, 7.1, 13.9, 2.42);
      ribbon(kit, wall, width, 15.35, 17.48, 2.42);
      kit.block(wall, width / 2, width, 10.1, 10.55, 0.06, 0.14, charcoal, 0);
    }
    const overhang = side(offices, 2).wall;
    kit.panel(overhang, rect(7, 7.42, 13.3, 14.1), gold, 0.16);
    ribbon(kit, overhang.move(8.1, 0, 0.2), 5.2, 7.48, 13.9, 1.6);
  },
};
