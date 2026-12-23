import type { Site } from "./index.ts";
import { facade, holes, ribbon, run, stoop, strip, tablet, walls } from "./frontage.ts";
import { between, circle, reach, rect, type Finish, type Frame, type Kit, type Opening, type P2 } from "./kit.ts";
import { door, flatRoof, vent } from "./parts.ts";

const brick: Finish = ["brick", "#5d4940"];
const dark: Finish = ["brick", "#4f3e37"];
const stone: Finish = ["limestone", "#a8a196"];
const base: Finish = ["ashlar", "#a19b91"];
const cream: Finish = ["paint", "#c4beb0"];
const frame: Finish = ["metal", "#24211f"];
const pane: Finish = ["glass", "#4b565a"];
const blue: Finish = ["paint", "#76899c"];
const cap: Finish = ["metal", "#4b4a46"];
const painted: Finish[] = [["paint", "#5f6d86"], ["paint", "#8d9668"], ["paint", "#bdb9bf"], ["paint", "#c9c6c8"], ["paint", "#8a5f70"], ["paint", "#ac9a6c"]];
const grey: Finish = ["paint", "#b4b6b4"];
const membrane: Finish = ["gravel", "#6f6e6a"];
const metal: Finish = ["metal", "#85867f"];

// Heights as read off the photographs, with the lawn at the foot.
const foot = 0.55;
const [plinth, top, towerTop] = [2.6, 15.3, 16.35];
/** Corners are measured from the left end of the front, and the site has its zero in the middle. */
const centred = ([u, v]: P2): P2 => [u - 40, v];
/** Foot and height of the windows on each floor. */
const floors: P2[] = [[2.7, 2.2], [7.15, 2.2], [11, 2.2]];

const sash = (middles: number[], [y, h]: P2) => holes(middles, y, 0.92, h, { glass: pane, frame, rows: 2, frameWidth: 0.08, depth: 0.24 });

/** A group of tall windows over three floors with the stones that tie it together. */
function group(kit: Kit, wall: Frame, middles: number[], low: number[] = middles): Opening[] {
  const [l, r] = [middles[0] - 0.75, middles[middles.length - 1] + 0.75];
  strip(kit, wall, l, 6.82, r, 7.12, 0.1, stone);
  if (!kit.far) {
    // A stone head whose legs come down between the windows.
    strip(kit, wall, l, 13.22, r, 13.75, 0.05, stone);
    strip(kit, wall, l, 13.92, r, 14, 0.06, stone);
    strip(kit, wall, l, 10.86, r, 10.98, 0.06, stone);
    for (const a of middles) kit.panel(wall, rect(a - 0.1, 9.98, a + 0.1, 10.48), stone, 0.012);
  }
  return [...(low.length ? sash(low, floors[0]) : []), ...sash(middles, floors[1]), ...sash(middles, floors[2])];
}

/** The stone doorway with its stair and its stepped tablet. */
function portal(kit: Kit, wall: Frame, a: number) {
  door(kit, wall, a, 1.8, 1.6, 3.1, -0.3, { leaves: 2, wood: blue, panels: 0, lights: 0 });
  for (const s of [-1, 1]) strip(kit, wall, a + s * 1 - 0.2, 1.7, a + s * 1 + 0.2, 5.1, 0.16, stone);
  strip(kit, wall, a - 1.2, 4.9, a + 1.2, 5.45, 0.18, stone);
  strip(kit, wall, a - 1.4, 5.45, a + 1.4, 5.62, 0.34, stone);
  strip(kit, wall, a - 1.15, 5.62, a + 1.15, 6.1, 0.1, stone);
  strip(kit, wall, a - 0.75, 6.1, a + 0.75, 6.45, 0.08, stone);
  stoop(kit, wall, a, 2.9, 1.75, foot, 0.32, stone, 0.3);
  if (kit.far) return;
  tablet(kit, wall, a, 14.25, 0.75, 1, stone, 0.07);
}

/** A stair tower between ribs of brick, with one tall window. */
function tower(kit: Kit, u0: number, u1: number) {
  const plan: P2[] = [[u0, -3], [u0, 1.56], [u1, 1.56], [u1, -3]];
  const l = u1 - u0,
    m = l / 2;
  walls(kit, plan, [-1.5, towerTop], brick, foot, {
    1: () => [
      ...holes([m], 10, 0.92, 4.2, { glass: pane, frame, rows: 4, depth: 0.3 }),
      ...holes([m], 5.5, 0.92, 2.6, { glass: pane, frame, rows: 2, depth: 0.3 }),
      ...holes([m], 2.75, 0.5, 1.4, { glass: pane, frame, depth: 0.3 }),
    ],
  });
  const wall = between(plan[1], plan[2], -foot);
  kit.course(plan, -1.5 - foot, [[0.07, 0], [0.07, plinth + 1.5], [0, plinth + 1.55]], base);
  strip(kit, wall, m - 0.95, 5.2, m + 0.95, 5.46, 0.12, stone);
  if (!kit.far) {
    for (const [a, w, d] of [[0.42, 0.5, 0.12], [m - 0.85, 0.32, 0.16], [m + 0.85, 0.32, 0.16], [l - 0.42, 0.5, 0.12]]) strip(kit, wall, a - w / 2, plinth, a + w / 2, top - 0.3, d, dark);
    strip(kit, wall, m - 0.6, 9.86, m + 0.6, 9.98, 0.1, stone);
    kit.panel(wall, rect(m - 0.1, 8.8, m + 0.1, 9.35), stone, 0.012);
    tablet(kit, wall, m, 14.6, 0.85, 1, stone, 0.09);
    if (kit.fine) kit.slab(wall, circle(m, 15.1, 0.26, 12), 0.09, 0.14, stone, { bevel: 0 });
  }
  flatRoof(kit, plan, towerTop - foot, membrane, stone, { parapet: 0.5, h: 0.12 });
}

function build(kit: Kit) {
  // The footprint, starting along the street from its left end as seen from there.
  const plan = ([
    [0, 0], [28.41, 0], [33.17, 0], [66.21, 0], [70.99, 0], [80.39, 0], [80.39, -5.9], [81.98, -5.9], [81.98, -13.03], [79.31, -13.03],
    [79.31, -18.99], [66.78, -18.99], [66.78, -22.93], [32.9, -22.94], [32.9, -19.05], [20.17, -19.05], [20.15, -11.49], [0, -11.49],
  ] as P2[]).map(centred);
  const back = (l: number, from = 2.2, to = l - 1.6) => {
    const spots = run(from, 1.75, Math.max(1, Math.floor((to - from) / 1.75) + 1)).filter((_, i) => i % 6 !== 5);
    return kit.far ? spots.filter((_, i) => i % 3 === 0).flatMap((a) => floors.map(([y, h]) => holes([a + 1.4], y, 3.6, h, { glass: pane })[0])) : floors.flatMap(([y, h]) => holes(spots, y, 0.92, h, { glass: pane, frame, rows: kit.fine ? 2 : 1, frameWidth: 0.08, depth: 0.24 }));
  };
  walls(kit, plan, [-1.5, top], brick, foot, {
    // The rebuilt end with its bands of glass, then five old windows.
    0: (wall) => {
      const bands = [[1.95, 8.95, 7], [10.35, 17.35, 8]] as const;
      for (const [a, b] of bands) {
        strip(kit, wall, a, 9.38, b, 10.88, 0.03, cream);
        strip(kit, wall, a, 13.12, b, 13.95, 0.03, cream);
        strip(kit, wall, a - 0.25, 6.78, b + 0.25, 7.06, 0.09, stone);
      }
      return [...bands.flatMap(([a, b, n]) => [2.65, 7.12, 10.9].map((y) => ribbon(a, b, y, 2.22, n, { glass: pane, frame }))), ...group(kit, wall, run(20.25, 1.37, 5))];
    },
    // The old front between the two towers.
    2: (wall) => {
      const ways = [10.9, 22.1];
      for (const a of ways) portal(kit, wall, a);
      tablet(kit, wall, 16.6, 5.8, 3.9, 0.62, stone, 0.07);
      for (const a of [5.65, 27.55]) tablet(kit, wall, a, 5.5, 0.6, 0.75, stone, 0.07);
      const five = (a: number) => run(a, 1.37, 5);
      const outer = (a: number) => five(a).filter((_, i) => i !== 2);
      return [
        ...group(kit, wall, five(2.9), outer(2.9)),
        ...group(kit, wall, [ways[0] - 0.62, ways[0] + 0.62], []),
        ...group(kit, wall, five(13.85), outer(13.85)),
        ...group(kit, wall, [ways[1] - 0.62, ways[1] + 0.62], []),
        ...group(kit, wall, five(24.8), outer(24.8)),
        ...ways.map((a) => ({ loop: rect(a - 0.8, 1.8, a + 0.8, 4.9), open: true, depth: 0.32 })),
      ];
    },
    4: (wall) => group(kit, wall, run(2.1, 1.4, 4)),
    7: (_, l) => floors.flatMap((f) => sash([l * 0.3, l * 0.7], f)),
    10: (_, l) => back(l),
    12: (_, l) => back(l, 3),
    16: (_, l) => back(l, 2),
    17: (wall) => {
      // The side door in its stone frame.
      door(kit, wall, 1.35, 1.85, 1.7, 2.7, -0.2, { leaves: 2, wood: grey, panels: 0, lights: 0 });
      for (const a of [0.3, 2.4]) strip(kit, wall, a - 0.2, 1.7, a + 0.2, 4.6, 0.2, stone);
      strip(kit, wall, 0.05, 4.6, 2.65, 5, 0.3, stone);
      stoop(kit, wall, 1.35, 2.5, 1.8, foot, 0.32, stone, 0);
      const small = (y: number) => holes([1.6], y, 0.6, 1.25, { glass: pane, frame, rows: 2, depth: 0.2 });
      return [...small(8.1), ...small(12.2), { loop: rect(0.5, 1.85, 2.2, 4.55), open: true, depth: 0.22 }];
    },
  });
  // Limestone around the foot, but for the two doorways.
  const foots: [P2, P2][] = [[[plan[17][0], -8.8], plan[0]], [plan[0], plan[1]], [plan[2], centred([42.77, 0])], [centred([45.37, 0]), centred([53.97, 0])], [centred([56.57, 0]), plan[3]], [plan[4], plan[5]], [plan[5], plan[6]]];
  for (const [p, q] of foots) kit.course([p, q], -1.5 - foot, [[0.07, 0], [0.07, plinth + 1.5], [0, plinth + 1.55]], base);
  if (kit.fine) for (const [p, q] of foots) kit.course([p, q], 1.65 - foot, [[0.07, 0], [0.12, 0.03], [0.12, 0.1], [0.07, 0.13]], stone);
  tower(kit, plan[1][0], plan[2][0]);
  tower(kit, plan[3][0], plan[4][0]);
  fins(kit, between(plan[17], plan[0], -foot));
  flatRoof(kit, plan, top - foot, membrane, cap, { parapet: 0.6, h: 0.1 });
  for (const [u, v] of ([[8, -6], [24, -14], [41, -15], [50, -9], [60, -16], [74, -12]] as P2[]).map(centred)) vent(kit, u, top - foot - 0.6, v, metal, 1, 0.3);
}

/** Upright fins that stand out of the end wall under the roof and carry a painting between them. */
function fins(kit: Kit, wall: Frame) {
  const [a0, a1, out] = [4.6, 11.35, 0.42];
  const n = kit.fine ? 17 : kit.far ? 3 : 9;
  const bands = kit.fine ? 7 : 4;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1),
      a = a0 + (a1 - a0) * t;
    // The fan is rounded towards the middle of the wall and cut off at the corner.
    const low = 12 - 1.35 * Math.min(1, t * 1.5),
      high = 14.7 + 1.1 * Math.sin(Math.min(1, t * 2) * (Math.PI / 2));
    for (const side of [90, -90]) {
      const fin = wall.move(a, 0).turn(side),
        s = side > 0 ? -1 : 1;
      for (let k = 0; k < bands; k++) {
        const [y0, y1] = [low + ((high - low) * k) / bands, low + ((high - low) * (k + 1)) / bands];
        kit.panel(fin, rect(Math.min(0, s * out), y0, Math.max(0, s * out), y1), painted[(k + Math.round(1.6 * Math.sin(t * 5)) + 6) % painted.length], 0.012);
      }
    }
  }
}

export const lajeunesse: Site = {
  name: "Centre Lajeunesse",
  roofs: [281],
  origin: [336.41, 494.68],
  degrees: -157.76,
  radius: 50,
  build,
};
