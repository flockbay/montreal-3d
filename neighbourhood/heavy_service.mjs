/** A school bus, an ambulance and a fire engine. */
import { Drawing, clamp, hull, mix } from "./heavy_kit.mjs";
import { arch, archHole, disc, driversPlace, flap, frame, kinds as K, lamp, mirror, plate, rect, round, steps, tape, tapeAcross, truckWheels } from "./heavy_parts.mjs";
import { behind, fender, written } from "./heavy_trucks.mjs";

/** A school bus with a hood, "écoliers" over its windshield and a stop sign that folds out. */
function drawSchoolbus(detail) {
  const pen = new Drawing(detail);
  const fine = detail > 2,
    soft = pen.by(0, 0, 1, 2, 3);
  const [x0, x1] = schoolbus.axles,
    r = 0.5;
  // The hood.
  const share = (x) => clamp((x - 3.0) / 1.9);
  const hood = hull({ front: (y) => 4.86 - Math.max(0, y - 1) * 0.16, back: 2.6, half: 0.95, bottom: 0.72, eaves: 1.36, bulge: 0.1, corner: 0.2, dome: 0.18, crown: 0.05, blend: 0.7 });
  pen.moved(([x, y, z]) => [x, y + (y > 1 ? (y - 1) * 0.42 * (1 - share(x)) : 0), z * mix(1.14, 0.84, share(x))], () =>
    hood.draw(pen, {
      kind: K.paint,
      to: hood.side(2.8),
      roof: K.trim,
      paint: [
        [[[-1, 0.92], [0.66, 0.92], [0.6, 1.38], [-1, 1.38]], K.trim],
        ...(detail > 1 ? steps(0.96, 1.32, fine ? 0.06 : 0.12).map((y) => [rect(-1, 0.6, y, y + 0.025), K.steel]) : []),
        fine && [rect(hood.side(3.02), hood.side(3.008), 0.7, 1.8), K.trim],
        ...(fine ? steps(1.1, 1.3, 0.07).map((y) => [rect(hood.side(3.5), hood.side(3.12), y, y + 0.03), K.trim]) : []),
      ].filter(Boolean),
    }));
  fender(pen, x0, r, r + 0.18, [0.7, 1.2], K.paint, { long: 0.16, from: 0.05 });
  pen.box([4.42, 4.72], [0.84, 1.14], [0.74, 1.16], K.paint, { cut: 0.06, without: "x" });
  if (detail > 1) {
    pen.box([4.62, 4.732], [0.9, 1.08], [0.8, 1.0], K.lamp, { cut: 0.02, without: "x" });
    pen.box([4.62, 4.742], [0.9, 1.08], [0.8, 1.0], K.lens, { cut: 0.02, without: "x" });
    pen.box([4.62, 4.74], [0.9, 1.08], [1.02, 1.12], K.amber, { cut: 0.02, without: "x" });
  } else plate(pen, [4.72, 0.99, 0.94], [0.34, 0.16], K.lamp, 0, 1);
  const bar = hull({ front: 5.1, back: 3.4, half: 1.2, bottom: 0.46, eaves: 0.76, bulge: 0.08, corner: 0.16, dome: 0.03 });
  bar.draw(pen, { kind: K.black, to: bar.side(4.62), lid: false });
  pen.box([4.3, 5.0], [0.72, 0.78], [0, 1.1], K.trim, { without: "zy" });

  // The body. Its roof curves over, and three rails run along it.
  const h = hull({ front: (y) => 2.98 - Math.max(0, y - 1.75) * 0.16, back: (y) => -5.0 + Math.max(0, y - 1.7) * 0.05, half: (y) => 1.2 - Math.max(0, y - 1.6) * 0.03, bottom: 0.62, eaves: 2.58, bulge: 0.1, corner: 0.2, rear: 0.22, dome: 0.46, crown: 0.06, blend: 0.6, level: 1.2 });
  const { side: S, back: B } = h,
    { a } = h.ends;
  const glass = detail > 1 ? K.glass : K.litGlass;
  const windows = steps(1.9, -4.72, 0.83);
  const paint = (right) =>
    [
      [round(-1, a + 0.16, 1.72, 2.5, 0.1, soft), K.black],
      [round(-1, a + 0.1, 1.79, 2.43, 0.08, soft), glass],
      fine && [rect(-1, 0.014, 1.79, 2.43), K.black],
      [rect(S(1.98), S(-4.8), 1.78, 2.5), K.black],
      ...windows.slice(1).flatMap((x, i) => [
        [round(S(windows[i] - 0.04), S(x + 0.04), 1.84, 2.45, 0.05, soft), glass],
        detail > 1 && [rect(S(windows[i] - 0.04), S(x + 0.04), 2.13, 2.165), K.aluminium],
      ]),
      // The black rails, and the ones at the floor and the seats.
      ...(detail > 0 ? [0.98, 1.34, 1.64] : []).map((y) => [rect(S(right ? 1.95 : 2.75), B(1), y, y + 0.06), K.black]),
      ...(right
        ? [
            [round(S(2.88), S(2.06), 0.62, 2.46, 0.04, soft), K.black],
            ...[[2.84, 2.49], [2.45, 2.1]].flatMap(([p, q]) => [[round(S(p), S(q), 1.6, 2.38, 0.04, soft), glass], [round(S(p), S(q), 0.76, 1.52, 0.04, soft), glass]]),
          ]
        : [
            [round(S(2.72), S(2.02), 1.78, 2.5, 0.06, soft), K.black],
            [round(S(2.66), S(2.08), 1.84, 2.45, 0.05, soft), glass],
          ]),
      [archHole(pen, S(x1), r, 0.62), null],
      // The emergency door between two windows, at the back.
      [round(B(-1), B(0.42), 0.74, 2.5, 0.05, soft), K.black],
      [round(B(-1), B(0.405), 0.76, 2.485, 0.05, soft), K.paint],
      [round(B(-1), B(0.34), 1.76, 2.4, 0.06, soft), K.black],
      [round(B(-1), B(0.31), 1.79, 2.37, 0.06, soft), glass],
      [round(B(-1), B(0.31), 1.0, 1.4, 0.06, soft), glass],
      [round(B(0.52), B(0.98), 1.78, 2.4, 0.06, soft), K.black],
      [round(B(0.55), B(0.95), 1.81, 2.37, 0.06, soft), glass],
      ...(fine ? [...steps(1.2, -4.2, 1.35).map((x) => [rect(S(x), S(x) + 0.008, 0.62, 1.7), K.dark]), [rect(S(-3.6), S(-4.6), 0.66, 0.94), K.dark], [rect(S(-3.62), S(-4.58), 0.68, 0.92), K.paint]] : []),
    ].filter(Boolean);
  pen.on("own", () => {
    for (const side of [1, -1]) h.draw(pen, { kind: K.paint, side, paint: paint(side > 0), vs: [] });
  });

  // The caps over the front and the back, with the word and the eight lamps that stop the traffic.
  for (const [way, x] of [[1, 2.92], [-1, -5.02]]) {
    pen.box(way > 0 ? [x - 0.4, x] : [x, x + 0.4], [2.58, 2.94], [0, 1.02], K.paint, { cut: 0.05, without: way > 0 ? "xz" : "Xz" });
    const face = x + way * 0.004;
    pen.on("own", () => {
      const z = way * -1;
      pen.face([[face, 2.63, z * -0.46], [face, 2.63, z * 0.46], [face, 2.88, z * 0.46], [face, 2.88, z * -0.46]], K.yellowTape);
      if (detail > 1) pen.text("ÉCOLIERS", { at: [face + way * 0.004, 2.745, 0], right: [0, 0, z], up: [0, 1, 0], size: 0.2, narrow: 0.86, kind: K.black });
    });
    for (const [z, kind] of [[0.86, way > 0 ? K.red_ : K.red], [0.62, K.amber]]) {
      if (detail > 1) pen.box(way > 0 ? [x - 0.02, x + 0.01] : [x - 0.01, x + 0.02], [2.63, 2.88], [z - 0.12, z + 0.12], K.black, { cut: 0.01 });
      lamp(pen, [x + way * 0.02, 2.755, z], 0.085, way, { bowl: null, cover: kind, ring: detail > 1 ? K.trim : null });
    }
    if (detail > 0) for (const z of [0, 0.16]) plate(pen, [x - way * 0.12, 2.975, z], [0.09, 0.04], way > 0 ? K.amber : K.red, 0, way, 0.05);
  }
  for (const [z, y, kind, s] of [[1.04, 1.5, K.red, 0.085], [0.82, 1.5, K.red, 0.085], [0.62, 1.5, K.amber, 0.07], [0.62, 1.22, K.lens, 0.055]]) lamp(pen, [-4.985, y, z], s, -1, { bowl: null, cover: kind });
  const rearBar = hull({ front: 0, back: -5.12, half: 1.2, bottom: 0.52, eaves: 0.8, corner: 0.1, rear: 0.14, dome: 0.03 });
  rearBar.draw(pen, { kind: K.black, from: rearBar.side(-4.6), lid: false });
  pen.box([-5.08, -4.9], [0.76, 0.81], [0, 1.08], K.trim, { without: "zyX" });

  pen.on("own", () => {
    if (detail > 0) {
      // The stop sign lies against the side of the driver.
      const c = [1.72, 1.52, -1.235];
      const ring = (s) => disc(c[0], c[1], s, 8);
      pen.prism(ring(0.24), 2, -1.262, -1.245, K.whiteTape);
      pen.face(ring(0.222).map(([x, y]) => [x, y, -1.264]).toReversed(), K.redTape);
      pen.box([1.95, 2.06], [1.4, 1.64], [-1.255, -1.2], K.black, { cut: 0.01 });
      if (detail > 1) written(pen, "ARRÊT", [c[0], c[1], 1.267], -1, 0.112, K.whiteTape);
      // An arm on the bumper keeps children in sight.
      pen.tube([[5.12, 0.74, 1.12], [5.15, 0.74, 0.4], [5.13, 0.74, -0.7]], 0.02, K.yellowTape);
    }
    if (detail > 1) {
      for (const s of [1, -1]) {
        written(pen, "TRANSPORT SCOLAIRE", [-1.45, 1.49, 1.2045], s, 0.21, K.black);
        written(pen, "407", [-4.35, 1.49, 1.2045], s, 0.2, K.black);
        pen.tube([[2.7, 2.3, s * 1.1], [2.96, 2.28, s * 1.22]], 0.015, K.trim);
      }
      behind(pen, "SORTIE DE SECOURS", [-5.006, 2.545, 0], 0.09, K.black);
      behind(pen, "407", [-4.995, 1.02, 0.78], 0.17, K.black);
      pen.box([-5.03, -4.99], [1.5, 1.54], [0.2, 0.34], K.black, { cut: 0.01 });
      for (const [z, q] of [[-0.7, -0.15], [0.12, 0.7]]) {
        const [m, n] = [h.at(Math.abs(z), 1.78, 0.014), h.at(Math.abs(q), 2.1, 0.014)];
        pen.tube([[m[0], m[1], z], [n[0], n[1], q]], 0.011, K.trim, 3);
      }
    }
  });
  mirror(pen, [[2.86, 2.36, 1.08], [2.86, 1.86, 1.1]], [3.06, 2.06, 1.38], { tall: 0.42, wide: 0.24 });
  if (detail > 0) mirror(pen, [[4.3, 1.1, 1.0], [4.0, 1.18, 0.95]], [4.62, 1.5, 1.16], { round: true, wide: 0.13 });
  if (detail > 1) for (const x of [0.6, -3.0]) pen.box([x - 0.3, x + 0.3], [3.07, 3.13], [0, 0.3], K.paint, { cut: 0.03, without: "zy" });

  // Under it.
  pen.box([-4.9, 2.9], [0.6, 0.68], [0, 0.62], K.trim, { without: "zxX" });
  for (const [p, q] of [[x1 + 0.62, 2.9], [-4.9, x1 - 0.62]]) pen.box([p, q], [0.6, 0.68], [0.62, 1.17], K.trim, { without: "zxX" });
  arch(pen, x1, r, 0.62, [1.199, 0.6], { lip: 0.012, low: 0.62 });
  pen.box([2.95, 4.4], [0.55, 0.75], [0.3, 0.8], K.trim, { without: "z" });
  frame(pen, [-4.9, 4.8], 0.64, schoolbus.axles, { r });
  flap(pen, x1 - 0.66, [0.18, 0.64], [0.62, 1.16]);
  if (detail > 1)
    pen.on("inside", () => {
      const flat = (x, q, y, z, kind, up) => {
        const ring = [[x, y, -z], [x, y, z], [q, y, z], [q, y, -z]];
        pen.face(up ? ring : ring.toReversed(), kind);
      };
      flat(-4.9, 2.8, 0.98, 1.14, K.floor, true);
      flat(-4.9, 2.6, 2.78, 1.0, K.ceiling, false);
      for (const x of windows.slice(1))
        for (const s of [-1, 1]) {
          pen.box([x, x + 0.36], [1.32, 1.44], [s * 0.64 - 0.42, s * 0.64 + 0.42], K.panels, { without: "y" });
          pen.box([x - 0.08, x + 0.02], [1.32, 2.02], [s * 0.64 - 0.42, s * 0.64 + 0.42], K.panels, { cut: 0.04 });
        }
    });
  driversPlace(pen, { x: 2.18, y: 1.5, z: 0.58, dash: 2.6, wide: 1.0, top: 1.74 });
  truckWheels(pen, { r, metal: "black", hub: "steel" });
  return pen.meshes();
}
export const schoolbus = {
  draw: drawSchoolbus,
  axles: [3.98, -2.5],
  hub: [3.98, 0.5, 1.03],
  lamps: 0.99,
  shape: { roof: [-4.8, 2.6], cabin: [-4.95, 2.85], belt: 1.78, wide: 1.2, hood: 1.55, trunk: 1.78, length: 10.2, height: 3.05 },
};

/** An ambulance: a box on the front of a van, in lime with blue and white bands. */
function drawAmbulance(detail) {
  const pen = new Drawing(detail);
  const fine = detail > 2,
    soft = pen.by(0, 0, 1, 2, 3);
  const [x0, x1] = ambulance.axles,
    r = 0.39;
  // The hood falls towards the front.
  const share = (x) => clamp((x - 2.15) / 1.1);
  const nose = hull({ front: (y) => 3.24 - Math.max(0, y - 0.95) * 0.2 - Math.max(0, 0.65 - y) * 0.15, back: 1.5, half: (y) => 0.98 - Math.max(0, y - 0.95) * 0.1, bottom: 0.42, eaves: 1.04, bulge: 0.16, corner: 0.26, dome: 0.12, crown: 0.05, blend: 0.8, level: 0.7 });
  const N = nose.side,
    n = nose.ends.a;
  pen.moved(([x, y, z]) => [x, y + (y > 0.85 ? (y - 0.85) * 0.62 * (1 - share(x)) : 0), z], () =>
    nose.draw(pen, {
      kind: K.paint,
      to: N(1.72),
      paint: [
        // Bumper of bright metal, dark grille with a bar across, lamps at its ends.
        [rect(-1, N(2.72), 0.4, 0.62), detail > 1 ? K.chrome : K.aluminium],
        [rect(-1, 0.44, 0.44, 0.54), K.trim],
        [[[-1, 0.68], [0.6, 0.68], [0.6, 1.0], [-1, 1.0]], K.trim],
        [rect(-1, 0.6, 0.82, 0.87), K.chrome],
        [[[0.62, 0.7], [n + 0.26, 0.74], [n + 0.26, 0.98], [0.62, 1.0]], K.lamp],
        detail > 1 && [[[n + 0.13, 0.73], [n + 0.26, 0.74], [n + 0.26, 0.98], [n + 0.13, 0.98]], K.amber],
        fine && [rect(N(2.18), N(2.168), 0.4, 1.4), K.trim],
        [rect(N(2.9), N(1), 0.86, 0.9), K.white],
        [rect(N(2.9), N(1), 0.9, 0.99), K.blue],
        [archHole(pen, N(x0), r, 0.5), null],
      ].filter(Boolean),
      vs: [0.62],
    }));
  arch(pen, x0, r, 0.5, [0.978, 0.5], { lip: 0.018, kind: K.paint, low: 0.42 });
  // The cab, under the front of the box.
  const cab = hull({ front: (y) => 2.4 - Math.max(0, y - 1.18) * 0.86, back: 0.9, half: (y) => 0.99 - Math.max(0, y - 1.15) * 0.17, bottom: 0.42, eaves: 1.86, bulge: 0.14, corner: 0.18, rear: 0.05, dome: 0.16, crown: 0.05, blend: 0.9, level: 0.9 });
  const S = cab.side,
    { a } = cab.ends;
  const seam = (u0, u1, y0, y1) => fine && [rect(u0, u1, y0, y1), K.trim];
  cab.draw(pen, {
    kind: K.paint,
    paint: [
      [rect(-1, a, 0, 1.15), K.trim],
      [round(-1, a + 0.13, 1.19, 1.84, 0.06, soft), K.gloss],
      [round(-1, a + 0.08, 1.23, 1.79, 0.06, soft), K.glass],
      [rect(S(2.16), S(0.9), 0.86, 0.9), K.white],
      [rect(S(2.16), S(0.9), 0.9, 0.99), K.blue],
      [[[S(1.9), 1.18], [S(1.04), 1.2], [S(1.04), 1.83], [S(1.62), 1.83]], K.gloss],
      [[[S(1.84), 1.22], [S(1.08), 1.24], [S(1.08), 1.79], [S(1.6), 1.79]], K.glass],
      seam(S(1.02), S(1.02) + 0.011, 0.44, 1.86),
      seam(S(1.99), S(1.99) + 0.011, 0.44, 1.2),
      seam(S(1.99), S(1.02), 0.5, 0.51),
      fine && [round(S(1.1), S(1.27), 1.04, 1.09, 0.015, 1), K.trim],
    ].filter(Boolean),
    vs: [1.18],
  });
  mirror(pen, [[1.84, 1.36, 0.96]], [1.98, 1.4, 1.2], { tall: 0.34, wide: 0.2 });
  driversPlace(pen, { x: 1.28, y: 0.92, z: 0.44, dash: 1.86, wide: 0.86, top: 1.2 });

  // The box.
  const [front, end, low, high, half] = [1.0, -3.18, 0.44, 2.72, 1.14];
  const box = hull({ front, back: end, half, bottom: low, eaves: high, corner: 0.05, rear: 0.04, dome: 0.06, crown: 0.03 });
  const T = box.side,
    G = box.back;
  // Two bands beside each other along a line of places on the wall.
  const band = (line, at = (x) => T(x), wide = 0.1) =>
    line.slice(1).flatMap(([x, y], i) => {
      const [p, q] = line[i];
      const flat = Math.abs(q - y) < Math.abs(p - x);
      const lay = (d0, d1, kind) => [flat ? [[at(p), q + d0], [at(x), y + d0], [at(x), y + d1], [at(p), q + d1]] : [[at(p + d0), q], [at(p + d1), q], [at(x + d1), y], [at(x + d0), y]], kind];
      return [lay(0, wide * 0.5, K.white), lay(wide * 0.5, wide * 1.4, K.blue)];
    });
  const walls = (right) =>
    [
      ...band([[-1.95, 2.72], [-2.95, 1.5]], T, 0.16),
      ...band([[0.55, 0.85], [-0.62, 1.42]]),
      ...band([[-0.62, 1.42], [-3.16, 1.42]]),
      [rect(T(0.55), T(0.99), 0.9, 0.99), K.blue],
      [rect(T(0.55), T(0.99), 0.85, 0.9), K.white],
      // A window, the doors of the lockers with their latches, vents.
      [round(T(right ? 0.05 : -0.9), T(right ? -0.45 : -1.4), 1.7, 2.24, 0.08, soft), K.trim],
      [round(T(right ? 0.0 : -0.95), T(right ? -0.4 : -1.35), 1.75, 2.19, 0.06, soft), K.gloss],
      ...(fine
        ? [[0.92, 0.42, 0.55, 2.6], [right ? 0.25 : -0.75, right ? -0.62 : -1.6, 0.55, 2.6], [-2.66, -3.1, 0.55, 2.6], ...(right ? [] : [[0.3, -0.6, 0.55, 2.6]])].flatMap(([p, q, y0, y1]) => [
            [rect(T(p), T(p) + 0.01, y0, y1), K.dark], [rect(T(q), T(q) + 0.01, y0, y1), K.dark], [rect(T(p), T(q), y0, y0 + 0.01), K.dark], [rect(T(p), T(q), y1, y1 + 0.01), K.dark],
            [round(T(q + 0.17), T(q + 0.06), 0.96, 1.05, 0.02, 1), K.chrome],
          ])
        : []),
      [archHole(pen, T(x1), r, 0.52), null],
      // The back: two doors with windows, and stripes.
      ...[[0.05, 0.42]].flatMap(([p, q]) => [[round(G(p + 0.06), G(q + 0.06), 1.5, 2.28, 0.1, soft), K.trim], [round(G(p + 0.1), G(q + 0.02), 1.54, 2.24, 0.08, soft), K.gloss]]),
      ...(detail > 1 ? [[rect(G(-1), G(0.006), 0.62, 2.42), K.dark], [rect(G(0.72), G(0.728), 0.62, 2.42), K.dark], [rect(G(-1), G(0.72), 2.42, 2.43), K.dark], [round(G(0.05), G(0.09), 1.42, 1.5, 0.01, 1), K.chrome]] : []),
      [rect(G(-1), G(0.72), 1.36, 1.41), K.white],
      [rect(G(-1), G(0.72), 1.27, 1.36), K.blue],
      [rect(-1, T(5), low, low + 0.08), K.trim],
      [rect(-1, G(-1), low, low + 0.1), K.aluminium],
      ...(fine ? steps(0.9, 0.0, 0.18).flatMap((z) => [[[[G(z), 0.55], [G(z - 0.09), 0.55], [G(z - 0.2), 0.74], [G(z - 0.11), 0.74]], K.blue]]) : []),
    ].filter(Boolean);
  pen.on("own", () => {
    for (const side of [1, -1]) box.draw(pen, { kind: K.paint, side, paint: walls(side > 0) });
  });
  arch(pen, x1, r, 0.52, [1.139, 0.5], { lip: 0.02, kind: K.trim, low: 0.45 });
  // Lights all around the roof.
  if (detail > 0) {
    for (const [x, kind] of [[0.78, K.beacon], [-0.95, K.lens], [-2.2, K.lens], [-2.95, K.beacon]]) {
      plate(pen, [x, 2.55, half], [0.24, 0.14], K.chrome, 2, 1, 0.012);
      plate(pen, [x, 2.55, half + 0.01], [0.2, 0.105], kind, 2, 1, 0.045);
    }
    for (const [z, kind] of [[0.94, K.beacon], [0.62, K.beacon], [0.3, K.beacon], [0, K.lens]]) plate(pen, [front, 2.55, z], [0.24, 0.13], kind, 0, 1, 0.05);
    for (const [z, y, kind] of [[0.95, 2.52, K.beacon], [0.95, 1.98, K.amber], [0.6, 2.56, K.lens], [0.95, 0.98, K.red], [0.95, 0.84, K.amber], [0.95, 0.7, K.lens]]) plate(pen, [end, y, z], [0.2, y > 1.5 ? 0.13 : 0.1], kind, 0, -1, 0.035);
    plate(pen, [end, 2.7, 0], [0.4, 0.05], K.red);
  } else {
    plate(pen, [front, 2.55, 0.6], [0.8, 0.12], K.beacon, 0, 1);
    plate(pen, [end, 2.52, 0.92], [0.24, 0.12], K.beacon);
    plate(pen, [end, 0.84, 0.95], [0.2, 0.3], K.red);
  }
  if (detail > 1)
    pen.on("own", () => {
      for (const s of [1, -1]) {
        written(pen, "AMBULANCE", [-1.45, 1.2, half + 0.004], s, 0.25, K.blue);
        written(pen, "911", [-2.9, 1.1, half + 0.004], s, 0.2, K.blue);
        written(pen, "0319", [1.52, 0.66, 0.996], s, 0.17, K.blue);
      }
      const t = Math.hypot(1, 1.33);
      for (const s of [1, -1]) pen.text("PARAMÉDIC", { at: [-2.68, 2.18, s * (half + 0.004)], right: [(s * 1) / t, (s * 1.33) / t, 0], up: [-1.33 / t, 1 / t, 0], size: 0.17, kind: K.blue });
      behind(pen, "PARAMÉDIC", [end - 0.004, 2.56, 0], 0.125, K.blue);
      behind(pen, "AMBULANCE", [end - 0.004, 1.16, 0.0], 0.15, K.blue);
      behind(pen, "0319", [end - 0.004, 0.88, 0.45], 0.19, K.blue);
      // On the hood, for the mirrors of those ahead.
      pen.text("AMBULANCE", { at: [2.62, 1.35, 0], right: [0, 0, 1], up: [0.97, -0.24, 0], size: 0.17, kind: K.blue });
      for (const z of [0.76, -0.76]) pen.tube([[end - 0.02, 1.5, z], [end - 0.07, 1.55, z], [end - 0.07, 2.2, z], [end - 0.02, 2.25, z]], 0.014, K.chrome, 5);
      pen.bar(1, [2.76, 2.98], [-0.4, 0, 0.7], 0.012, K.trim, 4);
    });
  // The step behind, the frame and the wheels.
  pen.box([end - 0.34, end], [0.4, 0.5], [0, 1.08], K.steel, { cut: 0.02, without: "zX" });
  pen.box([end + 0.1, 1.9], [0.4, 0.46], [0, 0.5], K.trim, { without: "zxX" });
  for (const [p, q] of [[x1 + 0.52, 1.7], [end + 0.05, x1 - 0.52]]) pen.box([p, q], [0.42, 0.48], [0.5, 1.1], K.trim, { without: "zxX" });
  frame(pen, [end, 3.0], 0.46, ambulance.axles, { r, half: 0.4, tall: 0.14 });
  flap(pen, x1 - 0.56, [0.14, 0.46], [0.6, 1.1]);
  truckWheels(pen, { r, wide: 0.22, metal: "aluminium", holes: 8 });
  return pen.meshes();
}
export const ambulance = {
  draw: drawAmbulance,
  axles: [2.36, -1.62],
  hub: [2.36, 0.39, 0.85],
  lamps: 0.86,
  shape: { roof: [-3.0, 1.3], cabin: [-3.15, 1.6], belt: 1.9, wide: 1.13, hood: 1.15, trunk: 1.9, length: 6.6, height: 2.8 },
};

/** A pumper of the fire brigade: black over red, a white line, shutters of aluminium. */
function drawFiretruck(detail) {
  const pen = new Drawing(detail);
  const fine = detail > 2,
    soft = pen.by(0, 0, 1, 2, 3);
  const [x0, x1] = firetruck.axles,
    r = 0.53,
    belt = 1.6;
  const back = 1.55;
  const cab = hull({ front: (y) => 4.62 - Math.max(0, y - belt) * 0.14, back, half: (y) => 1.22 - Math.max(0, y - belt) * 0.05, bottom: 0.56, eaves: 2.62, bulge: 0.14, corner: 0.26, rear: 0.06, dome: 0.16, crown: 0.05, blend: 0.6, level: 1.2 });
  const S = cab.side,
    { a, e } = cab.ends;
  const seam = (x, y0, y1) => fine && [rect(S(x), S(x) + 0.012, y0, y1), K.trim];
  const doors = [[4.28, 3.3], [2.66, 1.72]];
  cab.draw(pen, {
    kind: K.paint,
    paint: [
      [rect(-1, e + 1, belt, 4), K.black],
      [rect(-1, e + 1, 1.04, 1.24), K.whiteTape],
      detail > 1 && [rect(-1, e + 1, 1.27, 1.3), K.yellowTape],
      [round(-1, a + 0.24, 1.68, 2.6, 0.1, soft), K.gloss],
      [round(-1, a + 0.18, 1.74, 2.54, 0.09, soft), K.glass],
      fine && [rect(-1, 0.018, 1.74, 2.54), K.gloss],
      // The grille, and the frames of the lamps beside it.
      [round(-1, 0.56, 0.78, 1.52, 0.05, soft), K.chrome],
      [round(-1, 0.5, 0.84, 1.46, 0.03, soft), K.trim],
      ...(detail > 1 ? steps(0.88, 1.4, fine ? 0.06 : 0.12).map((y) => [rect(-1, 0.5, y, y + 0.024), K.chrome]) : []),
      [round(0.62, a + 0.1, 0.94, 1.42, 0.04, soft), K.chrome],
      ...doors.flatMap(([p, q], i) => [
        [round(S(p - 0.08), S(q + 0.1), 1.74, 2.5, 0.07, soft), K.gloss],
        [round(S(p - 0.12), S(q + 0.14), 1.79, 2.45, 0.06, soft), K.glass],
        ...(fine ? [[rect(S(p), S(p) + 0.012, 0.62, 2.6), K.trim], [rect(S(q), S(q) + 0.012, 0.62, 2.6), K.trim], [rect(S(p), S(q), 2.59, 2.602), K.trim]] : []),
        fine && [round(S(q + 0.12), S(q + 0.3), 1.5, 1.555, 0.02, 1), K.chrome],
      ]),
      [archHole(pen, S(x0), r, 0.7), null],
    ].filter(Boolean),
    vs: [belt],
  });
  arch(pen, x0, r, 0.7, [1.218, 0.55], { lip: 0.03, kind: detail > 1 ? K.chrome : K.aluminium, low: 0.56 });
  // Lamps in pairs, one above the other, and mirrors, siren and bell on the long bumper.
  for (const [y, kind] of [[1.29, K.beacon], [1.07, K.lamp]]) {
    const p = cab.at(cab.front(0.8), y, 0.0);
    if (kind === K.lamp) {
      pen.box([p[0] - 0.1, p[0] + 0.03], [y - 0.08, y + 0.08], [0.66, 0.9], K.lamp, { cut: 0.015, without: "x" });
      if (detail > 1) pen.box([p[0] - 0.1, p[0] + 0.04], [y - 0.08, y + 0.08], [0.66, 0.9], K.lens, { cut: 0.015, without: "x" });
    } else plate(pen, [p[0], y, 0.78], [0.24, 0.13], kind, 0, 1, 0.05);
    if (detail > 1) plate(pen, [p[0] - 0.05, y, 0.98], [0.1, 0.13], K.amber, 0, 1, 0.05);
  }
  const bar = hull({ front: 5.12, back: 3, half: 1.22, bottom: 0.52, eaves: 0.86, bulge: 0.14, corner: 0.22, dome: 0.04 });
  bar.draw(pen, { kind: detail > 1 ? K.chrome : K.aluminium, to: bar.side(4.35), lid: false, paint: detail > 1 ? [[rect(-1, 0.36, 0.58, 0.8), K.trim], [rect(-1, bar.side(4), 0.72, 0.78), K.redTape]] : [] });
  pen.box([4.3, 5.02], [0.84, 0.9], [0, 1.02], K.steel, { without: "zy" });
  if (detail > 1) {
    pen.on("own", () => {
      lamp(pen, [4.98, 1.02, 0.55], 0.13, 1, { bowl: K.chrome, cover: K.gloss, ring: K.chrome });
      pen.bar(0, [4.72, 4.99], [0, 1.02, 0.55], 0.11, K.chrome, fine ? 14 : 8);
      pen.box([4.68, 4.92], [0.9, 1.0], [-0.5, 0.2], K.lemon, { cut: 0.03 });
      for (const z of [-0.62, 0.62]) pen.bar(0, [4.5, 5.0], [0, 0.98, z * 1.35], 0.045, K.chrome, fine ? 10 : 6, 0.075);
      written(pen, "INCENDIE", [3.74, 1.38, 1.224], 1, 0.13, K.white);
      written(pen, "INCENDIE", [3.74, 1.38, 1.224], -1, 0.13, K.white);
      for (const s of [1, -1]) written(pen, "242", [2.3, 1.38, 1.224], s, 0.15, K.white);
      pen.text("INCENDIE", { at: cab.at(0, 1.62, 0.01), right: [0, 0, -1], up: [0, 1, 0], size: 0.11, kind: K.white });
      for (const [z, q] of [[-0.75, -0.2], [0.15, 0.8]]) {
        const [m, n] = [cab.at(Math.abs(z), 1.73, 0.014), cab.at(Math.abs(q), 2.15, 0.014)];
        pen.tube([[m[0], m[1], z], [n[0], n[1], q]], 0.012, K.trim, 3);
      }
    });
  }
  mirror(pen, [[4.36, 2.4, 1.1], [4.36, 1.86, 1.14]], [4.6, 2.12, 1.4], { tall: 0.5, wide: 0.24, kind: detail > 1 ? K.chrome : K.trim });
  for (const [p, q, from, to] of [[...doors[0], 3.76, 4.26], [...doors[1], 1.7, 2.24]]) if (detail > 1) {
    pen.box([from, to], [0.42, 0.47], [0.9, 1.24], K.steel, { cut: 0.01 });
    if (fine) pen.tube([[q - 0.05, 1.28, 1.2], [q - 0.05, 1.3, 1.29], [q - 0.05, 1.68, 1.27], [q - 0.05, 1.7, 1.2]], 0.017, K.chrome, 5);
  }
  // Light bars on the roof.
  const roof = 2.8;
  pen.box([3.7, 4.05], [roof - 0.02, roof + 0.05], [0, 0.98], K.trim, { cut: 0.02, without: "zy" });
  for (const [p, q, kind] of [[0, 0.2, K.lens], [0.22, 0.58, K.beacon], [0.6, 0.98, K.beacon]]) pen.box([3.72, 4.03], [roof + 0.05, roof + 0.17], [p, q], kind, { cut: 0.03, without: p ? "y" : "yz" });
  driversPlace(pen, { x: 3.5, y: 1.36, z: 0.62, dash: 4.05, wide: 1.05, top: 1.68 });
  if (detail > 1) pen.on("inside", () => { for (const s of [-0.62, 0.62]) { pen.box([1.8, 2.3], [1.0, 1.36], [s - 0.4, s + 0.4], K.inside, { cut: 0.04 }); pen.box([1.7, 1.82], [1.3, 2.1], [s - 0.4, s + 0.4], K.inside, { cut: 0.04 }); } });

  // The body: the panel of the pump, then lockers with shutters.
  const [front, end, low, high, half] = [1.45, -4.72, 0.62, 2.5, 1.2];
  const pump = 0.72;
  const box = hull({ front, back: end, half, bottom: low, eaves: high, corner: 0.04, rear: 0.04, dome: 0.03, crown: 0 });
  const T = box.side,
    G = box.back;
  const lockers = [[0.62, -0.62], [-0.74, -1.42], [-1.52, -3.02], [-3.12, -4.6]];
  box.draw(pen, {
    kind: K.paint,
    roof: K.steel,
    paint: [
      [rect(T(front + 1), T(pump), low, high + 1), K.aluminium],
      ...lockers.flatMap(([p, q], i) => {
        const y0 = i === 2 ? 1.36 : 0.76;
        return [
          [rect(T(p), T(q), y0, 2.28), K.aluminium],
          detail > 0 && [rect(T(p - 0.05), T(q + 0.05), y0 + 0.05, 2.2), K.grey],
          ...(fine ? steps(y0 + 0.13, 2.1, 0.08) : detail > 1 ? steps(y0 + 0.2, 2.0, 0.3) : []).map((y) => [rect(T(p - 0.05), T(q + 0.05), y, y + 0.012), K.dark]),
          detail > 1 && [rect(T(p - 0.05), T(q + 0.05), y0 + 0.05, y0 + 0.1), K.chrome],
        ].filter(Boolean);
      }),
      [rect(T(pump), T(-6), 2.33, 2.43), K.whiteTape],
      detail < 2 ? false : [rect(T(pump), T(-6), 0.64, 0.7), K.yellowTape],
      [archHole(pen, T(x1), r, 0.66), null],
      // Across the back, red and yellow stripes that lean outwards on both sides.
      ...(detail > 0 ? steps(-0.2, 2.6, 0.36).map((y) => [[[G(-0.3), y + 0.2 + 0.3], [G(1.16), y - 0.9 + 0.0], [G(1.16), y - 0.72], [G(-0.3), y + 0.38 + 0.3]], K.yellowTape]) : [[rect(G(-1), G(1), 1.0, 1.2), K.lemon]]),
      [rect(G(-1), G(0.42), 0.74, 1.9), K.aluminium],
      detail > 1 && [rect(G(-1), G(0.38), 0.79, 1.85), K.grey],
      ...(fine ? steps(0.87, 1.8, 0.08).map((y) => [rect(G(-1), G(0.38), y, y + 0.012), K.dark]) : []),
    ].filter(Boolean),
  });
  arch(pen, x1, r, 0.66, [half - 0.002, 0.5], { lip: 0.03, kind: detail > 1 ? K.chrome : K.aluminium, low: 0.62 });
  if (detail > 1) {
    // Gauges, valves and the mouths for the hoses.
    const z = half + 0.004;
    for (const [x, y, s] of [[1.2, 1.98, 0.1], [0.96, 1.98, 0.1], ...(fine ? [[1.3, 1.74, 0.05], [1.16, 1.74, 0.05], [1.02, 1.74, 0.05], [0.88, 1.74, 0.05]] : [])]) {
      pen.lathe([[0, s, K.chrome], [0.03, s * 0.96, K.chrome], [0.03, s * 0.82, K.white], [0.031, 0]], [x, y, z], 2, fine ? 14 : 8);
      pen.box([x - 0.004, x + 0.004], [y, y + s * 0.6], [z + 0.031, z + 0.034], K.trim, { without: "z" });
    }
    for (const [x, y, s, kind] of [[1.1, 0.98, 0.13, K.chrome], [1.3, 1.36, 0.06, K.chrome], [0.9, 1.36, 0.06, K.chrome], [1.3, 0.8, 0.05, K.chrome], [0.88, 0.8, 0.05, K.chrome]]) pen.lathe([[-0.02, s, kind], [0.09, s, kind], [0.1, s * 0.8, K.trim], [0.1, 0]], [x, y, z], 2, fine ? 14 : 8);
    if (fine) for (let i = 0; i < 6; i++) pen.box([0.84 + i * 0.085, 0.87 + i * 0.085], [1.54, 1.6], [z, z + 0.05], [K.red_, K.blue, K.lemon, K.leaf, K.white, K.orange][i], { cut: 0.008 });
    for (const x of [-0.68, -1.47, -3.07]) pen.tube([[x, 0.82, half], [x, 0.84, half + 0.06], [x, 1.25, half + 0.06], [x, 1.27, half]], 0.016, K.chrome, 5);
  }
  // On top: a rail around the hoses, a ladder on the right, hard hoses on the left.
  if (detail > 0) {
    pen.box([end + 0.1, 0.62], [high, high + 0.32], [1.02, 1.12], K.aluminium, { cut: 0.015, without: "yz" });
    pen.box([-4.4, 0.5], [high + 0.05, high + 0.24], [0, 0.95], K.lemon, { without: "zyxX" });
    if (detail > 1) for (const z of steps(-0.85, 0.8, 0.17)) pen.on("own", () => pen.box([-4.42, 0.5], [high + 0.2, high + 0.28], [z, z + 0.13], Math.round(z * 6) % 3 ? K.lemon : K.sky, { cut: 0.02, without: "y" }));
    pen.on("own", () => {
      const [y0, y1] = [2.68, 3.08];
      for (const y of [y0, y1]) pen.box([-4.65, 0.4], [y - 0.035, y + 0.035], [1.2, 1.25], K.aluminium, { cut: 0.01 });
      for (const x of steps(-4.5, 0.25, detail > 1 ? 0.34 : 1.2)) pen.box([x - 0.016, x + 0.016], [y0, y1], [1.21, 1.24], K.aluminium, { without: "yY" });
      for (const y of [2.74, 2.94]) pen.bar(0, [-4.2, 0.2], [0, y, -1.24], 0.085, K.black, pen.by(4, 6, 8, 10, 14));
    });
    pen.box([0.95, 1.4], [high, high + 0.3], [0, 0.42], K.steel, { cut: 0.04, without: "zy" });
    if (detail > 1) pen.on("own", () => {
      pen.tube([[1.2, 2.78, 0], [1.2, 3.02, 0], [1.42, 3.12, 0], [1.95, 3.1, 0]], 0.07, K.red_, fine ? 10 : 6);
      pen.bar(0, [1.95, 2.2], [0, 3.1, 0], 0.075, K.chrome, fine ? 10 : 6, 0.045);
    });
  }
  // Lamps at the back, a wide step and handles.
  for (const [y, kind] of [[2.1, K.beacon], [1.16, K.red], [1.02, K.amber], [0.88, K.lens]]) plate(pen, [end, y, 1.02], [0.2, y > 2 ? 0.16 : 0.11], kind, 0, -1, 0.04);
  if (detail > 1) {
    pen.box([end - 0.05, end + 0.02], [2.3, 2.42], [0.2, 0.9], K.amber, { cut: 0.02 });
    for (const z of [0.62]) pen.tube([[end, 1.0, z], [end - 0.08, 1.02, z], [end - 0.08, 2.0, z], [end, 2.02, z]], 0.017, K.chrome, 5);
    pen.on("own", () => {
      plate(pen, [end, 2.12, 0], [0.7, 0.32], K.paint, 0, -1, 0.006);
      behind(pen, "242", [end - 0.012, 2.12, 0], 0.26, K.white);
    });
  }
  pen.box([end - 0.42, end + 0.02], [0.52, 0.62], [0, 1.16], K.steel, { cut: 0.02, without: "zX" });
  tapeAcross(pen, end - 0.423, 0.55, [-1.12, 1.12], 0.28, 0.045);
  pen.box([end + 0.1, 1.5], [0.56, 0.64], [0, 0.5], K.trim, { without: "zxX" });
  frame(pen, [end, 4.7], 0.66, firetruck.axles, { r });
  flap(pen, x1 - 0.72, [0.2, 0.66], [0.62, 1.14]);
  truckWheels(pen, { r, metal: "aluminium", hub: "red" });
  return pen.meshes();
}
export const firetruck = {
  draw: drawFiretruck,
  axles: [3.0, -2.26],
  hub: [3.0, 0.53, 1.04],
  lamps: 1.07,
  shape: { roof: [-4.5, 4.2], cabin: [-4.7, 4.55], belt: 2.3, wide: 1.2, hood: 2.2, trunk: 2.3, length: 10.2, height: 2.95 },
};
