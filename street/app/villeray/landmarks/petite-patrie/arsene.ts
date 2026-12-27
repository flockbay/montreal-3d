import type { Site } from "../index.ts";
import { arch, between, circle, facing, inset, reach, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "../kit.ts";
import { facade, strip } from "../frontage.ts";
import { balcony, box, cross, door, flatRoof, handrail, hipped, louvres, masonry, plot, shell, shrunk, tiers, type Light } from "../parts.ts";
import { terrace } from "./trim.ts";

const rock: Finish = ["rockface", "#808180"];
const smooth: Finish = ["limestone", "#97989a"];
const footing: Finish = ["ashlar", "#7f8183"];
const sheet: Finish = ["copper", "#529685"];
const trim: Finish = ["patina", "#4c8370"];
const eaves: Finish = ["patina", "#2f4a42"];
const steps: Finish = ["limestone", "#8d8c88"];
const leads: Finish = ["glass", "#2b333a"];
const lead: Finish = ["paint", "#4b5357"];
const dusk: Finish = ["glass", "#262d31"];
const night: Finish = ["dark", "#14191a"];
const bronze: Finish = ["metal", "#24272a"];
const iron: Finish = ["metal", "#2a2d2c"];
const felt: Finish = ["gravel", "#6d6c69"];
const brown: Finish = ["brick", "#4f4239"];
const wood: Finish = ["boards", "#5b3a29"];
const paint: Finish = ["paint", "#b5b1a3"];

const low = -2;
/** Half the width of the high nave, its eaves, its ridge, and how far back the ridge runs. */
const [half, eave, ridge, end] = [8.9, 14.1, 23.1, -61];
const pitch = (ridge - eave) / half;

/** The part of a loop where `inside` is positive. */
function clip(loop: P2[], inside: (p: P2) => number): P2[] {
  return loop.flatMap((p, i) => {
    const q = loop[(i + 1) % loop.length],
      [a, b] = [inside(p), inside(q)],
      out: P2[] = a >= 0 ? [p] : [];
    if (a >= 0 !== b >= 0) out.push([p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]);
    return out;
  });
}
const mirrored = (loop: P2[]) => loop.map(([a, b]): P2 => [-a, b]).reverse();
/** A thin bar from one point of a wall to another. */
function bar(kit: Kit, wall: Frame, p: P2, q: P2, w: number, d: number, f: Finish) {
  const l = reach(p, q),
    [x, y] = [(-(q[1] - p[1]) / l) * (w / 2), ((q[0] - p[0]) / l) * (w / 2)];
  kit.panel(wall, [[p[0] + x, p[1] + y], [q[0] + x, q[1] + y], [q[0] - x, q[1] - y], [p[0] - x, p[1] - y]], f, d);
}
const lancet = (a: number, y: number, w: number, h: number): Opening => ({ loop: arch(a, y, w, h, "pointed", 8), depth: 0.22, glass: leads, frame: lead, frameWidth: 0.05, rows: 4, bar: 0.03 });

/** Pointed windows side by side in one field of smooth stone whose top follows their points. */
function lancets(kit: Kit, wall: Frame, middles: number[], y: number, w: number, h: number, edge = 0.34) {
  const openings = middles.map((a) => lancet(a, y, w, h));
  if (kit.far) {
    kit.panel(wall, rect(middles[0] - w / 2 - edge, y - 0.3, middles[middles.length - 1] + w / 2 + edge, y + h + 0.1), smooth, 0.03);
    for (const { loop } of openings) kit.panel(wall, loop, leads, 0.06);
    return;
  }
  const top = middles.flatMap((a, i): P2[] => {
    const next = middles[i + 1],
      side = w / 2 + edge,
      spring = y + h - w * 0.6;
    const from: P2[] = i ? [] : [[a - side, spring]];
    const to: P2[] = next === undefined ? [[a + side, spring]] : [[(a + next) / 2, spring + (next - a < side * 2 ? 0.3 : 0)]];
    return [...from, [a - side * 0.5, y + h - 0.02], [a, y + h + edge], [a + side * 0.5, y + h - 0.02], ...to];
  });
  const [l, r] = [middles[0] - w / 2 - edge, middles[middles.length - 1] + w / 2 + edge];
  kit.slab(wall, [[l, y - 0.3], [r, y - 0.3], ...top.reverse()], 0, 0.06, smooth, { holes: openings.map((o) => o.loop), bevel: 0 });
  for (const o of openings) {
    kit.panel(wall, o.loop, leads, 0.012);
    if (!kit.fine) continue;
    const xs = o.loop.map((p) => p[0]),
      [x0, x1] = [Math.min(...xs), Math.max(...xs)];
    for (let k = 1; k < 5; k++) bar(kit, wall, [x0, y + (h * k) / 5.6], [x1, y + (h * k) / 5.6], 0.03, 0.02, lead);
    bar(kit, wall, [(x0 + x1) / 2, y], [(x0 + x1) / 2, y + h - 0.1], 0.03, 0.02, lead);
  }
}

/** A low pier at a corner with two sloped steps of smooth stone. */
function pier(kit: Kit, wall: Frame, a: number, w: number, top: number, out = 0.45) {
  strip(kit, wall, a - w / 2, low, a + w / 2, top - 0.9, out, rock);
  for (const [y, h, d, e] of [[top - 0.9, 0.55, out + 0.05, out * 0.5], [top - 0.35, 0.45, out * 0.5 + 0.05, 0]]) {
    const at = (s: number, b: number, c: number) => wall.at(a + (s * w) / 2, b, c);
    kit.face([at(-1, y, d), at(1, y, d), at(1, y + h, e), at(-1, y + h, e)], smooth);
    kit.face([at(1, y, d), at(1, y, 0), at(1, y + h, 0), at(1, y + h, e)], smooth);
    kit.face([at(-1, y, 0), at(-1, y, d), at(-1, y + h, e), at(-1, y + h, 0)], smooth);
  }
}

/** The openings of the great window and of the two doors under it, left ones first. */
function lights(kit: Kit) {
  const [y0, armLow, armHigh] = [3.3, 12.55, 13.5];
  const inner = clip(arch(0, 12.4, 5.4, 4.68, "pointed", kit.sides(30)), (p) => p[1] - armHigh);
  const left = clip(clip(inner, (p) => -0.5 - p[0]), (p) => (p[1] - armHigh) + (-p[0] - 1.3) * 1.3 + 0.2);
  const lower: P2[] = [[-2.75, 9.1], [-0.5, 9.1], [-0.5, 11.45], [-1.15, armLow], [-2.75, armLow]];
  const entry = rect(-2.75, y0, -0.55, 7.05);
  return { left, lower, entry, all: [left, lower, entry].flatMap((loop) => [loop, mirrored(loop)]) };
}

/** The great window in the form of a cross, over the two doors. */
function portal(kit: Kit, wall: Frame) {
  const [y0, armLow, armHigh] = [3.3, 12.55, 13.5];
  const outer = arch(0, 12, 6.8, 5.9, "pointed", kit.sides(26));
  const frame: P2[] = [[-4.05, y0 - 0.2], ...outer, [4.05, y0 - 0.2]];
  const { left, lower, entry, all: holes } = lights(kit);
  if (kit.far) {
    kit.panel(wall, frame, smooth, 0.06);
    holes.forEach((loop, i) => kit.panel(wall, loop, i > 3 ? bronze : leads, 0.1));
    kit.panel(wall, rect(-4.1, armLow, 4.1, armHigh), smooth, 0.12);
    return;
  }
  kit.slab(wall, frame, 0, 0.14, smooth, { holes, bevel: 0.03 });
  for (const s of [-1, 1]) {
    const turn = (loop: P2[]) => (s < 0 ? loop : mirrored(loop));
    const turned = ([a, b]: P2): P2 => [-s * a, b];
    for (const loop of [left, lower]) {
      kit.rim(wall, turn(loop), -0.35, 0, smooth, { inward: true });
      kit.panel(wall, turn(loop), leads, -0.35);
      kit.panel(wall, turn(loop), lead, -0.3, [inset(turn(loop), 0.07)]);
    }
    // Leads run out from the heart of the cross like rays.
    const rays: [P2, P2][] = [
      [[-1.3, 13.6], [-2.35, 14.9]], [[-1.1, 13.9], [-1.65, 15.9]], [[-0.8, 14.3], [-0.95, 16.3]], [[-1.3, 13.6], [-2.6, 13.95]], [[-2.35, 14.9], [-1.0, 15.1]], [[-1.0, 15.1], [-0.5, 14.8]], [[-1.65, 15.9], [-0.5, 15.5]],
      [[-0.95, 12.1], [-2.75, 9.6]], [[-0.8, 11.8], [-1.7, 9.1]], [[-1.15, 12.5], [-2.75, 11.4]], [[-2.75, 10.5], [-1.95, 10.7]], [[-1.95, 10.7], [-1.3, 10.3]], [[-1.3, 10.3], [-0.5, 10.5]], [[-2.2, 12.5], [-1.95, 11.9]], [[-1.95, 11.9], [-2.75, 11.4]],
    ];
    if (kit.fine) for (const [p, q] of rays) bar(kit, wall, turned(p), turned(q), 0.05, -0.29, lead);
    // The doors with their wrought screens.
    const [a, w] = [s * 1.65, 2.2];
    kit.rim(wall, turn(entry), -0.55, 0, smooth, { inward: true });
    door(kit, wall, a, y0, w, 2.85, -0.55, { wood: bronze, panels: 0, lights: 0.88, glass: dusk });
    kit.glazing(wall, rect(a - w / 2, 6.15, a + w / 2, 7.05), -0.55, { glass: dusk, frame: bronze, columns: 2 });
    if (kit.fine)
      for (const e of [-0.51, 0.51])
        for (const [y, r] of [[3.95, 0.3], [4.65, 0.3], [5.35, 0.3], [6.6, 0.26]]) {
          kit.band(wall, circle(a + e, y, r, 18), -0.04, 0, -0.52, -0.47, lead, { closed: true });
          kit.band(wall, circle(a + e, y, r * 0.42, 12), -0.03, 0, -0.52, -0.47, lead, { closed: true });
          for (const [x, z] of [[r, 0], [0, r]]) bar(kit, wall, [a + e - x, y - z], [a + e + x, y + z], 0.03, -0.47, lead);
        }
    // A blind arcade under the windows.
    for (let i = 0; i < 8; i++) {
      const m = s * (0.72 + i * 0.27);
      kit.panel(wall, arch(m, 7.5, 0.17, 1.15, "pointed", 6), ["limestone", "#77756f"], 0.146);
    }
  }
  const sharp = (l: number, r: number, b: number, t: number): P2[] => [[l, (b + t) / 2], [l + 0.28, b + 0.1], [l + 0.7, b], [r - 0.7, b], [r - 0.28, b + 0.1], [r, (b + t) / 2], [r - 0.28, t - 0.1], [r - 0.7, t], [l + 0.7, t], [l + 0.28, t - 0.1]];
  kit.slab(wall, sharp(-4.25, 4.25, armLow, armHigh), 0, 0.3, smooth);
  kit.slab(wall, [[-0.5, y0], [0.5, y0], [0.5, 17.6], [0.38, 18.25], [0, 18.65], [-0.38, 18.25], [-0.5, 17.6]], 0, 0.34, smooth);
  kit.slab(wall, [[0, 11.3], [1.15, armLow], [0.95, 13.4], [0.5, 14.5], [-0.5, 14.5], [-0.95, 13.4], [-1.15, armLow]], 0, 0.32, smooth);
}

function front(kit: Kit) {
  const wall = facing(0, 0),
    [w, shoulder] = [8.6, 16.75];
  const [a, top] = [6.45, 23.3];
  const outline: P2[] = [[-w, low], [w, low], [w, shoulder], [a, shoulder], [0, top], [-a, shoulder], [-w, shoulder]];
  kit.panel(wall, outline, rock, 0, kit.far ? [] : lights(kit).all);
  kit.panel(facing(0, -0.7, 180), outline, rock);
  for (const s of [-1, 1]) kit.panel(facing(s * w, 0, s * 90), rect(s > 0 ? 0 : -0.7, 8, s > 0 ? 0.7 : 0, shoulder), rock);
  const edge: P2[] = [[-w - 0.25, shoulder], [-a, shoulder], [0, top], [a, shoulder], [w + 0.25, shoulder]];
  for (let i = 0; i + 1 < edge.length; i++) {
    const [[p, y], [q, z]] = [edge[i], edge[i + 1]];
    kit.slab(wall, [[p, y - 0.22], [q, z - 0.22], [q, z + 0.12], [p, y + 0.12]], -0.95, 0.22, trim, { bevel: 0, back: true });
  }
  for (const m of [-5.4, 5.4]) lancets(kit, wall, [m], 5.25, 0.52, 2.35, 0.38);
  strip(kit, wall, -w, low, w, 3.29, 0.1, footing);
  for (const [l, r] of [[-w, -4.02], [4.02, w]]) strip(kit, wall, l, 3.9, r, 4.25, 0.05, smooth);
  portal(kit, wall);
  // Two flights between low walls, with a landing halfway.
  terrace(kit, [-7.7, 0, 7.4, 4.6], 1.9, 14, 0.17, 0.3, steps, [0, 0]);
  terrace(kit, [-3.9, 0, 3.9, 0.9], 3.3, 8, 0.175, 0.32, steps, [0.55, 0.55]);
  for (const u of [-8, 7.7]) {
    box(kit, [u, low, 2.45], [0.6, 4.4, 4.9], smooth);
    box(kit, [u, low, 6.4], [0.6, 3.1, 3], smooth);
    box(kit, [u, low, 8.5], [0.6, 2, 1.3], smooth);
  }
  for (const u of [-4.6, 4.6]) box(kit, [u, 1.7, 5], [1.7, 1.1, 1.3], smooth);
  for (const u of [-0.45, 0.45]) handrail(kit, [[u, 3.3, 0.7], [u, 3.3, 0.95], [u, 1.9, 3.5], [u, 1.9, 4.6], [u, -0.45, 8.8]], 0.95, iron, { every: 1.4 });
}

/** Where the pleats of the tower lie across a side: a share of half its width, and how far they stand out. */
const pleats: P2[] = [[-1, 0], [-0.58, 0], [-0.48, 0.3], [-0.3, 0.3], [-0.2, 0.02], [-0.09, 0.3], [0.09, 0.3], [0.2, 0.02], [0.3, 0.3], [0.48, 0.3], [0.58, 0]];
const [tu, tv] = [11.4, -3.2];
const pleated = (w: number, deep = 1): P2[] =>
  [0, 90, 180, 270].flatMap((turn) => {
    const wall = facing(tu, tv, turn);
    return pleats.map(([a, d]): P2 => {
      const [u, , v] = wall.at(a * w, 0, w + d * deep);
      return [u, v];
    });
  });

function tower(kit: Kit) {
  const [foot, ledge, spring, tip] = [4.05, 9.9, 24.7, 40.9];
  const w = 3.5;
  for (const turn of [0, 90, 180, 270]) {
    const wall = facing(tu, tv, turn).move(0, 0, foot - 0.45);
    kit.panel(wall, rect(-foot + 0.45, low, foot - 0.45, ledge), rock);
    for (const s of [-1, 1]) {
      const a = s * (foot - 0.95);
      strip(kit, wall, Math.min(a - s * 0.95, a + s * 0.95), low, Math.max(a - s * 0.95, a + s * 0.95), 8.85, 0.45, rock);
      strip(kit, wall, Math.min(a - s * 0.95, a + s * 0.95), low, Math.max(a - s * 0.95, a + s * 0.95), 2.1, 0.6, footing);
      for (const [y, h, d, e] of [[8.85, 0.45, 0.52, 0.3], [9.3, 0.4, 0.34, 0.1]]) {
        const [l, r] = [Math.min(a - s, a + s), Math.max(a - s, a + s)];
        kit.face([wall.at(l, y, d), wall.at(r, y, d), wall.at(r, y + h, e), wall.at(l, y + h, e)], smooth);
        for (const q of [l, r]) {
          const side = [wall.at(q, y, 0), wall.at(q, y, d), wall.at(q, y + h, e), wall.at(q, y + h, 0)];
          kit.face(q === l ? side : side.reverse(), smooth);
        }
      }
    }
    strip(kit, wall, -2.1, 4, 2.1, 4.35, 0.08, smooth);
    strip(kit, wall, -2.1, low, 2.1, 2.1, 0.15, footing);
    lancets(kit, wall, [-1.35, 0, 1.35], 5.2, 0.56, 2.75, 0.36);
  }
  // A copper skirt between the wide foot and the shaft.
  const skirt = plot(tu - foot - 0.15, tv - foot - 0.15, tu + foot + 0.15, tv + foot + 0.15);
  kit.course(skirt, 9.62, [[-0.5, 0], [0, 0], [0.05, 0.12], [0.05, 0.3]], trim, { closed: true });
  tiers(kit, [{ y: 9.92, plan: shrunk(skirt, -0.05) }, { y: 10.35, plan: plot(tu - w, tv - w, tu + w, tv + w) }], trim, { lid: false });
  const plan = pleated(w);
  plan.forEach((p, i) => {
    const q = plan[(i + 1) % plan.length],
      side = between(p, q),
      stone = i % 11 === 0 || i % 11 === 10 ? rock : smooth;
    kit.panel(side, rect(0, ledge, reach(p, q), spring), stone);
  });
  for (const turn of [0, 90, 180, 270]) {
    const wall = facing(tu, tv, turn).move(0, 0, w + 0.3);
    for (const y of [13, 18.6]) {
      kit.panel(wall, arch(0, y, 0.46, 2, "pointed", 8), dusk, 0.02);
      if (kit.fine) kit.band(wall, arch(0, y, 0.46, 2, "pointed", 8), 0.02, 0.09, 0, 0.05, smooth);
    }
  }
  kit.course(plan, spring - 0.75, [[0, 0], [0.12, 0.1], [0.12, 0.3], [0.2, 0.4], [0.2, 0.62]], smooth, { closed: true });
  kit.course(plan, spring - 0.13, [[0.12, 0], [0.22, 0.05], [0.22, 0.25], [0, 0.36]], trim, { closed: true });
  // The dome is a pointed vault whose pleats run together at the tip.
  const shape: P2[] = [[0, 0.99], [0.12, 1.01], [0.25, 0.995], [0.38, 0.955], [0.5, 0.885], [0.62, 0.785], [0.73, 0.66], [0.83, 0.51], [0.91, 0.345], [0.965, 0.195], [1, 0.015]];
  const width = (t: number) => {
    const i = Math.max(1, shape.findIndex(([s]) => s >= t)),
      [[s0, a], [s1, b]] = [shape[i - 1], shape[i]];
    const slope = (k: number) => {
      const [p, q] = [shape[Math.max(0, k - 1)], shape[Math.min(shape.length - 1, k + 1)]];
      return (q[1] - p[1]) / (q[0] - p[0]);
    };
    const x = (t - s0) / (s1 - s0),
      l = s1 - s0;
    return w * (a * (1 + 2 * x) * (1 - x) ** 2 + slope(i - 1) * l * x * (1 - x) ** 2 + b * x * x * (3 - 2 * x) + slope(i) * l * x * x * (x - 1));
  };
  const rows = kit.fine ? 26 : kit.far ? 7 : 13;
  const height = (k: number) => spring + (tip - spring) * (k / rows);
  const rings = Array.from({ length: rows + 1 }, (_, k) => {
    const s = width(k / rows);
    return pleated(s, 0.95 * Math.min(1, (s / w) * 1.05));
  });
  const n = rings[0].length;
  const normal = (k: number, i: number): P3 => {
    const [a, b] = [rings[Math.max(0, k - 1)], rings[Math.min(rows, k + 1)]],
      rise = height(Math.min(rows, k + 1)) - height(Math.max(0, k - 1)),
      j = (i + 1) % n,
      r = rings[Math.min(k, rows - 1)];
    const along: P3 = [r[j][0] - r[i][0], 0, r[j][1] - r[i][1]],
      up: P3 = [(b[i][0] + b[j][0] - a[i][0] - a[j][0]) / 2, rise, (b[i][1] + b[j][1] - a[i][1] - a[j][1]) / 2];
    const c: P3 = [along[1] * up[2] - along[2] * up[1], along[2] * up[0] - along[0] * up[2], along[0] * up[1] - along[1] * up[0]],
      l = Math.hypot(...c) || 1;
    return [c[0] / l, c[1] / l, c[2] / l];
  };
  for (let k = 0; k < rows; k++)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n,
        [a, b] = [rings[k], rings[k + 1]],
        [y, z] = [height(k), height(k + 1)],
        l = reach(a[i], a[j]);
      kit.quad(
        [[a[i][0], y, a[i][1]], [a[j][0], y, a[j][1]], [b[j][0], z, b[j][1]], [b[i][0], z, b[i][1]]],
        [normal(k, i), normal(k, i), normal(k + 1, i), normal(k + 1, i)],
        [[i * 0.7, y], [i * 0.7 + l, y], [i * 0.7 + l, z], [i * 0.7, z]],
        sheet,
      );
    }
  // Three openings on every side, each with a post of stone behind it.
  for (const turn of [0, 90, 180, 270]) {
    const wall = facing(tu, tv, turn).move(0, 0, w * 1.01 + 0.3);
    for (const a of [-1.37, 0, 1.37]) {
      const loop = arch(a, spring + 0.25, 0.68, 3.3, "pointed", kit.sides(12));
      if (kit.far) {
        kit.panel(wall, loop, night, 0.03);
        continue;
      }
      kit.panel(wall, loop, night, 0.012);
      strip(kit, wall, a - 0.17, spring + 0.25, a + 0.17, spring + 2.6, 0.05, smooth, 0.013);
      kit.band(wall, loop, 0, 0.09, -0.12, 0.1, sheet, { bevel: 0.01 });
    }
  }
  if (!kit.far) kit.lathe([tu, tip - 0.15, tv], [[0.22, 0], [0.28, 0.2], [0.14, 0.45], [0.06, 0.6]], 10, trim);
  cross(kit, facing(tu, tv, 0, tip + 0.2), 2.7, eaves, { t: 0.1, span: 1.35, at: 0.72, flare: 0.5 });
}

/** The high nave with its gabled windows, its round end and its needle. */
function nave(kit: Kit) {
  const back = -58,
    bays = [-15.4, -20.7, -26, -31.3, -36.6, -41.9, -47.2];
  const [wide, peak] = [1.25, 15.85];
  for (const s of [-1, 1]) {
    const wall = facing(s * half, 0, s * 90),
      at = (v: number) => -s * v;
    const [l, r] = [at(-0.3), at(back)].sort((a, b) => a - b);
    kit.panel(wall, rect(l, 8, r, eave), rock);
    const flip = (list: P3[]) => (s > 0 ? list : list.reverse());
    const over = 0.35;
    kit.face(flip([[s * (half + over), eave - over * pitch, -0.6], [s * (half + over), eave - over * pitch, end], [0, ridge, end], [0, ridge, -0.6]]), sheet);
    const edge: P2[] = [[s * half, -0.6], [s * half, back]];
    kit.course(s > 0 ? edge : edge.reverse(), eave - over * pitch - 0.22, [[0, 0], [over - 0.02, 0], [over + 0.04, 0.24]], eaves);
    for (const v of bays) {
      const a = at(v);
      // The wall rises into a small gable with a roof of its own.
      const d = 0.4;
      const y0 = eave - 0.35;
      kit.slab(wall, [[a - wide, 11], [a + wide, 11], [a + wide, y0], [a, peak - 0.2], [a - wide, y0]], 0, d, rock, { bevel: 0 });
      if (kit.far) kit.panel(wall, arch(a, 11.3, 0.6, 3.3, "pointed", 4), leads, d + 0.03);
      else lancets(kit, wall.move(0, 0, d), [a], 11.2, 0.62, 3.4, 0.25);
      if (!kit.far) for (const k of [-1.75, 1.75]) lancets(kit, wall, [a + k], 11.2, 0.5, 2.1, 0.22);
      for (const e of [-1, 1]) {
        const deep = (y: number) => -(y - eave) / pitch;
        const slope = [wall.at(a, peak, d + 0.12), wall.at(a, peak, deep(peak)), wall.at(a + e * (wide + 0.3), eave - 0.33, 0.33), wall.at(a + e * (wide + 0.3), eave - 0.5, d + 0.12)];
        kit.face(e > 0 ? slope.reverse() : slope, sheet);
        kit.slab(wall, e > 0 ? [[a, peak - 0.24], [a + wide + 0.3, eave - 0.74], [a + wide + 0.3, eave - 0.5], [a, peak]] : [[a - wide - 0.3, eave - 0.74], [a, peak - 0.24], [a, peak], [a - wide - 0.3, eave - 0.5]], d - 0.02, d + 0.13, eaves, { bevel: 0 });
      }
    }
    if (!kit.far) {
      lancets(kit, wall, [at(-10), at(-11.2)].sort((p, q) => p - q), 11.2, 0.5, 2.1, 0.22);
      // Small triangular vents high on the roof.
      for (const v of [-12.8, -23.3, -33.9, -44.6]) {
        const [u, y] = [6, ridge - 6 * pitch];
        const p = (du: number, dy: number, dv: number): P3 => [s * (u + du), y + dy, v + dv];
        kit.face(flip([p(0.35, -0.38, 0.75), p(0.35, -0.38, -0.75), p(0.3, 0.45, 0)]), night);
        for (const e of [-1, 1]) {
          const leaf = [p(0.42, -0.42, e * 0.85), p(-0.5, 0.52, 0), p(0.36, 0.52, 0)];
          kit.face(e * s > 0 ? leaf : leaf.reverse(), sheet);
        }
      }
    }
    // The aisle with its lower roof.
    const out = 12.6,
      top = 8.3;
    const low1: P2 = s > 0 ? [-7.2, -37.8] : [-12.9, -36.5];
    const aisle = facing(s * out, 0, s * 90);
    const [p, q] = low1.map(at).sort((a, b) => a - b);
    kit.panel(aisle, rect(p, low, q, top), rock);
    strip(kit, aisle, p, low, q, 0.7, 0.1, footing);
    strip(kit, aisle, p, 4.3, q, 4.65, 0.05, smooth);
    kit.face(flip([[s * (out + 0.3), top - 0.1, low1[0]], [s * (out + 0.3), top - 0.1, low1[1]], [s * half, 9.6, low1[1]], [s * half, 9.6, low1[0]]]), sheet);
    const lip: P2[] = [[s * out, low1[0]], [s * out, low1[1]]];
    kit.course(s > 0 ? lip : lip.reverse(), top - 0.32, [[0, 0], [0.28, 0], [0.34, 0.22]], eaves);
    if (!kit.far) {
      for (const v of s > 0 ? [-10.4, -32] : [-16, -32]) lancets(kit, aisle, [at(v) - 0.5, at(v) + 0.5], 5.1, 0.56, 2, 0.28);
      for (const v of [-16, -21.4, -26.8, -32]) {
        const a = at(v);
        if (v === -21.4 || v === -26.8 || (s > 0 && v === -16)) strip(kit, aisle, a - 0.25, 5.2, a + 0.25, 6.4, 0.05, smooth);
        for (const k of [-0.8, 0.8]) {
          const loop = rect(a + k - 0.5, 1.5, a + k + 0.5, 3.6);
          kit.panel(aisle, loop, dusk, 0.02);
          kit.slab(aisle, rect(a + k - 0.62, 1.35, a + k + 0.62, 3.8), 0, 0.05, smooth, { holes: [loop], bevel: 0 });
          if (kit.fine) for (const x of [-0.25, 0, 0.25]) strip(kit, aisle, a + k + x - 0.015, 1.5, a + k + x + 0.015, 3.6, 0.04, iron, 0.02);
        }
      }
    }
  }
  // The round end: wall, roof and tall windows.
  const [r, y] = [10.3, ridge - 10.66 * pitch],
    n = kit.far ? 6 : kit.fine ? 26 : 14;
  kit.lathe([0, 0, end], [[r, low], [r, y]], n, rock, { from: 90, to: 270, soft: false });
  kit.lathe([0, 0, end], [[r - 0.02, y - 0.24], [r + 0.32, y - 0.24], [r + 0.36, y]], n, eaves, { from: 90, to: 270, soft: false });
  kit.lathe([0, 0, end], [[r + 0.36, y], [0, ridge]], n, sheet, { from: 90, to: 270 });
  for (const s of [-1, 1]) {
    const flip = (list: P3[]) => (s > 0 ? list : list.reverse());
    kit.face(flip([[s * (r + 0.36), y, back + 3], [s * (r + 0.36), y, end], [s * half, eave, end], [s * half, eave, back + 3]]), sheet);
    kit.panel(facing(s * r, 0, s * 90), rect(...(s > 0 ? [-back - 3, low, -end, y] : [end, low, back + 3, y]) as [number, number, number, number]), rock);
    kit.panel(facing(0, back + 3), rect(...(s > 0 ? [half, 9, r, y] : [-r, 9, -half, y]) as [number, number, number, number]), rock);
  }
  if (!kit.far) for (const t of [130, 180, 230]) lancets(kit, facing(0, end, t).move(0, 0, r + 0.02), [0], 5.4, 1.1, 5, 0.4);
  const [u, v] = [0, -53];
  const eight = (w: number): P2[] => Array.from({ length: 8 }, (_, i): P2 => [u + w * Math.sin(((22.5 - i * -45) * Math.PI) / 180), v + w * Math.cos(((22.5 - i * -45) * Math.PI) / 180)]);
  tiers(kit, [{ y: 22, plan: eight(1.5) }, { y: 23.4, plan: eight(0.75) }, { y: 24, plan: eight(0.6) }, { y: 25.9, plan: eight(0.58) }], sheet, { lid: false });
  tiers(kit, [{ y: 25.9, plan: eight(0.68) }, { y: 26.4, plan: eight(0.36) }, { y: 31, plan: eight(0.05) }], sheet);
  if (!kit.far) {
    for (const t of [0, 90, 180, 270]) louvres(kit, facing(u, v, t).move(0, 0, 0.56), 0, 24.1, 0.4, 1.7, "flat", 0.02, lead, 0.24);
    // A weathercock on the needle.
    const vane = facing(u, v, 20, 31);
    for (const turn of [0, 180]) kit.slab(vane.turn(turn), (turn ? mirrored : (loop: P2[]) => loop)([[-0.3, 0.25], [0, 0.1], [0.2, 0.2], [0.24, 0.5], [0.36, 0.52], [0.22, 0.66], [0.1, 0.4], [-0.1, 0.32], [-0.36, 0.62]]), 0, 0.02, eaves, { bevel: 0 });
  }
}

/** A lower block with a flat roof whose edges slope in copper. */
function block(kit: Kit, plan: P2[], top: number, each: (wall: Frame, l: number, i: number) => void = () => {}, skip: number[] = []) {
  shell(kit, plan, low, top, rock, undefined, skip);
  plan.forEach((p, i) => {
    if (skip.includes(i)) return;
    const q = plan[(i + 1) % plan.length],
      wall = between(p, q);
    strip(kit, wall, 0, 4.5, reach(p, q), 5, 0.04, smooth);
    each(wall, reach(p, q), i);
  });
  kit.course(plan, top - 0.2, [[0, 0], [0.34, 0], [0.4, 0.24]], eaves, { closed: true });
  tiers(kit, [{ y: top + 0.04, plan: shrunk(plan, -0.4) }, { y: top + 0.55, plan: shrunk(plan, 1.1) }], sheet, { lid: false });
  kit.face(shrunk(plan, 1.1).map(([u, v]): P3 => [u, top + 0.55, v]), felt);
}

function wings(kit: Kit) {
  const top = 9.15,
    five = (m: number, step = 1.03) => [-2, -1, 0, 1, 2].map((k) => m + k * step);
  const slots = (wall: Frame, list: P2[], y: number, h: number) => list.forEach(([a, w]) => {
    kit.panel(wall, rect(a - w / 2, y, a + w / 2, y + h), dusk, 0.02);
    if (!kit.far) kit.slab(wall, rect(a - w / 2 - 0.12, y - 0.12, a + w / 2 + 0.12, y + h + 0.12), 0, 0.05, smooth, { holes: [rect(a - w / 2, y, a + w / 2, y + h)], bevel: 0 });
  });
  // Beside the choir, towards rue Bélanger.
  block(kit, plot(half, -48.7, 19.1, -37.8), top, (wall, l, i) => {
    if (i !== 1) return;
    lancets(kit, wall, [l * 0.24, l * 0.5 - 1, l * 0.5, l * 0.5 + 1, l * 0.76], 6.2, 0.52, 2.2, 0.24);
    slots(wall, [[l * 0.5 - 1, 0.42], [l * 0.5, 0.42], [l * 0.5 + 1, 0.42]], 0.6, 2.5);
    slots(wall, [[l * 0.22, 0.42], [l * 0.78, 0.42]], 1.6, 1.5);
    for (const a of [0.5, l - 0.5]) pier(kit, wall, a, 1, 6);
  }, [3]);
  block(kit, plot(half, -65.9, 19.7, -56.4), top + 0.25, (wall, l, i) => {
    if (i !== 1) return;
    lancets(kit, wall, five(l / 2), 6.2, 0.52, 2.25, 0.24);
    slots(wall, [[l / 2 - 1.75, 1.2], [l / 2, 1.2], [l / 2 + 1.75, 1.2]], 0.3, 2.9);
    for (const a of [0.55, l - 0.55]) pier(kit, wall, a, 1.1, 6);
  }, [3]);
  // The bay with the side door between them.
  const bay: P2[] = [[half, -48.7], [18.6, -48.7], [18.6, -49.3], [20.5, -51], [20.5, -54.2], [18.6, -55.8], [18.6, -56.4], [half, -56.4]];
  block(kit, bay, top + 0.35, (wall, l, i) => {
    if (i < 2 || i > 4) return;
    lancets(kit, wall, [l / 2], 5.2, i === 3 ? 1.1 : 0.8, i === 3 ? 2.6 : 2.2, 0.34);
    kit.panel(wall, rect(l / 2 - 0.55, 0, l / 2 + 0.55, 2.5), wood, 0.05);
    if (i === 3 && !kit.far) {
      door(kit, wall, l / 2, 0, 1.15, 2.4, 0.05, { wood, leaves: 1, panels: 2, lights: 0.4, glass: dusk });
      terrace(kit, [20.5, -53.6, 21.6, -51.6], 0, 2, 0.17, 0.3, steps, [0, 1]);
    }
  }, [7]);
  const hood: P2[] = [[18.6, -48.4], [20.9, -50.6], [20.9, -54.6], [18.6, -56.7]];
  for (let i = 0; i < 3; i++) {
    const wall = between(hood[i], hood[i + 1]),
      l = reach(hood[i], hood[i + 1]);
    kit.face([wall.at(0, 3, 0.75), wall.at(l, 3, 0.75), wall.at(l, 3.75, -0.42), wall.at(0, 3.75, -0.42)], sheet);
    kit.panel(wall, rect(0, 2.85, l, 3), trim, 0.75);
    kit.face([wall.at(0, 2.85, -0.3), wall.at(l, 2.85, -0.3), wall.at(l, 2.85, 0.75), wall.at(0, 2.85, 0.75)], trim);
  }
  // The same on the side of the garden, with fewer windows.
  block(kit, plot(-16.6, -49.5, -half, -36.5), top, (wall, l, i) => {
    if (i !== 3 && i !== 0) return;
    if (i === 3) lancets(kit, wall, five(l / 2), 6.2, 0.52, 2.2, 0.24);
    slots(wall, [[l * 0.3, 1], [l * 0.7, 1]], 0.8, 2);
  }, [1]);
  block(kit, plot(-18.2, -66.2, -half, -49.5), top + 0.25, (wall, l, i) => {
    if (i === 3) lancets(kit, wall, five(l / 2), 6.2, 0.52, 2.2, 0.24);
    if (i > 1) slots(wall, [[l * 0.2, 1], [l * 0.5, 1], [l * 0.8, 1]], 0.8, 2);
  }, [1]);
  box(kit, [-12.3, 9, -56.8], [1.5, 12.4, 1.2], rock, { bevel: 0 });
  box(kit, [-12.3, 21.4, -56.8], [1.75, 0.3, 1.45], smooth, { under: true });

  // The chapel left of the front, with a hipped copper roof.
  const [l, r, f, b] = [-17.6, -8.5, -0.05, -7.4];
  shell(kit, plot(l, b, r, f), low, 9.3, rock, undefined, [1]);
  hipped(kit, [l, b, r, f], 9.4, 0.88, sheet, eaves, { over: 0.35, gable: ["right"] });
  const chapel = facing((l + r) / 2, f);
  lancets(kit, chapel, [-1.1, 0.25, 1.6], 5, 0.62, 2.9, 0.36);
  for (const a of [l + 0.6, r - 1]) pier(kit, facing(0, f), a, 1.15, 8.8, 0.4);
  strip(kit, facing(0, f), l, 3.9, r, 4.25, 0.05, smooth);
  strip(kit, facing(0, f), l, low, r, 2.7, 0.08, footing);
  pier(kit, between([l, b], [l, f]), 6.7, 1.15, 8.8, 0.4);
  const behind = plot(-17.6, -12.9, -8.7, -7.4);
  shell(kit, behind, low, 9, rock, undefined, [0]);
  flatRoof(kit, behind, 9.1, felt, trim, { parapet: 0.15 });

  // The stone link to the presbytery, with its door under a bay of windows.
  const link = plot(-22.6, -6.2, -17.6, 1.4);
  shell(kit, link, low, 8.9, rock, undefined, [1]);
  hipped(kit, [-22.6, -6.2, -17.6, 1.4], 9, 0.45, sheet, eaves, { over: 0.35, gable: ["left"] });
  const wall = facing(-20.1, 1.4);
  strip(kit, wall, -1.7, low, 1.5, 8.9, 0.7, rock);
  const step = wall.move(0, 0, 0.7);
  hipped(kit, [-21.8, 1.2, -18.6, 2.1], 9, 0.8, sheet, eaves, { over: 0.3 });
  const pane = { frame: ["paint", "#4a3b34"] as Finish, glass: dusk };
  masonry(kit, step, rect(-1.7, low, 1.5, 8.9), rock, [
    { at: [-0.1, 5.7, 2.6, 1.9], leaves: 4, rows: 2 },
    { at: [-0.1, 1.9, 1.05, 2.3], transom: 0.3, door: { leaves: 1, wood, lights: 0.55, panels: 1, glass: dusk } },
    { at: [-1.15, 2.6, 0.5, 1.5] },
    { at: [0.95, 2.6, 0.5, 1.5] },
  ], { ...pane, sill: smooth, lintel: smooth, depth: 0.18 });
  terrace(kit, [-21, 2.1, -19.4, 2.9], 1.85, 13, 0.18, 0.26, steps, [0, 0]);
}

/** The presbytery: brown brick over a stone storey, with a gallery along the front. */
function presbytery(kit: Kit) {
  const [l, r, b, f] = [-43.8, -22.6, -6.5, 7.1],
    top = 10.2;
  const plan = plot(l, b, r, f);
  const dressing = { frame: ["paint", "#5a4a40"] as Finish, glass: ["glass", "#414b50"] as Finish, sill: smooth, lintel: smooth, depth: 0.2 };
  plan.forEach((p, i) => {
    const q = plan[(i + 1) % 4],
      wall = between(p, q),
      w = reach(p, q),
      n = i % 2 ? 4 : 7;
    const middles = Array.from({ length: n }, (_, k) => (w * (k + 0.5)) / n);
    const list = middles.flatMap((a, k): Light[] => [
      { at: [a, 5.6, 1.3, 2.35], head: "segment", rows: 3 },
      !i && k === 4 ? { at: [a, 1.45, 1.25, 2.9], transom: 0.55, door: { leaves: 1, wood, lights: 0.4, panels: 2 } } : { at: [a, 1.9, 1.3, 2.4], rows: 2 },
      { at: [a, -0.4, 1.2, 1], bare: true },
    ]);
    masonry(kit, wall, rect(0, 0.95, w, top), brown, list.filter((o) => o.at[1] > 0.95), dressing);
    masonry(kit, wall.move(0, 0, 0.05), rect(-0.05, low, w + 0.05, 0.95), rock, list.filter((o) => o.at[1] < 0.95), { ...dressing, sill: undefined, lintel: undefined });
    strip(kit, wall, 0, 0.95, w, 1.2, 0.12, smooth);
    if (!kit.far) {
      strip(kit, wall, 0.2, 9.05, w - 0.2, 9.2, 0.3, ["brick", "#574539"]);
      const count = Math.round(w / 0.5);
      for (let k = 0; k < count; k++) kit.block(wall, 0.45 + ((w - 0.9) * (k + 0.5)) / count, 0.2, 8.75, 9.05, 0, 0.26, ["brick", "#574539"], 0);
      for (const a of middles) for (const s of [-1, 1]) strip(kit, wall, a + s * 0.76 - 0.13, 7.35, a + s * 0.76 + 0.13, 7.8, 0.05, smooth);
    }
  });
  flatRoof(kit, plan, top, felt, ["metal", "#5b4a40"], { parapet: 0.55 });
  for (const u of [r - 0.8, l + 0.9]) box(kit, [u, 9.6, 6.2], [1.5, 1.5, 0.7], brown, { top: smooth });
  box(kit, [r - 1.2, 9.6, -3], [1.6, 2.6, 0.9], brown, { top: smooth });
  // The gallery and its roof.
  const wall = facing((l + r) / 2, f),
    half = 8.6;
  if (kit.far) {
    strip(kit, wall, -half, 5.05, half, 5.35, 1.9, paint);
    strip(kit, wall, -half, 1.1, half, 1.35, 1.9, paint);
    return;
  }
  balcony(kit, wall, 0, 1.4, half * 2, 1.9, paint, iron, { h: 0.95, thick: 0.28, every: 0.16, gap: [1.9, 3.4] });
  kit.slab(wall, rect(-half - 0.2, 4.9, half + 0.2, 5.3), 0, 2.15, paint, { bevel: 0.02 });
  for (const [y, up] of [[5.3, true], [4.9, false]] as const) {
    const lid = [wall.at(-half - 0.2, y, 2.15), wall.at(half + 0.2, y, 2.15), wall.at(half + 0.2, y, 0), wall.at(-half - 0.2, y, 0)];
    kit.face(up ? lid : lid.reverse(), up ? felt : paint);
  }
  for (let i = 0; i < 6; i++) {
    const a = -half + 0.15 + ((half * 2 - 0.3) * i) / 5;
    kit.block(wall, a, 0.09, 1.4, 4.9, 1.7, 1.79, iron, 0);
    kit.block(wall, a + (i < 3 ? 0.35 : -0.35), 0.05, 1.4, 4.9, 1.72, 1.77, iron, 0);
    box(kit, wall.at(a, low, 1.6), [0.6, 3.1, 0.6], rock);
  }
  terrace(kit, [(l + r) / 2 + 1.95, f + 1.9, (l + r) / 2 + 3.35, f + 2.1], 1.38, 11, 0.18, 0.27, steps, [0, 0]);
}

export const arsene: Site = {
  name: "Église Saint-Arsène",
  roofs: [191],
  origin: [-862.36, -199.08],
  degrees: -57.8,
  radius: 73,
  build(kit) {
    front(kit);
    tower(kit);
    nave(kit);
    wings(kit);
    presbytery(kit);
  },
};
