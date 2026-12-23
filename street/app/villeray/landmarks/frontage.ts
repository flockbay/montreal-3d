import { arch, between, inset, reach, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "./kit.ts";

const dusk: Finish = ["glass", "#26323a"];

/** Openings of one size whose middles stand at the places given along a wall. */
export const holes = (
  middles: number[],
  y: number,
  w: number,
  h: number,
  more: Omit<Opening, "loop"> = {},
  head: "flat" | "segment" = "flat",
): Opening[] => middles.map((a) => ({ loop: arch(a, y, w, h, head, 6), ...more }));

/** Places from a, each the same step from the last. */
export const run = (a: number, step: number, count: number) => Array.from({ length: count }, (_, i) => a + i * step);

const bounds = (loop: P2[]) => {
  const [xs, ys] = [loop.map((p) => p[0]), loop.map((p) => p[1])];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const;
};

/** A wall with deep openings. Across a park a narrow window is a pane in its frame, and from the air a flat pane. */
export function facade(kit: Kit, wall: Frame, loop: P2[], f: Finish, openings: Opening[] = []) {
  if (kit.fine) return kit.wall(wall, loop, f, openings);
  if (kit.far) {
    kit.panel(wall, loop, f);
    for (const o of openings) kit.panel(wall, rect(...bounds(o.loop)), o.glass ?? dusk, 0.04);
    return;
  }
  const narrow = (o: Opening) => !o.open && bounds(o.loop)[2] - bounds(o.loop)[0] < 1.2;
  kit.panel(wall, loop, f, 0, openings.map((o) => o.loop));
  for (const o of openings) {
    if (!narrow(o)) {
      kit.opening(wall, o, f);
      continue;
    }
    const [x0, y0, x1, y1] = bounds(o.loop),
      d = -(o.depth ?? 0.3),
      m = (y0 + y1) / 2;
    kit.rim(wall, o.loop, d, 0, o.reveal ?? f, { inward: true });
    kit.panel(wall, o.loop, o.frame ?? ["paint", "#2f3a38"], d);
    for (const [low, high] of (o.rows ?? 1) > 1 ? [[y0 + 0.08, m - 0.03], [m + 0.03, y1 - 0.08]] : [[y0 + 0.08, y1 - 0.08]]) kit.panel(wall, rect(x0 + 0.08, low, x1 - 0.08, high), o.glass ?? dusk, d + 0.015);
    if (o.sill) kit.panel(wall, rect(x0 - 0.1, y0 - (o.sill.h ?? 0.16), x1 + 0.1, y0), o.sill.finish, 0.05);
  }
}

/** A flat piece that stands d out of a wall between two corners. */
export function strip(kit: Kit, wall: Frame, a0: number, b0: number, a1: number, b1: number, d: number, f: Finish, from = 0) {
  if (kit.far) kit.panel(wall, rect(a0, b0, a1, b1), f, d);
  else kit.slab(wall, rect(a0, b0, a1, b1), from, d, f, { bevel: 0 });
}

/** A flat pillar on a wall with its foot, its cap and two grooves. */
export function pilaster(kit: Kit, wall: Frame, a: number, w: number, y0: number, y1: number, f: Finish, groove: Finish, d = 0.09) {
  if (kit.far) return;
  strip(kit, wall, a - w / 2, y0, a + w / 2, y1, d, f);
  strip(kit, wall, a - w / 2 - 0.06, y1 - 0.3, a + w / 2 + 0.06, y1 - 0.18, d + 0.05, f);
  strip(kit, wall, a - w / 2 - 0.09, y1 - 0.12, a + w / 2 + 0.09, y1, d + 0.09, f);
  if (!kit.fine) return;
  strip(kit, wall, a - w / 2 - 0.05, y0, a + w / 2 + 0.05, y0 + 0.22, d + 0.05, f);
  for (const s of [-1, 1]) kit.panel(wall, rect(a + s * w * 0.2 - w * 0.07, y0 + 0.4, a + s * w * 0.2 + w * 0.07, y1 - 0.45), groove, d + 0.004);
}

/** A low triangle of stone over a door, with a sunk field. */
export function pediment(kit: Kit, wall: Frame, a: number, y: number, w: number, h: number, d: number, f: Finish, field: Finish) {
  const [l, r] = [a - w / 2, a + w / 2],
    lip = h * 0.2;
  strip(kit, wall, l, y, r, y + lip, d, f);
  const shape: P2[] = [[l, y + lip], [r, y + lip], [a, y + h]];
  if (kit.far) return kit.panel(wall, shape, f, d * 0.8);
  kit.slab(wall, shape, 0, d, f, { bevel: 0 });
  const [, , [, top]] = shape;
  kit.panel(wall, [[l + w * 0.2, y + lip + 0.03], [r - w * 0.2, y + lip + 0.03], [a, top - h * 0.27]], field, d + 0.006);
}

/** A wooden or iron railing along points at the height of its deck: posts, two rails and thin uprights. */
export function balusters(kit: Kit, foot: P3[], h: number, f: Finish, { every = 0.15, w = 0.045, post = 0.13 } = {}) {
  if (kit.far) return;
  foot.slice(1).forEach((q, i) => {
    const p = foot[i],
      wall = between([p[0], p[2]], [q[0], q[2]], p[1]),
      l = reach([p[0], p[2]], [q[0], q[2]]);
    const slope = (q[1] - p[1]) / l;
    const bar = (a: number, b: number, y0: number, y1: number, t: number) => {
      const loop: P2[] = [[a, y0 + a * slope], [b, y0 + b * slope], [b, y1 + b * slope], [a, y1 + a * slope]];
      kit.slab(wall, loop, -t / 2, t / 2, f, { bevel: 0, back: true });
    };
    bar(0, l, h - 0.07, h, 0.09);
    bar(0, l, 0.08, 0.14, 0.06);
    if (post) for (const a of i ? [l] : [0, l]) bar(a - post / 2, a + post / 2, 0, h + 0.06, post);
    const count = Math.max(1, Math.round(l / (kit.fine ? every : every * 3)));
    for (let k = 1; k < count; k++) {
      const a = (l * k) / count;
      // Thin uprights are flat plates that show from both sides.
      for (const wide of [w / 2, -w / 2])
        kit.face([wall.at(a - wide, 0.14 + a * slope), wall.at(a + wide, 0.14 + a * slope), wall.at(a + wide, h - 0.07 + a * slope), wall.at(a - wide, h - 0.07 + a * slope)], f);
    }
  });
}

/** Walls from corner to corner in plan, each drawn by `each` when it has something to show and plain otherwise. */
export function walls(
  kit: Kit,
  plan: P2[],
  [y0, y1]: P2,
  f: Finish,
  foot = 0,
  each: Record<number, (wall: Frame, l: number) => Opening[]> = {},
) {
  plan.forEach((p, i) => {
    const q = plan[(i + 1) % plan.length],
      l = reach(p, q),
      wall = between(p, q, -foot);
    facade(kit, wall, rect(0, y0, l, y1), f, each[i]?.(wall, l) ?? []);
  });
}

/** Stairs between two low walls of stone in front of a door. */
export function stoop(kit: Kit, wall: Frame, a: number, w: number, top: number, bottom: number, tread: number, f: Finish, cheek = 0.35) {
  const count = Math.max(1, Math.round((top - bottom) / 0.17)),
    rise = (top - bottom) / count,
    deep = 1.1;
  strip(kit, wall, a - w / 2, bottom - 1, a + w / 2, top, deep, f);
  if (kit.far) return;
  const lid = (y: number, d0: number, d1: number) =>
    kit.face([wall.at(a - w / 2, y, d1), wall.at(a + w / 2, y, d1), wall.at(a + w / 2, y, d0), wall.at(a - w / 2, y, d0)], f);
  lid(top, 0, deep);
  for (let i = 1; i < count; i++) {
    const d = deep + i * tread,
      y = top - i * rise;
    strip(kit, wall, a - w / 2, y - rise - (i === count - 1 ? 1 : 0), a + w / 2, y, d, f, d - tread);
    lid(y, d - tread, d);
  }
  const out = deep + (count - 1) * tread;
  if (cheek)
    for (const s of [-1, 1]) {
      const m = a + s * (w / 2 + cheek / 2);
      kit.block(wall, m, cheek, bottom - 1, top + 0.1, 0, deep * 0.9, f, 0);
      kit.block(wall, m, cheek, bottom - 1, (top + bottom) / 2 + 0.15, deep * 0.9, out, f, 0);
      for (const [y, d0, d1] of [[top + 0.1, 0, deep * 0.9], [(top + bottom) / 2 + 0.15, deep * 0.9, out]])
        kit.face([wall.at(m - cheek / 2, y, d1), wall.at(m + cheek / 2, y, d1), wall.at(m + cheek / 2, y, d0), wall.at(m - cheek / 2, y, d0)], f);
    }
}

/** Panes of coloured or plain glass in one dark frame across a wide opening. */
export const ribbon = (a0: number, a1: number, y: number, h: number, panes: number, more: Omit<Opening, "loop"> = {}): Opening => ({
  loop: rect(a0, y, a1, y + h),
  columns: panes,
  rows: 2,
  bar: 0.09,
  depth: 0.2,
  ...more,
});

/** A raised tablet with a border. */
export function tablet(kit: Kit, wall: Frame, a: number, y: number, w: number, h: number, f: Finish, d = 0.05) {
  if (kit.far) return;
  strip(kit, wall, a - w / 2, y, a + w / 2, y + h, d, f);
  if (kit.fine) {
    const loop = rect(a - w / 2, y, a + w / 2, y + h);
    kit.slab(wall, loop, d, d + 0.03, f, { bevel: 0, holes: [inset(loop, Math.min(w, h) * 0.13)] });
  }
}
