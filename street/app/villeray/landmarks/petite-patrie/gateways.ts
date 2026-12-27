import type { Site } from "../index.ts";
import { circle, facing, rect, type Finish, type Frame, type Kit, type P2, type P3 } from "../kit.ts";
import { row, tiers } from "../parts.ts";

const granite: Finish = ["limestone", "#94817a"];
const red: Finish = ["limestone", "#765449"];
const pink: Finish = ["limestone", "#80675f"];
const grey: Finish = ["limestone", "#85837f"];
const foot: Finish = ["limestone", "#57504e"];
const teeth: Finish = ["limestone", "#4b4340"];
const casing: Finish = ["metal", "#403a38"];
const marble: Finish = ["limestone", "#bdb8ae"];
const steel: Finish = ["metal", "#a4a8a7"];
const bowl: Finish = ["gravel", "#4a4a49"];
const leaves: Finish = ["leaves", "#4d5b34"];

/** Half the distance between the two pillars. */
const span = 5.75;

/** A square stage in plan, centred on u. */
const square = (u: number, half: number): P2[] => [[u - half, half], [u + half, half], [u + half, -half], [u - half, -half]];

/** A tapered granite pillar on a stepped foot, with a lit marble case above its capital. */
function pillar(kit: Kit, side: number) {
  const u = side * span,
    y = Math.max(kit.ground(u, 0), kit.ground(0, 0));
  const stage = (list: [half: number, up: number][], f: Finish, lid = true) => tiers(kit, list.map(([h, up]) => ({ y: y + up, plan: square(u, h) })), f, { lid });
  stage([[0.75, -0.6], [0.75, 0.3], [0.71, 0.34]], foot);
  stage([[0.62, 0.34], [0.62, 0.62], [0.5, 0.72]], foot);
  stage([[0.47, 0.72], [0.45, 1.62]], red);
  stage([[0.5, 1.6], [0.5, 1.88], [0.47, 1.9]], grey);
  stage([[0.43, 1.88], [0.37, 5.1]], granite, false);
  stage([[0.38, 5.05], [0.42, 5.15], [0.55, 5.38], [0.55, 5.48]], pink);
  stage([[0.68, 5.46], [0.7, 5.96]], teeth, false);
  const under = square(u, 0.68).map(([a, b]): P3 => [a, y + 5.46, b]);
  kit.face(under.reverse(), pink);
  stage([[0.98, 5.95], [1.0, 6.0], [1.0, 6.2], [0.9, 6.3]], pink);
  kit.face(square(u, 0.98).map(([a, b]): P3 => [a, y + 5.95, b]).reverse(), pink);
  stage([[0.6, 6.28], [0.72, 7.75]], casing, false);
  stage([[0.8, 7.74], [0.95, 7.86], [0.95, 8.0], [0.86, 8.06]], casing);
  kit.face(square(u, 0.8).map(([a, b]): P3 => [a, y + 7.74, b]).reverse(), casing);
  for (const turn of [0, 90, 180, 270]) {
    const wall = facing(u, 0, turn, y);
    if (!kit.far) {
      row(-0.86, 0.86, 0.29, (a) => kit.slab(wall, rect(a - 0.08, 5.55, a + 0.08, 5.94), 0.66, 0.9, teeth, { bevel: 0 }));
    }
    // The case widens upwards, so its marble leans out with it.
    const lean = (half: number, up: number, d: number): P3 => wall.at(half, 6.28 + up, 0.6 + (0.12 * up) / 1.47 + d);
    kit.face([lean(-0.46, 0.14, 0.015), lean(0.46, 0.14, 0.015), lean(0.56, 1.34, 0.015), lean(-0.56, 1.34, 0.015)], marble);
    if (kit.far) continue;
    const ring = circle(0, 0, 0.31, kit.sides(28)).map(([a, b]) => lean(a, 0.76 + b, 0.05));
    const hub = circle(0, 0, 0.24, kit.sides(28)).map(([a, b]) => lean(a, 0.76 + b, 0.05));
    ring.forEach((p, i) => {
      const j = (i + 1) % ring.length;
      kit.face([p, ring[j], hub[j], hub[i]], teeth);
    });
  }
  // Round concrete bowls with plants stand on either side along the kerb.
  for (const v of [-1.75, 1.75]) {
    const g = kit.ground(u + side * 0.2, v);
    kit.lathe([u + side * 0.2, g - 0.05, v], [[0.32, 0], [0.42, 0.2], [0.62, 0.42], [0.7, 0.66], [0.76, 0.68], [0.76, 0.8], [0.66, 0.8], [0.62, 0.72]], kit.sides(24), bowl);
    kit.lathe([u + side * 0.2, g + 0.62, v], [[0.64, 0], [0.5, 0.14], [0.2, 0.2], [0, 0.2]], kit.sides(10), leaves);
  }
}

/** Twin steel tubes that spring from the cases and cross the street in one arc. */
function arc(kit: Kit, F: Frame) {
  const y = Math.max(kit.ground(-span, 0), kit.ground(span, 0), kit.ground(0, 0));
  const half = 5.5,
    low = y + 6.3,
    rise = 4.1;
  const r = (half * half + rise * rise) / (2 * rise),
    middle = low + rise - r,
    end = Math.asin(half / r) * (rise > half ? -1 : 1);
  const n = kit.fine ? 48 : kit.far ? 14 : 22;
  const at = (i: number, out: number, d: number): P3 => {
    const t = -end + (2 * end * i) / n;
    return F.at((r + out) * Math.sin(t), middle + (r + out) * Math.cos(t), d);
  };
  const run = (out: number, d: number) => Array.from({ length: n + 1 }, (_, i) => at(i, out, d));
  if (kit.far) {
    for (let i = 0; i < n; i++)
      for (const d of [-0.2, 0.2]) {
        const f = [at(i, -0.12, d), at(i + 1, -0.12, d), at(i + 1, 0.12, d), at(i, 0.12, d)];
        kit.face(d < 0 ? f : f.reverse(), steel);
      }
    for (let i = 0; i < n; i++) kit.face([at(i, 0.12, -0.2), at(i, 0.12, 0.2), at(i + 1, 0.12, 0.2), at(i + 1, 0.12, -0.2)], steel);
    return;
  }
  for (const d of [-0.2, 0.2]) kit.tube(run(0.1, d), 0.055, steel, 8);
  kit.tube(run(-0.1, 0), 0.055, steel, 8);
  if (kit.fine)
    for (let i = 1; i < n; i++) {
      kit.tube([at(i, 0.1, -0.2), at(i, 0.1, 0.2)], 0.018, steel, 4);
      for (const d of [-0.2, 0.2]) kit.tube([at(i, -0.1, 0), at(i, 0.1, d)], 0.016, steel, 4);
    }
}

const gateway = (name: string, origin: [number, number], degrees: number): Site => ({
  name,
  roofs: [],
  origin,
  degrees,
  radius: 8.5,
  build(kit) {
    for (const side of [-1, 1]) pillar(kit, side);
    arc(kit, facing(0, 0));
  },
});

/** The two gates of Little Italy across boulevard Saint-Laurent. */
export const gateways: Site[] = [
  gateway("Arche de la Petite-Italie, sud", [-1059.2, 824.9], 122.6),
  gateway("Arche de la Petite-Italie, nord", [-1519.6, 525.5], 120.8),
];
