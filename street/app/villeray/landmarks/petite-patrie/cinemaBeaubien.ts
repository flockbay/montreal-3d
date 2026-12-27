import type { Site } from "../index.ts";
import { between, facing, inset, reach, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "../kit.ts";
import { facade, strip } from "../frontage.ts";
import { box, door, flatRoof, letters, row, vent } from "../parts.ts";

const buff: Finish = ["yellowbrick", "#8f7a52"];
const plainBuff: Finish = ["yellowbrick", "#8e7a55"];
const brown: Finish = ["brick", "#4e3e35"];
const pale: Finish = ["yellowbrick", "#b3aa96"];
const common: Finish = ["brick", "#7d5547"];
const groove: Finish = ["paint", "#4b4130"];
const stone: Finish = ["limestone", "#a39e92"];
const base: Finish = ["limestone", "#98948a"];
const grey: Finish = ["paint", "#8d8d8b"];
const cap: Finish = ["metal", "#7f9299"];
const felt: Finish = ["gravel", "#6f7071"];
const bronze: Finish = ["metal", "#2c2723"];
const alloy: Finish = ["metal", "#a7a9a8"];
const pane: Finish = ["glass", "#4a5257"];
const shop: Finish = ["glass", "#20282c"];
const panels: Finish = ["paint", "#3a2a24"];
const black: Finish = ["paint", "#1a1819"];
const white: Finish = ["paint", "#cfd3cd"];
const mint: Finish = ["paint", "#bfd2c8"];
const teal: Finish = ["paint", "#178c86"];
const slate: Finish = ["paint", "#4c5354"];
const neon: Finish = ["paint", "#e5313d"];
const bulb: Finish = ["gilt", "#d79a4c"];
const unit: Finish = ["metal", "#9c9d9a"];

// The front looks on parc Molson. Its left end meets the neighbours; a quarter circle turns it into rue Beaubien.
const [cu, cv, r] = [21.61, -4, 4];
const [side, rear]: P2[] = [[24.65, -32], [0, -32]];
const top = 10.7;
/** The storeys of the banded part: brown brick, buff brick with windows, and a ledge below each row. */
const [low, sills, heads, eaves] = [3, [4.67, 7.72], [6.32, 9.3], top];

const drum = (kit: Kit, from: number, to: number, shape: P2[], f: Finish) =>
  kit.lathe([cu, 0, cv], shape.map(([o, y]) => [r + o, y]), Math.max(1, Math.round((to - from) / (kit.fine ? 3 : kit.far ? 15 : 7.5))), f, { from, to, soft: false });

/** Buff brick between two ledges, with two dark joints and its windows from a0 to a1, each of so many leaves. */
type Bay = [a0: number, a1: number, leaves: number];
const beaubien: Bay[] = [[3.5, 4.52, 2], [5.72, 7.72, 3], [8.27, 10.3, 3], [13.66, 15.66, 3], [17.67, 19.69, 3], [21.49, 22.52, 2], [25.17, 26.18, 2]];

function banded(kit: Kit, wall: Frame, a0: number, a1: number, bays: Bay[]) {
  facade(kit, wall, rect(a0, low, a1, sills[0]), brown);
  sills.forEach((sill, i) => {
    const head = heads[i];
    facade(kit, wall, rect(a0, sill, a1, head), buff, bays.map(([l, h, columns]): Opening => ({
      loop: rect(l, sill + 0.02, h, head - 0.02), columns, frame: bronze, glass: pane, depth: 0.16, frameWidth: 0.07, bar: 0.07,
    })));
    facade(kit, wall, rect(a0, head, a1, sills[i + 1] ?? eaves), brown);
    if (kit.far) return;
    const ends = [a0, ...bays.flatMap(([l, h]) => [l, h]), a1];
    for (let k = 0; k < ends.length; k += 2)
      for (const t of [1 / 3, 2 / 3]) {
        const y = sill + (head - sill) * t;
        kit.panel(wall, rect(ends[k], y - 0.022, ends[k + 1], y + 0.022), groove, 0.006);
      }
  });
}

/** The rounded corner above the entrance. */
function corner(kit: Kit) {
  const lights = [[20, 34], [58, 72]];
  drum(kit, 0, 90, [[0, low], [0, sills[0]]], brown);
  sills.forEach((sill, i) => {
    const head = heads[i];
    drum(kit, 0, 90, [[0, head], [0, sills[i + 1] ?? eaves]], brown);
    let at = 0;
    for (const [a, b] of [...lights, [90, 90]]) {
      drum(kit, at, a, [[0, sill], [0, head]], buff);
      if (!kit.far) for (const t of [1 / 3, 2 / 3]) drum(kit, at, a, [[0.006, sill + (head - sill) * t - 0.022], [0.006, sill + (head - sill) * t + 0.022]], groove);
      at = b;
      if (a === b) continue;
      const deep = kit.far ? 0 : 0.16;
      drum(kit, a, b, [[-deep, sill], [-deep, head]], pane);
      if (kit.far) continue;
      drum(kit, a, b, [[0, head], [-deep, head]], buff);
      for (const [t, s] of [[a, 1], [b, -1]]) {
        const w = facing(cu, cv, t);
        const reveal = [w.at(0, sill, r), w.at(0, head, r), w.at(0, head, r - deep), w.at(0, sill, r - deep)];
        kit.face(s > 0 ? reveal.reverse() : reveal, buff);
      }
      for (const t of [a + 0.6, (a + b) / 2, b - 0.6]) kit.slab(facing(cu, cv, t).move(0, 0, r - deep), rect(-0.035, sill, 0.035, head), -0.01, 0.06, bronze, { bevel: 0 });
      for (const y of [sill, head - 0.07]) drum(kit, a, b, [[-deep, y], [0.05 - deep, y], [0.05 - deep, y + 0.07], [-deep, y + 0.07]], bronze);
    }
  });
}

/** Handwriting on a wall: every letter as its strokes and how far it moves the pen, in heights of a small letter. */
const hand: Record<string, [strokes: string, advance: number]> = {
  B: ["0.3,0 0.45,1 0.62,2.1|-0.1,1.65 0.35,2.2 1.05,2.35 1.4,2 1.15,1.45 0.5,1.2 1.1,1.12 1.35,0.7 1.05,0.12 0.5,-0.08 0,0.12", 1.5],
  C: ["1.15,1.7 0.95,2.05 0.5,1.85 0.15,1.1 0.2,0.3 0.55,0 1.05,0.25", 1.1],
  e: ["0.1,0.4 0.55,0.55 0.72,0.85 0.48,1 0.18,0.75 0.12,0.3 0.38,0 0.85,0.25", 0.82],
  "é": ["0.1,0.4 0.55,0.55 0.72,0.85 0.48,1 0.18,0.75 0.12,0.3 0.38,0 0.85,0.25|0.5,1.3 0.8,1.65", 0.82],
  a: ["0.85,0.85 0.5,1 0.16,0.68 0.14,0.2 0.38,0 0.72,0.4 0.9,0.98 0.8,0.3 0.95,0.02 1.15,0.22", 1.1],
  u: ["0.15,0.96 0.08,0.35 0.3,0 0.65,0.35 0.86,0.96 0.76,0.3 0.92,0.02 1.1,0.22", 1.05],
  b: ["0.45,2.15 0.25,1.1 0.1,0.05|0.15,0.4 0.45,0.95 0.78,0.85 0.76,0.3 0.45,0 0.12,0.12", 0.9],
  i: ["0.2,0.96 0.1,0.3 0.28,0 0.5,0.22|0.31,1.38 0.34,1.48", 0.48],
  n: ["0.2,0.96 0.12,0.5 0.05,0|0.1,0.4 0.45,0.95 0.75,0.85 0.66,0.3 0.82,0 1.02,0.22", 1],
  m: ["0.2,0.96 0.12,0.5 0.05,0|0.1,0.4 0.38,0.95 0.6,0.8 0.5,0|0.55,0.45 0.85,0.95 1.1,0.82 1,0.3 1.15,0 1.35,0.22", 1.35],
};
function script(kit: Kit, wall: Frame, text: string, a: number, y: number, h: number, w: number, d: number, f: Finish) {
  if (kit.far) return;
  const steps = kit.fine ? 5 : 2,
    wide = h * 1.35;
  let x = a - ([...text].reduce((sum, c) => sum + hand[c][1], 0) * wide) / 2;
  for (const c of text) {
    const [strokes, advance] = hand[c];
    for (const stroke of strokes.split("|")) {
      const p = stroke.split(" ").map((s) => s.split(",").map(Number) as P2);
      const line: P2[] = [];
      for (let i = 0; i + 1 < p.length; i++)
        for (let k = 0; k < steps + (i + 2 === p.length ? 1 : 0); k++) {
          const t = k / steps,
            [p0, p1, p2, p3] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
          const curve = (n: 0 | 1) => 0.5 * (2 * p1[n] + (p2[n] - p0[n]) * t + (2 * p0[n] - 5 * p1[n] + 4 * p2[n] - p3[n]) * t * t + (3 * p1[n] - p0[n] - 3 * p2[n] + p3[n]) * t ** 3);
          line.push([x + curve(0) * wide, y + curve(1) * h]);
        }
      const [left, right] = [inset(line, w / 2, false), inset(line, -w / 2, false)];
      for (let i = 0; i + 1 < line.length; i++) kit.panel(wall, [right[i], right[i + 1], left[i + 1], left[i]], f, d);
    }
    x += advance * wide;
  }
}

/** The name of the cinema on two lines. */
function name(kit: Kit, wall: Frame, a: number, y: number, h: number, d: number) {
  script(kit, wall, "Cinéma", a, y + h * 2.35, h * 0.68, h * 0.17, d, slate);
  script(kit, wall, "Beaubien", a, y, h, h * 0.27, d, teal);
}

const tubing = (kit: Kit, wall: Frame, line: P2[], d: number) => {
  if (kit.fine) kit.tube(line.map(([a, b]) => wall.at(a, b, d)), 0.028, neon, 6);
  else if (!kit.far) kit.band(wall, line, -0.03, 0.03, d - 0.02, d, neon);
};

/** Three pictures made up for the display: ice under a sky, a green room with a lamp, and a sitter on red. */
const posters: { ground: Finish; shapes: [Finish, P2[]][] }[] = [
  {
    ground: ["paint", "#3a7bb0"],
    shapes: [
      [["paint", "#8fb6cc"], [[0, 0.42], [1, 0.46], [1, 0.6], [0.8, 0.68], [0.62, 0.58], [0.34, 0.72], [0.14, 0.6], [0, 0.64]]],
      [["paint", "#c6d3da"], [[0, 0.1], [1, 0.1], [1, 0.46], [0.7, 0.4], [0.45, 0.46], [0, 0.42]]],
      [["paint", "#2f6c9e"], [[0.1, 0.14], [0.55, 0.12], [0.5, 0.3], [0.2, 0.33]]],
      [["paint", "#20262c"], [[0.66, 0.24], [0.8, 0.24], [0.79, 0.38], [0.74, 0.47], [0.7, 0.4]]],
    ],
  },
  {
    ground: ["paint", "#6f8b6c"],
    shapes: [
      [["paint", "#c4bf9f"], [[0, 0], [1, 0], [1, 0.3], [0, 0.24]]],
      [["paint", "#a9b893"], [[0.12, 0.42], [0.5, 0.46], [0.5, 0.9], [0.12, 0.9]]],
      [["paint", "#4b3a2c"], [[0.76, 0.2], [0.94, 0.2], [0.94, 0.44], [0.76, 0.44]]],
      [["paint", "#d8cda2"], [[0.78, 0.48], [0.92, 0.48], [0.88, 0.58], [0.82, 0.58]]],
    ],
  },
  {
    ground: ["paint", "#8f2a26"],
    shapes: [
      [["paint", "#211b1e"], [[0.12, 0], [0.9, 0], [0.84, 0.3], [0.64, 0.4], [0.4, 0.4], [0.2, 0.3]]],
      [["paint", "#b98f78"], [[0.42, 0.38], [0.6, 0.38], [0.63, 0.52], [0.4, 0.52]]],
      [["paint", "#1b1719"], [[0.3, 0.51], [0.72, 0.51], [0.64, 0.55], [0.62, 0.62], [0.41, 0.62], [0.39, 0.55]]],
    ],
  },
];
function poster(kit: Kit, wall: Frame, a: number, y: number, w: number, h: number, d: number, i: number) {
  const { ground, shapes } = posters[i % 3];
  kit.panel(wall, rect(a - w / 2, y, a + w / 2, y + h), ground, d);
  if (kit.far) return;
  shapes.forEach(([f, loop], k) => kit.panel(wall, loop.map(([p, q]): P2 => [a + (p - 0.5) * w, y + q * h]), f, d + 0.004 * (k + 1)));
  for (const [t, s] of [[0.83, 0.6], [0.76, 0.42], [0.04, 0.7]]) kit.panel(wall, rect(a - (w * s) / 2, y + h * t, a + (w * s) / 2, y + h * (t + 0.03)), white, d + 0.02);
}

/** The canopy over the entrance, the same on both sides of the corner. */
function marquee(kit: Kit) {
  const [foot, lid] = [3, 4.2];
  const half: P2[] = [[19.6, 0], [20.75, 2.15], [25.07, 2.2]];
  const across = ([u, v]: P2): P2 => [25.61 + v, u - 25.61];
  const plan: P2[] = [...half, ...[...half].reverse().map(across)];
  for (let i = 0; i + 1 < plan.length; i++) {
    const wall = between(plan[i], plan[i + 1]),
      l = reach(plan[i], plan[i + 1]);
    kit.panel(wall, rect(0, foot, l, lid), black);
    if (i === 2) board(kit, wall, l);
    else {
      const face = rect(0.12, foot + 0.14, l - 0.12, lid - 0.1);
      strip(kit, wall, face[0][0], face[0][1], face[2][0], face[2][1], 0.05, white);
      tubing(kit, wall, [...inset(face, -0.05), inset(face, -0.05)[0]], 0.07);
      if (i === 0 || i === 4) name(kit, wall, l / 2, foot + 0.34, 0.165, 0.056);
      else {
        if (!kit.far) for (const y of [foot + 0.46, foot + 0.78]) kit.panel(wall, rect(0.12, y - 0.008, l - 0.12, y + 0.008), alloy, 0.054);
        ["CINÉMA DE QUARTIER", "LES FILMS DU BEAUBIEN", "VOUS FERONT DU BIEN"].forEach((text, k) => letters(kit, wall, text, l / 2, foot + 0.88 - k * 0.32, 0.135, 0.051, black, { weight: 0.2 }));
        fan(kit, wall, i === 1 ? l - 0.42 : 0.42, i === 1 ? -1 : 1, lid);
      }
    }
  }
  const inner: P2[] = [[25.61, -6.1], [21.6, -4], [19.6, -0.05]];
  kit.face([...plan, ...inner].map(([u, v]): P3 => [u, lid, v]), felt);
  kit.face([...plan, ...inner].reverse().map(([u, v]): P3 => [u, foot, v]), panels);
  if (kit.far) return;
  // Rows of bulbs under the edge, and ribs behind them.
  const run = kit.fine ? 0.2 : 0.8;
  for (let k = 0; k < 4; k++) {
    const line = plan.map(([u, v]): P2 => {
      const m: P2 = [22, -3.6],
        t = 1 - 0.16 - k * 0.055;
      return [m[0] + (u - m[0]) * t, m[1] + (v - m[1]) * t];
    });
    line.slice(1).forEach((q, i) => {
      const p = line[i],
        l = reach(p, q);
      row(0, l, run, (a) => {
        const [u, v] = [p[0] + ((q[0] - p[0]) * a) / l, p[1] + ((q[1] - p[1]) * a) / l];
        if (Math.hypot(u - cu, v - cv) > r + 0.1) kit.lathe([u, foot - 0.075, v], [[0, 0], [0.03, 0.03], [0.02, 0.075]], 4, bulb);
      });
    });
  }
}

/** A quarter of a wheel in red tubes beside the board, whose hub lies at a. */
function fan(kit: Kit, wall: Frame, a: number, way: number, y: number) {
  const n = kit.far ? 3 : 10,
    size = 1.15;
  const at = (t: number, s: number): P2 => [a + way * s * Math.sin(t), y + 0.06 + s * Math.cos(t)];
  const arc = (s: number) => Array.from({ length: n + 1 }, (_, i) => at((Math.PI / 2) * (i / n), s));
  kit.slab(wall, [[a - way * 0.42, y], [a - way * 0.42, y + size + 0.12], ...arc(size + 0.08), [a + way * (size + 0.08), y]], -0.25, 0.02, black, { bevel: 0, back: true });
  tubing(kit, wall, [at(0, 0), ...arc(size), at(0, 0)], 0.05);
  for (const t of [0.55, 1.05]) for (const s of [-0.03, 0.03]) tubing(kit, wall, [at(t + s * 4, 0.16), at(t + s, size)], 0.05);
}

/** The tall sign on the corner itself: the name over three posters. */
function board(kit: Kit, wall: Frame, l: number) {
  const [y0, y1, band] = [2.98, 5.95, 4.95],
    n = kit.fine ? 8 : kit.far ? 1 : 3,
    c = 0.42;
  const rim: P2[] = [[-0.02, y0], [l + 0.02, y0]];
  for (const [m, from] of [[l + 0.02 - c, 0], [c - 0.02, 1]])
    for (let i = 0; i <= n; i++) {
      const t = (Math.PI / 2) * (from + i / n);
      rim.push([m + c * Math.cos(t), y1 - c + c * Math.sin(t)]);
    }
  kit.slab(wall, rim, -0.4, 0.1, black, { bevel: 0, back: true });
  const face = inset(rim, 0.05);
  kit.panel(wall, face, mint, 0.106);
  kit.panel(wall, rect(0.05, y0 + 0.06, l - 0.05, band), alloy, 0.112);
  name(kit, wall, l / 2, band + 0.2, 0.195, 0.118);
  const each = (l - 0.1) / 3;
  for (let i = 0; i < 3; i++) poster(kit, wall, 0.05 + each * (i + 0.5), y0 + 0.14, each - 0.14, band - y0 - 0.22, 0.12, i);
}

/** Dark panels, two pairs of doors and the ticket window behind the corner. */
function entrance(kit: Kit) {
  const mirror = ([u, v]: P2): P2 => [25.61 + v, u - 25.61];
  const half: P2[] = [[21.65, 0], [21.3, -1.3], [22.9, -1.72], [23.42, -0.82]];
  const plan = [...half, ...[...half].reverse().map(mirror)];
  for (let i = 0; i + 1 < plan.length; i++) {
    const wall = between(plan[i], plan[i + 1]),
      l = reach(plan[i], plan[i + 1]);
    const way = i === 1 || i === 5;
    if (kit.far) {
      kit.panel(wall, rect(0, 0, l, low), way || i === 3 ? shop : panels);
      continue;
    }
    if (way) {
      const hole = rect(0.06, 0, l - 0.06, 2.72);
      kit.wall(wall, rect(0, 0, l, low), panels, [{ loop: hole, depth: 0.08, open: true }]);
      door(kit, wall, l / 2, 0.02, l - 0.12, 2.2, -0.08, { wood: alloy, glass: shop, panels: 0, lights: 0.94 });
      kit.glazing(wall, rect(0.06, 2.22, l - 0.06, 2.72), -0.08, { glass: shop, frame: alloy });
    } else if (i === 3) {
      kit.wall(wall, rect(0, 0, l, low), panels, [{ loop: rect(0.08, 0.95, l - 0.08, 2.78), depth: 0.06, glass: shop, frame: alloy, rows: 2, bar: 0.09, frameWidth: 0.09, sill: { finish: alloy, h: 0.08, out: 0.14 } }]);
      kit.panel(wall, rect(0.28, 2.0, l * 0.62, 2.62), ["paint", "#6e2623"], -0.045);
      kit.panel(wall, rect(l * 0.66, 2.0, l - 0.28, 2.62), ["paint", "#8a8c88"], -0.045);
    } else facade(kit, wall, rect(0, 0, l, low), panels);
  }
  const outline: P2[] = [[21.65, 0], ...Array.from({ length: 7 }, (_, i): P2 => [cu + r * Math.sin((Math.PI * i) / 12), cv + r * Math.cos((Math.PI * i) / 12)]), [25.61, -3.96]];
  kit.face([...outline, ...[...plan].reverse()].map(([u, v]): P3 => [u, 0.03, v]), stone);
}

/** A lit case with small posters, and a tall framed poster. */
function showcase(kit: Kit, wall: Frame, a: number, y: number, w: number, h: number) {
  strip(kit, wall, a - w / 2, y, a + w / 2, y + h, 0.14, alloy);
  if (kit.far) return;
  kit.panel(wall, rect(a - w / 2 + 0.14, y + 0.14, a + w / 2 - 0.14, y + h - 0.2), white, 0.146);
  for (let i = 0; i < 2; i++) for (let k = 0; k < 4; k++) poster(kit, wall, a + (i - 0.5) * 0.36, y + 0.24 + k * 0.4, 0.27, 0.33, 0.152, i + k);
}

function beaubienSide(kit: Kit) {
  const from: P2 = [cu + r, cv],
    wall = between(from, side),
    l = reach(from, side);
  banded(kit, wall, 0, l, beaubien);
  const window = (a: number, b: number, columns: number): Opening => ({ loop: rect(a, 0.72, b, 2.68), columns, glass: shop, frame: alloy, frameWidth: 0.08, bar: 0.08, depth: 0.14 });
  facade(kit, wall, rect(0, 0, l, low), plainBuff, [
    window(1.72, 5.3, 2),
    window(5.62, 9.64, 2),
    { loop: rect(9.67, 0.2, 10.62, 2.68), glass: shop, frame: alloy, frameWidth: 0.1, depth: 0.14 },
    { loop: rect(11.5, 0.2, 12.52, 2.76), depth: 0.7, open: !kit.far, glass: shop, reveal: buff },
  ]);
  if (!kit.far) {
    door(kit, wall, 12.01, 0.2, 1.02, 2.1, -0.7, { leaves: 1, wood: bronze, glass: shop, panels: 0, lights: 0.9 });
    kit.glazing(wall, rect(11.5, 2.3, 12.52, 2.76), -0.7, { glass: shop, frame: bronze });
  }
  for (const [a, b] of [[0, 9.62], [12.55, l]]) strip(kit, wall, a, 0, b, a ? 0.72 : 0.7, 0.03, base);
  // The stone and brick frame around the way to the offices.
  strip(kit, wall, 10.64, 2.76, 12.8, 3.8, 0.08, buff);
  strip(kit, wall, 10.64, 0, 11.48, 2.76, 0.08, buff);
  if (kit.fine) kit.panel(wall, rect(10.9, 3.05, 12.55, 3.6), stone, 0.086);
  showcase(kit, wall, 0.88, 0.65, 1.08, 2.05);
  [..."2396"].forEach((digit, i) => letters(kit, wall, digit, 0.17, 2.5 - i * 0.21, 0.15, 0.002, bronze, { weight: 0.22 }));
  for (const [i, a] of [14.76, 18.42, 22.13, 25.9].entries()) {
    strip(kit, wall, a - 1.27, 0.72, a + 1.1, 2.85, 0.02, pale);
    strip(kit, wall, a - 0.68, 0.84, a + 0.68, 2.56, 0.09, bronze);
    if (!kit.far) kit.panel(wall, rect(a - 0.56, 0.94, a + 0.56, 2.46), i % 2 ? shop : ["glass", "#2a3138"], 0.096);
  }
  for (const a of [16.6, 20.35]) strip(kit, wall, a - 0.45, 0.72, a + 0.45, 2.85, 0.025, grey);
  // The great poster that hangs between the windows.
  const [a, y] = [11.95, 4.85];
  strip(kit, wall, a - 1.52, y, a + 1.52, y + 4.35, 0.12, alloy);
  kit.panel(wall, rect(a - 1.46, y + 0.06, a + 1.46, y + 4.29), ["paint", "#8fb0c4"], 0.126);
  if (kit.far) return;
  kit.panel(wall, [[a - 1.46, y + 0.06], [a + 1.46, y + 0.06], [a + 1.46, y + 0.95], [a + 0.5, y + 1.25], [a - 0.6, y + 1.05], [a - 1.46, y + 1.3]], white, 0.132);
  kit.panel(wall, [[a - 0.75, y + 1.14], [a + 0.95, y + 1.12], [a + 0.75, y + 2.1], [a + 0.35, y + 2.45], [a - 0.05, y + 2.4], [a - 0.5, y + 1.95]], ["paint", "#4e6f86"], 0.136);
  kit.panel(wall, Array.from({ length: 14 }, (_, i): P2 => [a + 0.18 + 0.5 * Math.cos((i / 7) * Math.PI), y + 2.98 + 0.66 * Math.sin((i / 7) * Math.PI)]), ["paint", "#b8937c"], 0.14);
  letters(kit, wall, "AU BEAUBIEN", a, y + 0.42, 0.22, 0.137, teal, { weight: 0.2 });
  for (const s of [-0.04, 0.04]) kit.tube([wall.at(a + s, y + 4.7, 0), wall.at(a + s, y + 4.75, 0.7)], 0.025, black, 4);
  box(kit, wall.at(a, y + 4.62, 0.7), [0.34, 0.26, 0.3], black, { under: true });
}

function parkSide(kit: Kit) {
  const wall = facing(0, 0);
  const slit = (a: number, y: number, w = 0.44, h = 1.1): Opening => ({ loop: rect(a - w / 2, y, a + w / 2, y + h), frame: bronze, glass: shop, depth: 0.2, sill: { finish: stone, h: 0.12 } });
  const gate = rect(0.7, 0.05, 2.35, 2.25);
  facade(kit, wall, rect(0, 0, 16.4, top), plainBuff, [
    slit(1.48, 5.1, 0.56, 1.28), ...[5.9, 7.72, 8.66, 10.4].map((a) => slit(a, 5.1)), slit(15.08, 5.1, 0.58, 1.28),
    ...[3.58, 7.72, 8.66, 12.84].map((a) => slit(a, 1.95)),
    { loop: gate, depth: 0.9, open: !kit.far, glass: panels },
  ]);
  if (!kit.far) {
    kit.panel(wall, gate, ["boards", "#5a3d28"], -0.9);
    strip(kit, wall, 14.45, 3.5, 14.8, 3.85, 0.04, bronze);
    // Downpipe joints in the brick where the wall was built in lengths.
    for (const a of [11.75, 13.8]) kit.panel(wall, rect(a - 0.012, 0.5, a + 0.012, top), groove, 0.004);
  }
  strip(kit, wall, 2.4, 0, 21.65, 0.5, 0.03, base);
  const bands = facing(16.4, 0);
  banded(kit, bands, 0, cu - 16.4, [[1.25, 2.27, 2]]);
  facade(kit, bands, rect(0, 0, 21.65 - 16.4, low), plainBuff);
  strip(kit, wall, 20.35, 0.6, 21.5, 2.75, 0.14, alloy);
  poster(kit, wall, 20.92, 0.78, 0.86, 1.75, 0.146, 0);
}

function roof(kit: Kit) {
  const n = kit.far ? 3 : 12;
  const bend = Array.from({ length: n + 1 }, (_, i): P2 => {
    const t = ((Math.PI / 2) * i) / n;
    return [cu + r * Math.sin(t), cv + r * Math.cos(t)];
  });
  const plan: P2[] = [[0, 0], ...bend, side, rear];
  flatRoof(kit, plan, top, felt, cap, { parapet: 0.45 });
  const deck = top - 0.45;
  // The wall between the halls and the offices shows above the roof.
  box(kit, [16.6, deck, -16], [0.35, 0.5, 31], felt, { top: cap, bevel: 0 });
  const machines: [u: number, v: number, w: number, h: number, d: number][] = [
    [17.9, -5.2, 2, 1.4, 1], [20.4, -9, 1.2, 0.6, 1.2], [19.8, -11.3, 2.1, 1.2, 1.1], [20.1, -13, 1.5, 1.7, 1.5], [21.4, -15.6, 1.1, 1.3, 1.8],
    [17.9, -14.3, 1.1, 1.5, 1.6], [19.8, -20, 1.7, 1.6, 1.3], [18, -19.4, 1, 0.7, 1], [18.2, -27.6, 2.3, 1, 1.4], [14.9, -24.6, 1.6, 1.3, 1.7],
  ];
  for (const [u, v, w, h, d] of machines) {
    box(kit, [u, deck, v], [w, h, d], unit);
    if (kit.fine) kit.lathe([u, deck + h, v], [[Math.min(w, d) * 0.36, 0], [Math.min(w, d) * 0.36, 0.08], [0, 0.08]], 14, black, { soft: false });
  }
  for (const [u, v] of [[3.6, -16.6], [12.6, -16.7]]) {
    box(kit, [u, deck, v], [1.9, 0.5, 1.9], unit);
    kit.lathe([u, deck + 0.5, v], [[1, 0], [1, 0.75], [1.15, 0.8], [1.15, 1.05], [0.2, 1.3], [0, 1.3]], kit.sides(18), ["metal", "#a39a87"], { soft: false });
  }
  if (!kit.far) kit.tube([[18, deck + 0.35, -9], [18, deck + 0.35, -19], [19.8, deck + 0.35, -19.2]], 0.24, unit, 6);
  for (const [u, v] of [[2.5, -4], [8.4, -7.4], [12.3, -4.4], [5.5, -11.8], [10.5, -13], [7.4, -20.5], [3.2, -24], [9, -27], [13, -29], [23.3, -9], [22.9, -21], [21.5, -29]]) vent(kit, u, deck, v, unit, 0.55, 0.16);
}

function hiddenSides(kit: Kit) {
  const back = between(side, rear),
    l = reach(side, rear);
  facade(kit, back, rect(0, 0, 5, top), plainBuff, [{ loop: rect(2, 0.1, 3.05, 2.25), glass: panels, frame: bronze, depth: 0.12 }]);
  facade(kit, back, rect(5, 0, l, top), common, [{ loop: rect(16, 0.1, 17.8, 2.3), glass: panels, frame: bronze, depth: 0.12 }]);
  facade(kit, between(rear, [0, 0]), rect(0, 0, 32, top), common);
}

export const beaubienCinema: Site = {
  name: "Cinéma Beaubien",
  roofs: [108],
  origin: [472.48, -1006.67],
  degrees: -146.27,
  radius: 43,
  party: { side: "left", at: -0.03 },
  build(kit) {
    parkSide(kit);
    corner(kit);
    beaubienSide(kit);
    // Ledges of stone run around the corner below both rows of windows.
    const n = kit.far ? 3 : 12;
    const line: P2[] = [[16.4, 0], ...Array.from({ length: n + 1 }, (_, i): P2 => [cu + r * Math.sin((Math.PI * i) / n / 2), cv + r * Math.cos((Math.PI * i) / n / 2)]), side];
    for (const y of sills) kit.course(line, y - 0.18, [[0, 0], [0.09, 0], [0.09, 0.16], [0, 0.2]], stone);
    hiddenSides(kit);
    entrance(kit);
    marquee(kit);
    roof(kit);
  },
};
