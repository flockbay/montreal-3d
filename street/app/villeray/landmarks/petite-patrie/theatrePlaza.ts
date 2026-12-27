import type { Site } from "../index.ts";
import { arch, between, circle, facing, inset, rect, type Finish, type Frame, type Kit, type P2 } from "../kit.ts";
import { box, door, letters, parapet, plot, shell } from "../parts.ts";
import { facade, strip } from "../frontage.ts";

const tiles: Finish = ["ashlar", "#cbc7bc"];
const cream: Finish = ["paint", "#c6c0b0"];
const stone: Finish = ["limestone", "#8c7d66"];
const gold: Finish = ["limestone", "#a5946f"];
const rose: Finish = ["limestone", "#a5836e"];
const worn: Finish = ["limestone", "#a3a19a"];
const cladding: Finish = ["boards", "#5b6062"];
const gutter: Finish = ["metal", "#5a4640"];
const fascia: Finish = ["paint", "#a69877"];
const pale: Finish = ["brick", "#c9c0ad"];
const board: Finish = ["paint", "#c3bda0"];
const black: Finish = ["paint", "#1d1d1f"];
const steel: Finish = ["metal", "#a4a7a8"];
const wood: Finish = ["paint", "#453c36"];
const pane: Finish = ["glass", "#39434a"];
const shopGlass: Finish = ["glass", "#59646a"];
const brick: Finish = ["brick", "#694639"];
const felt: Finish = ["gravel", "#8f9290"];
const shed: Finish = ["metal", "#8d9294"];
const dark: Finish = ["dark", "#17191a"];

const wide = 16.25;
const deep = 34.75;
const roof = 14.65;
/** Middle of the lines above the shops: the foot of the pillars and the beam they carry. */
const foot = 6.8;
const beam = 13.75;
const frieze = 14.4;
const edge = 15.15;
const pillars = [0.6, 3.95, 12.55, 15.7];

/** An oval of width w and height h around a middle. */
const oval = (a: number, y: number, w: number, h: number, n: number): P2[] => circle(0, 0, 0.5, n).map(([p, q]) => [a + p * w, y + q * h]);

function pillar(kit: Kit, wall: Frame, a: number) {
  const w = 0.86;
  strip(kit, wall, a - w / 2, foot, a + w / 2, beam - 0.02, 0.16, stone);
  if (kit.far) return;
  strip(kit, wall, a - w / 2 - 0.1, foot, a + w / 2 + 0.1, foot + 0.32, 0.27, stone);
  strip(kit, wall, a - w / 2 - 0.05, foot + 0.32, a + w / 2 + 0.05, foot + 0.45, 0.22, stone);
  strip(kit, wall, a - w / 2 - 0.12, beam - 0.17, a + w / 2 + 0.12, beam - 0.02, 0.32, stone);
  strip(kit, wall, a - w / 2 - 0.04, beam - 1.02, a + w / 2 + 0.04, beam - 0.93, 0.21, stone);
  if (!kit.fine) return;
  // Scrolls on both sides of the cap over a band of leaves.
  strip(kit, wall, a - w / 2, beam - 0.42, a + w / 2, beam - 0.17, 0.24, stone);
  for (const s of [-1, 1]) {
    const m = a + (s * w) / 2;
    kit.slab(wall, circle(m, beam - 0.36, 0.2, 16), 0, 0.29, stone, { bevel: 0.03 });
    kit.slab(wall, circle(m, beam - 0.36, 0.07, 8), 0.29, 0.33, stone, { bevel: 0.02 });
  }
  for (let i = 0; i < 4; i++) kit.slab(wall, arch(a - 0.3 + i * 0.2, beam - 0.9, 0.16, 0.38, "round", 5), 0.16, 0.22, stone, { bevel: 0.02 });
}

/** The front above the shops, dated 1922. */
function hall(kit: Kit, wall: Frame) {
  const sash = { glass: pane, frame: wood, depth: 0.32, columns: 2, rows: 2, reveal: stone };
  const shut = { glass: board, frame: board, depth: 0.22 };
  facade(kit, wall, rect(0, 5.6, wide, edge), tiles, [
    { loop: rect(7.5, foot + 0.06, 8.95, 9.72), ...sash },
    ...[5.3, 10.03].map((a) => ({ loop: rect(a, foot + 0.06, a + 1.08, 9.6), ...shut, reveal: stone })),
    ...[1.95, 13.68].map((a) => ({ loop: rect(a, foot + 0.06, a + 0.72, 9.8), ...shut, reveal: tiles })),
  ]);
  for (const a of pillars) pillar(kit, wall, a);

  // Windows in stone frames, the middle one under a small gable.
  for (const [l, r, top, head] of [[5.3, 6.38, 9.6, 10.5], [7.5, 8.95, 9.72, 10.25], [10.03, 11.11, 9.6, 10.5]]) {
    const w = 0.27;
    strip(kit, wall, l - w, foot, l, top + w, 0.1, stone);
    strip(kit, wall, r, foot, r + w, top + w, 0.1, stone);
    strip(kit, wall, l, top, r, top + w, 0.1, stone);
    strip(kit, wall, l - w, top + w, r + w, head, 0.07, stone);
    strip(kit, wall, l - w - 0.07, head - 0.14, r + w + 0.07, head, 0.27, stone);
  }
  const gable: P2[] = [[7.13, 10.25], [9.32, 10.25], [8.225, 11.1]];
  if (kit.far) kit.panel(wall, gable, stone, 0.2);
  else {
    kit.slab(wall, gable, 0, 0.12, stone, { bevel: 0 });
    kit.slab(wall, gable, 0.12, 0.3, stone, { bevel: 0, holes: [inset(gable, 0.13)] });
  }

  // Oval niches with four keys.
  for (const a of [2.28, 14.1]) {
    const n = kit.fine ? 28 : 12;
    if (kit.far) {
      kit.panel(wall, oval(a, 12.6, 1.25, 1.65, 8), stone, 0.05);
      kit.panel(wall, oval(a, 12.6, 0.75, 1.15, 8), gold, 0.07);
      continue;
    }
    kit.slab(wall, oval(a, 12.6, 1.25, 1.65, n), 0, 0.16, stone, { bevel: 0.03, holes: [oval(a, 12.6, 0.78, 1.18, n)] });
    kit.panel(wall, oval(a, 12.6, 0.8, 1.2, n), gold, 0.02);
    kit.panel(wall, arch(a, 12.12, 0.52, 0.95, "round", 10), stone, 0.035);
    for (const [p, q, w, h] of [[0, 0.8, 0.26, 0.36], [0, -0.82, 0.24, 0.42], [0.58, 0, 0.3, 0.24], [-0.58, 0, 0.3, 0.24]])
      strip(kit, wall, a + p - w / 2, 12.6 + q - h / 2, a + p + w / 2, 12.6 + q + h / 2, 0.21, stone);
  }

  // The first name of the house on its tablet.
  const tablet = rect(5.07, 11.3, 11.4, 13.1);
  if (kit.far) kit.panel(wall, tablet, stone, 0.08);
  else kit.slab(wall, tablet, 0, 0.13, stone, { bevel: 0.03, holes: [inset(tablet, 0.3)] });
  if (kit.far) kit.panel(wall, inset(tablet, 0.3), tiles, 0.1);
  else kit.panel(wall, inset(tablet, 0.3), cream, 0.02);
  letters(kit, wall.move(0, 0, 0.02), "UNITED THEATRE", 8.23, 12.12, 0.46, 0.06, worn, { width: 0.72 });
  letters(kit, wall.move(0, 0, 0.02), "1922", 8.23, 11.68, 0.34, 0.06, worn);

  // Beam, frieze of shells and roses, gutter.
  strip(kit, wall, 0, beam, wide, beam + 0.3, 0.26, gold);
  strip(kit, wall, 0, beam + 0.3, wide, frieze - 0.1, 0.32, gold);
  strip(kit, wall, 0, frieze - 0.1, wide, frieze, 0.42, stone);
  strip(kit, wall, 0, frieze, wide, edge, 0.2, cream);
  if (!kit.far)
    for (let i = 0; i < 11; i++) {
      const a = 0.58 + i * 1.51,
        y = (frieze + edge) / 2 + 0.03;
      const n = kit.fine ? 18 : 8;
      if (i % 2) {
        kit.slab(wall, oval(a, y, 0.92, 0.6, n), 0.2, 0.3, gold, { bevel: 0.04 });
        if (kit.fine) kit.slab(wall, oval(a, y + 0.05, 0.5, 0.34, 14), 0.3, 0.36, stone, { bevel: 0.03 });
      } else {
        kit.slab(wall, circle(a, y, 0.28, n), 0.2, 0.3, gold, { bevel: 0.04 });
        if (kit.fine) kit.slab(wall, circle(a, y, 0.11, 10), 0.3, 0.37, stone, { bevel: 0.03 });
      }
    }
  strip(kit, wall, -0.05, edge, wide + 0.05, edge + 0.09, 0.62, gutter);
  // Grey boards hide the parapet, higher at the ends and in the middle.
  const crest: P2[] = [[0, edge + 0.09], [wide, edge + 0.09], [wide, 16.75], [15.25, 16.75], [15, 16.3], [12.4, 16.3], [12.4, 16.85], [4.05, 16.85], [4.05, 16.3], [1.95, 16.3], [1.85, 16.75], [0, 16.75]];
  kit.slab(wall, crest, -0.35, 0.3, cladding, { bevel: 0, back: true });

  // Rose coloured band over the marquee, and the worn reliefs beneath.
  strip(kit, wall, 0, foot - 0.13, wide, foot, 0.36, stone);
  strip(kit, wall, 0, 6.25, wide, foot - 0.13, 0.24, rose);
  strip(kit, wall, 0, 6.08, wide, 6.25, 0.38, stone);
  strip(kit, wall, 0, 5.6, wide, 6.08, 0.2, rose);
}

/** Shop windows, a shop door and the way into the theatre at the right. */
function street(kit: Kit, wall: Frame) {
  const shopDoor: P2 = [5.3, 7.2],
    entrance: P2 = [12.8, 15.6];
  const sill = 0.68,
    head = 3.5;
  facade(kit, wall, [[0, -0.5], [shopDoor[0], -0.5], [shopDoor[0], 3.55], [shopDoor[1], 3.55], [shopDoor[1], -0.5], [entrance[0], -0.5], [entrance[0], 3.55], [entrance[1], 3.55], [entrance[1], -0.5], [wide, -0.5], [wide, 5.6], [0, 5.6]], pale, [
    { loop: rect(1.1, sill, 5.18, head), glass: shopGlass, frame: steel, columns: 4, rows: 1, bar: 0.06, depth: 0.12 },
    { loop: rect(7.8, sill, 12.05, head), glass: shopGlass, frame: steel, columns: 3, rows: 1, bar: 0.06, depth: 0.12 },
  ]);
  for (const [[l, r], back, side] of [[shopDoor, 1, pale], [entrance, 1.9, black]] as const) {
    if (kit.far) {
      kit.panel(wall, rect(l, -0.5, r, 3.55), dark, -0.02);
      continue;
    }
    kit.rim(wall, rect(l, -0.5, r, 3.55), -back, 0, side, { inward: true });
    const inner = wall.move(0, 0, -back),
      y = 0.03;
    kit.face([wall.at(l, y, 0), wall.at(r, y, 0), wall.at(r, y, -back), wall.at(l, y, -back)], ["tile", "#6f6c68"]);
    kit.panel(inner, rect(l, -0.5, r, 3.55), side);
    const w = r - l - 0.2;
    if (side === pale) {
      door(kit, inner, (l + r) / 2, y, w, 2.55, 0.03, { wood: steel, lights: 0.9, panels: 1, glass: shopGlass });
      kit.slab(inner, rect(l + 0.1, 2.75, r - 0.1, 3.4), 0, 0.05, steel, { bevel: 0, holes: [rect(l + 0.18, 2.83, r - 0.18, 3.32)] });
      kit.panel(inner, rect(l + 0.18, 2.83, r - 0.18, 3.32), shopGlass, 0.02);
    } else for (const s of [-1, 1]) door(kit, inner, (l + r) / 2 + (s * w) / 4, y, w / 2 - 0.05, 2.4, 0.03, { wood: black, lights: 0.8, panels: 1, glass: pane });
  }
  strip(kit, wall, 15.6, 0, wide, 3.55, 0.05, black);
  strip(kit, wall, 0, 4.62, wide, 5.6, 0.1, cream);
  if (!kit.far)
    for (const [l, r] of [[1.05, 3.02], [13.3, 15.2]]) {
      const loop = rect(l, 4.68, r, 5.52);
      kit.slab(wall, loop, 0.1, 0.16, worn, { bevel: 0.02, holes: [inset(loop, 0.09)] });
      kit.panel(wall, inset(loop, 0.09), worn, 0.11);
    }
  strip(kit, wall, -0.03, 3.98, wide + 0.03, 4.65, 0.42, fascia);
  strip(kit, wall, 0, 3.55, wide, 3.98, 0.12, cream);
  strip(kit, wall, 3, 3.66, 9.5, 4.62, 0.52, black, 0.42);
  letters(kit, wall.move(0, 0, 0.52), "LA VIE EN ROSE", 6.5, 3.95, 0.42, 0.03, ["paint", "#cfcdc8"], { weight: 0.12 });
  letters(kit, wall.move(0, 0, 0.05), "PLAZA", 15.92, 2.55, 0.1, 0.012, ["gilt", "#b08d4a"]);
}

/** Brick walls and the flat roof with its sheds. */
function body(kit: Kit) {
  const plan = plot(0, -deep, wide, 0);
  shell(kit, plan, -0.5, 15.2, brick, (i, l) =>
    i === 2 && !kit.far ? [{ loop: rect(2, 0.1, 3.9, 2.4), glass: ["paint", "#5d6163"], frame: steel, depth: 0.15 }, { loop: rect(l - 3.6, 0.1, l - 2.5, 2.3), glass: ["paint", "#5d6163"], frame: steel, depth: 0.15 }] : [],
    [0],
  );
  kit.face([[0, roof, 0], [wide, roof, 0], [wide, roof, -deep], [0, roof, -deep]], felt);
  parapet(kit, [[wide, 0], [wide, -deep], [0, -deep], [0, 0]], roof, 15.2, brick, shed, { thick: 0.3 });
  // The back of the front wall, seen over the roof.
  kit.panel(between([wide, -0.34], [0, -0.34]), rect(0, roof, wide, edge + 0.1), brick);
  for (const [u0, v0, u1, v1, top] of [[4.2, -4.9, 13, -0.4, 15.85], [6, -10.6, 11.3, -6.6, 17.65], [6.6, -23.8, 10.4, -20.2, 16.35], [4.4, -30, 11, -24.3, 17.9]])
    box(kit, [(u0 + u1) / 2, roof - 0.05, (v0 + v1) / 2], [u1 - u0, top - roof + 0.05, v1 - v0], shed, { top: felt, bevel: 0 });
}

/** Théâtre Plaza, opened in 1922 as the United Theatre: tiled front with stone pillars over two shops. */
export const theatrePlaza: Site = {
  name: "Théâtre Plaza",
  roofs: [4],
  origin: [-426.97, 291.96],
  degrees: 33.48,
  radius: 39,
  party: [{ side: "left", at: 0 }, { side: "right", at: wide }],
  build(kit) {
    const wall = facing(0, 0);
    hall(kit, wall);
    street(kit, wall);
    body(kit);
  },
};
