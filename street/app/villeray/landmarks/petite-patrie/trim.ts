import { arch, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "../kit.ts";
import { strip } from "../frontage.ts";
import { plot, shell } from "../parts.ts";

/** A platform against a wall whose steps go down on its free sides. `sides` says how much of each step shows left and right. */
export function terrace(kit: Kit, [u0, v0, u1, v1]: [number, number, number, number], top: number, count: number, rise: number, tread: number, f: Finish, sides: P2 = [1, 1]) {
  const steps = kit.far ? 1 : count;
  const lid = (y: number, i: number) => {
    const d = i * tread;
    const loop = plot(u0 - d * sides[0], v0, u1 + d * sides[1], v1 + d);
    kit.face(loop.map(([u, v]): P3 => [u, y, v]), f);
    return loop;
  };
  for (let i = 0; i <= steps; i++) {
    const y = i && kit.far ? top - (count / 2) * rise : top - i * rise;
    shell(kit, lid(y, kit.far ? (i * count) / 2 : i), i === steps ? y - rise - 1.2 : y - rise * (kit.far ? count / 2 : 1), y, f, undefined, [2]);
  }
}

/** Small round arches on brackets under a cornice, from a0 to a1, with a stone under every foot. */
export function arcade(kit: Kit, wall: Frame, a0: number, a1: number, y: number, h: number, count: number, d: number, f: Finish, stone: Finish) {
  if (kit.far) return;
  const each = (a1 - a0) / count,
    foot = each * 0.32,
    r = (each - foot) / 2,
    n = kit.fine ? 7 : 3;
  const path: P2[] = [[a1, y + h], [a0, y + h], [a0, y]];
  for (let i = 0; i < count; i++) {
    const m = a0 + each * (i + 0.5);
    for (let k = 0; k <= n; k++) {
      const t = Math.PI * (1 - k / n);
      path.push([m + r * Math.cos(t), y + 0.02 + r * Math.sin(t)]);
    }
  }
  path.push([a1, y]);
  kit.slab(wall, path, 0, d, f, { bevel: 0 });
  for (let i = 0; i <= count; i++) {
    const m = a0 + each * i,
      [l, q] = [Math.max(a0, m - foot / 2), Math.min(a1, m + foot / 2)];
    strip(kit, wall, l, y - foot * 0.75, q, y, d + 0.015, stone);
  }
}

/** A round-headed window with a stone at either springing and one for its sill. */
export const light = (a: number, y: number, w: number, h: number, more: Omit<Opening, "loop"> = {}, segments = 12): Opening => ({ loop: arch(a, y, w, h, "round", segments), ...more });
export function blocks(kit: Kit, wall: Frame, a: number, y: number, w: number, h: number, f: Finish, { sill = true, wide = 0.28, tall = 0.24 } = {}) {
  if (kit.far) return;
  const spring = y + h - w / 2;
  for (const s of [-1, 1]) {
    const [l, r] = [a + (s * w) / 2, a + s * (w / 2 + wide)].sort((p, q) => p - q);
    strip(kit, wall, l, spring - tall / 2, r, spring + tall / 2, 0.05, f);
  }
  if (sill) strip(kit, wall, a - w / 2 - 0.12, y - 0.2, a + w / 2 + 0.12, y, 0.09, f);
}

/** A small square of stone that stands on its corner. */
export function lozenge(kit: Kit, wall: Frame, a: number, y: number, r: number, f: Finish, d = 0.03) {
  if (!kit.far) kit.slab(wall, [[a - r, y], [a, y - r], [a + r, y], [a, y + r]], 0, d, f, { bevel: 0 });
}

/** A band of stone around the head of an arch, from one springing to the other. */
export function hood(kit: Kit, wall: Frame, a: number, y: number, r: number, wide: number, d: number, f: Finish, foot = 0) {
  const line = arch(a, y - foot, r * 2, r + foot, "round", kit.sides(20));
  kit.band(wall, line, 0, wide, 0, d, f, { bevel: 0.02 });
}
export { rect };
