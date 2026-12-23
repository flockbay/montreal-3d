import type { Site } from "./index.ts";
import { balusters, facade, holes, strip } from "./frontage.ts";
import { arch, between, facing, reach, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "./kit.ts";
import { column, corbels, door, flatRoof, mouldings } from "./parts.ts";

const brick: Finish = ["brick", "#5a4b43"];
const stone: Finish = ["limestone", "#9d968b"];
const white: Finish = ["paint", "#e6e5e0"];
const boards: Finish = ["boards", "#d3d1ca"];
const green: Finish = ["copper", "#68907f"];
const boss: Finish = ["copper", "#54796b"];
const eaves: Finish = ["metal", "#2e3431"];
const pane: Finish = ["glass", "#39454b"];
const leaded: Finish = ["leaded", "#5b6a63"];
const oak: Finish = ["boards", "#46301f"];
const iron: Finish = ["metal", "#222423"];
const membrane: Finish = ["gravel", "#85827b"];

// Heights as read off the photographs, with the garden at the foot.
const foot = 0.6;
const [deck, plate, upper, eave, coping] = [1.08, 4.05, 4.62, 7.7, 8.75];
const [wide, deep] = [11.17, 11.17];

/** A white sash under a stained light. */
const sash = (middles: number[], y: number, w: number, h: number, head: "flat" | "segment" = "flat") =>
  holes(middles, y, w, h, { glass: pane, frame: white, frameWidth: 0.09, depth: 0.16, rows: 3, sill: { finish: stone, h: 0.15 } }, head);

/** The stones over a window: a flat lintel below, a key and two springers above. */
function heads(kit: Kit, wall: Frame, middles: number[], w: number, y: number, keyed: boolean) {
  if (kit.far) return;
  for (const a of middles) {
    if (!keyed) strip(kit, wall, a - w / 2 - 0.12, y, a + w / 2 + 0.12, y + 0.3, 0.03, stone);
    else {
      kit.slab(wall, [[a - 0.1, y + 0.02], [a + 0.1, y + 0.02], [a + 0.16, y + 0.45], [a - 0.16, y + 0.45]], 0, 0.06, stone, { bevel: 0 });
      for (const s of [-1, 1]) kit.slab(wall, [[a + s * (w / 2 + 0.02), y - 0.25], [a + s * (w / 2 + 0.26), y - 0.25], [a + s * (w / 2 + 0.3), y + 0.12], [a + s * (w / 2 - 0.02), y + 0.12]], 0, 0.03, stone, { bevel: 0 });
    }
    if (kit.fine) kit.panel(wall, rect(a - w / 2 + 0.09, y - (keyed ? 0.66 : 0.62), a + w / 2 - 0.09, y - (keyed ? 0.22 : 0.1)), leaded, -0.13);
  }
}

/** The white veranda with its round columns, and the balcony on its roof. */
function veranda(kit: Kit) {
  const [l, r, d] = [0, 7.5, 2.05];
  const y = (h: number) => h - foot;
  const front = facing(0, 0, 0, -foot);
  const lid = (h: number, a: number, b: number, out: number, f: Finish, under = false) => {
    const q = [front.at(a, h, out), front.at(b, h, out), front.at(b, h, 0), front.at(a, h, 0)];
    kit.face(under ? q.reverse() : q, f);
  };
  strip(kit, front, l, deck - 0.24, r, deck, d, white);
  strip(kit, front, l, plate, r, upper - 0.12, d, white);
  strip(kit, front, l - 0.02, upper - 0.12, r + 0.12, upper, d + 0.16, white);
  lid(deck, l, r, d, boards);
  lid(upper, l, r + 0.12, d + 0.16, boards);
  if (kit.far) return;
  lid(plate, l, r, d, white, true);
  strip(kit, front, l + 0.1, -0.6, r - 0.1, deck - 0.24, d - 0.15, ["dark", "#26231f"]);
  const spots = [0.18, 1.55, 4.6, 6.95];
  for (const a of spots) {
    kit.block(front, a, 0.36, deck, deck + 0.62, d - 0.4, d - 0.04, white, 0);
    kit.panel(facing(a, 0, 0, -foot), rect(-0.2, deck + 0.62, 0.2, deck + 0.68), white, d - 0.02);
    column(kit, [a, y(deck + 0.62), d - 0.22], plate - deck - 0.62, 0.13, white, { plain: true });
  }
  const at = (a: number, h: number, v = d - 0.22): P3 => [a, y(h), v];
  const thin = { every: 0.145, w: 0.05, post: 0 };
  balusters(kit, [at(0.36, deck), at(1.37, deck)], 0.92, white, thin);
  balusters(kit, [at(1.73, deck), at(4.42, deck)], 0.92, white, thin);
  balusters(kit, [at(7.13, deck), at(7.44, deck), at(7.44, deck, 0.1)], 0.92, white, { ...thin, post: 0.12 });
  balusters(kit, [at(0.06, upper), at(2, upper), at(4.75, upper), at(7.4, upper), at(7.4, upper, 0.1)], 1.05, white, { every: 0.15, w: 0.05, post: 0.2 });
  // White steps between the two columns by the door.
  const step = facing(0, d, 0, -foot);
  for (let i = 0; i < 3; i++) {
    const h = deck - (i + 1) * 0.16,
      out = (i + 1) * 0.28;
    strip(kit, step, 4.85, h - 0.13, 6.7, h, out, white);
    kit.face([step.at(4.85, h, out), step.at(6.7, h, out), step.at(6.7, h, out - 0.28), step.at(4.85, h, out - 0.28)], boards);
  }
  if (kit.fine) for (const a of [4.8, 6.75]) kit.tube([step.at(a, deck + 0.85, 0), step.at(a, foot + 0.8, 0.95), step.at(a, foot - 0.2, 0.95)], 0.02, iron, 4);
}

/** Green copper along the top of a wall, in panels with a row of round bosses. */
function crown(kit: Kit, wall: Frame, a0: number, a1: number, from: number) {
  strip(kit, wall, a0, eave + 0.38, a1, coping, 0.05, green, from);
  if (kit.far) return;
  strip(kit, wall, a0, coping - 0.07, a1, coping + 0.03, 0.12, green, from - 0.04);
  const count = Math.max(1, Math.round((a1 - a0) / 2.05)),
    w = (a1 - a0) / count;
  for (let i = 0; i <= count; i++) strip(kit, wall, Math.max(a0, a0 + i * w - 0.18), eave + 0.38, Math.min(a1, a0 + i * w + 0.18), coping - 0.07, 0.12, green, 0.05);
  if (!kit.fine) return;
  for (let i = 0; i < count; i++)
    for (let k = -3; k <= 3; k++) {
      const [u, y, v] = wall.at(a0 + (i + 0.5) * w + k * 0.2, 8.42, 0.05);
      const f = facing(u, v, 0, y);
      f.r = wall.r;
      f.n = wall.n;
      kit.slab(f, Array.from({ length: 8 }, (_, n): P2 => [0.085 * Math.cos((n * Math.PI) / 4), 0.085 * Math.sin((n * Math.PI) / 4)]), 0, 0.03, boss, { bevel: 0 });
    }
}

/** The brick gable with a round head and stone coping that stands over the bay. */
function gable(kit: Kit, wall: Frame) {
  const [m, half] = [8.8, 1.72];
  const line: P2[] = [[m - half, 8.05], [m - half, 9.0], [m - half + 0.14, 9.1], [m - half + 0.2, 9.22], [m - half + 0.42, 9.24]];
  const count = kit.sides(10);
  const [x0, base, top] = [half - 0.42, 9.24, 9.68];
  const rise = top - base,
    R = (x0 * x0 + rise * rise) / (2 * rise),
    t0 = Math.asin(x0 / R);
  for (let i = 1; i < count; i++) {
    const t = -t0 + (2 * t0 * i) / count;
    line.push([m + R * Math.sin(t), top - R + R * Math.cos(t)]);
  }
  line.push([m + half - 0.42, 9.24], [m + half - 0.2, 9.22], [m + half - 0.14, 9.1], [m + half, 9.0], [m + half, 8.05]);
  kit.slab(wall, line, -0.32, 0, brick, { bevel: 0, back: true });
  if (kit.far) return;
  kit.band(wall, line.slice(1, -1), -0.03, 0.09, -0.36, 0.08, stone, { bevel: 0 });
}

function build(kit: Kit) {
  const bay: P2[] = [[7.35, 0], [8.05, 0.78], [9.5, 0.78], [10.2, 0]];
  const line: P2[] = [[0, 0], ...bay, [wide, 0], [wide, -deep]];
  const wall = (i: number) => between(line[i], line[i + 1], -foot);
  const plain = (frame: Frame, l: number, openings: Opening[] = []) => facade(kit, frame, rect(0, -1.6, l, eave + 0.2), brick, openings);
  const pair = [3.05, 3.95];
  const front = wall(0);
  plain(front, 7.35, [
    ...sash(pair, 1.75, 0.66, 2),
    ...sash(pair, 4.95, 0.66, 2, "segment"),
    { loop: rect(5.1, deck, 6.4, 3.62), open: true, depth: 0.3 },
    { loop: arch(5.75, upper, 1.35, 2.2, "segment", 6), glass: pane, frame: white, columns: 2, depth: 0.2, frameWidth: 0.1 },
    ...sash([1.9], 1.75, 0.6, 2),
  ]);
  heads(kit, front, pair, 0.66, 3.75, false);
  heads(kit, front, pair, 0.66, 6.95, true);
  heads(kit, front, [5.75], 1.35, 6.82, true);
  door(kit, front, 5.75, deck, 1.3, 2.54, -0.3, { leaves: 2, wood: oak, panels: 1, lights: 0.62, glass: ["leaded", "#8c9088"] });
  for (const i of [1, 2, 3]) {
    const l = reach(line[i], line[i + 1]),
      w = i === 2 ? 0.86 : 0.58;
    plain(wall(i), l, [...sash([l / 2], 1.75, w, 2), ...sash([l / 2], 5.05, w, 1.95, "segment"), ...(i === 2 ? holes([l / 2], 0.75, 0.8, 0.3, { glass: pane, frame: white, depth: 0.1 }) : [])]);
    heads(kit, wall(i), [l / 2], w, 3.75, false);
    heads(kit, wall(i), [l / 2], w, 7, true);
  }
  plain(wall(4), wide - 10.2);
  // Down the garden side, which the photographs show only at a slant.
  plain(wall(5), deep, [...sash([3.4, 8.2], 1.75, 0.8, 2), ...sash([3.4, 8.2], 5.05, 0.8, 1.9)]);
  kit.course(line.slice(1), 4.05 - foot, [[0, 0], [0.05, 0], [0.05, 0.22], [0.13, 0.28], [0.13, 0.4], [0, 0.46]], stone);
  kit.course(line, eave - foot, mouldings.cornice(0.5, 0.42), eaves);
  kit.face(bay.map(([u, v]): P3 => [u, eave + 0.42 - foot, v]), eaves);
  if (!kit.far) {
    corbels(kit, front, 0.1, 7.2, eave + 0.02, 0.85, [0.12, 0.2, 0.32], eaves);
    corbels(kit, wall(2), 0.1, reach(bay[1], bay[2]) - 0.1, eave + 0.02, 0.62, [0.12, 0.2, 0.32], eaves);
  }
  const face = facing(0, 0, 0, -foot);
  crown(kit, face, 0, 7.05, -0.3);
  crown(kit, face, 10.52, wide, -0.3);
  crown(kit, wall(5), 0, deep, -0.3);
  gable(kit, face);
  veranda(kit);
  back(kit);
  const roof = (plan: P2[], y: number) => flatRoof(kit, plan, y - foot, membrane, eaves, { parapet: 0.35, h: 0.05, out: 0, thick: 0.3 });
  roof([[0, -0.02], [wide, -0.02], [wide, -deep], [0, -deep]], coping - 0.02);
  if (!kit.fine) return;
  // A low iron fence before the garden.
  balusters(kit, [[7.7, kit.ground(7.7, 2.4), 2.4], [wide + 0.4, kit.ground(wide, 2.4), 2.4]], 0.5, iron, { every: 0.12, w: 0.02, post: 0.05 });
}

/** The lower wing at the back with its small white porch. */
function back(kit: Kit) {
  const plan: P2[] = [[wide, -deep], [13.46, -deep], [13.46, -20.87], [4.61, -20.86], [4.63, -deep], [0, -deep]];
  const top = 7.6;
  plan.slice(0, 5).forEach((p, i) => {
    const q = plan[i + 1],
      l = reach(p, q);
    const rows = i === 1 ? sash([2.2, 6.4], 1.75, 0.8, 1.9).concat(sash([2.2, 6.4], 4.95, 0.8, 1.8)) : i === 2 ? sash([2.2, 6.6], 4.95, 0.8, 1.8) : [];
    facade(kit, between(p, q, -foot), rect(0, -1.6, l, i === 4 ? eave + 0.2 : top), brick, rows);
  });
  flatRoof(kit, [[4.61, -deep], [13.46, -deep], [13.46, -20.87], [4.61, -20.86]], top - foot, membrane, eaves, { parapet: 0.3, h: 0.08 });
  const porch = facing(12.3, -deep, 0, -foot);
  strip(kit, porch, -1, 3.95, 1.3, 4.35, 1.3, white);
  if (kit.far) return;
  kit.face([porch.at(-1, 4.35, 1.3), porch.at(1.3, 4.35, 1.3), porch.at(1.3, 4.35, 0), porch.at(-1, 4.35, 0)], boards);
  for (const a of [-0.9, 1.2]) kit.block(porch, a, 0.16, -1, 3.95, 1.1, 1.26, white, 0);
}

export const mansion: Site = {
  name: "House with the copper parapet",
  roofs: [844],
  origin: [25.95, 62.09],
  degrees: -147.51,
  radius: 26,
  party: { side: "left", at: -0.05 },
  build,
};
