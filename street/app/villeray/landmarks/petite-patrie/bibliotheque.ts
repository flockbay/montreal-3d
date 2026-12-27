import type { Site } from "../index.ts";
import { arch, between, circle, facing, reach, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "../kit.ts";
import { facade, strip } from "../frontage.ts";
import { box, door, handrail, letters, masonry, plot, shell, tiers, type Light } from "../parts.ts";
import { terrace } from "./trim.ts";

const buff: Finish = ["yellowbrick", "#827259"];
const pattern: Finish = ["yellowbrick", "#73644e"];
const stone: Finish = ["limestone", "#968a78"];
const cornice: Finish = ["limestone", "#9c9688"];
const base: Finish = ["limestone", "#8b867d"];
const carved: Finish = ["limestone", "#7d7262"];
const slate: Finish = ["paint", "#3f3a37"];
const red: Finish = ["brick", "#5d413b"];
const copper: Finish = ["patina", "#4f8572"];
const sheet: Finish = ["copper", "#303a37"];
const felt: Finish = ["gravel", "#666563"];
const bronze: Finish = ["metal", "#4a4038"];
const pane: Finish = ["glass", "#6b777c"];
const shade: Finish = ["glass", "#262c2f"];
const gap: Finish = ["dark", "#1d1c1a"];
const alloy: Finish = ["metal", "#9b9d9c"];
const pink: Finish = ["paint", "#a33a4e"];
const crimson: Finish = ["paint", "#a3202a"];
const iron: Finish = ["metal", "#33383a"];
const teal: Finish = ["paint", "#2b8b8d"];
const sea: Finish = ["paint", "#14616b"];
const coral: Finish = ["paint", "#b5564a"];
const sand: Finish = ["paint", "#b59a55"];
const white: Finish = ["paint", "#cfd0c9"];

const low = -1.6;
/** Heights shared by the three street fronts. */
const [ledge, belt, frieze, crown, brow, top] = [6.1, 6.7, 14.6, 15.95, 16.6, 17.95];
// Rue Saint-Zotique runs from a to b, the cut corner from b to c and avenue De Lorimier from c to d.
const [a, b, c, d]: P2[] = [[-29.9, -0.65], [0.2, -0.7], [4.85, -5.5], [3.05, -33]];

type Foot = "window" | "garage" | "door" | "none";
type Bay = { at: number; foot: Foot; words?: [string, string]; single?: boolean };

/** Coloured film with large round shapes behind the glass of a window. */
function film(kit: Kit, wall: Frame, m: number, words: [string, string] | undefined, seed: number) {
  const loop = arch(m, 1.68, 2.62, 2.74, "segment", kit.sides(12));
  kit.panel(wall, loop, teal, -0.2);
  if (kit.far) return;
  const s = seed % 2 ? 1 : -1;
  kit.band(wall, circle(m + s * 0.35, 2.75, 0.62, 26), 0, 0.24, -0.199, -0.194, words ? coral : sea, { closed: true, bevel: 0 });
  kit.panel(wall, circle(m - s * 0.72, 3.55, 0.42, 20), [coral, sand, sea][seed % 3], -0.195);
  kit.panel(wall, circle(m - s * 0.75, 2.1, 0.36, 20), [sand, sea, coral][seed % 3], -0.195);
  if (words) {
    kit.panel(wall, circle(m, 3, 0.62, 28), sea, -0.192);
    words.forEach((word, i) => letters(kit, wall, word, m, 3.12 - i * 0.42, 0.24, -0.191, white, { weight: 0.2, spacing: 0.2 }));
  }
}

function front(kit: Kit, p: P2, q: P2, bays: Bay[], piers: P2[]) {
  const wall = between(p, q),
    l = reach(p, q);
  const openings: Opening[] = bays.flatMap(({ at, foot, single }): Opening[] => {
    const upper = (single ? [0] : [-0.74, 0.74]).flatMap((k) =>
      [[7.2, 2.3], [11.35, 2.4]].map(([y, h]): Opening => ({ loop: rect(at + k - 0.48, y, at + k + 0.48, y + h), depth: 0.22, glass: pane, frame: bronze, frameWidth: 0.07, rows: 1, sill: { finish: stone, h: 0.12, out: 0.07, wide: 0.06 } })),
    );
    if (foot === "window") upper.push({ loop: arch(at, 1.68, 2.75, 2.8, "segment", kit.sides(12)), depth: 0.24, open: !kit.far, glass: teal, frame: bronze });
    if (foot === "garage") upper.push({ loop: arch(at, 0.05, 2.9, 4.4, "segment", kit.sides(12)), depth: 0.4, open: !kit.far, glass: shade, frame: alloy });
    return upper;
  });
  facade(kit, wall, rect(0, low, l, top), buff, openings);
  const cuts = bays.filter(({ foot }) => foot === "garage").map(({ at }): P2 => [at - 1.46, at + 1.46]);
  const spans = (gaps: P2[]) => [0, ...gaps.flat(), l].reduce<P2[]>((list, x, i, all) => (i % 2 ? [...list, [all[i - 1], x]] : list), []);
  for (const [x, y] of spans(cuts)) strip(kit, wall, x, low, y, 1.4, 0.08, base);
  // Impost blocks fill the piers between the arches.
  const arched = bays.filter(({ foot }) => foot !== "none");
  const heads = arched.map(({ at }): P2 => [at - 1.62, at + 1.62]);
  if (!kit.far) {
    for (const [x, y] of spans(heads)) if (y - x < 3) strip(kit, wall, x, 4.02, y, 4.85, 0.05, stone);
    for (const { at, foot } of arched) {
      const line = arch(at, 3.9, 2.95, foot === "window" ? 0.62 : 0.6, "segment", kit.sides(14));
      kit.band(wall, line.slice(1, -1), 0, 0.5, 0, 0.07, buff, { bevel: 0 });
      kit.band(wall, line.slice(1, -1), 0.5, 0.58, 0, 0.1, pattern, { bevel: 0 });
      // Bricks laid like basketwork above every arch.
      const n = kit.fine ? 12 : 0;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < 3; j++) if ((i + j) % 2) kit.panel(wall, rect(at - 1.56 + i * 0.26, 5.2 + j * 0.27, at - 1.56 + i * 0.26 + 0.24, 5.2 + j * 0.27 + 0.24), pattern, 0.006);
    }
  }
  strip(kit, wall, 0, ledge, l, belt, 0.14, stone);
  strip(kit, wall, 0, frieze, l, crown, 0.05, stone);
  strip(kit, wall, 0, crown, l, brow, 0.34, cornice);
  if (!kit.far) {
    const lid = (y: number, f: Finish, up: boolean, out: number) => {
      const points = [wall.at(0, y, out), wall.at(l, y, out), wall.at(l, y, 0), wall.at(0, y, 0)];
      kit.face(up ? points : points.reverse(), f);
    };
    lid(brow + 0.03, copper, true, 0.36);
    strip(kit, wall, 0, crown - 0.16, l, crown, 0.18, stone);
  }
  for (const [x, w] of piers) {
    strip(kit, wall, x - w / 2, belt, x + w / 2, frieze, 0.16, buff);
    strip(kit, wall, x - w / 2 - 0.03, frieze - 0.02, x + w / 2 + 0.03, crown, 0.24, stone);
    if (kit.far) continue;
    strip(kit, wall, x - w / 2, 4.85, x + w / 2, ledge, 0.06, buff);
    strip(kit, wall, x - 0.38, 5.05, x + 0.38, 5.8, 0.1, stone);
    kit.slab(wall, circle(x, 5.43, 0.27, kit.sides(20)), 0.1, 0.14, stone, { bevel: 0.02 });
    if (kit.fine)
      for (let k = -2; k < 3; k++)
        for (const y of [15.05, 15.45]) kit.slab(wall, [[x + k * 0.19 - 0.09, y - 0.13], [x + k * 0.19 + 0.09, y], [x + k * 0.19, y + 0.17]], 0.24, 0.27, carved, { bevel: 0 });
  }
  bays.forEach(({ at, foot, words, single }, i) => {
    if (kit.far) return;
    // A row of dark slots in the frieze.
    for (let k = 0; k < 9; k++) kit.panel(wall, rect(at - 0.79 + k * 0.18, 15.05, at - 0.69 + k * 0.18, 15.55), gap, 0.054);
    strip(kit, wall, at - 0.22, 17.05, at + 0.22, 17.5, 0.02, stone);
    for (const k of single ? [0] : [-0.74, 0.74]) {
      kit.panel(wall, rect(at + k - 0.48, 9.55, at + k + 0.48, 11.2), pattern, 0.008);
      strip(kit, wall, at + k - 0.1, 9.95, at + k + 0.1, 10.8, 0.03, stone);
    }
    if (foot === "window") {
      film(kit, wall, at, words, i);
      kit.band(wall, arch(at, 1.68, 2.75, 2.8, "segment", kit.sides(12)), -0.1, 0, -0.2, -0.12, bronze, { closed: true, bevel: 0 });
      for (const x of [-0.62, 0.62]) strip(kit, wall, at + x - 0.04, 1.7, at + x + 0.04, 4.3, -0.12, bronze, -0.2);
      for (const y of [2.45, 3.6]) strip(kit, wall, at - 1.36, y - 0.04, at + 1.36, y + 0.04, -0.12, bronze, -0.2);
      strip(kit, wall, at - 1.45, 1.5, at + 1.45, 1.68, 0.12, stone);
    }
    if (foot === "garage") {
      const [y0, h, n] = [0.05, 3.75, 6];
      kit.panel(wall, arch(at, 0.05, 2.9, 4.4, "segment", kit.sides(12)), slate, -0.4);
      for (let k = 0; k < n; k++) {
        const y = y0 + (h * k) / n;
        kit.panel(wall, rect(at - 1.4, y, at + 1.4, y + h / n), k ? shade : alloy, -0.38);
        strip(kit, wall, at - 1.42, y - 0.03, at + 1.42, y + 0.04, -0.33, alloy, -0.39);
      }
      for (let k = 0; k < 5; k++) strip(kit, wall, at - 1.42 + k * 0.7, y0, at - 1.38 + k * 0.7 + 0.02, y0 + h, -0.34, alloy, -0.39);
      for (const s of [-1, 1]) kit.lathe(wall.at(at + s * 1.75, 0, 0.6), [[0.09, -0.2], [0.09, 0.95], [0, 1]], 10, crimson);
      strip(kit, wall, at + 1.8, 2.9, at + 2, 3.2, 0.25, slate);
    }
  });
  return wall;
}

/** The cut corner: the entrance of stone and the crested parapet. */
function corner(kit: Kit) {
  const l = reach(b, c),
    m = l / 2,
    wall = front(kit, b, c, [{ at: m, foot: "none" }], [[0.75, 1.3], [l - 0.75, 1.3]]);
  // The stone front stands before the brick in three layers, each higher than the last.
  const [y0, w, spring] = [1.1, 1.18, 4.35];
  const mouth: P2[] = [[m - w, y0], ...arch(m, spring, w * 2, 0.85, "segment", kit.sides(18)).filter((p) => p[1] > spring - 0.01).sort((p, q) => p[0] - q[0]), [m + w, y0]];
  const hole = mouth.slice().reverse();
  const slits = [m - 2.75, m + 2.75].map((x) => rect(x - 0.14, 3.05, x + 0.14, 4.2));
  const far = kit.far;
  strip(kit, wall, 0.02, low, l - 0.02, y0, 0.55, base);
  for (const [i, s] of [-1, 1].entries()) {
    const [x0, x1] = s < 0 ? [0.02, m - 2.1] : [m + 2.1, l - 0.02];
    kit.slab(wall, rect(x0, y0, x1, 6.75), 0, 0.55, stone, { holes: far ? [] : [slits[i]], bevel: 0 });
    kit.panel(wall, slits[i], shade, far ? 0.56 : 0.35);
    strip(kit, wall, Math.min(x0, x1) - 0.06, 6.75, Math.max(x0, x1) + 0.06, 7, 0.68, slate);
    if (!far) for (const y of [5.25, 5.5, 5.75]) strip(kit, wall, m + s * 2.75 - 0.12, y, m + s * 2.75 + 0.12, y + 0.17, 0.58, carved, 0.55);
  }
  const crest: P2[] = [[m - 2.1, y0], [m + 2.1, y0], [m + 2.1, 7.45], [m + 1.2, 7.45], [m + 1.05, 7.65], [m + 0.4, 8.05], [m + 0.32, 8.4], [m - 0.32, 8.4], [m - 0.4, 8.05], [m - 1.05, 7.65], [m - 1.2, 7.45], [m - 2.1, 7.45]];
  if (far) {
    kit.slab(wall, crest, 0, 0.8, stone, { bevel: 0 });
    kit.panel(wall, hole, shade, 0.82);
  } else {
    // The bottom edge of the doorway is open, so its outline joins that of the stone.
    kit.slab(wall, [crest[0], ...mouth, ...crest.slice(1)], 0, 0.8, stone, { bevel: 0 });
    // The reveal narrows towards the door.
    const inner = mouth.map(([x, y]): P2 => [m + (x - m) * 0.66, y0 + (y - y0) * 0.86]);
    for (let i = 0; i + 1 < mouth.length; i++) {
      const [p, q, r, t] = [mouth[i], mouth[i + 1], inner[i + 1], inner[i]];
      kit.face([wall.at(...p, 0.8), wall.at(...q, 0.8), wall.at(...r, 0.02), wall.at(...t, 0.02)], stone);
    }
    kit.panel(wall, inner.slice().reverse(), teal, 0.02);
    door(kit, wall, m, y0, 1.5, 2.25, 0.05, { wood: bronze, panels: 0, lights: 0.86, glass: teal });
    strip(kit, wall, m - 0.78, y0 + 2.25, m + 0.78, y0 + 2.35, 0.12, bronze, 0.02);
    letters(kit, wall, "POSTE DE POLICE", m, 6.45, 0.27, 0.8, carved, { weight: 0.2, spacing: 0.2, width: 0.82 });
    for (const s of [-1, 1]) {
      for (const x of [1.72, 1.86, 2]) strip(kit, wall, m + s * x - 0.03, 2.2, m + s * x + 0.03, 6.9, 0.84, carved, 0.8);
      kit.block(wall, m + s * 1.42, 0.16, 3.9, 4.15, 0.8, 0.95, slate);
    }
    strip(kit, wall, m - 0.17, 7.3, m + 0.17, 8.15, 0.88, stone, 0.8);
    for (const y of [7.55, 7.88]) kit.slab(wall, circle(m, y, 0.11, 14), 0.88, 0.92, carved);
    strip(kit, wall, m - 1.65, 2.0, m - 1.25, 3.1, 0.86, slate, 0.8);
  }
  // Dark slabs step up over the crest.
  const line = crest.slice(2).reverse();
  for (let i = 0; i + 1 < line.length; i++) {
    const [p, q] = [line[i], line[i + 1]];
    if (Math.abs(p[0] - q[0]) < 0.12) continue;
    kit.slab(wall, [[p[0] - 0.05, p[1]], [q[0] + 0.05, q[1]], [q[0] + 0.05, q[1] + 0.2], [p[0] - 0.05, p[1] + 0.2]], -0.02, 0.94, slate, { bevel: 0 });
  }
  // Half round steps before the door.
  const [u, , v] = wall.at(m, 0, 0.5),
    turn = (Math.atan2(c[0] - b[0], c[1] - b[1]) * 180) / Math.PI;
  const rings = far ? 2 : 6;
  for (let i = 0; i < rings; i++) {
    const [r, y] = [2.4 + (i * 1.9) / (rings - 1), y0 - (i * 1.05) / rings];
    kit.lathe([u, 0, v], [[r, low], [r, y], [0, y]], kit.sides(28), base, { from: turn - 180, to: turn, soft: false });
  }
  for (const s of [-1, 1]) handrail(kit, [wall.at(m + s * 1.6, y0, 2.4), wall.at(m + s * 1.75, 0.05, 4.6)], 0.9, iron, { every: 1.3, r: 0.03 });
}

/** The parapet: brick with a green cap, raised at both ends of the cut corner. */
function parapets(kit: Kit) {
  const coping = (wall: Frame, line: P2[]) => {
    for (let i = 0; i + 1 < line.length; i++) {
      const [p, q] = [line[i], line[i + 1]];
      if (Math.abs(q[0] - p[0]) < 0.02) kit.slab(wall, rect(p[0] - 0.07, Math.min(p[1], q[1]), p[0] + 0.07, Math.max(p[1], q[1]) + 0.12), -0.5, 0.09, copper, { bevel: 0, back: true });
      else kit.slab(wall, [p, q, [q[0], q[1] + 0.13], [p[0], p[1] + 0.13]], -0.5, 0.1, copper, { bevel: 0, back: true });
    }
  };
  const [l, m, n] = [reach(a, b), reach(b, c), reach(c, d)];
  const lines: [P2, P2, P2[]][] = [
    [a, b, [[0, top], [l - 1.3, top], [l - 1.3, 18.6], [l, 18.6]]],
    [b, c, [[0, 18.6], [0.55, 18.35], [1.3, 18.35], [1.3, 18.75], [m / 2, 19.1], [m - 1.3, 18.75], [m - 1.3, 18.35], [m - 0.55, 18.35], [m, 18.6]]],
    [c, d, [[0, 18.6], [1.25, 18.6], [1.25, top], [n, top]]],
  ];
  for (const [p, q, line] of lines) {
    const wall = between(p, q),
      w = reach(p, q);
    const above = line.filter(([, y], i) => y > top || i === 0 || i === line.length - 1);
    if (above.length > 2) {
      const xs = above.filter(([, y]) => y > top);
      kit.slab(wall, [[xs[0][0], top - 0.02], [xs[xs.length - 1][0], top - 0.02], ...xs.slice().reverse()], -0.45, 0, buff, { bevel: 0, back: true });
    }
    kit.panel(between(q, p).move(0, 0, 0.45), rect(0.5, 16.8, w - 0.5, top), red);
    coping(wall, line);
  }
  if (!kit.far) {
    // The arms of the city on a stone tablet.
    const wall = between(b, c);
    strip(kit, wall, m / 2 - 0.55, brow + 0.05, m / 2 + 0.55, 17.95, 0.06, stone);
    kit.slab(wall, circle(m / 2, 17.35, 0.4, kit.sides(22)), 0.06, 0.14, carved, { bevel: 0.03 });
    kit.slab(wall, circle(m / 2, 17.35, 0.24, kit.sides(18)), 0.14, 0.18, stone, { bevel: 0.03 });
  }
}

function roof(kit: Kit) {
  const [w, r, n] = [-20.3, -8, -33];
  const e = (v: number) => c[0] + ((d[0] - c[0]) * (v - c[1])) / (d[1] - c[1]) - 0.4;
  const [edge, ridge, back] = [17.15, 19.6, 17.45];
  const [hip, tail]: P3[] = [[r, ridge, -5.6], [r, ridge, -30]];
  const [s, t, x]: P3[] = [[0, edge, -1.1], [e(-5.6), edge, -5.6], [e(n + 0.3), edge, n + 0.3]];
  const [nw, inner]: P3[] = [[w, back, n + 0.3], [w, back, -10.2]];
  const [end, f0, f1]: P3[] = [[a[0], ridge, -5.6], [a[0], edge, -1.1], [a[0], back, -10.2]];
  kit.face([f0, s, hip, end], sheet);
  kit.face([s, t, hip], sheet);
  kit.face([t, x, tail, hip], sheet);
  kit.face([x, nw, tail], sheet);
  kit.face([nw, inner, hip, tail], sheet);
  kit.face([end, hip, inner, f1], sheet);
  // The gable over the neighbours.
  kit.panel(between([a[0], -10.2], a), [[0, low], [9.55, low], [9.55, top], [9.1, top], [4.6, ridge + 0.12], [0, back + 0.1]], red);
  for (const [u, v, h] of [[r, -9.3, 1.9], [r, -27, 1.9], [-24, -5.6, 1.6]]) {
    const ring = (q: number): P2[] => Array.from({ length: 8 }, (_, i): P2 => [u + q * Math.sin(((22.5 + i * 45) * Math.PI) / 180), v + q * Math.cos(((22.5 + i * 45) * Math.PI) / 180)]);
    tiers(kit, [{ y: ridge - 0.4, plan: ring(0.62) }, { y: ridge + h * 0.55, plan: ring(0.5) }, { y: ridge + h * 0.6, plan: ring(0.8) }, { y: ridge + h, plan: ring(0.1) }], copper);
  }
}

/** The red brick walls away from the streets, the low rooms in the yard and the tower where hoses dried. */
function yard(kit: Kit) {
  const [w, n] = [-20.3, -33];
  const dressing = { frame: ["paint", "#8d8b86"] as Finish, glass: pane, sill: stone, depth: 0.16 };
  const side = between(d, [w, n]),
    l = reach(d, [w, n]);
  // The street brick turns the corner before the red begins.
  strip(kit, side, 0, low, 1.35, top, 0.06, buff);
  strip(kit, side, 0, ledge, 1.4, belt, 0.18, stone);
  strip(kit, side, 0, crown, 1.4, brow, 0.36, cornice);
  strip(kit, side, 0, low, 1.4, 1.4, 0.12, base);
  const windows: Light[] = [[4.2, 11.4, 0.9, 2.2], [15.5, 11.4, 0.9, 1.9], [6.2, 7.3, 1, 1.9], [9.4, 7.3, 1, 1.9], [13.2, 7.3, 1, 1.9], [17, 7.3, 1, 1.9], [6.2, 1.9, 1, 2.3], [8.6, 1.9, 1, 2.3], [12, 1.9, 1, 2.3], [14.5, 1.9, 1, 2.3], [18, 1.9, 1, 2.3]].map(([x, y, q, h]) => ({ at: [x, y, q, h] }));
  masonry(kit, side, rect(0, low, l, 17.55), red, windows, dressing);
  strip(kit, side, 0, 17.55, l, 17.7, 0.08, copper, -0.3);
  const west = between([w, n], [w, -10.2]);
  masonry(kit, west, rect(0, low, 22.8, 17.5), red, [4.2, 8, 11.8, 15.6, 19.4].flatMap((x): Light[] => [{ at: [x, 10.6, 1.1, 2.2] }, { at: [x, 13.9, 1.1, 1.9] }]), dressing);
  const rear = between([w, -10.2], [a[0], -10.2]);
  masonry(kit, rear, rect(0, low, 9.6, 17.5), red, [1.9, 4.8, 7.7].flatMap((x): Light[] => [2, 7.4, 11.4].map((y) => ({ at: [x, y, 1.1, 2.1] }))), dressing);
  strip(kit, west, 0, 17.4, 22.8, 17.56, 0.1, copper);
  strip(kit, rear, 0, 17.4, 9.6, 17.56, 0.1, copper);
  const annexe = plot(-23.8, -28.6, w, -10.9);
  shell(kit, annexe, low, 9, red, undefined, [1]);
  strip(kit, between([-23.8, -28.6], [-23.8, -10.9]), 0, 8.85, 17.7, 9.05, 0.08, copper);
  kit.face(annexe.map(([u, v]): P3 => [u, 9, v]), felt);
  if (!kit.far) {
    door(kit, between([-23.8, -28.6], [-23.8, -10.9]), 9, -0.9, 1, 2.1, 0.03, { wood: slate, leaves: 1, panels: 2 });
    box(kit, [-22.2, 9, -18], [1.6, 1.3, 2.4], alloy);
    box(kit, [-22, 9, -14], [1.2, 0.9, 1.2], alloy);
  }

  const [u, v] = [-24, -30.9];
  const eight = (r: number): P2[] => [[1, 0.45], [1, -0.45], [0.45, -1], [-0.45, -1], [-1, -0.45], [-1, 0.45], [-0.45, 1], [0.45, 1]].map(([x, y]): P2 => [u + x * r, v + y * r]);
  const plan = eight(1.85);
  shell(kit, plan, low, 17.6, red);
  shell(kit, plan, 17.6, 24.2, buff);
  plan.forEach((p, i) => {
    const q = plan[(i + 1) % 8],
      wall = between(p, q),
      w = reach(p, q);
    if (w > 1.55 || !kit.far) {
      kit.panel(wall, rect(w / 2 - 0.42, 20.4, w / 2 + 0.42, 22.6), shade, 0.02);
      strip(kit, wall, w / 2 - 0.55, 20.2, w / 2 + 0.55, 20.4, 0.08, stone);
    }
  });
  kit.course(plan, 22.95, [[0, 0], [0.1, 0], [0.1, 0.3], [0, 0.36]], stone, { closed: true });
  kit.course(plan, 24.1, [[0, 0], [0.14, 0.04], [0.14, 0.36], [-0.3, 0.42]], copper, { closed: true });
  kit.face(plan.map(([x, y]): P3 => [x, 24.4, y]), felt);
  if (kit.fine) for (const i of [1, 4, 6]) {
    const [x, y] = eight(2)[i];
    box(kit, [x, 22.7, y], [0.28, 2, 0.28], white);
  }
}

/** What stands at the doors: steps, slopes with their rails, benches and the flag of the firemen. */
function street(kit: Kit) {
  const zotique = between(a, b);
  const at = 12.8;
  // The door of the library under its arch.
  kit.panel(zotique, arch(at, 3.2, 2.1, 1.2, "segment", kit.sides(10)), stone, 0.02);
  if (!kit.far) {
    letters(kit, zotique, "SALLE", at, 3.92, 0.23, 0.02, carved, { weight: 0.2, spacing: 0.24 });
    letters(kit, zotique, "PUBLIQUE", at, 3.52, 0.23, 0.02, carved, { weight: 0.2, spacing: 0.24 });
  }
  kit.panel(zotique, rect(at - 0.88, 0.1, at + 0.88, 2.98), shade, 0.085);
  door(kit, zotique, at, 0.1, 1.7, 2.3, 0.09, { wood: slate, panels: 0, lights: 0.8, glass: shade });
  const [u] = zotique.at(at, 0, 0);
  terrace(kit, [u - 1.6, -0.65, u + 1.5, 1.3], 0.1, 4, 0.16, 0.32, base, [1, 0]);
  // A gentle slope along the wall to the same landing.
  const slope = facing(0, 1.3);
  kit.slab(slope, [[u + 1.5, low], [u + 12, low], [u + 12, -0.35], [u + 1.5, 0.1]], -1.95, 0, base, { bevel: 0 });
  handrail(kit, [[u + 1.5, 0.1, 1.2], [u + 12, -0.35, 1.2]], 0.9, iron, { every: 1.8, bars: 1 });
  handrail(kit, [[u - 1.7, 0.1, 1.2], [u - 1.7, -0.5, 2.5]], 0.9, iron);
  if (!kit.far) {
    box(kit, [u - 2.9, -0.6, 0.6], [1.5, 1.75, 0.8], slate);
    letters(kit, facing(u - 2.9, 1), "BIBLIOTHÈQUE", 0, 0.72, 0.13, 0.005, white, { weight: 0.18 });
    box(kit, [u + 1.9, -0.6, 1.6], [0.12, 3.1, 0.7], crimson);
  }

  const lorimier = between(c, d);
  // The slope to the corner doors curves behind a stone wall.
  const ramp = lorimier.move(0, 0, 2);
  kit.slab(ramp, [[0.2, low], [8.4, low], [8.4, 0.12], [0.2, 1.1]], -1.95, 0, base, { bevel: 0, back: true });
  const foot = (s: number, y: number): P3 => ramp.at(s, y, -0.12);
  handrail(kit, [foot(0.3, 1.1), foot(8.3, 0.12)], 0.92, iron, { every: 1.5, bars: 1, r: 0.03 });
  // The firemen's own door.
  strip(kit, lorimier, 24.6, 2.66, 26.3, 3.36, 0.05, stone);
  const fanlight = rect(24.65, 3.42, 26.25, 4.25);
  kit.panel(lorimier, fanlight, pane, 0.02);
  if (!kit.far) {
    kit.rim(lorimier, fanlight, 0, 0.05, bronze, { closed: true });
    letters(kit, lorimier, "CASERNE DE", 25.45, 3.17, 0.17, 0.05, carved, { weight: 0.2, spacing: 0.22 });
    letters(kit, lorimier, "POMPIERS", 25.45, 2.86, 0.18, 0.05, carved, { weight: 0.2, spacing: 0.22 });
  }
  door(kit, lorimier, 25.45, 0.3, 1.6, 2.35, 0.1, { wood: pink, panels: 0, lights: 0.66, glass: shade });
  strip(kit, lorimier, 24.4, low, 26.5, 0.3, 0.75, base);
  if (kit.far) return;
  for (const [s, f] of [[14.2, ["boards", "#7d5a3e"]], [18.85, crimson]] as [number, Finish][]) {
    for (const [y, z, t] of [[0.42, 0.75, 0], [0.42, 0.95, 0], [0.42, 1.15, 0], [0.62, 0.58, 1], [0.82, 0.54, 1]]) kit.block(lorimier, s, 1.6, y, y + (t ? 0.14 : 0.05), z, z + (t ? 0.05 : 0.16), f, 0);
    for (const k of [-0.65, 0.65]) kit.block(lorimier, s + k, 0.07, -0.2, 0.42, 0.6, 1.25, f, 0);
  }
  const pole = [lorimier.at(18.75, 6.9, 0.2), lorimier.at(18.75, 9.2, 1.5)] as P3[];
  kit.tube(pole, 0.025, alloy, 8);
  const flag = [lorimier.at(18.75, 9.1, 1.44), lorimier.at(18.75, 7.9, 0.77), lorimier.at(18.6, 7, 0.95), lorimier.at(18.62, 7.9, 1.6)];
  kit.face(flag, crimson);
  kit.face(flag.slice().reverse(), crimson);
}

export const bibliotheque: Site = {
  name: "Bibliothèque de La Petite-Patrie et caserne 47",
  roofs: [197],
  party: { side: "left", at: -29.95 },
  origin: [-18, -926],
  degrees: 34,
  radius: 45,
  build(kit) {
    const bays = [3.3, 8.05, 12.8, 17.55, 22.25, 27];
    front(kit, a, b, bays.map((at, i) => ({ at, foot: i === 2 ? "door" : "window", words: i === 5 ? ["MAISON", "CULTURE"] : undefined })), [[0.65, 1.3], ...bays.slice(1).map((at): P2 => [at - 2.37, 1.25]), [29.45, 1.3]]);
    front(
      kit, c, d,
      [{ at: 3, foot: "window", words: ["BIBLIO", "THÈQUE"] }, { at: 7.4, foot: "window" }, { at: 11.9, foot: "window" }, { at: 16.4, foot: "garage" }, { at: 21, foot: "garage" }, { at: 25.45, foot: "none", single: true }],
      [[0.6, 1.2], [5, 1.1], [9.55, 1.1], [14.1, 1.1], [18.75, 1.1], [23.5, 1.3]],
    );
    corner(kit);
    parapets(kit);
    roof(kit);
    yard(kit);
    street(kit);
  },
};
