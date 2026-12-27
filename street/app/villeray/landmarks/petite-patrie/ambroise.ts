import type { Site } from "../index.ts";
import { arch, between, circle, facing, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "../kit.ts";
import { facade, strip } from "../frontage.ts";
import { box, column, cross, door, flatRoof, handrail, hipped, louvres, plot, shell, splay, steps, tiers } from "../parts.ts";
import { arcade, blocks, hood, light, lozenge, terrace } from "./trim.ts";

const brick: Finish = ["brick", "#5f5346"];
const dark: Finish = ["brick", "#453a32"];
const mended: Finish = ["yellowbrick", "#8f8069"];
const white: Finish = ["limestone", "#bcbab4"];
const grey: Finish = ["limestone", "#8f918b"];
const carved: Finish = ["limestone", "#6a6c66"];
const footing: Finish = ["ashlar", "#adaca6"];
const granite: Finish = ["limestone", "#646565"];
const copper: Finish = ["patina", "#4f8871"];
const sheet: Finish = ["copper", "#6b9d89"];
const shingles: Finish = ["shingle", "#46564c"];
const felt: Finish = ["gravel", "#6d6b68"];
const marble: Finish = ["limestone", "#2e4539"];
const vein: Finish = ["paint", "#6d8a79"];
const oak: Finish = ["boards", "#3b2019"];
const pane: Finish = ["leaded", "#54656c"];
const dusk: Finish = ["glass", "#242b2f"];
const bars: Finish = ["paint", "#2a2d2d"];
const sash: Finish = ["paint", "#b9bbb6"];
const iron: Finish = ["metal", "#1f2422"];
const gold: Finish = ["gilt", "#b58a35"];

/** Half the width of the nave with its high walls, and of the aisles beside it. */
const [nave, aisle, back] = [9.5, 11.35, -35.2];
const floor = 1.05;
const gable: P2[] = [[nave, 22.55], [6.5, 22.55], [0, 25.1], [-6.5, 22.55], [-nave, 22.55]];

/** A bishop between two houses, in gold, red and white glass. */
function mosaic(kit: Kit, wall: Frame, r: number, y: number, d: number) {
  const field = arch(0, y, r * 2, r, "round", kit.sides(24));
  kit.panel(wall, field, gold, d);
  if (kit.far) return;
  const put = (f: Finish, loop: P2[], k: number) => kit.panel(wall, loop.map(([p, q]): P2 => [p * r, y + q * r]), f, d + 0.004 * k);
  const red: Finish = ["paint", "#7c2b22"],
    robe: Finish = ["paint", "#c7bda9"],
    plum: Finish = ["paint", "#4b3140"],
    skin: Finish = ["paint", "#9b6a4c"],
    blue: Finish = ["paint", "#4f6a80"];
  put(plum, [[-0.94, 0.02], [-0.42, 0.02], [-0.46, 0.3], [-0.62, 0.5], [-0.78, 0.44], [-0.88, 0.24]], 1);
  put(red, [[-0.6, 0.42], [-0.3, 0.5], [-0.34, 0.62], [-0.5, 0.68]], 1);
  put(robe, [[0.48, 0.12], [0.84, 0.12], [0.8, 0.46], [0.68, 0.46], [0.68, 0.6], [0.58, 0.66], [0.48, 0.6]], 1);
  put(plum, [[0.54, 0.14], [0.63, 0.14], [0.63, 0.36], [0.54, 0.36]], 2);
  put(blue, circle(0, 0.66, 0.2, kit.sides(20)), 1);
  put(gold, circle(0, 0.66, 0.16, kit.sides(20)), 2);
  put(red, [[-0.38, 0.05], [0.38, 0.05], [0.34, 0.36], [0.16, 0.5], [-0.16, 0.5], [-0.34, 0.36]], 2);
  put(robe, [[-0.09, 0.05], [0.09, 0.05], [0.07, 0.5], [-0.07, 0.5]], 3);
  put(skin, circle(0, 0.6, 0.095, 10), 3);
  put(robe, [[-0.1, 0.66], [0.1, 0.66], [0.07, 0.78], [0, 0.88], [-0.07, 0.78]], 4);
  put(robe, [[-0.98, 0], [0.98, 0], [0.94, 0.07], [0.6, 0.05], [0.3, 0.1], [0, 0.05], [-0.3, 0.1], [-0.6, 0.05], [-0.94, 0.08]], 5);
  put(red, [[-0.98, 0], [0.98, 0], [0.97, 0.025], [-0.97, 0.025]], 6);
}

/** The white gable on two green columns over the main door. */
function portal(kit: Kit) {
  const out = 1.5,
    wall = facing(0, 0),
    front = facing(0, out);
  const [half, eave, peak, foot, r] = [3.1, 11.35, 13.15, 8.6, 2.05];
  const outline: P2[] = [[-half, foot], [-r - 0.02, foot], ...arch(0, foot, r * 2, r + 0.05, "round", kit.sides(24)).slice(1, -1), [r + 0.02, foot], [half, foot], [half, eave], [0, peak], [-half, eave]];
  kit.panel(front, outline, white);
  kit.rim(front, arch(0, foot, r * 2, r + 0.05, "round", kit.sides(24)), 0.1 - out, 0, white, { inward: true, closed: false });
  for (const s of [-1, 1]) {
    const cheek = facing(s * half, out, s * 90);
    kit.panel(cheek, rect(s > 0 ? 0 : -out, foot, s > 0 ? out : 0, eave), white);
    const soffit: P3[] = [[s * half, foot, 0], [s * half, foot, out], [s * r, foot, out], [s * r, foot, 0]];
    kit.face(s > 0 ? soffit : soffit.reverse(), white);
    // The roof of the gable with teeth below its edge.
    const edge = (a: number, y: number, v: number): P3 => [s * a, y, v];
    const slope = (peak - eave) / half,
      low = eave - slope * 0.3 + 0.32;
    const flip = (list: P3[]) => (s < 0 ? list.reverse() : list);
    kit.face(flip([edge(half + 0.3, low, out + 0.35), edge(half + 0.3, low, 0), edge(0, peak + 0.32, 0), edge(0, peak + 0.32, out + 0.35)]), copper);
    kit.face(flip([edge(half + 0.3, low - 0.34, out + 0.35), edge(half + 0.3, low, out + 0.35), edge(0, peak + 0.32, out + 0.35), edge(0, peak - 0.02, out + 0.35)]), white);
    kit.face(flip([edge(half + 0.3, low - 0.34, 0), edge(half + 0.3, low - 0.34, out + 0.35), edge(0, peak - 0.02, out + 0.35), edge(0, peak - 0.02, 0)]), white);
    kit.face(flip([edge(half + 0.3, low - 0.34, out + 0.35), edge(half + 0.3, low - 0.34, 0), edge(half + 0.3, low, 0), edge(half + 0.3, low, out + 0.35)]), white);
    if (kit.fine)
      for (let i = 0; i < 9; i++) {
        const a = 0.25 + i * 0.35;
        kit.slab(front, [[s * (a - 0.09), peak - (a - 0.09) * slope - 0.02], [s * (a - 0.09), peak - (a - 0.09) * slope - 0.2], [s * (a + 0.09), peak - (a + 0.09) * slope - 0.2], [s * (a + 0.09), peak - (a + 0.09) * slope - 0.02]], 0, 0.16, white, { bevel: 0 });
      }
    // Pedestal, shaft and carved capital.
    const [u, v] = [s * 2.62, out - 0.52];
    box(kit, [u, floor - 0.3, v], [1.3, 1.35, 1.3], white);
    box(kit, [u, floor + 1.05, v], [1.05, 0.22, 1.05], white);
    kit.lathe([u, 2.3, v], [[0.44, 0], [0.42, 0.1], [0.41, 5]], kit.sides(18), marble);
    if (!kit.far) {
      kit.lathe([u, 2.3, v], [[0.52, 0], [0.55, 0.09], [0.52, 0.18], [0.44, 0.22]], kit.sides(18), white);
      kit.lathe([u, 7.22, v], [[0.42, 0], [0.5, 0.05], [0.44, 0.12], [0.46, 0.5], [0.62, 0.95], [0.7, 1.1]], kit.sides(18), carved, { lobes: (t, y) => (y > 0.15 ? 1 + 0.12 * Math.abs(Math.sin(t * 4)) * Math.min(1, y) : 1) });
      if (kit.fine)
        for (let i = 0; i < 9; i++) {
          const t = i * 2.4,
            y = 2.75 + i * 0.5;
          const at = (dt: number, dy: number): P3 => [u + 0.43 * Math.sin(t + dt), y + dy, v + 0.43 * Math.cos(t + dt)];
          kit.tube([at(0, 0), at(0.35, 0.3), at(0.5, 0.42), at(0.95, 0.62)], 0.012, vein, 3);
        }
    }
    box(kit, [u, 8.3, v], [1.42, 0.32, 1.5], copper, { bevel: 0.04, under: true });
  }
  // The arch stands in front of the wall, which carries the picture.
  mosaic(kit, wall, r + 0.02, foot + 0.02, 0.09);
  kit.panel(front, circle(0, 11.62, 0.36, kit.sides(20)), gold, 0.012);
  if (kit.fine) {
    kit.band(front, circle(0, 11.62, 0.3, 20), 0, 0.05, 0, 0.03, bars, { closed: true });
    for (const t of [0.5, 1.571, 2.64]) kit.panel(front, [[-0.02, -0.26], [0.02, -0.26], [0.02, 0.26], [-0.02, 0.26]].map(([p, q]): P2 => [p * Math.sin(t) + q * Math.cos(t), 11.62 + q * Math.sin(t) - p * Math.cos(t)]), bars, 0.02);
  }
  cross(kit, facing(0, out + 0.1, 0, peak + 0.3), 1.05, white, { t: 0.13, flare: 0.5 });
}

function west(kit: Kit) {
  const wall = facing(0, 0);
  const r = 2.72,
    [cy, eye] = [18.1, 1.52];
  const rose = circle(0, cy, r - 0.35, kit.sides(40));
  const doors = [-4.9, 4.9];
  const slits = [-4.95, 4.95];
  facade(kit, wall, [[-nave, 0], [nave, 0], ...gable], brick, [
    { loop: rect(-1.3, 1.5, 1.3, 6.35), depth: 0.7, open: !kit.far, reveal: white, glass: oak },
    ...doors.map((a): Opening => ({ loop: rect(a - 0.86, 1.5, a + 0.86, 5.35), depth: 0.4, open: !kit.far, reveal: white, glass: oak })),
    ...slits.map((a) => light(a, 8.5, 0.66, 2, { depth: 0.3, frame: bars, glass: dusk })),
    ...(kit.far ? [] : [{ loop: rose, depth: 0, open: true }]),
  ]);
  // Stone rings lead in to the round window.
  if (kit.far) {
    kit.panel(wall, circle(0, cy, r, 12), white, 0.05);
    kit.panel(wall, circle(0, cy, eye, 10), pane, 0.08);
  } else {
    const n = kit.sides(40);
    const ring = (q: number) => [...circle(0, cy, q, n), [q, cy] as P2].reverse();
    kit.band(wall, circle(0, cy, r - 0.36, n), 0, 0.36, 0, 0.1, white, { closed: true });
    splay(kit, wall, ring(r - 0.36), 0.1, ring(eye + 0.32), -0.35, white);
    splay(kit, wall, ring(eye + 0.32), -0.35, ring(eye), -0.6, white);
    kit.panel(wall, circle(0, cy, eye, n), pane, -0.6);
    if (kit.fine) {
      for (let i = 0; i < 24; i++) {
        const t = (i / 24) * Math.PI * 2,
          [x, y] = [Math.cos(t), Math.sin(t)];
        kit.panel(wall, ([[2.4, -0.01], [2.7, -0.01], [2.7, 0.01], [2.4, 0.01]] as P2[]).map(([p, q]): P2 => [p * x - q * y, cy + p * y + q * x]), grey, 0.104);
      }
    }
    const bar = (l: number, b: number, q: number, t: number) => kit.slab(wall, rect(l, cy + b, q, cy + t), -0.6, -0.5, bars, { bevel: 0 });
    for (const p of [-0.72, 0.72]) {
      const reach = Math.sqrt(eye * eye - p * p) - 0.02;
      bar(p - 0.04, -reach, p + 0.04, reach);
      bar(-reach, p - 0.04, reach, p + 0.04);
    }
    bar(-0.03, -eye, 0.03, eye);
    bar(-eye, -0.03, eye, 0.03);
    kit.band(wall, circle(0, cy, 0.72, kit.sides(28)), -0.09, 0, -0.6, -0.49, bars, { closed: true });
    kit.band(wall, circle(0, cy, eye, n), -0.1, 0, -0.6, -0.48, bars, { closed: true });
  }
  // The signs of the four evangelists.
  if (!kit.far)
    for (const [s, y] of [[-1, 20.85], [1, 20.85], [-1, 15.4], [1, 15.4]]) {
      const a = s * 2.7;
      kit.slab(wall, [[a - 0.32, y], [a, y - 0.5], [a + 0.32, y], [a + 0.36, y + 0.42], [a - 0.36, y + 0.42]], 0, 0.22, carved, { bevel: 0.08 });
      kit.lathe(wall.at(a, y + 0.2, 0.24), [[0.12, 0], [0.18, 0.12], [0.12, 0.28], [0, 0.32]], 8, carved);
      for (const t of [-1, 1]) kit.slab(wall, [[a + t * 0.12, y - 0.1], [a + t * 0.42, y + 0.15], [a + t * 0.4, y + 0.6], [a + t * 0.16, y + 0.3]], 0.05, 0.28, carved, { bevel: 0.05 });
    }
  // Piers at the corners carry two copper ledges.
  for (const s of [-1, 1]) {
    const a = s * 7.95;
    for (const [top, w, out] of [[16.7, 2.2, 0.55], [18.6, 2.02, 0.28]]) {
      strip(kit, wall, a - w / 2, 0, a + w / 2, top, out, brick);
      const lid = [wall.at(a - w / 2 - 0.05, top, out + 0.08), wall.at(a + w / 2 + 0.05, top, out + 0.08), wall.at(a + w / 2 + 0.05, top + 0.38, 0), wall.at(a - w / 2 - 0.05, top + 0.38, 0)];
      kit.face(lid, copper);
      if (!kit.far) {
        strip(kit, wall, a - w / 2 - 0.05, top - 0.12, a + w / 2 + 0.05, top, out + 0.08, copper);
        for (const e of [-1, 1]) {
          const x = a + e * (w / 2 + 0.05),
            side: P3[] = [wall.at(x, top, 0), wall.at(x, top, out + 0.08), wall.at(x, top + 0.38, 0)];
          kit.face(e < 0 ? side : side.reverse(), copper);
        }
      }
    }
    // The carved frieze between pier and canopy, with a rosette in every field.
    const [l, q] = s < 0 ? [-6.85, -2.1] : [2.1, 6.85];
    strip(kit, wall, l, 7.05, q, 8.15, 0.1, grey);
    if (kit.fine) {
      for (const y of [7.12, 8.02]) strip(kit, wall, l, y, q, y + 0.06, 0.14, grey);
      for (let i = 0; i < 6; i++) kit.slab(wall, circle(l + 0.45 + i * 0.78, 7.6, i % 2 ? 0.2 : 0.12, 14), 0.1, 0.13, carved, { bevel: 0.02 });
    }
  }
  strip(kit, wall, -2.1, 7.2, 2.1, 8.5, 0.12, carved);
  if (kit.fine) for (let i = 0; i < 7; i++) kit.slab(wall, circle(-1.68 + i * 0.56, 7.85, 0.2, 14), 0.12, 0.16, grey, { bevel: 0.02, holes: [circle(-1.68 + i * 0.56, 7.85, 0.12, 12)] });
  if (!kit.far) {
    // Marble around the main door, and thin white frames around the side doors.
    kit.slab(wall, [[-2.05, floor], [-1.3, floor], [-1.3, 6.35], [1.3, 6.35], [1.3, floor], [2.05, floor], [2.05, 7.2], [-2.05, 7.2]], 0, 0.22, white);
    strip(kit, wall, -2.15, 7.02, 2.15, 7.2, 0.34, white);
    door(kit, wall, 0, 1.5, 2.6, 4.85, -0.7, { wood: oak, panels: 4, lights: 0.24, glass: dusk });
    for (const a of doors) {
      kit.slab(wall, [[a - 1.05, 1.5], [a - 0.86, 1.5], [a - 0.86, 5.35], [a + 0.86, 5.35], [a + 0.86, 1.5], [a + 1.05, 1.5], [a + 1.05, 5.54], [a - 1.05, 5.54]], 0, 0.1, white);
      door(kit, wall, a, 1.5, 1.72, 3.85, -0.4, { wood: oak, panels: 4, lights: 0.24, glass: dusk });
      strip(kit, wall, a - 0.26, 5.85, a + 0.26, 6.36, 0.05, white);
      if (kit.fine) kit.slab(wall, circle(a, 6.1, 0.14, 12), 0.05, 0.08, grey, { bevel: 0.01 });
      steps(kit, wall, a - 1.1, a + 1.1, 1.5, 3, 0.15, 0.32, granite);
    }
    for (const a of slits) blocks(kit, wall, a, 8.5, 0.66, 2, white);
    steps(kit, wall, -1.95, 1.95, 1.5, 3, 0.15, 0.32, granite);
  }
  for (const s of [-1, 1]) strip(kit, wall, Math.min(s * 6.8, s * (nave + 0.03)), -0.6, Math.max(s * 6.8, s * (nave + 0.03)), 1.83, 0.62, footing);
  portal(kit);
  terrace(kit, [-7.1, 0, 7.1, 4.6], floor, 6, 0.17, 0.36, granite);
  for (const [a, turn] of [[-6.6, 0], [-1.6, 0], [3.6, 0], [6.8, 0]]) {
    const foot: P3[] = [[a, floor, 4.4], [a + turn, floor, 4.75], [a, 0.05, 7.0]];
    handrail(kit, foot, 0.95, iron, { every: 1.2, r: 0.03 });
  }
}

/** One side of the church. a runs from left to right along the wall. */
function flank(kit: Kit, s: number) {
  const wall = facing(s * aisle, 0, s * 90);
  const at = (v: number) => -s * v;
  const span = (p: number, q: number, y0: number, y1: number): P2[] => rect(Math.min(at(p), at(q)), y0, Math.max(at(p), at(q)), y1);
  const [front, rear] = [-6.3, back + 0.05];
  const middles = [-11.95, -21.1, -30.25].map(at);
  const recess = middles.map((a) => arch(a, 4.45, 5.9, 12.95, "round", kit.sides(22)));
  const top = 19.6;
  if (kit.far) {
    kit.panel(wall, span(front, rear, -1.2, top), brick);
    for (const a of middles) for (const k of [-1.95, 0, 1.95]) kit.panel(wall, rect(a + k - 0.47, 4.75, a + k + 0.47, 14.2), pane, 0.04);
  } else {
    kit.panel(wall, span(front, rear, -1.2, top), brick, 0, recess);
    middles.forEach((a, i) => {
      const deep = wall.move(0, 0, -0.3);
      kit.rim(wall, recess[i], -0.3, 0, brick, { inward: true });
      const lights = [-1.95, 0, 1.95].map((k) => light(a + k, 4.75, 0.95, 9.45, { depth: 0.25, frame: bars, glass: pane, rows: 9, frameWidth: 0.06, bar: 0.04 }));
      facade(kit, deep, recess[i], brick, lights);
      kit.band(wall, arch(a, 14.45, 5.9, 2.95, "round", kit.sides(22)), 0.02, 0.5, 0, 0.07, dark);
      for (const k of [-1.95, 0, 1.95]) {
        strip(kit, deep, a + k - 0.6, 4.5, a + k + 0.6, 4.75, 0.34, white);
        if (kit.fine) kit.band(deep, circle(a + k, 13.72, 0.36, 18), -0.04, 0, -0.25, -0.19, bars, { closed: true });
      }
      for (const k of [-0.97, 0.97]) lozenge(kit, deep, a + k, 15.4, 0.2, white);
      strip(kit, wall, a - 3, 3.75, a + 3, 4.05, 0.06, white);
      kit.panel(wall, rect(a - 0.22, 2.5, a + 0.22, 3.6), dusk, 0.02);
      kit.panel(wall, rect(a - 1.7, -0.45, a - 0.8, 0.35), dusk, 0.02);
    });
  }
  for (const v of [-7.4, -16.53, -25.68, -34.2]) {
    const w = v < -34 ? 1.7 : 2.4,
      a = at(v);
    strip(kit, wall, a - w / 2, -1.2, a + w / 2, 18.2, 0.45, brick);
    kit.face([wall.at(a - w / 2 - 0.04, 18.2, 0.52), wall.at(a + w / 2 + 0.04, 18.2, 0.52), wall.at(a + w / 2 + 0.04, 18.75, 0), wall.at(a - w / 2 - 0.04, 18.75, 0)], copper);
    if (!kit.far) strip(kit, wall, a - w / 2 - 0.04, 18.05, a + w / 2 + 0.04, 18.2, 0.52, copper);
  }
  const base = span(front, rear, 0.75, 1.9);
  strip(kit, wall, base[0][0], 0.75, base[2][0], 1.9, 0.5, footing);
  // The high wall of the nave with its row of small arches, above the aisle.
  const high = facing(s * nave, 0, s * 90),
    whole = span(0, back, 18, 22.2);
  kit.panel(high, whole, brick);
  kit.panel(high, span(0, front, -0.6, 18), brick);
  for (const [p, q, n] of [[-1.2, -5.2, 4], [-6.6, -15.6, 9], [-17.4, -24.8, 8], [-26.6, -34.4, 8]]) arcade(kit, high, ...(s > 0 ? [at(p), at(q)] : [at(q), at(p)]) as P2, 20.95, 0.75, n, 0.14, brick, white);
  const roof: P3[] = [[s * (aisle + 0.1), top, front], [s * (aisle + 0.1), top, back], [s * nave, top + 0.35, back], [s * nave, top + 0.35, front]];
  kit.face(s > 0 ? roof : roof.reverse(), shingles);
  const edge: P2[] = [[s * aisle, front], [s * aisle, back]];
  kit.course(s > 0 ? edge : edge.reverse(), top - 0.18, [[0, 0], [0.12, 0], [0.14, 0.2], [0, 0.24]], copper);
  const ends = facing(0, front);
  kit.panel(ends, rect(Math.min(s * nave, s * aisle), 11, Math.max(s * nave, s * aisle), top), brick);
  kit.panel(facing(0, back, 180), rect(Math.min(-s * nave, -s * aisle), -1.2, Math.max(-s * nave, -s * aisle), top + 0.2), brick);
}

/** A stair tower with a cut corner beside the front. */
function stairs(kit: Kit, s: number) {
  const [o, f, c] = [11.6, -0.5, 1.15];
  const right: P2[] = [[nave - 0.2, f], [o - c, f], [o, f - c], [o, -6.3], [nave - 0.2, -6.3]];
  const plan = s > 0 ? right : right.map(([u, v]): P2 => [-u, v]).reverse();
  shell(kit, plan, -1.2, 12.1, brick);
  plan.forEach((p, i) => {
    const q = plan[(i + 1) % plan.length],
      l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l < 1 || Math.abs(p[0]) + Math.abs(q[0]) < 19.5) return;
    const wall = between(p, q);
    if (Math.abs(p[1] + 6.3) < 0.01 && Math.abs(q[1] + 6.3) < 0.01) return;
    strip(kit, wall, 0, 7.55, l, 8.55, 0.05, grey);
    strip(kit, wall, 0, 0.75, l, 1.85, 0.06, footing);
    if (kit.far) return;
    const m = l / 2;
    if (l < 1.2) return;
    kit.panel(wall, arch(m, 9, 0.55, 2.1, "round", 8), dusk, 0.02);
    blocks(kit, wall, m, 9, 0.55, 2.1, white, { wide: 0.2 });
    if (l > 3) {
      kit.panel(wall, rect(m - 0.22, 5.2, m + 0.22, 6.5), dusk, 0.02);
      strip(kit, wall, m - 0.5, 5.95, m - 0.22, 6.18, 0.05, white);
      strip(kit, wall, m + 0.22, 5.95, m + 0.5, 6.18, 0.05, white);
      strip(kit, wall, m - 0.34, 4.95, m + 0.34, 5.12, 0.07, white);
      kit.panel(wall, rect(m - 1.9, 2.3, m - 1.6, 3.2), dusk, 0.02);
    }
  });
  kit.face(plan.map(([u, v]): P3 => [u, 12.05, v]), copper);
  kit.course(plan, 11.9, [[0, 0], [0.16, 0.05], [0.18, 0.25], [-0.1, 0.4]], copper, { closed: true });
}

function roof(kit: Kit) {
  // Two slopes with a flat strip along either wall.
  const line: P2[] = [[-nave - 0.12, 22.2], [-6.3, 21.95], [0, 24.6], [6.3, 21.95], [nave + 0.12, 22.2]];
  for (let i = 0; i + 1 < line.length; i++) {
    const [[a, y], [b, z]] = [line[i], line[i + 1]];
    kit.face([[a, y, -0.35], [b, z, -0.35], [b, z, back - 0.1], [a, y, back - 0.1]], shingles);
  }
  for (const s of [-1, 1]) {
    const edge: P2[] = [[s * nave, -0.3], [s * nave, back]];
    kit.course(s > 0 ? edge : edge.reverse(), 22, [[0, 0], [0.12, 0], [0.16, 0.24], [0.1, 0.28], [-0.2, 0.24]], copper);
  }
  // The front stands above the roof behind it, under a copper edge.
  const rear = facing(0, -0.45, 180);
  kit.panel(rear, [[-nave, 21.8], [nave, 21.8], ...gable], brick);
  const top = [[-nave - 0.25, 22.62], ...[...gable].reverse().slice(1, -1), [nave + 0.25, 22.62]] as P2[];
  for (let i = 0; i + 1 < top.length; i++) {
    const [[a, y], [b, z]] = [top[i], top[i + 1]];
    const wall = facing(0, 0);
    kit.slab(wall, [[a, y - 0.3], [b, z - 0.3], [b, z + 0.12], [a, y + 0.12]], -0.55, 0.16, copper, { bevel: 0, back: true });
  }
  cross(kit, facing(0, -0.2, 0, 25.15), 2.2, copper, { t: 0.15, flare: 0.6, span: 1.25, at: 0.7 });
  kit.panel(facing(0, back, 180), [[-nave, -1.2], [nave, -1.2], [nave + 0.02, 22.2], [6.3, 21.95], [0, 24.6], [-6.3, 21.95], [-nave - 0.02, 22.2]], brick);
}

/** A tower wall from the paving to the belfry, with two long hollows that end in windows. */
function shaft(kit: Kit, wall: Frame, half: number, front: boolean) {
  const [y0, y1, y2] = [-1.2, 26.9, 31.1];
  const hollows = [-0.98, 0.98];
  const loops = hollows.map((a) => arch(a, front ? 8.6 : 10.8, 1.02, front ? 17.35 : 15.15, "round", kit.sides(14)));
  const three = [-1.12, 0, 1.12].map((a): Opening => light(a, 28, 0.92, 2.25, { depth: 0.6, open: true }));
  if (kit.far) {
    kit.panel(wall, rect(-half, y0, half, y2), brick);
    for (const a of hollows) kit.panel(wall, rect(a - 0.33, 24, a + 0.33, 25.7), dusk, 0.04);
    kit.panel(wall, rect(-1.6, 28, 1.6, 30.2), ["dark", "#14100d"], 0.04);
    kit.panel(wall, rect(-half, 23.8, half, 27.2), mended, 0.02);
  } else {
    kit.panel(wall, rect(-half, y0, half, y1), brick, 0, loops);
    loops.forEach((loop, i) => {
      kit.rim(wall, loop, -0.16, 0, brick, { inward: true });
      facade(kit, wall.move(0, 0, -0.16), loop, brick, [light(hollows[i], 24, 0.66, 1.75, { depth: 0.2, frame: bars, glass: dusk })]);
      strip(kit, wall, hollows[i] - 0.5, 23.8, hollows[i] + 0.5, 24, 0.08, white, -0.16);
      hood(kit, wall, hollows[i], 25.44, 0.51, 0.24, 0.05, dark);
    });
    strip(kit, wall, -0.47, 25, 0.47, 25.28, 0.05, white);
    kit.wall(wall, rect(-half, y1, half, y2), brick, three);
    // White columns between the three openings of the belfry, and the ledge below them.
    for (const a of [-0.56, 0.56]) {
      kit.lathe(wall.at(a, 28, -0.24), [[0.17, 0], [0.13, 0.14], [0.12, 1.42], [0.2, 1.7], [0.22, 1.82]], kit.sides(10), white);
    }
    for (const a of [-1.75, 1.75]) strip(kit, wall, a - 0.17, 29.6, a + 0.17, 29.82, 0.05, white);
    strip(kit, wall, -1.95, 27.62, 1.95, 28, 0.42, white);
    kit.face([wall.at(-1.95, 28, 0.42), wall.at(1.95, 28, 0.42), wall.at(1.95, 28, -0.6), wall.at(-1.95, 28, -0.6)], white);
    for (let i = 0; i < 9; i++) kit.block(wall, -1.72 + i * 0.43, 0.2, 27.25, 27.62, 0, 0.32, white, 0);
    // Newer, paler brick where the wall was mended.
    const patches: [a0: number, y0: number, a1: number, y1: number][] = [
      [-half, 23.2, -1.62, 27.1], [1.62, 21.6, half, 27.1], [-0.42, 23.4, 0.42, 25], [-half, 20.6, -2.2, 22.4], [-half, 18.2, -1.9, 19.1], [1.75, 17.4, half, 20.2],
      [1.62, 14.4, half, 16.1], [-half, 14.8, -2.3, 16.2], [-0.4, 14.2, 0.4, 16.6], [-0.4, 19.4, 0.2, 20.4], [1.7, 10.9, half, 13.2], [-half, 11.6, -2.4, 12.4], [-0.4, 11.2, 0.4, 13.4],
    ];
    for (const [a, b, c, d] of patches) {
      // The mended part ends in teeth where it meets the old courses.
      const [left, right] = [a > -half ? a : 0, c < half ? c : 0];
      const teeth = (x: number, way: number, up: boolean) => {
        const n = Math.max(2, Math.round((d - b) / 0.42)),
          line = Array.from({ length: n }, (_, i): P2[] => [[x + (x ? way * 0.28 * ((i * 7 + Math.round(b)) % 3) * 0.5 : 0), b + ((d - b) * i) / n], [x + (x ? way * 0.28 * ((i * 7 + Math.round(b)) % 3) * 0.5 : 0), b + ((d - b) * (i + 1)) / n]]).flat();
        return up ? line : line.reverse();
      };
      const edge = (x: number, y: number): P2[] => [[x, y]];
      kit.panel(wall, [...(right ? teeth(right, -1, true) : [...edge(c, b), ...edge(c, d)]), ...(left ? teeth(left, 1, false) : [...edge(a, d), ...edge(a, b)])], mended, 0.004);
    }
  }
  arcade(kit, wall, -half, half, 31.5, 0.75, 6, 0.2, brick, white);
}

function tower(kit: Kit) {
  const [cu, cv, half] = [-16.45, -6.2, 3];
  for (const turn of [0, 90, 180, 270]) {
    const wall = facing(cu, cv, turn).move(0, 0, half);
    shaft(kit, wall, half, !turn);
    kit.panel(wall, rect(-half, 31.1, half, 32.4), brick);
    strip(kit, wall, -half - 0.04, 0.7, half + 0.04, 1.6, 0.04, footing);
  }
  const plan = plot(cu - half, cv - half, cu + half, cv + half);
  kit.course(plan, 32.2, [[0, 0], [0.24, 0.02], [0.3, 0.25], [0.48, 0.32], [0.48, 0.55], [0.5, 0.62], [-1, 0.85]], copper, { closed: true });
  // The belfry is dark inside, with two bells.
  if (!kit.far) {
    const room = plot(cu - half + 0.6, cv - half + 0.6, cu + half - 0.6, cv + half - 0.6);
    kit.face(room.map(([u, v]): P3 => [u, 28, v]), dark);
    kit.face([...room].reverse().map(([u, v]): P3 => [u, 31.1, v]), dark);
    for (const [u, v] of [[-0.7, 0.4], [0.8, -0.4]]) kit.lathe([cu + u, 28.7, cv + v], [[0.62, 0], [0.55, 0.12], [0.36, 0.5], [0.3, 0.9], [0, 1.02]], kit.sides(16), ["patina", "#5a5a41"]);
  }
  // A brick drum with cut corners carries the spire.
  const cut = (w: number, c: number): P2[] => [[-w + c, w], [w - c, w], [w, w - c], [w, -w + c], [w - c, -w], [-w + c, -w], [-w, -w + c], [-w, w - c]].map(([u, v]): P2 => [cu + u, cv + v]);
  shell(kit, cut(1.95, 0.75), 32.6, 35.1, brick);
  if (!kit.far)
    for (const turn of [0, 90, 180, 270]) {
      const wall = facing(cu, cv, turn).move(0, 0, 1.95);
      for (const a of [-0.55, 0.55]) louvres(kit, wall, a, 33.7, 0.6, 1.05, "flat", 0.03, bars, 0.2);
      strip(kit, wall, -1.2, 33.5, 1.2, 33.64, 0.06, white);
    }
  kit.course(cut(1.95, 0.75), 34.85, [[0, 0], [0.32, 0.12], [0.36, 0.3], [0, 0.42]], copper, { closed: true });
  tiers(kit, [{ y: 35.2, plan: cut(2.2, 0.86) }, { y: 35.75, plan: cut(1.95, 0.8) }, { y: 43.7, plan: cut(0.1, 0.04) }], sheet);
  if (!kit.far) kit.lathe([cu, 43.6, cv], [[0.14, 0], [0.24, 0.25], [0.12, 0.5], [0.05, 0.6], [0.04, 0.9]], 10, copper);
  cross(kit, facing(cu, cv, 0, 44.3), 1.8, copper, { t: 0.06, span: 1 });
  // The door of the tower under its white arch.
  const wall = facing(cu, cv + half);
  if (kit.far) {
    kit.panel(wall, rect(-0.8, 1.4, 0.8, 4.3), oak, 0.05);
    return;
  }
  kit.slab(wall, [[-1.32, 1.4], [-0.82, 1.4], [-0.82, 4.3], [0.82, 4.3], [0.82, 1.4], [1.32, 1.4], [1.32, 4.62], [-1.32, 4.62]], 0, 0.4, white);
  door(kit, wall, 0, 1.4, 1.64, 2.9, 0.05, { wood: oak, panels: 4, lights: 0, leaves: 2 });
  for (const s of [-1, 1]) {
    kit.lathe(wall.at(s * 1.08, 1.4, 0.55), [[0.17, 0], [0.13, 0.15], [0.12, 2.5], [0.19, 2.85], [0.21, 2.95]], kit.sides(12), white);
    box(kit, wall.at(s * 1.12, 4.35, 0.42), [0.7, 0.32, 0.84], white, { under: true });
  }
  kit.panel(wall, arch(0, 4.62, 2.2, 1.1, "round", kit.sides(20)), brick, 0.12);
  kit.band(wall, arch(0, 4.62, 2.2, 1.1, "round", kit.sides(20)), 0, 0.42, 0, 0.62, white);
  lozenge(kit, wall, 0, 5.15, 0.22, white, 0.17);
  kit.slab(wall, circle(0, 6.85, 0.36, kit.sides(20)), 0, 0.06, white);
  for (const s of [-1, 1]) lozenge(kit, wall, s * 1.05, 6.85, 0.24, white);
  strip(kit, wall, -1.6, 7.72, 1.6, 8, 0.14, white);
  for (let i = 0; i < 8; i++) kit.block(wall, -1.45 + i * 0.414, 0.2, 7.48, 7.72, 0, 0.12, white, 0);
  terrace(kit, [cu - 1.25, cv + half, cu + 1.25, cv + half + 1.4], 1.38, 7, 0.18, 0.3, granite, [0, 0]);
  for (const s of [-1, 1]) handrail(kit, [[cu + s * 1.2, 1.38, cv + half + 0.1], [cu + s * 1.2, 1.38, cv + half + 1.3], [cu + s * 1.2, 0.1, cv + half + 3.4]], 0.9, iron, { every: 1.1, bars: 0.16 });
}

/** The low wing with a copper roof that ties church, tower and presbytery. */
function link(kit: Kit) {
  const [u0, u1, v0, v1] = [-21, -11.1, -13.1, -4.6];
  const plan = plot(u0, v0, u1, v1);
  shell(kit, plan, -1.2, 8.3, brick);
  hipped(kit, [u0, v0, u1, v1], 8.45, 0.55, sheet, copper, { over: 0.25 });
  const wall = facing(0, v1);
  strip(kit, wall, u0, 0.7, u1, 1.6, 0.05, footing);
  if (kit.far) return;
  for (const a of [-12.3, -20.2]) {
    for (const k of a < -15 ? [-0.32, 0.32] : [-0.45, 0.45]) {
      kit.panel(wall, arch(a + k, 5.6, 0.48, 1.5, "round", 8), dusk, 0.02);
      strip(kit, wall, a + k - 0.32, 5.4, a + k + 0.32, 5.58, 0.07, white);
    }
    kit.panel(wall, arch(a, 2.2, 0.8, 2.5, "round", 10), dusk, 0.02);
    blocks(kit, wall, a, 2.2, 0.8, 2.5, white, { wide: 0.22 });
  }
}

function presbytery(kit: Kit) {
  const [l, r, f, b] = [-40.9, -20.75, 1.2, -10.7],
    m = (l + r) / 2,
    wall = facing(m, f),
    half = (r - l) / 2;
  const [deck, top] = [12.35, 12.7];
  const three = [2.92, 4.92, 6.95],
    upper = three.flatMap((a) => [-a, a]);
  const pairs = [-6.95, -2.92, 2.92, 6.95];
  const tall = { depth: 0.22, frame: sash, glass: dusk, rows: 2, frameWidth: 0.08, bar: 0.08 };
  const outline: P2[] = [[-half, -0.8], [half, -0.8], [half, top], [5.4, top], [0, 13.45], [-5.4, top], [-half, top]];
  facade(kit, wall, outline, brick, [
    ...upper.map((a) => light(a, 9.42, 0.86, 1.6, tall)),
    ...[0, ...upper].map((a) => light(a, 6.17, 0.86, 1.66, tall)),
    ...pairs.flatMap((a) => [-0.6, 0.6].map((k) => light(a + k, 2.05, 0.84, 2.45, tall))),
    { loop: arch(0, 1.15, 1.96, 4.05, "round", 16), depth: 0.5, open: !kit.far, glass: oak },
    ...[-7.4, -6.2, 6.2, 7.4, -3.5, 3.5].map((a): Opening => ({ loop: rect(a - 0.28, -0.2, a + 0.28, 0.48), glass: dusk, frame: bars, depth: 0.15 })),
  ]);
  const band = (y: number, h: number, d: number, g: Finish = white) => strip(kit, wall, -half - 0.1, y, half + 0.1, y + h, d, g);
  band(9.17, 0.2, 0.14);
  band(11.66, 0.32, 0.3);
  strip(kit, wall, -half, 0.5, half, 1.65, 0.12, footing);
  kit.course([[l, b], [l, f], [r, f], [r, b]].map(([u, v]): P2 => [u, v]), 11.98, [[0, 0], [0.32, 0], [0.34, 0.08], [0, 0.14]], copper);
  arcade(kit, wall, -half + 1.4, half - 1.4, 8.25, 0.42, 25, 0.1, brick, white);
  for (const s of [-1, 1]) {
    const [p, q] = [s * (half - 1.45), s * half].sort((x, y) => x - y);
    strip(kit, wall, p, -0.8, q, 8.15, 0.18, brick);
    strip(kit, wall, p, 8.15, q, 8.35, 0.24, white);
    strip(kit, wall, p, 0.5, q + 0, 1.65, 0.24, footing);
  }
  if (!kit.far) {
    for (const a of upper) hood(kit, wall, a, 10.6, 0.43, 0.24, 0.05, dark);
    for (const a of [0, ...upper]) blocks(kit, wall, a, 6.17, 0.86, 1.66, white, { wide: 0.24 });
    for (const a of [1.9, 3.92, 5.93, 7.95]) for (const s of [-1, 1]) kit.slab(wall, circle(s * a, 10.94, 0.15, kit.sides(14)), 0, 0.04, white, { bevel: 0.01 });
    for (const a of pairs) {
      strip(kit, wall, a - 1.12, 1.84, a + 1.12, 2.05, 0.14, white);
      kit.lathe(wall.at(a, 2.05, 0.02), [[0.16, 0], [0.12, 0.1], [0.11, 1.6], [0.17, 1.86], [0.17, 1.98]], kit.sides(10), white);
      for (const s of [-1, 1]) strip(kit, wall, a + s * 1.16 - 0.13, 3.95, a + s * 1.16 + 0.13, 4.18, 0.05, white);
    }
    for (const a of [-4.92, 4.92, -2.9, 2.9]) lozenge(kit, wall, a, 5.05, 0.17, grey);
    // Our Lady in a white relief below the disc of the gable.
    kit.slab(wall, circle(0, 12.65, 0.4, kit.sides(20)), 0, 0.06, white);
    kit.slab(wall, [[-0.4, 9.5], [0.4, 9.5], [0.5, 10], [0.46, 10.6], [0.36, 11.2], [0, 11.5], [-0.36, 11.2], [-0.46, 10.6], [-0.5, 10]], 0, 0.1, white);
    kit.lathe(wall.at(0, 9.6, 0.12), [[0.3, 0], [0.26, 0.5], [0.24, 1], [0.12, 1.32], [0.15, 1.45], [0.1, 1.62], [0, 1.66]], kit.sides(14), white);
    // The entrance: a white gable whose arch rests on two posts.
    const loop = arch(0, 1.15, 1.96, 4.05, "round", kit.sides(20));
    kit.slab(wall, [[-1.38, 1.15], [-0.98, 1.15], ...loop.slice(1, -1), [0.98, 1.15], [1.38, 1.15], [1.38, 5.1], [0.35, 6.2], [-0.35, 6.2], [-1.38, 5.1]], 0, 0.34, white);
    kit.slab(wall, circle(0, 5.72, 0.3, 18), 0.34, 0.37, ["paint", "#5b4744"], { bevel: 0.01 });
    cross(kit, wall.move(0, 6.2, 0.2), 1.05, white, { t: 0.09 });
    for (const s of [-1, 1]) strip(kit, wall, s * 1.18 - 0.24, 3.55, s * 1.18 + 0.24, 3.85, 0.42, white);
    kit.glazing(wall, arch(0, 3.6, 1.96, 1.6, "round", kit.sides(20)), -0.5, { glass: dusk, frame: oak, columns: 2 });
    door(kit, wall, 0, 1.15, 1.96, 2.45, -0.5, { wood: oak, panels: 1, lights: 0.5, glass: dusk });
  }
  terrace(kit, [m - 1, f, m + 1, f + 0.9], 1.13, 7, 0.16, 0.32, granite, [0, 0]);
  if (!kit.far) for (const s of [-1, 1]) {
    const cheek = facing(m + s * 1.2, f + 1.9);
    kit.face([[-0.2, 1.3, -1.9], [-0.2, 1.3, -0.9], [-0.2, 0.3, 1.5], [0.2, 0.3, 1.5], [0.2, 1.3, -0.9], [0.2, 1.3, -1.9]].slice(1, 5).map(([a, y, d]) => cheek.at(a, y, d)), white);
    kit.face([cheek.at(-0.2, 1.3, -1.9), cheek.at(-0.2, 1.3, -0.9), cheek.at(0.2, 1.3, -0.9), cheek.at(0.2, 1.3, -1.9)], white);
    kit.face([cheek.at(-0.2, -0.8, 1.5), cheek.at(0.2, -0.8, 1.5), cheek.at(0.2, 0.3, 1.5), cheek.at(-0.2, 0.3, 1.5)], white);
    for (const e of [-0.2, 0.2]) {
      const side = [cheek.at(e, -0.8, -1.9), cheek.at(e, -0.8, 1.5), cheek.at(e, 0.3, 1.5), cheek.at(e, 1.3, -0.9), cheek.at(e, 1.3, -1.9)];
      kit.face(e < 0 ? side : side.reverse(), white);
    }
  }
  // The other walls, in the same rhythm.
  const plan = plot(l, b, r, f);
  const plain = (n: number, y: number, from: number, to: number) => Array.from({ length: n }, (_, i) => light(from + ((to - from) * (i + 0.5)) / n, y, 0.86, 1.6, { ...tall, sill: { finish: white } }));
  plan.forEach((p, i) => {
    if (!i) return;
    const q = plan[(i + 1) % 4],
      side = between(p, q),
      w = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const rows = i === 1 ? [] : [2.2, 6.1, 9.4].flatMap((y) => (i === 2 && y < 6 ? [] : plain(i === 3 ? 4 : 7, y, 0.8, w - 0.8)));
    facade(kit, side, rect(0, -0.8, w, top), brick, rows);
    if (i === 3) {
      strip(kit, side, 0, 0.5, w, 1.65, 0.12, footing);
      strip(kit, side, 0, 9.17, w, 9.37, 0.12, white);
      strip(kit, side, 0, 11.66, w, 11.98, 0.28, white);
      arcade(kit, side, 0.5, w - 0.5, 8.25, 0.42, 14, 0.1, brick, white);
    }
  });
  flatRoof(kit, plan, top, felt, copper, { parapet: top - deck });
  kit.panel(facing(m, f - 0.4, 180), [[-5.4, top], [5.4, top], [0, 13.45]], brick);
  for (const s of [-1, 1]) {
    const line = s < 0 ? rect(-5.4, 0, 0, 0) : rect(0, 0, 5.4, 0);
    const [a, y, c, z] = s < 0 ? [line[0][0], top, 0, 13.45] : [0, 13.45, line[1][0], top];
    kit.slab(wall, [[a, y - 0.02], [c, z - 0.02], [c, z + 0.14], [a, y + 0.14]], -0.45, 0.08, copper, { bevel: 0, back: true });
  }
  box(kit, [m + 0.5, deck, -4.5], [1.7, 0.9, 1.5], ["metal", "#8f918e"]);
  // Low rooms behind, one with an arched gallery.
  const low = plot(-40.7, -16, -27.9, b),
    far = plot(-34.4, -19.1, -28, -16);
  shell(kit, low, -1, 5.75, brick, (i, w) => (kit.far || i === 1 || !i ? [] : [0.22, 0.5, 0.78].map((t) => light(w * t, 1.9, 1.3, 2.7, { ...tall, columns: 2 }))), [0]);
  flatRoof(kit, low, 5.75, felt, copper, { parapet: 0.25 });
  shell(kit, far, -1, 5.9, brick, (i, w) => (kit.far || !i ? [] : [light(w / 2, 1.9, 1.3, 2.7, { ...tall, columns: 2 })]), [0]);
  flatRoof(kit, far, 5.9, felt, copper, { parapet: 0.25 });
  const mid = plot(-27.9, -15.6, -21.6, b);
  shell(kit, mid, -1, 5.75, brick, (i, w) => (kit.far || i !== 2 ? [] : [1.5, 4.6].map((a) => light(a * (w / 6.2), 1.2, 1.7, 3.4, { ...tall, columns: 2 }))), [0]);
  flatRoof(kit, mid, 5.75, felt, copper, { parapet: 0.25 });
}

/** The sacristy behind, the porch beside the church and the chimney. */
function annexes(kit: Kit) {
  const sacristy = plot(-8.5, -44.4, 8.4, back);
  const sash2 = { depth: 0.2, frame: sash, glass: dusk, rows: 2, columns: 2 };
  shell(kit, sacristy, -1.3, 5.9, brick, (i, w) => (kit.far || !i ? [] : Array.from({ length: Math.round(w / 3.4) }, (_, k) => light((w * (k + 0.5)) / Math.round(w / 3.4), 1.6, 1.1, 2.4, { ...sash2, sill: { finish: white } }))), [0]);
  flatRoof(kit, sacristy, 5.9, felt, copper, { parapet: 0.35 });
  const porch = facing(13.2, -10);
  shell(kit, plot(11.2, -11.7, 14.7, -8.3), -1.2, 2.5, brick);
  const [p, q] = [porch, 2.05];
  for (const s of [-1, 1]) {
    const slope: P3[] = [p.at(2, 2.4, s * q), p.at(2, 3.95, 0), p.at(-2, 3.95, 0), p.at(-2, 2.4, s * q)];
    kit.face(s > 0 ? slope.reverse() : slope, copper);
    const under: P3[] = [p.at(2, 2.32, s * q), p.at(2, 3.87, 0), p.at(-2, 3.87, 0), p.at(-2, 2.32, s * q)];
    kit.face(s > 0 ? under : under.reverse(), copper);
  }
  const end = facing(14.7, -10, 90);
  kit.panel(end, [[-1.7, 2.45], [1.7, 2.45], [0, 3.8]], brick);
  kit.panel(end, rect(-1.2, -0.8, 1.2, 1.9), dusk, 0.03);
  if (!kit.far) for (const a of [-1.2, 0, 1.2]) strip(kit, end, a - 0.06, -0.8, a + 0.06, 1.9, 0.07, sash);
  box(kit, [-11.75, 11, -16.5], [1.5, 15.3, 1.5], brick, { bevel: 0 });
  box(kit, [-11.75, 26.3, -16.5], [1.72, 0.35, 1.72], grey, { under: true });
  box(kit, [-12.6, -1.2, -21.5], [2, 4.6, 3.6], brick, { top: grey });
}

export const ambroise: Site = {
  name: "Église Saint-Ambroise",
  roofs: [376],
  origin: [-217.76, -21.605],
  degrees: -57.5,
  radius: 47,
  build(kit) {
    west(kit);
    for (const s of [-1, 1]) {
      flank(kit, s);
      stairs(kit, s);
    }
    roof(kit);
    tower(kit);
    link(kit);
    presbytery(kit);
    annexes(kit);
  },
};
