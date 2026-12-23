import type { Site } from "./index.ts";
import { facade, holes, pediment, pilaster, strip } from "./frontage.ts";
import { between, reach, rect, type Finish, type Frame, type Kit, type Opening, type P2 } from "./kit.ts";
import { corbels, door, flatRoof, letters, mouldings } from "./parts.ts";

const stone: Finish = ["ashlar", "#a0978a"];
const smooth: Finish = ["limestone", "#a59c8f"];
const lintel: Finish = ["limestone", "#837a6e"];
const granite: Finish = ["ashlar", "#a9a59d"];
const groove: Finish = ["limestone", "#8a8175"];
const brown: Finish = ["brick", "#5c4b3f"];
const red: Finish = ["brick", "#7d4a3a"];
const eaves: Finish = ["metal", "#2f3a36"];
const green: Finish = ["copper", "#66897c"];
const iron: Finish = ["metal", "#26282a"];
const wood: Finish = ["paint", "#2c2723"];
const pane: Finish = ["glass", "#35424a"];
const membrane: Finish = ["gravel", "#8f8d87"];

// Heights as read off the photographs, with the pavement at the foot.
const foot = 0.5;
const [plinth, belt, frieze, under, top] = [1.65, 5.4, 7.55, 8.2, 8.75];

const big = (middles: number[], w = 2.25) =>
  holes(middles, 1.85, w, 2.3, { glass: pane, frame: wood, depth: 0.28, columns: 1, frameWidth: 0.09 });
const slim = (middles: number[]) => holes(middles, 1.85, 0.5, 2.3, { glass: pane, frame: wood, rows: 2, depth: 0.25 });
const upper = (middles: number[], w = 0.95) =>
  holes(middles, 5.6, w, 1.5, { glass: pane, frame: wood, rows: 2, depth: 0.22, sill: { finish: smooth, h: 0.14 } });

/** The stone dressings that a street wall of the bank has from its granite foot to its frieze. `way` is a doorway in the foot. */
function dress(kit: Kit, wall: Frame, l: number, wide: number[], grilles: number[], pillars: number[], way?: P2) {
  for (const [a, b] of way ? [[0, way[0]], [way[1], l]] : [[0, l]]) {
    strip(kit, wall, a, -1.5, b, plinth, 0.05, granite);
    strip(kit, wall, a, plinth, b, plinth + 0.1, 0.09, smooth);
  }
  if (kit.far) return;
  strip(kit, wall, 0, belt - 0.14, l, belt, 0.05, smooth);
  strip(kit, wall, 0, frieze - 0.16, l, frieze, 0.06, smooth);
  for (const a of wide) {
    strip(kit, wall, a - 1.25, 4.15, a + 1.25, 4.42, 0.03, lintel);
    strip(kit, wall, a - 1.15, 3.55, a + 1.15, 3.68, -0.16, wood, -0.27);
    if (kit.fine) for (const s of [-1, 1]) strip(kit, wall, a + s * 0.38 - 0.04, 3.68, a + s * 0.38 + 0.04, 4.12, -0.18, wood, -0.27);
  }
  for (const a of grilles) {
    kit.panel(wall, rect(a - 0.28, 0.75, a + 0.28, 1.45), ["dark", "#1d1d1c"], 0.055);
    if (kit.fine) for (const x of [-0.18, -0.06, 0.06, 0.18]) strip(kit, wall, a + x - 0.012, 0.75, a + x + 0.012, 1.45, 0.08, iron, 0.055);
  }
  for (const a of pillars) {
    pilaster(kit, wall, a, 0.55, plinth + 0.1, frieze - 0.16, smooth, groove);
    strip(kit, wall, a - 0.25, frieze + 0.08, a + 0.25, under - 0.06, 0.07, smooth);
    // The carved flower over each pillar.
    if (kit.fine) kit.lathe([...wall.at(a, frieze + 0.33, 0.07)] as [number, number, number], [[0.16, -0.16], [0.06, 0], [0.16, 0.16]], 8, groove);
  }
}

/** The raised copper panel with a scroll at both ends that stands on the cornice. */
function crest(kit: Kit, wall: Frame, a: number, w: number) {
  const h = 0.62;
  strip(kit, wall, a - w / 2, top - 0.05, a + w / 2, top + h, 0.12, green, -0.1);
  kit.panel(wall.turn(180).move(-2 * a, 0, 0.1), rect(a - w / 2, top - 0.05, a + w / 2, top + h), green);
  if (kit.far) return;
  strip(kit, wall, a - w / 2 - 0.06, top + h, a + w / 2 + 0.06, top + h + 0.07, 0.18, green, -0.14);
  if (kit.fine) kit.slab(wall, rect(a - w / 2 + 0.12, top + 0.14, a + w / 2 - 0.12, top + h - 0.1), 0.12, 0.16, green, { bevel: 0, holes: [rect(a - w / 2 + 0.2, top + 0.22, a + w / 2 - 0.2, top + h - 0.18)] });
  for (const s of [-1, 1]) {
    const x = (d: number, y: number): P2 => [a + s * (w / 2 + d), top + y];
    kit.slab(wall, [x(0, 0), x(0.75, 0), x(0.72, 0.16), x(0.5, 0.2), x(0.42, 0.42), x(0.2, 0.52), x(0, 0.44)], -0.08, 0.1, green, { bevel: 0, back: true });
  }
}

/** The stone doorway across the cut corner. */
function doorway(kit: Kit, wall: Frame, l: number) {
  const a = l / 2;
  door(kit, wall, a, 0.62, 1.15, 2.75, -0.3, { leaves: 1, wood, panels: 1, lights: 0.55 });
  for (const s of [-1, 1]) strip(kit, wall, a + s * 0.78 - 0.18, foot, a + s * 0.78 + 0.18, 3.45, 0.14, smooth);
  strip(kit, wall, a - 1, 3.4, a + 1, 3.95, 0.16, smooth);
  corbels(kit, wall, a - 1.15, a + 1.15, 4, 2, [0.2, 0.55, 0.34], smooth);
  pediment(kit, wall, a, 4, 2.6, 0.72, 0.42, smooth, groove);
  if (kit.far) return;
  strip(kit, wall, a - 0.95, 4.75, a + 0.95, 5.36, 0.05, smooth);
  strip(kit, wall, a - 1.05, 5.36, a + 1.05, 5.5, 0.14, smooth);
  letters(kit, wall, "7680", a, 3.6, 0.17, 0.16, groove);
  for (const s of [-1, 1]) lantern(kit, wall, a + s * 1.32, 2.9);
  kit.lathe([...wall.at(a, foot - 0.42, 0)] as [number, number, number], [[1.75, 0], [1.75, 0.5], [0, 0.5]], kit.sides(24), smooth, { soft: false });
}

function lantern(kit: Kit, wall: Frame, a: number, y: number) {
  if (!kit.fine) return;
  kit.tube([wall.at(a, y - 0.1, 0), wall.at(a, y - 0.16, 0.16), wall.at(a, y, 0.16)], 0.018, iron, 4);
  const [u, v, w] = wall.at(a, y, 0.16);
  kit.lathe([u, v, w], [[0.05, 0], [0.09, 0.24]], 6, ["leaded", "#d8c79a"], { flat: true });
  kit.lathe([u, v + 0.24, w], [[0.12, 0], [0, 0.16]], 6, iron, { flat: true });
}

/** The iron balcony that swells out under a stone hood, in the middle of the long front. */
function gallery(kit: Kit, wall: Frame, a: number) {
  const w = 4.6,
    d = 1.05,
    y = 5.2;
  strip(kit, wall, a - w / 2, y - 0.2, a + w / 2, y, d, smooth);
  strip(kit, wall, a - 1.95, 7.36, a + 1.95, 7.55, 0.5, smooth);
  if (kit.far) return;
  for (const [b, out] of [[y, d], [7.555, 0.5]])
    kit.face([wall.at(a - w / 2, b, out), wall.at(a + w / 2, b, out), wall.at(a + w / 2, b, 0), wall.at(a - w / 2, b, 0)], smooth);
  corbels(kit, wall, a - w / 2, a + w / 2, y - 0.2, w / 2, [0.24, 0.7, 0.75], smooth);
  const rail = (from: P2, to: P2) => {
    const at = ([s, t]: P2, up: number, swell = 0) => {
      const p = wall.at(s, y + up, t + swell);
      return p;
    };
    const l = reach(from, to),
      count = Math.round(l / (kit.fine ? 0.13 : 0.5));
    kit.tube([at(from, 0.95), at(to, 0.95)], 0.028, iron, 4);
    for (let i = 0; i <= count; i++) {
      const p: P2 = [from[0] + ((to[0] - from[0]) * i) / count, from[1] + ((to[1] - from[1]) * i) / count];
      const out = from[1] === to[1] ? 0.16 : 0;
      kit.tube(kit.fine ? [at(p, 0), at(p, 0.22, out), at(p, 0.5, out * 0.5), at(p, 0.95)] : [at(p, 0), at(p, 0.95)], 0.013, iron, 3);
    }
  };
  const [l, r] = [a - w / 2 + 0.06, a + w / 2 - 0.06];
  rail([l, d - 0.1], [r, d - 0.1]);
  rail([l, 0], [l, d - 0.1]);
  rail([r, 0], [r, d - 0.1]);
}

function build(kit: Kit) {
  const west = -6.75;
  const plan: P2[] = [[west, 0], [0, 0], [2.61, -2.78], [2.52, -19.17], [west, -19.17]];
  const at = (i: number) => between(plan[i], plan[i + 1], -foot);
  const [h, long] = [-west, reach(plan[2], plan[3])];
  const cut = reach(plan[1], plan[2]);
  // Along Saint-Hubert.
  const front = at(0),
    two = [h * 0.28, h * 0.73];
  facade(kit, front, rect(0, -1.5, h, under), stone, [...big(two, 1.9), ...upper(two)]);
  dress(kit, front, h, two, [h * 0.6, h * 0.71, h * 0.82], [0.33, h - 0.33]);
  // The cut corner with the door.
  const corner = at(1);
  facade(kit, corner, rect(0, -1.5, cut, under), stone, [...upper([cut / 2]), { loop: rect(cut / 2 - 0.6, 0.6, cut / 2 + 0.6, 3.4), open: true, depth: 0.32 }]);
  dress(kit, corner, cut, [], [], [0.33, cut - 0.33], [cut / 2 - 0.6, cut / 2 + 0.6]);
  doorway(kit, corner, cut);
  // The long front on Villeray.
  const side = at(2),
    three = [4.25, 8.2, 12.15],
    narrow = [1.3, long - 1.3];
  const middle: Opening[] = [
    ...holes([7.05, 9.35], 5.6, 0.6, 1.6, { glass: pane, frame: wood, rows: 2, depth: 0.25 }),
    ...holes([8.2], 5.2, 0.95, 2, { glass: ["glass", "#2b2a28"], frame: wood, rows: 2, depth: 0.25 }),
  ];
  facade(kit, side, rect(0, -1.5, long, under), stone, [...big(three), ...slim(narrow), ...upper([three[0], three[2]]), ...holes(narrow, 5.6, 0.5, 1.5, { glass: pane, frame: wood, rows: 2, depth: 0.22 }), ...middle]);
  dress(kit, side, long, three, [1.3, ...three, long - 1.3], [0.35, 2.25, long - 2.25, long - 0.35]);
  gallery(kit, side, 8.2);
  // Cornice and copper.
  const street = plan.slice(0, 4);
  kit.course(street, under - foot, mouldings.cornice(0.62, 0.45), eaves);
  kit.course(street, under + 0.4 - foot, [[0.6, 0], [0.64, 0.1], [0.5, 0.16], [0, 0.2], [-0.3, 0.2], [-0.3, -0.5]], green);
  crest(kit, corner, cut / 2, 2.2);
  crest(kit, side, 8.2, 2.7);
  wing(kit, west);
  flatRoof(kit, [[west, -0.3], [0, -0.3], [2.3, -2.9], [2.2, -19.17], [west, -19.17]], top - foot - 0.15, membrane, eaves, { parapet: 0.35, h: 0.06, out: 0 });
}

/** The brown brick house at the back, which has its own stone doorway. */
function wing(kit: Kit, west: number) {
  const plan: P2[] = [[1.95, -19.17], [1.87, -27.1], [west, -26.65], [west, -19.17]];
  const wall = between(plan[0], plan[1], -foot),
    l = reach(plan[0], plan[1]);
  const shop = 5.1;
  facade(kit, wall, rect(0, -1.5, l, under), brown, [
    ...holes([2.75], 5.6, 1.7, 1.5, { glass: pane, frame: wood, columns: 2, rows: 2, depth: 0.2 }),
    ...holes([6.05], 5.6, 0.95, 1.5, { glass: pane, frame: wood, rows: 2, depth: 0.2 }),
    ...holes([shop], 1.85, 2, 2.2, { glass: pane, frame: wood, rows: 1, depth: 0.2 }),
    ...holes([1], 1.85, 0.5, 1.85, { glass: pane, frame: wood, depth: 0.2 }),
    ...holes([6.95], foot + 0.1, 0.85, 3.2, { glass: ["glass", "#2a3032"], frame: wood, depth: 0.25 }),
  ]);
  strip(kit, wall, 0, -1.5, 6.4, 1.65, 0.04, granite);
  if (!kit.far) {
    for (const [y0, y1] of [[4.45, 4.7], [belt - 0.14, belt], [7.75, 7.95]]) strip(kit, wall, 0, y0, l, y1, 0.05, smooth);
    door(kit, wall, 2.55, 0.65, 0.95, 2.75, 0.05, { leaves: 1, wood, panels: 1, lights: 0.6 });
    for (const s of [-1, 1]) strip(kit, wall, 2.55 + s * 0.66 - 0.16, foot, 2.55 + s * 0.66 + 0.16, 3.6, 0.14, smooth);
    strip(kit, wall, 1.65, 3.55, 3.45, 3.95, 0.18, smooth);
    strip(kit, wall, 1.55, 3.95, 3.55, 4.12, 0.32, smooth);
    for (const s of [-1, 1]) lantern(kit, wall, 2.55 + s * 1, 2.9);
  }
  kit.course(plan.slice(0, 2), under - foot, mouldings.cornice(0.55, 0.45), eaves);
  for (let i = 1; i < 3; i++) facade(kit, between(plan[i], plan[i + 1], -foot), rect(0, -1.5, reach(plan[i], plan[i + 1]), under + 0.3), red, i === 1 ? holes([2.2, 6.2], 5.4, 0.95, 1.5, { glass: pane, frame: wood, rows: 2 }) : []);
  kit.panel(between([west, -19.17], [west, 0], -foot), rect(0, -1.5, 19.17, under + 0.3), red);
  flatRoof(kit, plan, under + 0.3 - foot, membrane, eaves, { parapet: 0.3, h: 0.06, out: 0 });
}

export const banque: Site = {
  name: "Former bank at Villeray",
  roofs: [472],
  origin: [59.25, 79.93],
  degrees: -146.04,
  radius: 30,
  party: { side: "left", at: -6.75 },
  build,
};
