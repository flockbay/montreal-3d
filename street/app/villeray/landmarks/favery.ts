import type { Site } from "./index.ts";
import { balusters, facade, holes, ribbon, stoop, strip, walls } from "./frontage.ts";
import { between, facing, reach, rect, type Finish, type Frame, type Kit, type P2, type P3 } from "./kit.ts";
import { box, door, flatRoof, vent } from "./parts.ts";

const brick: Finish = ["brick", "#6d665f"];
const pale: Finish = ["brick", "#857c71"];
const white: Finish = ["paint", "#c9c7c1"];
const light: Finish = ["metal", "#a7a8a7"];
const dark: Finish = ["paint", "#35343a"];
const frame: Finish = ["metal", "#2b2a2c"];
const pane: Finish = ["glass", "#5b6568"];
const concrete: Finish = ["limestone", "#9c958a"];
const rail: Finish = ["metal", "#303133"];
const membrane: Finish = ["gravel", "#b4b4b0"];
const metal: Finish = ["metal", "#8a8c88"];

// Heights as read off the photographs, with the garden at the foot.
const foot = 0.35;
const [soffit, top] = [7.25, 8];
const [front, back] = [42.1, 40.2];

/** A long box of white frames that stands out over the ground floor, with glass above dark panels. */
function gallery(kit: Kit, wall: Frame, from: number, d: number, cells: [number, number, number][], end: number) {
  const [y0, y1] = [4.05, 7.05];
  const openings = cells.map(([a0, a1, panes]) => ribbon(from + a0, from + a1, 5.35, 1.45, panes, { glass: pane, frame, depth: 0.18, bar: 0.06, frameWidth: 0.05 }));
  const box0 = wall.move(0, 0, d);
  facade(kit, box0, rect(from, y0, from + end, y1), white, openings);
  for (const [a0, a1] of cells) kit.panel(box0, rect(from + a0, 4.28, from + a1, 5.35), dark, 0.015);
  if (!kit.far) strip(kit, box0, from - 0.05, y0, from + end + 0.05, y0 + 0.16, 0.12, white);
  const p = (a: number, y: number, c: number) => wall.at(from + a, y, c);
  kit.face([p(0, y1, d), p(end, y1, d), p(end, y1, 0), p(0, y1, 0)], light);
  kit.face([p(0, y0, 0), p(end, y0, 0), p(end, y0, d), p(0, y0, d)], dark);
  kit.face([p(0, y0, 0), p(0, y0, d), p(0, y1, d), p(0, y1, 0)], white);
  kit.face([p(end, y0, d), p(end, y0, 0), p(end, y1, 0), p(end, y1, d)], white);
}

/**
 * Classrooms along a side: walls set at a slant like the teeth of a saw, so that every
 * window looks towards the street. `ahead` says whether the street lies at the right end.
 */
function teeth(kit: Kit, p: P2, q: P2, ahead: boolean) {
  const line = between(p, q, -foot),
    l = reach(p, q),
    count = 9,
    step = l / count;
  const at = (a: number, d: number): P2 => {
    const [u, , v] = line.at(a, 0, d);
    return [u, v];
  };
  for (let i = 0; i < count; i++) {
    const [a, b] = [i * step, (i + 1) * step];
    const inner = ahead ? at(a + 0.95, -1.95) : at(b - 0.95, -1.95);
    const glazed = ahead ? [at(a, 0), inner] : [inner, at(b, 0)];
    const solid = ahead ? [inner, at(b, 0)] : [at(a, 0), inner];
    const w = reach(glazed[0], glazed[1]);
    const wall = between(glazed[0], glazed[1], -foot);
    facade(kit, wall, rect(0, -1.5, w, soffit), brick, [ribbon(0.12, w - 0.12, 5.2, 1.95, 2, { glass: pane, frame, bar: 0.06 }), ribbon(0.12, w - 0.12, 1.2, 2.5, 2, { glass: pane, frame, bar: 0.06 })]);
    kit.panel(wall, rect(0.12, 3.7, w - 0.12, 5.2), dark, 0.015);
    kit.panel(between(solid[0], solid[1], -foot), rect(0, -1.5, reach(solid[0], solid[1]), soffit), brick);
  }
  // The roof runs straight over the teeth.
  strip(kit, line, 0, soffit, l, top, 0.12, light, -0.1);
  if (!kit.far) kit.face([line.at(0, soffit, -2.1), line.at(l, soffit, -2.1), line.at(l, soffit, 0.12), line.at(0, soffit, 0.12)], concrete);
}

function build(kit: Kit) {
  const [west, east]: [P2, P2] = [[-8.45, -back], [50.3, -back]];
  teeth(kit, west, [0, 0], true);
  teeth(kit, [front, 0], east, false);

  const wall = between([0, 0], [front, 0], -foot);
  const slits = [4.9, 7.9, 33.3, 36.5, 39.5],
    under = [11.1, 14.2, 27.2, 30.4];
  const ways: P2[] = [[18.25, 1.45], [23.1, 1.5]];
  facade(kit, wall, rect(0, -1.5, front, top - 0.15), brick, [
    ...holes([...slits, ...under], 1.8, 0.55, 1.95, { glass: pane, frame, rows: 2, depth: 0.22 }),
    ...holes([2, front - 2.3], 4.2, 1.2, 3.1, { glass: pane, frame, columns: 2, rows: 3, depth: 0.22 }),
    ...ways.map(([a, w]) => ({ loop: rect(a - w / 2, 1.1, a + w / 2, 3.85), open: true, depth: 0.3 })),
  ]);
  for (const a of slits) strip(kit, wall, a - 0.62, 3.78, a + 0.62, 3.98, 0.3, white);
  for (const [a, w] of ways) door(kit, wall, a, 1.1, w, 2.75, -0.28, { leaves: 2, wood: white, panels: 0, lights: 0.86 });
  // A paler wall between the doors, under the glass gallery.
  strip(kit, wall, 19.05, 1.1, 22.3, 4.05, 0.03, pale);
  gallery(kit, wall, 9.86, 0.87, [[0.3, 7.75, 8], [8.05, 9, 1], [9.3, 12.45, 4], [12.75, 13.7, 1], [14, 21.9, 8]], 22.24);
  strip(kit, wall, 9.86, 7.05, 32.1, top, 0.05, light);
  strip(kit, wall, 0, top - 0.17, front, top, 0.14, light);
  stoop(kit, wall, 22.4, 4.8, 1.05, foot + 0.1, 0.34, concrete, 0);
  ramp(kit, wall);

  const plan: P2[] = [east, [48.49, -44.81], [39.44, -44.8], [39.44, -47.96], [31.73, -47.95], [31.73, -46.6], [10.2, -46.6], [10.2, -47.96], [2.45, -47.96], [2.45, -44.8], [-6.59, -44.81], west];
  walls(kit, plan, [-1.5, top - 0.15], brick, foot, {
    5: (rear, l) => {
      door(kit, rear, l * 0.47, 0.5, 1.7, 2.5, 0.02, { leaves: 2, wood: white, panels: 0, lights: 0.8 });
      gallery(kit, rear, 0, 0.6, [[0.4, 7.2, 7], [7.6, 13.6, 6], [14, 15, 1], [15.4, l - 0.4, 6]], l);
      return holes([l * 0.8], 1.6, 6, 1.4, { glass: pane, frame, columns: 5, depth: 0.2 });
    },
    // The last edge closes the plan inside the building.
    11: () => [],
  });
  const roof: P2[] = [[0, 0], [front, 0], ...plan];
  flatRoof(kit, roof, top - foot, membrane, light, { parapet: 0.18, h: 0.07, out: 0.14 });
  for (const [u, v] of [[8, -14], [20, -30], [33, -22], [38, -38], [3, -34]] as P2[]) vent(kit, u, top - foot - 0.2, v, metal, 0.8, 0.22);
  if (!kit.far) box(kit, [25, top - foot - 0.2, -20], [4.2, 1.7, 3], metal);
}

/** The ramp that climbs to the left door between black railings. */
function ramp(kit: Kit, wall: Frame) {
  if (kit.far) return;
  const side = facing(0, 0, 0, -foot);
  const loop: P2[] = [[13, foot], [17.4, 1.05], [19.9, 1.05], [19.9, -1], [13, -1]];
  kit.slab(side, loop, 0.4, 2, concrete, { bevel: 0 });
  kit.face([side.at(13, foot, 2), side.at(17.4, 1.05, 2), side.at(17.4, 1.05, 0.4), side.at(13, foot, 0.4)], concrete);
  kit.face([side.at(17.4, 1.05, 2), side.at(19.9, 1.05, 2), side.at(19.9, 1.05, 0), side.at(17.4, 1.05, 0)], concrete);
  for (const d of [0.45, 1.95]) {
    const foots: P3[] = [wall.at(13, foot, d), wall.at(17.4, 1.05, d), ...(d > 1 ? [wall.at(19.8, 1.05, d)] : [])];
    balusters(kit, foots, 0.95, rail, { every: 0.4, w: 0.03, post: 0.05 });
  }
}

export const favery: Site = {
  name: "École Marie-Favery",
  roofs: [141],
  origin: [105.29, -121.34],
  degrees: -147.42,
  radius: 70,
  build,
};
