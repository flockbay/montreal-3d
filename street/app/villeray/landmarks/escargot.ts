import type { Site } from "./index.ts";
import { facade, holes, ribbon, strip } from "./frontage.ts";
import { between, reach, rect, type Finish, type Frame, type Kit, type P2, type P3 } from "./kit.ts";
import { door, flatRoof, letters, vent } from "./parts.ts";

const brick: Finish = ["brick", "#695d54"];
const soldier: Finish = ["brick", "#64534a"];
const black: Finish = ["metal", "#25262a"];
const pane: Finish = ["glass", "#7d8f9b"];
const wood: Finish = ["paint", "#2a2c2e"];
const deck: Finish = ["paint", "#2b2c2f"];
const white: Finish = ["paint", "#d6d6d2"];
const concrete: Finish = ["limestone", "#8f887d"];
const membrane: Finish = ["gravel", "#aeada8"];
const metal: Finish = ["metal", "#8a8c88"];
const pickets: Finish[] = [["paint", "#c4a73a"], ["paint", "#b56d3a"], ["paint", "#4a3f6b"], ["paint", "#9c3a33"], ["paint", "#3a6b48"], ["paint", "#c4a73a"], ["paint", "#3d3f7a"], ["paint", "#b56d3a"]];

// Heights as read off the photographs, with the sidewalk at the foot.
const foot = 0.15;
const [over, top] = [7.3, 8.3];

/** Three or four lights between slim black posts, on both floors. */
function lights(kit: Kit, wall: Frame, spans: [number, number, number][], low: [number, number]) {
  const more = { glass: pane, frame: black, depth: 0.18, frameWidth: 0.09, bar: 0.2, rows: 1 };
  if (!kit.far)
    for (const [a, b] of spans)
      for (const y of [low[0] + low[1] - 0.45, 6.55]) strip(kit, wall, a + 0.05, y, b - 0.05, y + 0.09, -0.08, black, -0.17);
  return spans.flatMap(([a, b, n]) => [ribbon(a, b, low[0], low[1], n, more), ribbon(a, b, 4.4, 2.65, n, more)]);
}

/** A thin black canopy that runs along both streets and turns the corner. */
function canopy(kit: Kit, line: P2[]) {
  kit.course(line, 3.5 - foot, [[0, 0], [1.25, 0.06], [1.3, 0.1], [1.3, 0.28], [1.2, 0.33], [0, 0.4]], deck);
}

/** Coloured boards with round heads that close off the terrace. */
function fence(kit: Kit, line: P2[]) {
  let k = 0;
  line.slice(1).forEach((q, i) => {
    const p = line[i],
      l = reach(p, q),
      wall = between(p, q);
    const [y0, y1] = [kit.ground(...p), kit.ground(...q)];
    if (kit.far) return kit.panel(wall, rect(0, y0, l, y0 + 1.1), pickets[0]);
    const count = Math.max(1, Math.round(l / (kit.fine ? 0.19 : 0.38))),
      w = l / count;
    for (let n = 0; n < count; n++, k++) {
      const [a, b] = [n * w + 0.012, (n + 1) * w - 0.012],
        y = y0 + ((y1 - y0) * (n + 0.5)) / count + 0.12,
        m = (a + b) / 2,
        h = 1.02 + 0.04 * (k % 3 ? 0 : 1);
      const board: P2[] = kit.fine ? [[a, y], [b, y], [b, y + h - 0.08], [m + w * 0.25, y + h - 0.02], [m, y + h], [m - w * 0.25, y + h - 0.02], [a, y + h - 0.08]] : rect(a, y, b, y + h);
      kit.slab(wall, board, 0, 0.03, pickets[k % pickets.length], { bevel: 0, back: true });
    }
  });
}

const name = (kit: Kit, wall: Frame, a: number) => {
  letters(kit, wall, "L'ESCARGOT FUTÉ", a, 4.02, 0.36, 0.03, white, { weight: 0.22, spacing: 0.18, width: 0.85 });
  letters(kit, wall, "ACADÉMIE", a + 3.05, 4.02, 0.2, 0.03, white, { weight: 0.2, spacing: 0.18, width: 0.85 });
};

function build(kit: Kit) {
  // From the lane along Villeray, across the cut corner and along Lajeunesse.
  const whole: P2[] = [[-3.56, -19.57], [0, 0], [12.01, 0], [10.88, -20.49]];
  const side = between(whole[0], whole[1], -foot),
    long = reach(whole[0], whole[1]);
  const cut: P2 = (([u, , v]) => [u, v] as P2)(side.at(long - 1.45, 0));
  const turn: P2 = [1.05, 0];
  const run = long - 1.45,
    wide = 12.01 - turn[0];
  facade(kit, side, rect(0, -1.5, run, over), brick, lights(kit, side, [[1, 4.75, 3], [6.05, 11.7, 4], [12.95, 16.95, 3]], [0.35, 2.55]));
  const front = between(turn, whole[2], -foot);
  const near = lights(kit, front, [[0.45, 2.75, 2]], [1.1, 2.05]);
  facade(kit, front, rect(0, -1.5, wide, over), brick, [
    ...near,
    ribbon(8.95, 10.6, 4.4, 2.65, 2, { glass: pane, frame: black, bar: 0.08, depth: 0.18 }),
    { loop: rect(8.9, 0.35, 10.65, 2.75), open: true, depth: 0.28 },
  ]);
  door(kit, front, 10.2, 0.35, 0.9, 2.4, -0.26, { leaves: 1, wood, panels: 0, lights: 0.85, glass: ["glass", "#8c9296"] });
  door(kit, front, 9.32, 0.35, 0.85, 2.4, -0.26, { leaves: 1, wood, panels: 1, lights: 0.5 });
  // The entrance in the corner, under the part of the wall that goes on above it.
  const corner = between(cut, turn, -foot),
    c = reach(cut, turn);
  facade(kit, corner, rect(0, -1.5, c, over), brick, [...holes([c / 2], 4.25, 0.85, 2.6, { glass: pane, frame: black, rows: 2, depth: 0.15 }), { loop: rect(c / 2 - 0.55, 0.3, c / 2 + 0.55, 3), open: true, depth: 0.3 }]);
  door(kit, corner, c / 2, 0.3, 1.1, 2.7, -0.28, { leaves: 1, wood, panels: 0, lights: 0.88 });
  const at = ([u, v]: P2, y: number): P3 => [u, y - foot, v];
  kit.face([at(cut, over), at(turn, over), at(whole[1], over)], concrete);
  const band = (p: P2, q: P2) => {
    const wall = between(p, q, -foot);
    kit.panel(wall, rect(0, over, reach(p, q), top), brick);
    if (!kit.far) strip(kit, wall, 0, over + 0.52, reach(p, q), over + 0.8, 0.012, soldier);
  };
  band(whole[0], whole[1]);
  band(whole[1], whole[2]);
  for (const [p, q] of [[whole[2], whole[3]], [whole[3], whole[0]]] as [P2, P2][]) kit.panel(between(p, q, -foot), rect(0, -1.5, reach(p, q), top), brick);
  canopy(kit, [whole[0], whole[1], whole[2]]);
  if (!kit.far) kit.face([at(cut, 3.89), at(turn, 3.89), at(whole[1], 3.89)], deck);
  if (!kit.far) kit.face([at(cut, 3.5), at(whole[1], 3.5), at(turn, 3.5)], black);
  name(kit, side, 8.1);
  name(kit, front, 5.1);
  flatRoof(kit, whole, top - foot, membrane, black, { parapet: 0.4, h: 0.09, out: 0.05 });
  for (const [u, v] of [[4, -6], [7, -14]] as P2[]) vent(kit, u, top - foot - 0.4, v, metal, 0.9, 0.25);
  if (!kit.far) kit.course([[5, -9], [8, -9], [8, -12], [5, -12]].reverse() as P2[], top - foot - 0.4, [[0, 0], [0, 1.1], [-1.5, 1.1]], metal, { closed: true });
  fence(kit, [[-1.15, -2.6], [-0.95, 0.1], [-0.35, 1.05], [0.6, 1.4], [10.4, 1.4]]);
}

export const escargot: Site = {
  name: "L'Escargot Futé",
  roofs: [1191],
  origin: [-66.87, 325.13],
  degrees: -154.65,
  radius: 25,
  build,
};
