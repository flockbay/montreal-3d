/**
 * A city bus of Montréal after photographs of the Nova LFS: 12.2 m, blue around the front, slanted
 * bands at the back, a black band of windows, two doors on the right and a lit sign with its line.
 */
import { Drawing, hull, merged, mix } from "./heavy_kit.mjs";
import { arch, archHole, driversPlace, frame, kinds as K, lamp, mirror, plate, rect, round, steps, truckWheels } from "./heavy_parts.mjs";

export const lines = ["31 Saint-Denis", "55 Saint-Laurent", "99 Villeray", "193 Jarry"];
const axles = [3.2, -3.0],
  r = 0.5,
  floor = 0.93;

export function drawBus(detail) {
  const pen = new Drawing(detail);
  const h = hull({
    front: (y) => 5.98 - Math.max(0, y - 1.05) * 0.18,
    back: (y) => -6.0 + Math.max(0, y - 1.4) * 0.03,
    half: (y) => 1.285 - Math.max(0, y - 1.1) * 0.025,
    bottom: 0.36, eaves: 2.8, bulge: 0.18, corner: 0.26, rear: 0.13, dome: 0.24, crown: 0.05, blend: 1.1, level: 1,
  });
  const { side: S, back: B } = h,
    { a, c, e } = h.ends;
  const soft = pen.by(0, 0, 1, 2, 4),
    fine = detail > 2;
  const glass = detail > 1 ? K.glass : K.litGlass;
  const seam = (x, y0, y1) => fine && [rect(S(x), S(x) + 0.009, y0, y1), K.trim];

  /** One window with its frame, whose upper part slides. */
  const pane = (x0, x1, y0, y1, slides = true) => {
    const g = 0.035;
    return [
      [round(S(x0), S(x1), y0, y1, 0.09, soft), glass],
      slides && detail > 1 && [rect(S(x0) + g, S(x1) - g, mix(y0, y1, 0.66), mix(y0, y1, 0.66) + 0.035), K.gloss],
      slides && fine && [rect(S((x0 + x1) / 2) - 0.015, S((x0 + x1) / 2) + 0.015, mix(y0, y1, 0.66), y1), K.gloss],
    ];
  };
  const door = (x0, x1) => {
    const mid = (x0 + x1) / 2;
    return [
      [round(S(x0), S(x1), 0.4, 2.46, 0.05, soft), K.gloss],
      ...[[x0, mid], [mid, x1]].flatMap(([p, q]) => [
        [round(S(p) + 0.05, S(q) - 0.05, 0.56, 2.36, 0.06, soft), glass],
        fine && [rect(S((p + q) / 2) - 0.012, S((p + q) / 2) + 0.012, 1.1, 1.6), K.poles],
      ]),
      detail > 1 && [rect(S(mid) - 0.012, S(mid) + 0.012, 0.4, 2.4), K.trim],
    ];
  };
  const common = (right) => [
    // Blue around the front, over the first windows and down behind the front corner.
    [rect(0, S(4.45), 0.36, h.top + 0.1), K.sky],
    [[[S(4.45), 2.3], [S(1.9), 2.3], [S(0.9), h.top + 0.1], [S(4.45), h.top + 0.1]], K.sky],
    [[[S(4.45), 0.36], [S(4.35), 0.36], [S(3.0), 2.4], [S(4.45), 2.4]], K.sky],
    // Bands that lean forward at the back.
    ...[[-2.75, K.sky], [-3.55, K.leaf], [-4.35, K.lemon]].map(([x, kind]) => [
      [[S(x), floor], [S(x - 0.8), floor], [S(x - 0.8 + 0.95), h.top + 0.1], [S(x + 0.95), h.top + 0.1]],
      kind,
    ]),
    // Bare metal along the bottom, and a dark line above it.
    [rect(S(5.72), B(0.95), 0.3, floor), K.grey],
    [rect(S(5.72), B(0.95), floor, floor + 0.022), K.trim],
    // The front below the windshield is white in the middle.
    [[[-0.1, 0.7], [0.72, 0.7], [0.62, 1.16], [-0.1, 1.16]], K.white],
    // The windshield, and above it the dark glass in front of the sign.
    [round(-1, a + 0.2, 1.17, 2.83, 0.13, soft), K.gloss],
    [round(-1, a + 0.13, 1.25, 2.36, 0.1, soft), glass],
    // Windows in one dark band.
    [round(S(right ? 4.05 : 5.42), S(right ? -0.5 : -2.3), 1.2, 2.42, 0.1, soft), K.gloss],
    ...(right ? [] : pane(5.36, 4.42, 1.27, 2.36, false)),
    ...(right ? [[4.0, 3.03], [2.97, 1.87], [1.81, 0.71], [0.65, -0.44]] : [[4.24, 3.03], [2.97, 1.76], [1.7, 0.49], [0.43, -0.78], [-0.84, -2.24]]).flatMap(([p, q]) => pane(p, q, 1.27, 2.36)),
    [round(S(right ? -2.3 : -3.9), S(-5.2), 1.55, 2.42, 0.1, soft), K.gloss],
    ...pane(right ? -2.36 : -3.96, right ? -3.7 : -5.14, 1.62, 2.36, false),
    ...(right ? pane(-3.76, -5.14, 1.62, 2.36, false) : []),
    ...(right ? [...door(5.5, 4.3), ...door(-0.72, -2.02)] : []),
    ...axles.map((x) => [archHole(pen, S(x), r, 0.62), null]),
    // Joints between the panels, flaps, the fuel cap, and the grilles over the engine.
    ...[2.35, 1.2, 0.05, -1.1, -4.2, -5.0].map((x) => seam(x, 0.36, floor)),
    ...[2.35, -2.4, -5.4].map((x) => seam(x, floor, 1.2)),
    ...(fine ? steps(2.5, 2.74, 0.06).map((y) => [rect(S(-5.35), S(-5.75), y, y + 0.03), K.trim]) : detail > 0 ? [[rect(S(-5.35), S(-5.75), 2.48, 2.76), K.trim]] : []),
    ...(detail > 1 ? [[rect(S(-3.95), S(-4.95), 0.45, 0.82), K.dark], [rect(S(-3.98), S(-4.92), 0.48, 0.79), K.grey]] : []),
    ...(fine ? steps(0.52, 0.72, 0.06).map((y) => [rect(S(-4.05), S(-4.85), y, y + 0.03), K.trim]) : []),
    // The back: a dark window for the number of the line, and the door of the engine under it.
    [round(B(-1), B(0.62), 1.72, 2.3, 0.06, soft), K.gloss],
    [round(B(-1), B(0.86), 0.62, 1.5, 0.05, soft), K.grey],
    ...(detail > 1 ? (fine ? steps(0.72, 1.38, 0.075) : steps(0.72, 1.35, 0.15)).map((y) => [rect(B(0.76), B(0.4), y, y + (fine ? 0.045 : 0.08)), K.trim]) : [[rect(B(0.76), B(0.4), 0.72, 1.4), K.trim]]),
    ...(fine ? steps(2.44, 2.7, 0.06).map((y) => [rect(B(1.0), B(0.1), y, y + 0.03), K.trim]) : []),
  ].filter(Boolean);
  pen.on("own", () => {
    for (const side of [1, -1])
      h.draw(pen, { kind: K.paint, paint: common(side > 0), side, us: detail > 0 ? [S(4.45)] : [], vs: [floor] });
  });

  // An advertisement in its frame on each side: plain words.
  if (detail > 0)
    pen.on("own", () => {
      for (const side of [1, -1]) {
        const [x0, x1] = side > 0 ? [2.35, -0.45] : [2.35, -2.2];
        const z = side * 1.297;
        pen.box([x1, x0], [0.5, 1.13], side > 0 ? [1.27, z] : [z, -1.27], K.aluminium, { cut: 0.008 });
        const right = [side, 0, 0];
        const quad = (p, q, y0, y1, kind) => {
          const ring = [[q, y0], [p, y0], [p, y1], [q, y1]].map(([x, y]) => [x, y, side * 1.2985]);
          pen.face(side > 0 ? ring : ring.toReversed(), kind);
        };
        const strip = side > 0 ? x1 + 0.6 : x1 + 0.7;
        quad(x0 - 0.04, strip, 0.54, 1.09, side > 0 ? K.leaf : K.red_);
        quad(strip, x1 + 0.04, 0.54, 1.09, K.lemon);
        if (detail > 1) {
          pen.text(side > 0 ? "LISEZ DEHORS" : "MANGEZ LOCAL", { at: [(x0 + x1) / 2 + 0.3, 0.88, side * 1.301], right, up: [0, 1, 0], size: 0.27, kind: K.white });
          pen.text(side > 0 ? "La biblio est gratuite" : "Au marché du quartier", { at: [(x0 + x1) / 2 + 0.3, 0.66, side * 1.301], right, up: [0, 1, 0], size: 0.14, kind: K.white });
        }
      }
    });

  // Bumpers.
  const bumper = hull({ front: 6.1, back: -6.095, half: 1.27, bottom: 0.38, eaves: 0.7, bulge: 0.15, corner: 0.26, rear: 0.12, dome: 0.05, level: 0.5 });
  bumper.draw(pen, { kind: K.trim, to: bumper.side(5.42), lid: false });
  bumper.draw(pen, { kind: K.trim, from: bumper.side(-5.85), lid: false, paint: detail > 1 ? [[rect(bumper.back(0.3), bumper.back(-1), 0.42, 0.66), K.dark]] : [] });
  pen.face([[6.02, 0.72, 0], [5.6, 0.72, 0], [5.6, 0.72, 1.2], [5.72, 0.72, 1.2], [5.88, 0.72, 1.05]].toReversed(), K.trim);
  pen.face([[-6.05, 0.72, 0], [-5.9, 0.72, 0], [-5.9, 0.72, 1.24], [-5.98, 0.72, 1.24]], K.trim);

  // Lamps.
  const spot = (z, y, off = 0) => h.at(h.front(z), y, off);
  lamp(pen, spot(0.94, 0.96, 0.0), 0.095, 1);
  if (detail > 0) {
    lamp(pen, [spot(1.09, 1.0)[0] - 0.012, 1.02, 1.1], 0.05, 1, { bowl: null, cover: K.amber });
    for (const z of detail > 1 ? [0.0, 0.2] : []) plate(pen, [h.map(z, 2.9)[0] - 0.02, 2.93, z || 0.0], [z ? 0.1 : 0.1, 0.035], K.amber, 0, 1);
    plate(pen, [h.map(1.0, 2.9)[0] - 0.03, 2.93, 1.0], [0.1, 0.035], K.amber, 0, 1);
    for (const [y, kind] of [[1.62, K.amber], [1.42, K.red], [1.22, K.red], [1.03, K.lens]]) lamp(pen, [-5.995, y, 1.06], 0.075, -1, { bowl: kind === K.red ? K.bulb : null, cover: kind });
    plate(pen, [-5.96, 2.72, 0.2], [0.3, 0.05], K.red);
    if (fine) for (const x of [5.05, 0.9, -5.55]) plate(pen, [x, 1.13, 1.283], [0.09, 0.04], x < 0 ? K.red : K.amber, 2, 1);
  } else plate(pen, [-6.0, 1.32, 1.06], [0.16, 0.5], K.red);

  // What stands on the roof.
  pen.box([-5.5, -2.6], [2.95, 3.22], [0, 0.92], K.white, { cut: 0.1, without: "zy" });
  if (detail > 0) {
    pen.box([2.0, 3.6], [2.95, 3.13], [0, 0.62], K.white, { cut: 0.07, without: "zy" });
    if (fine) {
      for (const x of steps(-5.3, -4.2, 0.12)) pen.box([x, x + 0.05], [3.2, 3.232], [0.1, 0.8], K.trim, { without: "y" });
      pen.box([-1.2, -0.5], [2.95, 3.09], [0, 0.35], K.grey, { cut: 0.03, without: "zy" });
    }
  }
  // Its mirrors hang ahead of the corners.
  mirror(pen, [[5.66, 2.45, 1.16], [5.78, 1.6, 1.2]], [5.98, 1.92, 1.42], { tall: 0.5, wide: 0.24 });
  if (detail > 1) for (const z of [0.12, 0.75]) pen.on("own", () => {
    for (const s of [1, -1]) {
      const p = h.at(h.front(z), 1.22, 0.02),
        q = h.at(h.front(z * 0.3 + 0.1), 1.75, 0.012);
      if (z < 0.5) pen.tube([[p[0], p[1], s * 0.75], [q[0], 1.55, s * 0.22]], 0.012, K.trim, 4);
    }
  });

  pen.on("own", () => {
    const up = [-0.15, 1, 0].map((v) => v / Math.hypot(0.15, 1));
    // The line it serves, one of four of the neighbourhood.
    if (detail > 1)
      lines.forEach((line, n) => {
        const face = h.at(0, 2.59, 0.012);
        pen.dots(line, { at: face, right: [0, 0, -1], up, step: 0.0205, kind: K.display + 1024 * (n + 1) });
        const [number] = line.split(" ");
        pen.dots(number, { at: [-5.99, 2.02, 0.12], right: [0, 0, 1], up: [0, 1, 0], step: 0.034, kind: K.display + 1024 * (n + 1) });
        if (fine) pen.dots(number, { at: [3.5, 2.2, 1.262], right: [1, 0, 0], up: [0, 1, 0], step: 0.02, kind: K.display + 1024 * (n + 1) });
      });
    else {
      const face = h.at(0, 2.59, 0.012);
      for (const [z0, z1] of [[0.62, 0.42], [0.32, -0.62]]) pen.face([[face[0], 2.53, z0], [face[0], 2.53, z1], [face[0] - 0.02, 2.65, z1], [face[0] - 0.02, 2.65, z0]], K.display);
    }
    if (detail > 1) {
      pen.text("40-193", { at: h.at(0, 0.93, 0.004), right: [0, 0, -1], up: [0, 1, 0], size: 0.17, kind: K.black });
      for (const s of [1, -1]) pen.text("40-193", { at: [4.0, 2.66, s * 1.2485], right: [s, 0, 0], up: [0, 1, 0], size: 0.16, kind: K.white });
      pen.text("40-193", { at: [-5.975, 2.38, 0], right: [0, 0, 1], up: [0, 1, 0], size: 0.13, kind: K.black });
    }
  });

  // Under it, and the arches.
  const sides = [0.36, 0.42];
  pen.box([-5.7, 5.6], sides, [0, 0.66], K.trim, { without: "zxX" });
  for (const [x0, x1] of [[3.82, 5.5], [-2.38, 2.58], [-5.7, -3.62]]) pen.box([x0, x1], sides, [0.66, 1.26], K.trim, { without: "zxX" });
  for (const x of axles) arch(pen, x, r, 0.62, [1.284, 0.66], { lip: 0.012, low: 0.36 });
  frame(pen, [-5.6, 5.4], 0.42, axles, { r });

  // What one sees through the windows.
  if (detail > 1)
    pen.on("inside", () => {
      const flat = (x0, x1, y, z, kind, up) => {
        const ring = [[x0, y, -z], [x0, y, z], [x1, y, z], [x1, y, -z]];
        pen.face(up ? ring : ring.toReversed(), kind);
      };
      flat(-5.4, 5.2, 0.5, 1.2, K.floor, true);
      flat(-5.4, 5.2, 2.5, 1.1, K.ceiling, false);
      pen.face([[-5.3, 0.5, -1.2], [-5.3, 0.5, 1.2], [-5.3, 2.5, 1.1], [-5.3, 2.5, -1.1]].toReversed(), K.panels);
      const row = (x, z, y) => {
        for (const own of fine ? [z - 0.22, z + 0.22] : [z]) {
          const w = fine ? 0.2 : 0.42;
          pen.box([x - 0.2, x + 0.24], [y + 0.36, y + 0.45], [own - w, own + w], K.seats, { without: "y" });
          pen.box([x - 0.28, x - 0.2], [y + 0.4, y + 1.02], [own - w, own + w], K.seats, { cut: 0.03 });
        }
        if (fine) pen.box([x - 0.29, x - 0.27], [y + 0.36, y + 1.0], [z - 0.43, z + 0.43], K.panels);
      };
      for (const x of steps(2.6, -1.7, 0.86)) row(x, -0.74, 0.5);
      for (const x of [2.2, 1.34, 0.48]) row(x, 0.74, 0.5);
      for (const x of [-2.9, -3.75, -4.6]) for (const z of [-0.74, 0.74]) row(x, z, 0.85);
      flat(-5.3, -2.35, 0.86, 1.2, K.floor, true);
      for (const [x, z] of [[4.2, 0.72], [3.1, -0.3], [1.0, 0.32], [-0.62, 0.7], [-2.1, 0.7], [-2.2, -0.3]].slice(0, fine ? 6 : 3)) pen.tube([[x, 0.5, z], [x, 2.5, z]], 0.018, K.poles, 5);
      for (const z of [-0.45, 0.45]) pen.tube([[4.0, 2.16, z], [-5, 2.16, z]], 0.017, K.poles, 4);
      pen.box([4.02, 4.06], [0.5, 2.2], [-1.2, -0.42], K.panels);
    });
  driversPlace(pen, { x: 4.62, y: 1.0, z: 0.62, dash: 5.2, wide: 1.15, top: 1.2 });
  truckWheels(pen, { r, wide: 0.29, metal: "aluminium" });
  return pen.meshes();
}
export const bus = {
  draw: drawBus,
  axles,
  hub: [axles[0], r, 1.12],
  lamps: 0.96,
  shape: { roof: [-5.8, 5.4], cabin: [-5.95, 5.85], belt: 1.3, wide: 1.285, hood: 1.3, trunk: 1.3, length: 12.19, height: 3.05 },
};
