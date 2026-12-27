import type { Site } from "../index.ts";
import { facing, rect, type Finish, type Kit, type P2, type P3 } from "../kit.ts";
import { theatrePlaza } from "./theatrePlaza.ts";

const steel: Finish = ["metal", "#7f8a89"];
const post: Finish = ["metal", "#8d9795"];
const seam: Finish = ["paint", "#565e5d"];
const pale: Finish = ["paint", "#93a19b"];

/** From one crossing of the lattice to the next. */
const bay = 2.8;
/** Metres in front of the shops: the inner and the outer beam, and the posts. */
const [inner, outer, posts] = [0.95, 4.2, 3.35];
/** Metres above the pavement: under and over the outer beam, and the glass. */
const [under, over, glass] = [4.3, 4.76, 4.7];

/** A straight beam between two places of the plan, whose heights are given above a sloping line. */
function beam(kit: Kit, a: P2, b: P2, w: number, y0: number, y1: number, rise: (u: number) => number, f: Finish) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
    [x, z] = [((b[1] - a[1]) / l) * (w / 2), (-(b[0] - a[0]) / l) * (w / 2)];
  const at = ([u, v]: P2, side: number, y: number): P3 => [u + x * side, rise(u) + y, v + z * side];
  const [s, t] = [1, -1];
  kit.face([at(a, t, y0), at(b, t, y0), at(b, t, y1), at(a, t, y1)], f);
  kit.face([at(b, s, y0), at(a, s, y0), at(a, s, y1), at(b, s, y1)], f);
  kit.face([at(a, s, y0), at(b, s, y0), at(b, t, y0), at(a, t, y0)], f);
  kit.face([at(a, t, y1), at(b, t, y1), at(b, s, y1), at(a, s, y1)], f);
  kit.face([at(a, s, y0), at(a, t, y0), at(a, t, y1), at(a, s, y1)], f);
  kit.face([at(b, t, y0), at(b, s, y0), at(b, s, y1), at(b, t, y1)], f);
}

/** A stretch of canopy so many metres long: crossed steel beams under glass on one row of posts, free of the fronts behind it. */
function canopy(kit: Kit, long: number) {
  const [l, r] = [-long / 2, long / 2];
  const [low, high] = [l, r].map((u) => kit.ground(u, posts));
  const rise = (u: number) => low + ((high - low) * (u - l)) / long;
  const bays = Math.round(long / bay),
    step = long / bays,
    node = (k: number) => l + k * step;
  beam(kit, [l, outer - 0.1], [r, outer - 0.1], 0.2, under, over, rise, steel);
  beam(kit, [l, inner + 0.08], [r, inner + 0.08], 0.16, under + 0.12, over, rise, steel);
  for (const u of [l + 0.08, r - 0.08]) beam(kit, [u, inner + 0.16], [u, outer - 0.2], 0.16, under + 0.1, over, rise, steel);

  // Three or four bays from one post to the next.
  for (let k = 1, n = 0; k < bays; k += n++ % 3 ? 4 : 3) {
    const u = node(k),
      ground = kit.ground(u, posts),
      head = rise(u) + under + 0.12;
    if (kit.far) {
      kit.lathe([u, ground - 0.2, posts], [[0.16, 0], [0.16, head - ground + 0.2]], 4, post, { flat: true, phase: 45 });
      continue;
    }
    kit.lathe([u, ground - 0.3, posts], [[0.135, 0], [0.135, head - ground + 0.3]], kit.sides(18), post);
    kit.lathe([u, ground, posts], [[0.2, 0], [0.2, 0.03], [0.135, 0.05]], kit.sides(18), post, { soft: false });
    // The post carries the outer beam and the lattice on a short arm, and a rain pipe comes down beside it.
    beam(kit, [u, posts - 0.75], [u, outer - 0.2], 0.16, under + 0.1, over - 0.14, rise, steel);
    const [pu, pv] = [u + 0.95, outer - 0.3];
    kit.tube([[pu, kit.ground(pu, pv) - 0.1, pv], [pu, rise(pu) + under + 0.1, pv]], 0.03, post, 8);
  }

  if (kit.far) {
    const lid = (y: number): P3[] => [[l, rise(l) + y, outer - 0.2], [r, rise(r) + y, outer - 0.2], [r, rise(r) + y, inner + 0.16], [l, rise(l) + y, inner + 0.16]];
    kit.face(lid(glass), pale);
    kit.face(lid(glass - 0.04).reverse(), pale);
    return;
  }
  const middle = (inner + outer) / 2;
  for (let k = 0; k < bays; k++) {
    const [a, b] = [node(k), node(k + 1)];
    // Where two beams cross, one is a hair lower than the other.
    beam(kit, [a, inner + 0.1], [b, outer - 0.12], 0.13, under + 0.12, glass - 0.03, rise, steel);
    beam(kit, [b, inner + 0.1], [a, outer - 0.12], 0.13, under + 0.125, glass - 0.035, rise, steel);
    const sheet = (v0: number, v1: number): P3[] => [[a, rise(a) + glass, v1], [b, rise(b) + glass, v1], [b, rise(b) + glass, v0], [a, rise(a) + glass, v0]];
    kit.pane(sheet(inner + 0.16, middle), "#b4c8c0");
    kit.pane(sheet(middle, outer - 0.2), "#b4c8c0");
    if (kit.fine && k && k % 2 === 0) {
      const wall = facing(a, outer, 0, rise(a));
      kit.panel(wall, rect(-0.008, under, 0.008, over), seam, 0.004);
    }
  }
  beam(kit, [l + 0.16, middle], [r - 0.16, middle], 0.06, glass - 0.13, glass - 0.02, rise, steel);
}

/** The direction of the street towards Jean-Talon, and across it towards the even numbers. */
const along: P2 = [-0.8393, -0.5437];
const across: P2 = [-0.5437, 0.8393];
const start: P2 = [-401.7, 329.6];

/**
 * The canopies as they stood in 2023 and 2024, side by side with the blocks they serve: from where to where along the
 * street, in metres from the corner of rue Beaubien, and how far the fronts lie from the line of the even side.
 */
const runs: { side: "even" | "odd"; block: string; from: number; to: number; front: number }[] = [
  { side: "even", block: "Bellechasse to Beaubien", from: -272.5, to: 0.8, front: 0 },
  { side: "odd", block: "Bellechasse to Beaubien", from: -272.5, to: 1.5, front: -18.4 },
  { side: "even", block: "Beaubien to Saint-Zotique", from: 40.6, to: 323, front: 0.35 },
  { side: "odd", block: "Beaubien to Saint-Zotique", from: 40.7, to: 323, front: -18.1 },
  { side: "even", block: "Saint-Zotique to Bélanger", from: 341.5, to: 640, front: 0.2 },
  { side: "odd", block: "Saint-Zotique to Bélanger", from: 341.5, to: 640, front: -18 },
  { side: "even", block: "Bélanger to Jean-Talon", from: 665, to: 828, front: 1 },
  { side: "odd", block: "Bélanger to Jean-Talon", from: 665, to: 827.5, front: -17.5 },
  { side: "even", block: "before Jean-Talon", from: 885, to: 930.5, front: 0.9 },
  { side: "odd", block: "before Jean-Talon", from: 865, to: 931.5, front: -17.35 },
];

/** The canopies of Plaza St-Hubert, rebuilt in glass and steel from 2018 to 2020. */
const canopies: Site[] = runs.flatMap(({ side, block, from, to, front }) => {
  const many = Math.max(1, Math.round((to - from) / 94)),
    gap = 0.3,
    long = (to - from + gap) / many - gap;
  return Array.from({ length: many }, (_, i): Site => {
    const s = from + long / 2 + i * (long + gap);
    return {
      name: `Canopy of Plaza St-Hubert, ${block}, ${side} side, ${i + 1}`,
      roofs: [],
      origin: [start[0] + along[0] * s + across[0] * front, start[1] + along[1] * s + across[1] * front],
      degrees: side === "even" ? 212.94 : 32.94,
      radius: Math.hypot(long / 2, outer) + 0.3,
      build: (kit) => canopy(kit, long),
    };
  });
});

/** The landmarks of rue Saint-Hubert. */
export const plaza: Site[] = [...canopies, theatrePlaza];
