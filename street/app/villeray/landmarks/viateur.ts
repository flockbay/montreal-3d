import type { Site } from "./index.ts";
import { balusters, facade, holes, stoop, strip, tablet } from "./frontage.ts";
import { between, facing, reach, rect, type Finish, type Frame, type Kit, type Opening, type P2 } from "./kit.ts";
import { door, flatRoof, letters, vent } from "./parts.ts";

const brick: Finish = ["brick", "#8b7865"];
const stone: Finish = ["limestone", "#9d968a"];
const base: Finish = ["ashlar", "#99938a"];
const carved: Finish = ["limestone", "#8a8378"];
const trim: Finish = ["paint", "#a59d88"];
const pane: Finish = ["glass", "#3f4a50"];
const oak: Finish = ["boards", "#41362d"];
const white: Finish = ["paint", "#dad8d0"];
const roofing: Finish = ["metal", "#3f4a45"];
const cap: Finish = ["metal", "#4c5250"];
const membrane: Finish = ["gravel", "#aaa8a1"];
const metal: Finish = ["metal", "#85867f"];

// Heights as read off the photographs, with the garden at the foot.
const foot = 0.45;
const [plinth, belt, field, top] = [1.75, 4.85, 12.85, 13.75];
const floors: P2[] = [[2.7, 1.95], [6, 1.95], [9.2, 1.95]];

const sash = (middles: number[], [y, h]: P2) => holes(middles, y, 0.9, h, { glass: pane, frame: trim, rows: 2, frameWidth: 0.1, depth: 0.2, sill: { finish: stone, h: 0.13, out: 0.07 } });

/** A wall of the residence: a stone foot and belt, tall sunk panels of brick between piers, and a stone head. */
function storeys(kit: Kit, p: P2, q: P2, { bays, doors = [], skip = () => false }: { bays: number[]; doors?: Opening[]; skip?: (bay: number, floor: number) => boolean }) {
  const wall = between(p, q, -foot),
    l = reach(p, q);
  const openings = floors.flatMap((f, k) => sash(bays.filter((_, i) => !skip(i, k)), f));
  facade(kit, wall, rect(0, -1.5, l, top), brick, [...openings, ...doors]);
  if (kit.far) {
    kit.panel(wall, rect(0, belt, l, belt + 0.65), stone, 0.03);
    kit.panel(wall, rect(0, field, l, top), stone, 0.03);
    kit.panel(wall, rect(0, -1.5, l, plinth), base, 0.03);
    return { wall, l };
  }
  strip(kit, wall, 0, belt, l, belt + 0.12, 0.12, stone);
  strip(kit, wall, 0, belt + 0.12, l, belt + 0.65, 0.05, stone);
  strip(kit, wall, 0, field, l, top, 0.1, stone);
  // Piers of brick between the windows of the upper floors.
  const edges = [0, ...bays, l];
  for (let i = 0; i + 1 < edges.length; i++) {
    const from = i ? edges[i] + 0.72 : 0,
      to = i + 2 < edges.length ? edges[i + 1] - 0.72 : l;
    if (to - from > 0.25) strip(kit, wall, from, belt + 0.65, to, field, 0.1, brick);
  }
  if (kit.fine) for (const a of bays) strip(kit, wall, a - 0.13, 11.95, a + 0.13, 12.2, 0.04, stone);
  return { wall, l };
}

/** The carved stone doorway at the head of its stair. */
function portal(kit: Kit, wall: Frame, a: number) {
  door(kit, wall, a, 1.95, 1.55, 2.7, -0.35, { leaves: 2, wood: oak, panels: 1, lights: 0.62 });
  for (const s of [-1, 1]) {
    strip(kit, wall, a + s * 1.13 - 0.34, 1.7, a + s * 1.13 + 0.34, 5.15, 0.24, stone);
    tablet(kit, wall, a + s * 1.13, 5.2, 0.5, 0.5, stone, 0.2);
    if (kit.fine) strip(kit, wall, a + s * 1.13 - 0.16, 2.6, a + s * 1.13 + 0.16, 4.6, 0.27, carved, 0.24);
  }
  strip(kit, wall, a - 1.47, 4.68, a + 1.47, 5.2, 0.26, stone);
  strip(kit, wall, a - 0.85, 5.2, a + 0.85, 5.95, 0.2, stone);
  letters(kit, wall, "660", a, 4.28, 0.2, -0.28, white);
  stoop(kit, wall, a, 2.9, 1.95, foot, 0.32, stone, 0.42);
  if (!kit.fine) return;
  for (const s of [-1, 1]) {
    const [u, y, v] = wall.at(a + s * 1.13, 3.75, 0.42);
    kit.lathe([u, y, v], [[0.05, 0], [0.1, 0.3], [0.13, 0.32], [0, 0.46]], 6, cap, { flat: true });
    kit.tube([wall.at(a + s * 0.5, 2.85, 1.1), wall.at(a + s * 0.5, foot + 0.9, 3.4), wall.at(a + s * 0.5, foot - 0.3, 3.4)], 0.022, metal, 4);
  }
}

/** The raised steps of the stone head at a middle and at the corners. */
function shoulders(kit: Kit, wall: Frame, a: number, half: number, rise: number) {
  strip(kit, wall, a - half, top - 0.1, a + half, top + rise * 0.55, 0.12, stone, -0.35);
  strip(kit, wall, a - half + 0.35, top + rise * 0.55, a + half - 0.35, top + rise, 0.12, stone, -0.35);
  if (kit.far) return;
  const p = (x: number, y: number, d: number) => wall.at(x, y, d);
  for (const [w, y] of [[half, top + rise * 0.55], [half - 0.35, top + rise]])
    kit.face([p(a - w, y, 0.12), p(a + w, y, 0.12), p(a + w, y, -0.35), p(a - w, y, -0.35)], cap);
}

/** White galleries on two floors at the garden end, under a small hipped roof. */
function galleries(kit: Kit, u: number, v0: number, v1: number) {
  const deep = 2.85;
  const wall = between([u, v1], [u, v0], -foot),
    l = v1 - v0;
  for (const y of [4.9, 7.95]) {
    strip(kit, wall, 0, y - 0.25, l, y, deep, white);
    if (!kit.far) kit.face([wall.at(0, y, deep), wall.at(l, y, deep), wall.at(l, y, 0), wall.at(0, y, 0)], trim);
    if (!kit.far) kit.face([wall.at(0, y - 0.25, 0), wall.at(l, y - 0.25, 0), wall.at(l, y - 0.25, deep), wall.at(0, y - 0.25, deep)], white);
  }
  strip(kit, wall, -0.2, 10.75, l + 0.2, 11, deep + 0.25, white);
  kit.face([wall.at(-0.2, 11, deep + 0.25), wall.at(l + 0.2, 11, deep + 0.25), wall.at(l + 0.2, 11.45, 0), wall.at(-0.2, 11.45, 0)], roofing);
  if (kit.far) return;
  kit.face([wall.at(-0.2, 10.75, 0), wall.at(l + 0.2, 10.75, 0), wall.at(l + 0.2, 10.75, deep + 0.25), wall.at(-0.2, 10.75, deep + 0.25)], white);
  for (const a of [0.12, l / 3, (2 * l) / 3, l - 0.12]) kit.block(wall, a, 0.16, -1, 10.75, deep - 0.22, deep - 0.06, white, 0);
  for (const y of [4.9, 7.95]) {
    const at = (a: number, d: number) => wall.at(a, y, d);
    balusters(kit, [at(0.08, 0), at(0.08, deep - 0.14), at(l - 0.08, deep - 0.14), at(l - 0.08, 0)], 1, white, { every: 0.17, post: 0.1 });
  }
}

function build(kit: Kit) {
  const [w, near, far] = [25.45, -12.1, -23.6];
  const bays = [1.65, 4.25, 7.15, 10.1, 14.7, 17.6, 20.5, 22.95];
  const entry = 12.4;
  const front = storeys(kit, [0, 0], [w, 0], { bays, doors: [...sash([entry], floors[1]), { loop: rect(entry - 0.78, 1.95, entry + 0.78, 4.68), open: true, depth: 0.36 }] });
  // The foot of stone leaves room for the door.
  for (const [a, b] of [[0, entry - 1.45], [entry + 1.45, w]]) if (!kit.far) strip(kit, front.wall, a, -1.5, b, plinth, 0.1, base);
  portal(kit, front.wall, entry);
  tablet(kit, front.wall, entry, 11.7, 1.05, 1.5, stone, 0.08);
  shoulders(kit, front.wall, entry, 2.1, 0.75);
  shoulders(kit, front.wall, 1.7, 1.2, 0.45);
  shoulders(kit, front.wall, w - 1.7, 1.2, 0.45);
  // The end wall towards the park, then the garden side and the rear.
  const ends: [P2, P2, number[], ((bay: number, floor: number) => boolean)?][] = [
    [[-0.04, near], [0, 0], [1.6, 3.7, 5.5, 8.3, 10.5], (bay, floor) => (floor === 2 && bay === 1) || (floor === 0 && bay !== 0 && bay !== 4)],
    [[w, 0], [w, near], [1.6, 4.3, 7.3, 10.2]],
    [[w, near], [19.7, near], [1.6, 4]],
    [[19.7, near], [19.7, far], [2, 4.6, 7.2, 9.8]],
    [[19.7, far], [-4.2, far], [2, 5, 8, 11, 14, 17, 20, 22.5]],
    [[-4.2, far], [-4.2, near], [2, 4.6, 7.2, 9.8]],
    [[-4.2, near], [0, near], []],
  ];
  for (const [p, q, middles, skip] of ends) {
    const { wall, l } = storeys(kit, p, q, { bays: middles, skip });
    if (!kit.far) strip(kit, wall, 0, -1.5, l, plinth, 0.1, base);
    if (p[0] === -0.04) {
      shoulders(kit, wall, 1.7, 1.2, 0.45);
      shoulders(kit, wall, l - 1.7, 1.2, 0.45);
      accessible(kit, wall);
    }
  }
  galleries(kit, w, near + 0.3, -1.4);
  flatRoof(kit, [[0, 0], [w, 0], [w, near], [19.7, near], [19.7, far], [-4.2, far], [-4.2, near], [0, near]], top - foot, membrane, cap, { parapet: 0.7, h: 0.08, out: 0.13 });
  for (const [u, v] of [[6, -8], [14, -15], [3, -18]]) vent(kit, u, top - foot - 0.7, v, metal, 0.9, 0.25);
}

/** The ramp to the side door by the park. */
function accessible(kit: Kit, wall: Frame) {
  door(kit, wall, 5.4, 1.95, 0.95, 2.2, 0.02, { leaves: 1, wood: oak, panels: 0, lights: 0.7 });
  if (kit.far) return;
  const deck = facing(0, 0);
  deck.o = wall.at(0, 0, 0);
  deck.r = wall.r;
  deck.n = wall.n;
  const slab: P2[] = [[4.6, 1.9], [6.6, 1.9], [11.9, 0.75], [11.9, -1], [4.6, -1]];
  kit.slab(deck, slab, 0.4, 1.7, base, { bevel: 0 });
  kit.face([deck.at(4.6, 1.9, 1.7), deck.at(6.6, 1.9, 1.7), deck.at(6.6, 1.9, 0.02), deck.at(4.6, 1.9, 0.02)], base);
  kit.face([deck.at(6.6, 1.9, 1.7), deck.at(11.9, 0.75, 1.7), deck.at(11.9, 0.75, 0.4), deck.at(6.6, 1.9, 0.4)], base);
  balusters(kit, [deck.at(4.65, 1.9, 0.1), deck.at(4.65, 1.9, 1.64), deck.at(6.6, 1.9, 1.64), deck.at(11.85, 0.75, 1.64)], 0.95, cap, { every: 0.3, w: 0.025, post: 0.05 });
}

export const viateur: Site = {
  name: "Carrefour Villeray",
  roofs: [672],
  origin: [14.84, 162.2],
  degrees: 123.05,
  radius: 37,
  build,
};
