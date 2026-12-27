import type { Site } from "../index.ts";
import { facing, rect, type Finish, type Kit, type Opening, type P2 } from "../kit.ts";
import { letters } from "../parts.ts";
import { canopy, datum, degrees, onMap } from "./marketSheds.ts";
import { beam, crate, level, sheet } from "./marketStalls.ts";

const brick: Finish = ["yellowbrick", "#a5794a"];
const block: Finish = ["limestone", "#b0a894"];
const clad: Finish = ["boards", "#25282b"];
const steel: Finish = ["paint", "#24282b"];
const cedar: Finish = ["boards", "#7a4a2c"];
const pale: Finish = ["metal", "#a4a8a8"];
const pane: Finish = ["glass", "#26333a"];
const felt: Finish = ["gravel", "#b9b8b1"];
const middle: P2 = [-46, 80];

const large = (a: number, w: number, y: number, h: number, columns: number, rows: number, glass = pane): Opening => ({
  loop: rect(a - w / 2, y, a + w / 2, y + h), depth: 0.12, glass, frame: pale, frameWidth: 0.08, columns, rows, bar: 0.06,
});

/** The annex of the market across from the chalet: shops, a delivery hall and the wine shop on the square. */
function annex(kit: Kit) {
  const y = datum(kit, ...middle);
  const [w, e, n, s, m, g] = [-15, 16, -17, 18, -7.4, -15.5];
  const low = 4.4;
  const faces: [P2, number, number, Opening[]][] = [
    // Towards avenue Shamrock.
    [[(w + e) / 2, s], 0, e - w, [large(12.2, 5.6, 0.7, 2.5, 3, 1), large(2.4, 9.6, 3.1, 0.6, 7, 1), large(-9.6, 5.4, 0.7, 2.9, 4, 2)]],
    // Towards the square.
    [[e, (n + s) / 2], 90, s - n, [large(-15, 3.4, 0.1, 2.9, 3, 2), large(7.1, 3, 0.1, 2.9, 3, 2), large(12.2, 2.2, 0.15, 2.8, 2, 2), large(2.5, 2, 0.6, 2.4, 2, 1)]],
    // Towards the sheds.
    [[(m + e) / 2, n], 180, e - m, [...[-7, -1.8, 5].map((a) => large(a, 1.1, 0.1, 2.2, 1, 1, ["paint", "#46504c"])), large(0, 21, 3.1, 0.6, 14, 1, ["glass", "#8fa6ad"])]],
    // Along avenue Casgrain.
    [[w, (g + s) / 2], -90, s - g, [large(9.5, 1.1, 0.1, 2.3, 1, 1, ["paint", "#8e9290"]), large(9.5, 3.2, 3.1, 0.6, 3, 1)]],
  ];
  for (const [[u, v], turn, l, openings] of faces) {
    const F = facing(u, v, turn, y);
    kit.wall(F, rect(-l / 2, -0.9, l / 2, 3.1), brick, openings.filter((o) => o.loop[0][1] < 3));
    kit.wall(F, rect(-l / 2, 3.1, l / 2, low), clad, []);
    for (const o of openings.filter((o) => o.loop[0][1] >= 3)) kit.glazing(F, o.loop.map(([a, b]) => [a, b + 0.03]), 0.02, o);
    // Pale blocks at the foot, cut at the doors.
    let from = -l / 2;
    const doors = openings.filter((o) => o.loop[0][1] < 0.5).map((o) => [o.loop[0][0], o.loop[2][0]]).sort((a, b) => a[0] - b[0]);
    for (const [a, b] of [...doors, [l / 2, l / 2]]) {
      if (a - from > 0.05) kit.slab(F, rect(from, -0.9, a, 0.62), 0, 0.05, block, { bevel: 0 });
      from = b;
    }
    if (kit.fine)
      for (let i = 0; i < l * 1.6; i++) {
        // Darker bricks stand out of the wall.
        const a = -l / 2 + 0.4 + ((i * 0.7549) % 1) * (l - 0.8),
          b = 0.9 + ((i * 0.5698) % 1) * 2;
        if (!openings.some((o) => a > o.loop[0][0] - 0.2 && a < o.loop[2][0] + 0.2 && b > o.loop[0][1] - 0.1 && b < o.loop[2][1] + 0.1)) kit.block(F, a, 0.2, b, b + 0.065, 0, 0.03, ["brick", "#74412c"], 0);
      }
  }
  kit.wall(facing(m, (g + n) / 2, -90, y), rect(-0.75, -0.9, 0.75, low), brick);
  // The delivery door in its dark frame lined with wood.
  const D = facing((w + m) / 2, g, 180, y);
  kit.wall(D, rect(-3.8, -0.9, 3.8, 6.1), steel, [{ loop: rect(-3.1, -0.1, 3.1, 5), depth: 0.3, glass: ["paint", "#a5824f"], frame: steel, columns: 4, rows: 6, bar: 0.03 }]);
  kit.glazing(D, rect(-3.1, 3.8, 3.1, 5), -0.27, { glass: pane, frame: steel, columns: 4 });

  const roof = { cover: felt, under: clad, face: steel, edge: steel };
  canopy(kit, [m, -19.7], [17.8, 6], y + 4.75, 0.34, roof);
  canopy(kit, [-17.3, -4], [m, 20], y + 4.74, 0.34, roof);
  canopy(kit, [m, 15.6], [17.8, 20], y + 4.75, 0.34, roof);
  canopy(kit, [-17.3, -15.7], [-15.3, -4], y + 4.75, 0.34, roof);
  // The raised roof over the delivery hall.
  crate(kit, [-15.3, -15.4], [m, -4], y + 4.5, y + 5.95, clad, { lid: null });
  canopy(kit, [-15.5, -17.3], [m + 0.2, -3.8], y + 6.25, 0.34, { ...roof, under: cedar });
  for (const a of [-15.4, m + 0.05]) sheet(kit, [[a, y + 4.4, -17.2], [a, y + 4.4, -15.4], [a, y + 5.95, -15.4], [a, y + 5.95, -17.2]], clad);

  // The tall window of the wine shop, whose roof climbs towards the square.
  const [a, b, c, d] = [m, 16.4, 6, 15.6];
  for (const v of [c, d]) {
    const F = facing(0, v, v === c ? 180 : 0, y),
      k = v === c ? -1 : 1;
    kit.panel(F, [[k * a, 4.4], [k * b, 4.4], [k * b, 7.3], [k * a, 6.8]], clad);
    kit.panel(F, [[k * b, 0], [k * 18, 0], [k * 18, 7.3], [k * b, 7.3]].map(([p, q]): P2 => [p, q]), v === c ? clad : cedar, 0);
    kit.panel(facing(0, v, v === c ? 0 : 180, y).move(0, 0, -0.14), [[-k * b, 0], [-k * 18, 0], [-k * 18, 7.3], [-k * b, 7.3]], cedar);
    crate(kit, [b, Math.min(v, v === c ? v + 0.14 : v - 0.14)], [18, Math.max(v, v === c ? v + 0.14 : v - 0.14)], y + 0, y + 7.3, clad, { lid: null });
  }
  kit.panel(facing(a, (c + d) / 2, -90, y), rect(-(d - c) / 2, 4.4, (d - c) / 2, 6.8), clad);
  const lid = (h: number, down = false) => {
    const ring = [[a - 0.2, y + 6.8 + h, d + 0.1], [18.2, y + 7.3 + h, d + 0.1], [18.2, y + 7.3 + h, c - 0.1], [a - 0.2, y + 6.8 + h, c - 0.1]] as [number, number, number][];
    kit.face(down ? ring.reverse() : ring, down ? cedar : felt);
    return ring;
  };
  const upper = lid(0.3);
  lid(0, true);
  upper.forEach((p, i) => {
    const q = upper[(i + 1) % 4];
    kit.face([[p[0], p[1] - 0.3, p[2]], [q[0], q[1] - 0.3, q[2]], q, p], steel);
  });
  const G = facing(b, (c + d) / 2, 90, y);
  kit.glazing(G, rect(-4.66, 0.9, 4.66, 7.2), 0.05, { glass: pane, frame: pale, columns: 6, rows: 2, frameWidth: 0.1, bar: 0.08 });
  kit.panel(G, rect(-4.66, -0.9, 4.66, 0.9), block, 0.06);
  letters(kit, G.move(0, 0, 0.3), "SAQ", 0.4, 5.35, 1.15, 0.12, ["paint", "#c9cac6"], { weight: 0.22, spacing: 0.16 });
  if (kit.far) return;
  for (const [u, v] of [[17.2, -14], [17.2, -7], [17.2, 1], [17.2, 19.4], [9, 19.4], [0, 19.4]]) {
    crate(kit, [u - 0.08, v - 0.08], [u + 0.08, v + 0.08], kit.ground(u, v), y + 4.42, steel, { lid: null });
  }
  for (let v = -13; v < 19; v += 5) beam(kit, [-15, y + 4.42, v], [-17.1, y + 4.42, v], 0.1, 0.24, steel, true);
  for (const u of [-5, 1, 7, 13]) beam(kit, [u, y + 4.42, -17], [u, y + 4.42, -19.5], 0.1, 0.24, steel, true);
  for (const [u, v, h] of [[-3, -8, 4.7], [4, -3, 4.7], [9, -11, 4.7], [-11, 2, 4.7], [1, 11, 6.9]]) crate(kit, [u - 0.9, v - 0.6], [u + 0.9, v + 0.6], y + h, y + h + 1, ["metal", "#8b8e8d"]);
  level(kit, [2, -2], [3.2, -1], y + 4.8, ["glass", "#33424b"]);
}

export const marketAnnex: Site = {
  name: "Marché Jean-Talon, wine shop",
  roofs: [424],
  origin: onMap(...middle),
  degrees,
  radius: 28,
  build: annex,
};
