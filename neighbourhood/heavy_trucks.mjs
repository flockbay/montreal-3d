/** The trucks: one with a hood, whose back is a refuse body or a tipper, and one whose cab sits over its engine. */
import { Drawing, clamp, hull, merged, mix, toned } from "./heavy_kit.mjs";
import { arch, archHole, disc, driversPlace, flap, frame, kinds as K, lamp, mirror, plate, rect, round, steps, tape, tapeAcross, truckWheels } from "./heavy_parts.mjs";

/** Words on a wall: `side` 1 for the right of the vehicle, -1 for its left. */
export const written = (pen, words, [x, y, z], side, size, kind, more = {}) =>
  pen.text(words, { at: [x, y, z * side], right: [side, 0, 0], up: [0, 1, 0], size, kind, ...more });
export const behind = (pen, words, [x, y, z], size, kind, more = {}) => pen.text(words, { at: [x, y, z], right: [0, 0, 1], up: [0, 1, 0], size, kind, ...more });

/** A fender over a front wheel: a bent sheet with a round outer edge, and what is inside it. */
export function fender(pen, x, y, r, [z0, z1], kind, { from = -0.1, to = Math.PI + 0.12, soft = 0.09, long = 0 } = {}) {
  const drop = (z) => {
    const t = clamp((z - (z1 - soft)) / soft);
    return soft * (1 - Math.sqrt(1 - t * t * 0.97));
  };
  pen.sheet({
    map: (t, z) => [x + Math.cos(t) * (r - drop(z)) * (Math.cos(t) > 0 ? 1 + long : 1), y + Math.sin(t) * (r - drop(z)), z],
    us: steps(from, to, pen.by(0.6, 0.45, 0.3, 0.2, 0.14)),
    vs: merged([z0, z1 - soft, ...(pen.detail > 1 ? [z1 - soft * 0.5, z1 - soft * 0.15] : []), z1]),
    kind,
  });
  arch(pen, x, y, r - soft * 0.85, [z1, z0], { low: y + Math.sin(from) * r });
}

/** The front of a truck with a hood, whose front axle is at `x0`. The cab ends 2.3 m behind that. */
export function hooded(pen, { x0, r, body = K.cab, bumper = K.chrome, tall = 2.5, sleeper = 0 }) {
  const fine = pen.detail > 2,
    soft = pen.by(0, 0, 1, 2, 3);
  // The hood rises towards the cab and grows wider.
  const share = (x) => clamp((x - (x0 - 0.8)) / 1.6);
  const hood = hull({ front: (y) => x0 + 0.92 - Math.max(0, y - 1) * 0.12, back: x0 - 0.9, half: 0.86, bottom: 0.82, eaves: 1.46, bulge: 0.08, corner: 0.16, dome: 0.17, crown: 0.05, blend: 0.6 });
  const slope = ([x, y, z]) => [x, y + (y > 1 ? (y - 1) * 0.45 * (1 - share(x)) : 0), z * mix(1.1, 0.78, share(x))];
  pen.moved(slope, () => {
    const g = hood.front;
    hood.draw(pen, {
      kind: body,
      to: hood.side(x0 - 0.85),
      paint: [
        [round(-1, g(0.6), 0.92, 1.5, 0.07, soft), K.chrome],
        ...(pen.detail > 1
          ? [[round(-1, g(0.54), 0.98, 1.44, 0.04, soft), K.trim], ...(fine ? steps(1.0, 1.4, 0.05) : steps(1.02, 1.36, 0.11)).map((y) => [rect(-1, g(0.54), y, y + (fine ? 0.022 : 0.05)), K.chrome])]
          : [[rect(-1, g(0.54), 0.98, 1.44), K.dark]]),
        ...(fine ? steps(1.12, 1.4, 0.07).map((y) => [rect(hood.side(x0 - 0.2), hood.side(x0 - 0.62), y, y + 0.03), K.trim]) : []),
        ...(fine ? [[rect(hood.side(x0 - 0.84), hood.side(x0 - 0.83), 0.8, 1.8), K.trim]] : []),
      ],
      vs: [1],
    });
  });
  fender(pen, x0, r, r + 0.2, [0.6, 1.2], body, { long: 0.12, from: 0.1 });
  // Lamps in the front of the fenders.
  const nose = x0 + 0.77;
  pen.box([nose - 0.3, nose], [0.86, 1.16], [0.66, 1.14], body, { cut: 0.05, without: "x" });
  if (pen.detail > 1) {
    pen.box([nose - 0.1, nose + 0.012], [0.92, 1.1], [0.72, 0.99], K.lamp, { cut: 0.02, without: "x" });
    pen.box([nose - 0.1, nose + 0.02], [0.92, 1.1], [0.72, 0.99], K.lens, { cut: 0.02, without: "x" });
    pen.box([nose - 0.1, nose + 0.018], [0.92, 1.1], [1.0, 1.1], K.amber, { cut: 0.02, without: "x" });
  } else plate(pen, [nose, 1.01, 0.88], [0.4, 0.16], K.lamp, 0, 1);
  // The bumper, with holes to tow by.
  const bar = hull({ front: x0 + 1.12, back: x0 + 0.2, half: 1.2, bottom: 0.46, eaves: 0.78, bulge: 0.06, corner: 0.16, dome: 0.03 });
  bar.draw(pen, { kind: bumper, to: bar.side(x0 + 0.72), lid: false, paint: pen.detail > 1 ? [[round(bar.front(0.4), bar.front(0.62), 0.54, 0.7, 0.03, soft), K.trim], [rect(-1, 0.22, 0.52, 0.72), K.dark]] : [] });
  pen.box([x0 + 0.45, x0 + 1.05], [0.74, 0.8], [0, 1.12], K.trim, { without: "zy" });

  // The cab.
  const back = x0 - 2.3 - sleeper,
    base = x0 - 0.72;
  const cab = hull({ front: (y) => base - Math.max(0, y - 1.62) * 0.36, back, half: (y) => 1.06 - Math.max(0, y - 1.62) * 0.09, bottom: 0.82, eaves: tall, bulge: 0.12, corner: 0.18, rear: 0.1, dome: 0.17, crown: 0.05, blend: 0.55, level: 1.2 });
  const S = cab.side,
    { a } = cab.ends;
  const [door, hinge] = [back + 0.42, base - 0.36];
  const seam = (x0, x1, y0, y1) => fine && [rect(x0, x1, y0, y1), K.trim];
  cab.draw(pen, {
    kind: body,
    paint: [
      [round(-1, a + 0.13, 1.63, tall - 0.02, 0.08, soft), K.gloss],
      [round(-1, a + 0.07, 1.69, tall - 0.08, 0.07, soft), K.glass],
      fine && [rect(-1, 0.012, 1.69, tall - 0.08), K.gloss],
      seam(S(hinge), S(hinge) + 0.012, 0.84, tall - 0.02),
      seam(S(door), S(door) + 0.012, 0.84, tall - 0.02),
      seam(S(hinge), S(door), tall - 0.03, tall - 0.018),
      [round(S(hinge - 0.05), S(door + 0.06), 1.58, tall - 0.07, 0.07, soft), K.gloss],
      [round(S(hinge - 0.09), S(door + 0.1), 1.63, tall - 0.12, 0.06, soft), K.glass],
      pen.detail > 1 && [rect(S(hinge - 0.32) - 0.018, S(hinge - 0.32) + 0.018, 1.6, tall - 0.08), K.gloss],
      pen.detail > 1 && [round(cab.back(-1), cab.back(0.62), 1.72, tall - 0.12, 0.06, soft), K.glass],
      fine && [round(S(door + 0.1), S(door + 0.26), 1.42, 1.47, 0.015, 1), K.trim],
    ].filter(Boolean),
    vs: [1.62],
  });
  // Dots of amber over the windshield, a horn, and steps up to the doors.
  const over = cab.map(0, tall + 0.1);
  if (pen.detail > 0) {
    for (const z of [0, 0.22, 0.78]) plate(pen, [over[0] - 0.1, tall + 0.17, z], [0.09, 0.05], K.amber, 0, 1, 0.05);
    pen.on("own", () => pen.bar(0, [over[0] - 0.75, over[0] - 0.2], [0, tall + 0.23, 0.4], 0.03, K.chrome, pen.by(4, 5, 6, 8, 10), 0.055));
  }
  mirror(pen, [[hinge + 0.06, 2.2, 1.04], [hinge + 0.06, 1.62, 1.06]], [hinge + 0.22, 1.98, 1.32], { tall: 0.6, wide: 0.22, kind: bumper === K.chrome ? K.chrome : K.trim });
  if (pen.detail > 1) mirror(pen, [[x0 + 0.1, 1.35, 1.0]], [x0 + 0.3, 1.78, 1.12], { round: true, wide: 0.1 });
  pen.box([door - 0.1, hinge + 0.1], [0.46, 0.84], [0.62, 1.12], K.aluminium, { cut: 0.09, without: "z" });
  if (pen.detail > 1) for (const y of [0.48, 0.8]) pen.box([door + 0.05, hinge - 0.1], [y, y + 0.03], [1.08, 1.2], K.steel, { cut: 0.008 });
  if (fine) for (const [x, y0] of [[door - 0.07, 1.25], [hinge + 0.07, 1.0]]) pen.tube([[x, y0, 1.07], [x, y0 + 0.02, 1.13], [x, y0 + 0.75, 1.1], [x, y0 + 0.78, 1.02]], 0.014, K.chrome, 5);
  if (pen.detail > 1)
    pen.on("own", () => {
      // Its wipers, and the pipe of the exhaust behind the cab.
      for (const [z, q] of [[-0.62, -0.1], [0.1, 0.62]]) {
        const [m, n] = [cab.at(Math.abs(z), 1.68, 0.012), cab.at(Math.abs(q), 2.02, 0.012)];
        pen.tube([[m[0], m[1], z], [n[0], n[1], q]], 0.011, K.trim, 3);
      }
    });
  driversPlace(pen, { x: back + 0.72, y: 1.42, z: 0.52, dash: base - 0.32, wide: 0.92, top: 1.66 });
  return { back, base, hinge, door, tall: tall + 0.17 };
}
/** An exhaust that stands behind the cab on the right, with a shield of bright metal. */
function stack(pen, x, z, top) {
  pen.on("own", () => {
    pen.bar(1, [0.7, top], [x, 0, z], 0.06, K.chrome, pen.by(4, 5, 8, 12, 16));
    if (pen.detail > 1) {
      pen.bar(1, [1.2, top - 0.6], [x, 0, z], 0.095, K.aluminium, pen.by(4, 5, 8, 12, 16));
      pen.tube([[x, top - 0.02, z], [x - 0.04, top + 0.1, z], [x - 0.16, top + 0.17, z]], 0.058, K.chrome, pen.by(4, 5, 6, 10, 12));
    }
  });
}
const guard = (pen, x0, x1, y, z0, z1) => {
  if (pen.detail < 1) return;
  const n = pen.by(3, 3, 5, 7, 9);
  const arc = (x, from, to) => Array.from({ length: n + 1 }, (_, i) => mix(from, to, i / n)).map((t) => [x + Math.cos(t) * 0.6, y + Math.sin(t) * 0.6]);
  const line = [...arc(x0, 0.35, Math.PI / 2), ...arc(x1, Math.PI / 2, Math.PI - 0.35)];
  for (let i = 1; i < line.length; i++) {
    const [p, q] = [line[i - 1], line[i]];
    pen.face([[...p, z0], [...p, z1], [...q, z1], [...q, z0]].toReversed(), K.trim);
    pen.face([[...p, z0], [...p, z1], [...q, z1], [...q, z0]], K.trim);
  }
};

/** A refuse truck that is loaded from behind, as the contractors of the boroughs drive them. */
function drawGarbage(detail) {
  const pen = new Drawing(detail);
  const fine = detail > 2;
  const x0 = garbage.axles[0],
    r = 0.52;
  const { back } = hooded(pen, { x0, r, body: K.cab });
  const front = back - 0.22,
    end = -3.45,
    [low, high] = [1.08, 3.12];
  const box = hull({ front, back: end, half: 1.2, bottom: low, eaves: high, corner: 0.05, rear: 0.03, dome: 0.2, crown: 0.07 });
  box.draw(pen, { kind: K.load, paint: [[rect(-1, box.front(0.9), 1.3, 3.0), K.dark], detail > 1 && [rect(box.side(front - 0.2), box.side(end + 0.25), 1.55, 1.75), K.cab]].filter(Boolean) });
  // Ribs of folded steel around it.
  if (detail > 0)
    for (const x of steps(front - 0.12, end + 0.12, detail > 1 ? 0.78 : 1.5)) {
      pen.box([x - 0.045, x + 0.045], [low, high + 0.03], [1.19, 1.255], K.load, { cut: 0.015, without: "z" });
      if (detail > 1) pen.box([x - 0.045, x + 0.045], [high + 0.18, high + 0.28], [0, 0.98], K.load, { cut: 0.02, without: "zy" });
    }
  pen.box([end, front], [low - 0.02, low + 0.1], [1.15, 1.25], K.load, { cut: 0.02, without: "z" });
  if (detail > 0) pen.box([-2.72, 0.02], [2.08, 2.78], [1.19, 1.262], K.white, { cut: 0.01, without: "z" });
  tape(pen, [end + 0.1, front - 0.1], low + 0.015, 1.252);
  // The tailgate: two cheeks, the cover over the blade, and the trough that the bags are thrown in.
  const at = (list) => list.map(([x, y]) => [end + x, y]);
  pen.prism(at([[0, 3.3], [-0.5, 3.3], [-1.2, 2.1], [-1.46, 1.2], [-1.4, 0.92], [-1.1, 0.72], [-0.4, 0.72], [0, 1.0]]), 2, 1.08, 1.22, K.load);
  pen.prism(at([[0, 3.28], [-0.5, 3.28], [-1.14, 2.18], [-1.02, 2.1], [-0.5, 2.5], [0, 2.7]]), 2, 0, 1.08, K.load, { caps: "" });
  pen.prism(at([[-1.44, 1.2], [-1.4, 0.94], [-1.1, 0.74], [-0.4, 0.74], [0, 1.0], [0, 1.2], [-0.45, 0.9], [-1.05, 0.9], [-1.36, 1.2]]), 2, 0, 1.08, K.steel, { caps: "" });
  pen.face([[end - 0.02, 1.0, 0], [end - 0.02, 2.75, 0], [end - 0.02, 2.75, 1.08], [end - 0.02, 1.0, 1.08]], K.trim);
  if (detail > 1) {
    pen.prism(at([[-0.1, 2.7], [-0.72, 2.32], [-0.98, 1.72], [-0.86, 1.68], [-0.5, 2.05], [-0.1, 2.3]]), 2, 0, 1.05, K.steel, { caps: "" });
    pen.on("own", () => {
      for (const [x, y, z, s, kind] of [[-0.75, 1.08, -0.6, 0.27, K.trim], [-0.6, 1.12, 0.1, 0.3, K.trim], [-0.95, 1.05, 0.6, 0.25, K.white], [-0.4, 1.2, 0.72, 0.27, K.trim]])
        pen.lathe([[-s * 0.6, 0, kind], [-s * 0.5, s * 0.8, kind], [0, s, kind], [s * 0.5, s * 0.7, kind], [s * 0.72, s * 0.15, kind], [s, s * 0.2, kind], [s, 0]], [end + x, y, z], 1, fine ? 11 : 7);
    });
    // The rams beside the hopper.
    pen.bar(1, [1.6, 2.9], [end - 0.3, 0, 1.29], 0.045, K.steel, pen.by(4, 5, 6, 8, 10));
    pen.bar(1, [1.3, 1.7], [end - 0.3, 0, 1.29], 0.03, K.chrome, pen.by(4, 5, 6, 8, 10));
  }
  // Steps and handles for those who ride along.
  pen.box([end - 1.42, end - 1.0], [0.5, 0.55], [0.86, 1.24], K.steel, { cut: 0.01 });
  if (detail > 1) {
    pen.tube([[end - 1.1, 0.75, 1.15], [end - 1.18, 0.55, 1.15]], 0.03, K.trim);
    pen.tube([[end - 1.27, 2.1, 1.15], [end - 1.42, 2.05, 1.18], [end - 1.52, 1.4, 1.18], [end - 1.46, 1.3, 1.15]], 0.018, K.lemon);
  }
  // Lamps, stripes and words across the back.
  const slant = (z, y) => [end - 0.5 - ((3.28 - y) / 1.1) * 0.64 - 0.012, y, z];
  if (detail > 0)
    for (const [z, y, kind] of [[0.95, 3.1, K.red], [0.72, 3.1, K.amber], [0.12, 3.1, K.red]]) plate(pen, slant(z, y), [0.17, 0.08], kind, 0, -1, 0.05);
  for (const [z, kind] of [[0.98, K.red], [0.8, K.red], [0.62, K.amber], [0.45, K.lens]]) lamp(pen, [end - 1.425, 1.03, z], 0.062, -1, { bowl: null, cover: kind });
  if (detail > 1) {
    const n = 14;
    for (let i = 0; i < n; i++) {
      const [p, q] = [-1.06 + (2.12 * i) / n, -1.06 + (2.12 * (i + 1)) / n];
      pen.on("own", () => pen.face([[...slant(p, 2.26)], [...slant(q, 2.26)], [...slant(q, 2.36)], [...slant(p, 2.36)]], i % 2 ? K.yellowTape : K.black));
    }
    pen.on("own", () => {
      const up = [0.5, 0.86, 0];
      pen.face([slant(-0.98, 2.44), slant(0.98, 2.44), slant(0.98, 2.95), slant(-0.98, 2.95)].map(([x, ...p]) => [x + 0.006, ...p]), K.black);
      pen.text("ATTENTION", { at: slant(0, 2.8), right: [0, 0, 1], up, size: 0.27, kind: K.lemon });
      pen.text("ARRÊTS FRÉQUENTS", { at: slant(0, 2.55), right: [0, 0, 1], up, size: 0.165, kind: K.lemon });
      const loads = ["ORDURES", "RECYCLAGE", "COMPOST", "COLLECTE"];
      loads.forEach((words, n) => {
        for (const s of [1, -1]) written(pen, words, [-1.35, 2.43, 1.265], s, 0.46, toned(K.white & 31, 10, n + 1));
      });
    });
    pen.box([-0.4, 0.1], [high + 0.27, high + 0.36], [0, 0.22], K.amber, { cut: 0.03, without: "zy" });
  } else pen.box([-0.3, 0.1], [high + 0.27, high + 0.34], [0, 0.2], K.amber, { without: "zy" });
  // Chassis.
  frame(pen, [end - 0.2, x0 + 0.6], 1.02, garbage.axles, { r });
  guard(pen, garbage.axles[1], garbage.axles[2], r, 0.72, 1.24);
  pen.box([-0.75, 0.55], [0.5, 1.0], [0.55, 1.12], K.trim, { cut: 0.04, without: "z" });
  flap(pen, garbage.axles[2] - 0.68, [0.2, 0.9], [0.62, 1.2]);
  if (detail > 0) stack(pen, back - 0.1, 0.92, 3.25);
  truckWheels(pen, { r, metal: "white", hub: "steel" });
  return pen.meshes();
}
export const garbage = {
  draw: drawGarbage,
  axles: [3.55, -1.35, -2.65],
  tandem: 1.3,
  hub: [3.55, 0.52, 1.04],
  lamps: 1.02,
  shape: { roof: [-4.4, 1.9], cabin: [-4.7, 2.3], belt: 2.6, wide: 1.2, hood: 1.7, trunk: 2.6, length: 9.6, height: 3.35 },
};

/** A truck with ten wheels and a steel tipper: it carries off earth in summer and snow in winter. */
function drawDump(detail) {
  const pen = new Drawing(detail);
  const x0 = dump.axles[0],
    r = 0.52;
  const { back } = hooded(pen, { x0, r, body: K.cab });
  const front = back - 0.2,
    end = -3.95,
    [low, high] = [1.12, 2.62];
  const wall = 0.07;
  // Its sides lean out a little; the front one reaches over the cab.
  pen.moved(([x, y, z]) => [x, y, z * (1 + 0.035 * clamp((y - low) / 1.5))], () => {
    pen.box([end, front], [low, high], [1.12, 1.12 + wall], K.load, { cut: 0.01 });
    pen.box([end, front], [low - 0.02, low + 0.06], [0, 1.12], K.steel, { without: "z" });
    pen.box([front - 0.07, front], [low, high + 0.45], [0, 1.18], K.load, { without: "z" });
    pen.box([end - 0.06, end], [low + 0.02, high - 0.05], [0, 1.18], K.load, { cut: 0.01, without: "z" });
    pen.box([end - 0.02, front + 0.02], [high - 0.05, high + 0.06], [1.09, 1.24], K.load, { cut: 0.02 });
    if (detail > 0)
      for (const x of steps(front - 0.1, end + 0.08, detail > 1 ? 0.62 : 1.3)) pen.box([x - 0.05, x + 0.05], [low, high - 0.02], [1.18, 1.245], K.load, { cut: 0.02, without: "z" });
    if (detail > 1) {
      for (const z of [0.0, 0.55]) pen.box([end - 0.12, end - 0.05], [low + 0.05, high - 0.08], [z ? z - 0.05 : 0, z + 0.05], K.load, { cut: 0.02, without: z ? "X" : "Xz" });
      // What it carries.
      pen.on("own", () =>
        pen.sheet({
          map: (x, z) => [x, 2.1 + 0.42 * Math.exp(-(((x + 1.2) / 1.5) ** 2)) * (1 - (z / 1.2) ** 2) + 0.05 * Math.sin(x * 5 + z * 7) + 0.03 * Math.sin(x * 11 - z * 9), z],
          us: steps(end, front - 0.07, detail > 2 ? 0.3 : 0.6),
          vs: steps(-1.13, 1.13, detail > 2 ? 0.28 : 0.56),
          kind: K.earth,
          flip: true,
        }));
    } else pen.box([end, front], [1.9, 2.25], [0, 1.12], K.earth, { without: "zyxX" });
  });
  pen.box([front - 0.05, front + 1.15], [high + 0.4, high + 0.46], [0, 1.12], K.load, { cut: 0.02, without: "z" });
  tape(pen, [end + 0.05, front - 0.1], low - 0.01, 1.2);
  tapeAcross(pen, end - 0.062, low + 0.03, [-1.1, 1.1]);
  // The back of the frame, with its lamps.
  pen.box([end + 0.2, end + 0.32], [0.62, 0.86], [0, 1.15], K.trim, { cut: 0.02, without: "z" });
  for (const [z, kind] of [[0.95, K.red], [0.78, K.red], [0.62, K.lens]]) lamp(pen, [end + 0.2, 0.74, z], 0.06, -1, { bowl: null, cover: kind });
  if (detail > 1) {
    pen.on("own", () => {
      for (const s of [1, -1]) written(pen, "TERRE", [x0 - 1.52, 1.12, 1.0705], s, 0.15, K.dark);
    });
  }
  pen.bar(1, [high + 0.46, high + 0.6], [front + 0.9, 0, 0.75], 0.07, K.amber, pen.by(4, 5, 8, 10, 12), 0.05);
  frame(pen, [end + 0.25, x0 + 0.6], 1.06, dump.axles, { r });
  pen.box([-1.0, 0.35], [0.5, 1.0], [0.55, 1.1], K.aluminium, { cut: 0.14, without: "z" });
  flap(pen, dump.axles[2] - 0.68, [0.2, 0.95], [0.62, 1.2]);
  guard(pen, dump.axles[1], dump.axles[2], r, 0.72, 1.18);
  if (detail > 0) stack(pen, back - 0.08, 0.92, 2.95);
  truckWheels(pen, { r, metal: "aluminium" });
  return pen.meshes();
}
export const dump = {
  draw: drawDump,
  axles: [3.05, -1.75, -3.05],
  tandem: 1.3,
  hub: [3.05, 0.52, 1.04],
  lamps: 1.02,
  shape: { roof: [-3.6, 1.4], cabin: [-3.9, 1.8], belt: 2.1, wide: 1.2, hood: 1.7, trunk: 2.1, length: 8.3, height: 3.05 },
};

/** A delivery truck with a box of aluminium behind a cab over the engine. */
function drawBox(detail) {
  const pen = new Drawing(detail);
  const fine = detail > 2,
    soft = pen.by(0, 0, 1, 2, 3);
  const [x0, x1] = boxtruck.axles,
    r = 0.42;
  const nose = 3.74,
    back = 1.92;
  const cab = hull({ front: (y) => nose - Math.max(0, y - 1.3) * 0.33 - Math.max(0, 0.75 - y) * 0.1, back, half: (y) => 1.0 - Math.max(0, y - 1.3) * 0.1, bottom: 0.6, eaves: 2.12, bulge: 0.1, corner: 0.24, rear: 0.08, dome: 0.2, crown: 0.06, blend: 0.6, level: 1.2 });
  const S = cab.side,
    { a } = cab.ends;
  const [hinge, door] = [3.18, 2.08];
  const seam = (u0, u1, y0, y1) => fine && [rect(u0, u1, y0, y1), K.trim];
  cab.draw(pen, {
    kind: K.white,
    paint: [
      [round(-1, a + 0.2, 1.3, 2.13, 0.1, soft), K.gloss],
      [round(-1, a + 0.13, 1.36, 2.06, 0.08, soft), K.glass],
      // The grille, its bright lip and the bumper with the lamps.
      [[[-1, 0.92], [0.62, 0.92], [0.56, 1.12], [-1, 1.12]], K.trim],
      ...(detail > 1 ? [[rect(-1, 0.6, 1.0, 1.035), K.chrome], [rect(-1, 0.55, 0.62, 0.78), K.trim], [round(0.6, 0.72, 0.64, 0.74, 0.03, soft), K.trim]] : []),
      [[[0.67, 0.83], [a + 0.27, 0.89], [a + 0.27, 1.17], [0.61, 1.045]], K.trim],
      [[[0.7, 0.86], [a + 0.24, 0.92], [a + 0.24, 1.14], [0.64, 1.02]], K.lamp],
      detail > 1 && [[[a + 0.12, 0.88], [a + 0.24, 0.92], [a + 0.24, 1.14], [a + 0.12, 1.11]], K.amber],
      fine && [rect(0, a + 0.3, 0.84, 0.852), K.trim],
      seam(S(hinge), S(hinge) + 0.011, 0.9, 2.14),
      seam(S(door), S(door) + 0.011, 0.75, 2.14),
      seam(S(hinge), S(door), 2.13, 2.142),
      [[[S(hinge + 0.03), 1.26], [S(door + 0.05), 1.34], [S(door + 0.05), 2.08], [S(hinge + 0.03), 2.08]], K.gloss],
      [[[S(hinge - 0.02), 1.32], [S(door + 0.09), 1.39], [S(door + 0.09), 2.03], [S(hinge - 0.02), 2.03]], K.glass],
      detail > 1 && [rect(S(2.95) - 0.015, S(2.95) + 0.015, 1.28, 2.06), K.gloss],
      fine && [round(S(door + 0.08), S(door + 0.24), 1.18, 1.23, 0.015, 1), K.trim],
      [archHole(pen, S(x0), r, 0.55), null],
    ].filter(Boolean),
    vs: [1.3],
  });
  if (detail > 1) {
    pen.sheet({ map: (u, v) => cab.at(u, v, 0.012), us: steps(0.7, a + 0.12, 0.08), vs: [0.9, 1.0], kind: K.lens, flip: true });
    pen.on("own", () => {
      for (const [z, q] of [[-0.6, 0.05], [0.0, 0.6]]) {
        const [m, n] = [cab.at(Math.abs(z), 1.36, 0.014), cab.at(Math.abs(q), 1.55, 0.014)];
        pen.tube([[m[0], m[1], z], [n[0], n[1], q]], 0.011, K.trim, 3);
      }
    });
  }
  arch(pen, x0, r, 0.55, [0.998, 0.6], { lip: 0.014, kind: K.trim, low: 0.6 });
  if (detail > 0) pen.box([2.2, 2.75], [0.5, 0.62], [0.8, 1.02], K.trim, { cut: 0.02 });
  mirror(pen, [[hinge - 0.02, 1.95, 0.95], [hinge + 0.05, 1.42, 1.0]], [3.36, 1.72, 1.24], { tall: 0.46, wide: 0.22 });
  if (detail > 0) for (const z of [0, 0.2, 0.68]) plate(pen, [cab.map(z, 2.36)[0] - 0.04, 2.31, z], [0.08, 0.035], K.amber, 0, 1);
  driversPlace(pen, { x: 2.52, y: 1.12, z: 0.48, dash: 3.12, wide: 0.88, top: 1.34 });

  // The box: smooth walls between edges of bare metal.
  const [front, end, low, high, half] = [1.72, -3.88, 1.02, 3.42, 1.21];
  const box = hull({ front, back: end, half, bottom: low, eaves: high - 0.03, corner: 0.07, rear: 0.02, dome: 0.03, crown: 0.02 });
  const T = box.side;
  box.draw(pen, {
    kind: K.white,
    paint: [
      [rect(-1, T(1.6), 0, high + 1), K.aluminium],
      [rect(T(-3.8), T(-5), 0, high + 1), K.aluminium],
      [rect(T(1.6), T(-3.8), 0, low + 0.13), K.aluminium],
      [rect(T(1.6), T(-3.8), high - 0.1, high + 1), K.aluminium],
      // Rivets along the joints of the sheets, seen as faint lines.
      ...(fine ? steps(0.7, -3.0, 0.92).map((x) => [rect(T(x), T(x) + 0.006, low + 0.13, high - 0.1), K.grey]) : []),
      // The door rolls up in slats.
      [rect(box.back(-1), box.back(1.06), low + 0.08, high - 0.22), K.white],
      ...(detail > 1 ? steps(low + 0.42, high - 0.5, 0.34).map((y) => [rect(box.back(-1), box.back(1.06), y, y + 0.014), K.grey]) : []),
      fine && [rect(box.back(1.06) , box.back(1.04), low + 0.08, high - 0.22), K.trim],
      detail > 1 && [rect(box.back(-1), box.back(0.13), low + 0.1, low + 0.2), K.dark],
    ].filter(Boolean),
  });
  tape(pen, [end + 0.1, front - 0.1], low + 0.02, half + 0.003);
  tapeAcross(pen, end - 0.003, low + 0.01, [-1.12, 1.12]);
  if (detail > 0) {
    for (const z of [0, 0.16, 1.08]) plate(pen, [end, high - 0.07, z], [0.1, 0.045], K.red);
    plate(pen, [1.66, high - 0.07, half], [0.1, 0.045], K.amber, 2, 1);
    plate(pen, [end + 0.12, high - 0.07, half], [0.1, 0.045], K.red, 2, 1);
  }
  // What the company has painted on it.
  if (detail > 1)
    pen.on("own", () => {
      const quad = (ring, side, kind) => pen.face((side > 0 ? ring : ring.toReversed()).map(([x, y]) => [x, y, side * (half + 0.004)]), kind);
      const firms = [["DÉMÉNAGEMENT", "Petits et gros"], ["FRUITS ET LÉGUMES", "Du marché à votre porte"], ["BOULANGERIE", "Pain frais du matin"]];
      firms.forEach(([name, line], n) => {
        const only = 1024 * (n + 1);
        for (const s of [1, -1]) {
          if (n === 0) quad([[-3.75, 1.2], [1.55, 1.2], [1.55, 1.55], [-3.75, 1.85]], s, K.load + only);
          if (n === 1) quad([[-3.75, 2.75], [1.55, 2.95], [1.55, 3.28], [-3.75, 3.28]], s, K.leaf + only);
          if (n === 2) quad([[-3.75, 1.2], [-2.9, 1.2], [-2.2, 3.28], [-3.75, 3.28]], s, K.orange + only);
          const x = n === 2 ? -0.4 : -1.1;
          written(pen, name, [x, 2.42, half + 0.005], s, n === 1 ? 0.42 : 0.46, (n === 1 ? K.leaf : n === 2 ? K.red_ : K.blue) + only);
          written(pen, line, [x, 2.02, half + 0.005], s, 0.24, K.dark + only);
        }
        behind(pen, name, [end - 0.004, 2.62, 0], n === 1 ? 0.2 : 0.24, (n === 1 ? K.leaf : n === 2 ? K.red_ : K.blue) + only);
      });
    });
  // Under the box: frame, tank, a step that folds down behind.
  frame(pen, [end + 0.1, 3.3], 0.9, boxtruck.axles, { r, half: 0.4, tall: 0.18 });
  for (const x of steps(1.4, end + 0.3, detail > 1 ? 0.75 : 2.5)) pen.box([x - 0.04, x + 0.04], [0.9, low], [0, half - 0.05], K.steel, { without: "zy" });
  pen.box([0.1, 1.2], [0.48, 0.86], [0.5, 1.05], K.trim, { cut: 0.05, without: "z" });
  pen.box([-0.95, -0.3], [0.5, 0.86], [0.6, 1.08], K.steel, { cut: 0.02, without: "z" });
  pen.box([end - 0.12, end + 0.02], [0.52, 0.6], [0, 1.12], K.trim, { cut: 0.015, without: "z" });
  pen.box([end - 0.03, end + 0.05], [0.6, low], [0.72, 0.8], K.trim, { without: "yY" });
  tapeAcross(pen, end - 0.123, 0.535, [-1.1, 1.1]);
  for (const [z, kind] of [[1.0, K.red], [0.86, K.amber], [0.6, K.lens]]) lamp(pen, [end + 0.0, 0.84, z], 0.055, -1, { bowl: null, cover: kind });
  plate(pen, [end + 0.02, 0.84, 0], [0.42, 0.24], K.trim, 0, -1);
  flap(pen, x1 - 0.6, [0.18, 0.9], [0.62, 1.12]);
  truckWheels(pen, { r, wide: 0.23, metal: "white", hub: "steel", holes: 6 });
  return pen.meshes();
}
export const boxtruck = {
  draw: drawBox,
  axles: [2.86, -1.72],
  hub: [2.86, 0.42, 0.86],
  lamps: 0.98,
  shape: { roof: [-3.6, 2.9], cabin: [-3.8, 3.3], belt: 2.3, wide: 1.18, hood: 2.0, trunk: 2.3, length: 7.7, height: 3.42 },
};
