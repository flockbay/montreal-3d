/** What several heavy vehicles have in common: wheels, arches, lamps, mirrors, seats and the like. */
import { parts, toned, disc, rect, round, mix, clamp, steps } from "./heavy_kit.mjs";
import { indoors, tones } from "../street/app/villeray/carModels.ts";

const P = parts;
const tone = Object.fromEntries(
  ["white", "sky", "leaf", "lemon", "grey", "black", "red", "aluminium", "orange", "blue", "dark", "display", "school", "earth", "steel", "lamp", "ceiling", "seats", "poles", "panels", "floor"].map((n, i) => [n, i + 1]),
);
if (tone.ceiling !== indoors || tone.floor !== tones.length) throw new Error("The names of the colours do not fit their list");
/** The parts as they are used, by name. */
export const kinds = {
  ...P,
  white: toned(P.coat, tone.white),
  sky: toned(P.coat, tone.sky),
  leaf: toned(P.coat, tone.leaf),
  lemon: toned(P.coat, tone.lemon),
  grey: toned(P.coat, tone.grey),
  black: toned(P.coat, tone.black),
  red_: toned(P.coat, tone.red),
  blue: toned(P.coat, tone.blue),
  orange: toned(P.coat, tone.orange),
  dark: toned(P.coat, tone.dark),
  school: toned(P.coat, tone.school),
  load: toned(P.coat, 30),
  cab: toned(P.coat, 31),
  aluminium: toned(P.metal, tone.aluminium),
  steel: toned(P.metal, tone.steel),
  earth: toned(P.coat, tone.earth),
  display: toned(P.sign, tone.display),
  shine: toned(P.sign, tone.lamp),
  whiteTape: toned(P.tape, tone.white),
  redTape: toned(P.tape, tone.red),
  yellowTape: toned(P.tape, tone.lemon),
  ceiling: toned(P.inside, tone.ceiling),
  seats: toned(P.inside, tone.seats),
  poles: toned(P.inside, tone.poles),
  panels: toned(P.inside, tone.panels),
  floor: toned(P.inside, tone.floor),
  litGlass: toned(P.glass, tone.ceiling),
};
const K = kinds;
const rim = (name) => toned(P.rim, tone[name]);

/**
 * The wheels of a truck, on steel discs: the front ones bulge out, the rear ones are twins with
 * a deep middle. Their place is the middle of the outer tyre.
 */
export function truckWheels(pen, { r = 0.5, wide = 0.28, metal = "aluminium", hub = metal, twins = true, holes = 10 }) {
  const n = pen.by(8, 12, 16, 28, 40),
    w = wide / 2,
    s = r * 0.575,
    round_ = pen.detail > 1;
  const tyre = (z) =>
    round_
      ? [[z - w * 0.9, s, P.tyre], [z - w, r * 0.82, P.tyre], [z - w * 0.86, r * 0.965, P.tyre], [z - w * 0.6, r, P.tyre], [z + w * 0.6, r, P.tyre], [z + w * 0.86, r * 0.965, P.tyre], [z + w, r * 0.82, P.tyre], [z + w * 0.9, s]]
      : [[z - w, r * 0.94, P.tyre], [z - w * 0.6, r, P.tyre], [z + w * 0.6, r, P.tyre], [z + w, r * 0.94, P.tyre], [z + w * 0.9, s]];
  const face = rim(metal),
    middle = rim(hub);
  const nuts = (z, at) => {
    if (pen.detail < 3) return;
    for (let i = 0; i < 10; i++) {
      const t = (i / 10) * 2 * Math.PI;
      pen.lathe([[z, 0.014, middle], [z + 0.03, 0.011, middle], [z + 0.03, 0]], [Math.cos(t) * at, Math.sin(t) * at, 0], 2, 6, { sharp: true });
    }
  };
  const hand = (z, at, size) => {
    if (pen.detail < 2 || !holes) return;
    for (let i = 0; i < holes; i++) {
      const t = ((i + 0.5) / holes) * 2 * Math.PI,
        c = Math.cos(t),
        q = Math.sin(t);
      const ring = disc(0, 0, size, pen.by(6, 6, 6, 8, 10)).map(([x, y]) => [(at + x) * c - y * 1.2 * q, (at + x) * q + y * 1.2 * c, z]);
      pen.face(ring, toned(P.rim, tone.black));
    }
  };
  pen.on("wheel", () => {
    pen.lathe(tyre(0), [0, 0, 0], 2, n);
    if (!round_) {
      pen.lathe([[w * 0.9, s, face], [w * 0.55, s * 0.62, middle], [w * 0.95, 0]], [0, 0, 0], 2, n);
      return;
    }
    pen.lathe([[w * 0.9, s, face], [w * 0.82, s * 0.94, face], [w * 0.2, s * 0.9, face], [w * 0.3, s * 0.78, face], [w * 0.62, s * 0.6, face], [w * 0.62, s * 0.4, middle], [w * 1.15, s * 0.34, middle], [w * 1.25, s * 0.2, middle], [w * 1.25, 0]], [0, 0, 0], 2, n);
    hand(w * 0.52, s * 0.7, s * 0.075);
    nuts(w * 0.62, s * 0.51);
  });
  if (!twins) return;
  pen.on("rear", () => {
    pen.lathe(tyre(0), [0, 0, 0], 2, n);
    // Of the inner tyre only the tread shows.
    const inner = -wide * 1.16;
    pen.lathe(pen.detail > 2 ? tyre(inner) : [[inner - w, r * 0.94, P.tyre], [inner - w * 0.6, r, P.tyre], [inner + w, r]], [0, 0, 0], 2, pen.by(8, 10, 12, n, n));
    if (!round_) {
      pen.lathe([[w * 0.9, s, face], [-w * 0.6, s * 0.8, middle], [w * 0.2, 0]], [0, 0, 0], 2, n);
      return;
    }
    pen.lathe([[w * 0.9, s, face], [w * 0.8, s * 0.95, face], [-w * 0.8, s * 0.88, face], [-w * 0.9, s * 0.42, middle], [w * 0.35, s * 0.36, middle], [w * 0.5, s * 0.26, middle], [w * 0.5, 0]], [0, 0, 0], 2, n);
    hand(-w * 0.8, s * 0.68, s * 0.085);
    nuts(-w * 0.88, s * 0.53);
  });
}
/** Wheels of a van or a light truck. */
/** The hole for a wheel, as a shape on the side of a hull. */
export const archHole = (pen, u, y, r) => disc(u, y, r, pen.by(8, 12, 16, 22, 28));
/** The black inside of an arch, from the side of the body to `deep`, and its lip. */
export function arch(pen, x, y, r, [z, deep], { lip = 0, kind = P.trim, low = 0.3, side = 1 } = {}) {
  const n = pen.by(6, 8, 10, 14, 18);
  const start = Math.asin(clamp((low - y) / r, -0.95, 0));
  const ring = Array.from({ length: n + 1 }, (_, i) => mix(start, Math.PI - start, i / n)).map((t) => [x + Math.cos(t) * r, y + Math.sin(t) * r]);
  const quad = (list, own) => pen.face(side > 0 ? list : list.toReversed(), own);
  for (let i = 0; i < n; i++) {
    const [a, b] = [ring[i], ring[i + 1]];
    quad([[...a, deep * side], [...b, deep * side], [...b, z * side], [...a, z * side]], P.trim);
    if (!lip) continue;
    const out = (p, d) => [x + ((p[0] - x) * (r + d)) / r, y + ((p[1] - y) * (r + d)) / r];
    const l = 0.05;
    quad([[...a, (z + lip) * side], [...a, (z - 0.01) * side], [...b, (z - 0.01) * side], [...b, (z + lip) * side]].toReversed(), kind);
    quad([[...a, (z + lip) * side], [...out(a, l), (z + lip) * side], [...out(b, l), (z + lip) * side], [...b, (z + lip) * side]], kind);
    quad([[...out(a, l), (z + lip) * side], [...out(a, l), (z - 0.03) * side], [...out(b, l), (z - 0.03) * side], [...out(b, l), (z + lip) * side]], kind);
  }
  pen.face((side > 0 ? ring.toReversed() : ring).map((p) => [...p, deep * side]).toReversed(), P.trim);
}

/** A round lamp that looks ahead (1) or back (-1). */
export function lamp(pen, [x, y, z], r, way, { bowl = P.lamp, cover = P.lens, ring = P.trim } = {}) {
  const n = pen.by(6, 8, 10, 16, 22);
  const run = (list) => (way > 0 ? list : list.map(([a, b], i) => [-a, b, list[i][2]]));
  const lay = (list) => {
    if (way > 0) return pen.lathe(list, [x, y, z], 0, n);
    // Seen from behind, the profile runs the other way round.
    const back = run(list).toReversed();
    pen.lathe(back.map(([a, b], i) => [a, b, i < back.length - 1 ? list[list.length - 2 - i][2] : undefined]), [x, y, z], 0, n);
  };
  if (ring !== null) lay([[-0.03, r * 1.25, ring], [0.02, r * 1.2, ring], [0.02, r]]);
  if (pen.detail < 2) return lay([[0.01, r, bowl === P.lamp ? P.lamp : cover], [0.02, 0]]);
  if (bowl !== null) lay([[0.014, r, bowl], [0.006, r * 0.5, bowl], [0.012, 0]]);
  lay([[0.016, r, cover], [0.034, r * 0.6, cover], [0.04, 0]]);
}
/** A flat lamp on a wall that looks ahead or back, or to a side. */
export function plate(pen, [x, y, z], [wide, tall], kind, axis = 0, way = -1, thick = 0.025) {
  const cut = Math.min(0.012, thick * 0.5);
  if (axis === 0) pen.box(way > 0 ? [x - 0.01, x + thick] : [x - thick, x + 0.01], [y - tall / 2, y + tall / 2], [z - wide / 2, z + wide / 2], kind, { cut, without: way > 0 ? "x" : "X" });
  else pen.box([x - wide / 2, x + wide / 2], [y - tall / 2, y + tall / 2], way > 0 ? [z - 0.01, z + thick] : [z - thick, z + 0.01], kind, { cut, without: way > 0 ? "z" : "Z" });
}
/** A tall mirror on two arms that reach out of the body. */
export function mirror(pen, from, [x, y, z], { tall = 0.42, wide = 0.22, kind = P.trim, arms = true, round: bowl = false } = {}) {
  const side = Math.sign(z);
  if (arms) for (const a of from) pen.tube([a, [x, clamp(a[1], y - tall * 0.42, y + tall * 0.42), z - side * wide * 0.2]], 0.014, kind);
  if (bowl) {
    pen.lathe([[-0.02, wide, P.mirror], [-0.05, wide * 0.6, P.mirror], [-0.06, 0]].toReversed().map(([a, b], i, l) => [a, b, i < l.length - 1 ? P.mirror : undefined]), [x, y, z], 0, pen.by(6, 6, 8, 12, 16));
    pen.lathe([[-0.02, wide, kind], [0.05, wide * 0.5, kind], [0.06, 0]], [x, y, z], 0, pen.by(6, 6, 8, 12, 16));
    return;
  }
  pen.box([x - 0.05, x + 0.05], [y - tall / 2, y + tall / 2], [z - wide / 2, z + wide / 2], kind, { cut: 0.025 });
  if (pen.detail < 2) return;
  const low = tall * 0.24;
  for (const [a, b] of [[y - tall / 2 + 0.02, y - tall / 2 + low], [y - tall / 2 + low + 0.02, y + tall / 2 - 0.02]])
    pen.face([[x - 0.052, a, z - wide / 2 + 0.02], [x - 0.052, a, z + wide / 2 - 0.02], [x - 0.052, b, z + wide / 2 - 0.02], [x - 0.052, b, z - wide / 2 + 0.02]], P.mirror);
}
/** The seat of a driver, the wheel before it and the dash across the cab. */
export function driversPlace(pen, { x, y, z, dash, wide, top }) {
  if (pen.detail < 2) return;
  pen.on("inside", () => {
    for (const s of [-1, 1]) {
      pen.box([x - 0.3, x + 0.22], [y - 0.32, y], [s * z - 0.24, s * z + 0.24], P.inside, { cut: 0.05 });
      pen.box([x - 0.42, x - 0.28], [y - 0.05, y + 0.62], [s * z - 0.23, s * z + 0.23], P.inside, { cut: 0.05 });
    }
    pen.box([dash, dash + 0.45], [top - 0.5, top], [-wide, wide], P.inside, { cut: 0.05 });
    const c = [dash - 0.12, top + 0.02, -z];
    pen.tube(Array.from({ length: 13 }, (_, i) => {
      const t = (i / 12) * 2 * Math.PI;
      return [c[0] - Math.sin(t) * 0.1, c[1] + Math.sin(t) * 0.19, c[2] + Math.cos(t) * 0.21];
    }), 0.016, P.inside, 4);
    pen.tube([c, [dash + 0.2, top - 0.3, -z]], 0.03, P.inside, 5);
  });
}
/** Red and white tape along the low edge of a load, on the right side. */
export function tape(pen, [x0, x1], y, z, long = 0.3, tall = 0.05) {
  if (pen.detail < 2) return;
  const n = Math.round((x1 - x0) / long);
  for (let i = 0; i < n; i++) {
    const [a, b] = [mix(x0, x1, i / n), mix(x0, x1, (i + 1) / n)];
    pen.face([[a, y, z], [b, y, z], [b, y + tall, z], [a, y + tall, z]], i % 2 ? K.whiteTape : K.redTape);
  }
}
/** The same across the back. */
export function tapeAcross(pen, x, y, [z0, z1], long = 0.3, tall = 0.05) {
  if (pen.detail < 2) return;
  const n = Math.round((z1 - z0) / long);
  // It reaches over both sides, whose colours do not mirror each other.
  pen.on("own", () => {
    for (let i = 0; i < n; i++) {
      const [a, b] = [mix(z0, z1, i / n), mix(z0, z1, (i + 1) / n)];
      pen.face([[x, y, a], [x, y, b], [x, y + tall, b], [x, y + tall, a]], i % 2 ? K.whiteTape : K.redTape);
    }
  });
}
/** What is under a truck between its wheels: two long beams, a shaft, axles and springs. */
export function frame(pen, [x0, x1], y, axles, { half = 0.42, tall = 0.24, r = 0.5 } = {}) {
  pen.box([x0, x1], [y - tall, y], [half - 0.09, half], P.trim, { without: "xX" });
  if (pen.detail < 1) return;
  pen.on("own", () => {
    if (pen.detail > 1) pen.bar(0, [axles.at(-1), axles[0] - 0.7], [0, r + 0.02, 0], 0.06, P.trim, 6);
    axles.forEach((x, n) => {
      pen.bar(2, [-0.85, 0.85], [x, r, 0], n ? 0.1 : 0.06, P.trim, pen.by(4, 4, 6, 8, 8));
      if (n) pen.lathe([[-0.24, 0.05, P.trim], [-0.1, 0.21, P.trim], [0.1, 0.21, P.trim], [0.24, 0.05]], [x, r, 0], 2, pen.by(5, 5, 8, 10, 12));
    });
  });
  if (pen.detail > 2)
    for (const x of axles) pen.prism([[x - 0.6, y - 0.18], [x, y - 0.32], [x + 0.6, y - 0.18], [x, y - 0.24]], 2, half - 0.02, half + 0.06, K.steel);
}
/** A flap of rubber behind a wheel. */
export const flap = (pen, x, [y0, y1], [z0, z1]) => pen.box([x - 0.012, x + 0.012], [y0, y1], [z0, z1], P.trim);
export { rect, round, disc, steps };
