import type { Site } from "../index.ts";
import { facing, Frame, rect, type Finish, type Kit, type P2, type P3 } from "../kit.ts";
import { chamfered, letters, tiers } from "../parts.ts";

const granite: Finish = ["limestone", "#96958f"];
const worn: Finish = ["limestone", "#7f7e79"];
const cut: Finish = ["limestone", "#63625e"];
const bronze: Finish = ["patina", "#2f3835"];
const light: Finish = ["patina", "#3c4a45"];

/** The grey granite shaft on its steps, with a broad low wall for a seat. */
function pedestal(kit: Kit) {
  const F = facing(0, 0);
  // The seat is straight in front and round at its ends.
  const seat = (grow: number): P2[] => {
    const n = kit.sides(12),
      side = (s: number) => Array.from({ length: n + 1 }, (_, i): P2 => {
        const t = (Math.PI * i) / n;
        return [s * (0.72 + (0.58 + grow) * Math.sin(t)), s * (0.95 + grow) * Math.cos(t)];
      });
    return [...side(1), ...side(-1)];
  };
  tiers(kit, [{ y: -0.4, plan: seat(-0.05) }, { y: 0.08, plan: seat(-0.05) }], worn);
  tiers(kit, [{ y: 0.08, plan: seat(0) }, { y: 0.53, plan: seat(0) }, { y: 0.56, plan: seat(-0.03) }], worn);
  const stage = (list: [w: number, y: number][], f = granite) => tiers(kit, list.map(([w, y]) => ({ y, plan: chamfered(0, 0, w, w, w * 0.14) })), f);
  stage([[1.6, 0.55], [1.6, 0.73], [1.57, 0.75]]);
  stage([[1.04, 0.75], [1.04, 0.95], [0.9, 1.06]]);
  stage([[0.86, 1.05], [0.86, 1.66], [0.8, 1.7]]);
  const block = (list: [w: number, y: number][], f = granite) =>
    tiers(kit, list.map(([w, y]) => ({ y, plan: [[-w / 2, w / 2], [w / 2, w / 2], [w / 2, -w / 2], [-w / 2, -w / 2]] as P2[] })), f);
  block([[0.77, 1.68], [0.77, 1.87], [0.72, 1.89]]);
  block([[0.7, 1.88], [0.7, 2.07], [0.62, 2.1], [0.58, 2.17]]);
  // The shaft widens upwards from a pair of small columns.
  block([[0.4, 2.15], [0.4, 2.62]]);
  block([[0.42, 2.6], [0.27, 2.62], [0.38, 3.32]]);
  block([[0.4, 3.31], [0.5, 3.39], [0.5, 3.5], [0.54, 3.52], [0.54, 3.6], [0.4, 3.64]]);
  block([[0.37, 3.63], [0.36, 3.79]]);
  if (kit.far) return;
  const slab = (y: number) => 0.137 + ((y - 2.17) / 1.15) * 0.054;
  const front: P3[] = [[-slab(2.17), 2.17, 0.205], [slab(2.17), 2.17, 0.205], [slab(3.3), 3.3, 0.205], [-slab(3.3), 3.3, 0.205]];
  kit.face(front, granite);
  for (const s of [-1, 1]) {
    const edge: P3[] = [[s * slab(2.17), 2.17, 0.205], [s * slab(2.17), 2.17, 0.1], [s * slab(3.3), 3.3, 0.1], [s * slab(3.3), 3.3, 0.205]];
    kit.face(s > 0 ? edge : edge.reverse(), granite);
    kit.lathe([s * 0.225, 2.15, 0.16], [[0.05, 0], [0.036, 0.05], [0.034, 0.36], [0.05, 0.42], [0.05, 0.46]], kit.sides(12), granite);
    // Bronze books lie in a pile on the columns.
    [0.2, 0.17, 0.19, 0.16].forEach((w, i) => kit.slab(facing(s * 0.17, 0, s * 90), rect(-w, 2.62 + i * 0.05, w, 2.665 + i * 0.05), 0, 0.12 + (i % 2) * 0.02, bronze, { bevel: 0.008 }));
  }
  if (!kit.fine) return;
  const f = F.move(0, 0, 0.206);
  ["LA", "COLONIE", "ITALIENNE", "A LA", "VILLE", "DE", "MONTREAL"].forEach((line, i) => letters(kit, f, line, 0, 3.18 - i * 0.055, 0.032, 0, cut, { weight: 0.2 }));
  letters(kit, F, "DANTE", 0, 3.68, 0.065, 0.184, cut, { weight: 0.2 });
  letters(kit, F, "DOPO SÈ FA LE PERSONE DOTTE", 0, 1.96, 0.026, 0.352, cut, { weight: 0.2 });
  // A branch of palm lies on the foot of the shaft.
  kit.tube([f.at(0, 2.2, 0), f.at(0.005, 2.6, 0.008), f.at(0, 2.8, 0)], 0.008, granite, 5);
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) {
    const y = 2.28 + i * 0.045;
    kit.tube([f.at(0, y, 0), f.at(s * 0.05, y + 0.09, 0.008), f.at(s * (0.095 - 0.007 * i), y + 0.2, 0)], 0.008, granite, 4);
  }
  // A garland of leaves goes round under the top.
  for (const turn of [0, 90, 180, 270]) for (let i = 0; i < 9; i++) {
    const [u, , v] = facing(0, 0, turn).at(-0.24 + i * 0.06, 0, 0.25);
    kit.lathe([u, 3.4 + (i % 2) * 0.012, v], [[0, 0], [0.036, 0.025], [0.036, 0.055], [0, 0.085]], 6, granite);
  }
}

/** A smooth closed form about an upright axis: `at` gives the point at a turn from the front and a share of the height. */
function form(kit: Kit, turns: number, rises: number, at: (t: number, h: number) => P3, f: Finish) {
  const point = (i: number, j: number) => at((2 * Math.PI * i) / turns, j / rises);
  const normal = (i: number, j: number): P3 => {
    const e = 0.02,
      t = (2 * Math.PI * i) / turns,
      h = Math.min(1 - e, Math.max(e, j / rises));
    const [a, b, c, d] = [at(t + e, h), at(t - e, h), at(t, h + e), at(t, h - e)];
    const [x, y] = [[0, 1, 2].map((k) => a[k] - b[k]), [0, 1, 2].map((k) => c[k] - d[k])];
    const n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]],
      l = Math.hypot(...n) || 1;
    return n.map((k) => k / l) as P3;
  };
  for (let i = 0; i < turns; i++)
    for (let j = 0; j < rises; j++) {
      const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as const;
      kit.quad(corners.map(([a, b]) => point(a, b)), corners.map(([a, b]) => normal(a, b)), corners.map(([a, b]): P2 => [a / turns, b / rises]), f);
    }
}
const near = (x: number, middle: number, width: number) => Math.exp(-(((x - middle) / width) ** 2));
const around = (t: number) => Math.atan2(Math.sin(t), Math.cos(t));
/** A value between the given pairs of place and value, eased at each of them. */
function curve(list: P2[], x: number) {
  const i = Math.max(1, list.findIndex(([a]) => a >= x)),
    [[a, p], [b, q]] = [list[i - 1], list[i]],
    t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return p + (q - p) * t * t * (3 - 2 * t);
}

/** The poet to the waist, in his long cap, with the Commedia held to his chest. */
function bust(kit: Kit) {
  const base = 3.86,
    [turns, rises] = kit.fine ? [56, 40] : kit.far ? [10, 6] : [22, 14];
  kit.lathe([0, base - 0.07, 0], [[0.15, 0], [0.13, 0.1]], kit.sides(16), bronze);
  // Shoulders under a cloak that hangs in folds over both arms.
  form(kit, turns, rises, (t, h) => {
    const y = h * 0.52,
      side = Math.abs(Math.sin(t));
    const wide = curve([[0, 0], [0.02, 0.2], [0.07, 0.295], [0.18, 0.325], [0.3, 0.3], [0.38, 0.24], [0.44, 0.12], [0.48, 0.078], [0.52, 0.074]], y);
    const cloth = near(y, 0.16, 0.16) * side;
    const folds = 0.011 * cloth * Math.sin(t * 15 + y * 26) + 0.008 * near(y, 0.09, 0.07) * Math.sin(t * 8 - y * 60);
    const deep = curve([[0, 0.62], [0.3, 0.6], [0.44, 0.85], [0.52, 1]], y);
    const r = wide + folds + 0.02 * near(Math.abs(around(t)), 1.1, 0.4) * near(y, 0.12, 0.08);
    return [r * Math.sin(t), base + y, r * deep * Math.cos(t)];
  }, bronze);
  // Cap, brow, long nose and closed mouth are one skin.
  const chin = base + 0.46;
  kit.lathe([0, base + 0.4, 0.005], [[0.074, 0], [0.066, 0.06], [0.07, 0.14]], kit.sides(20), bronze);
  form(kit, turns, kit.fine ? 56 : rises, (t, h) => {
    const y = h * 0.37,
      a = around(t),
      b = Math.abs(a);
    const wide = curve([[0, 0], [0.012, 0.04], [0.05, 0.066], [0.12, 0.084], [0.2, 0.09], [0.27, 0.082], [0.33, 0.048], [0.37, 0]], y);
    const long = 1.18 + 0.05 * Math.cos(a);
    const face =
      0.03 * near(a, 0, 0.15) * curve([[0, 0], [0.1, 0], [0.122, 1], [0.19, 0.42], [0.22, 0]], y) +
      0.007 * near(a, 0, 0.55) * near(y, 0.207, 0.012) -
      0.014 * near(b, 0.42, 0.2) * near(y, 0.184, 0.016) +
      0.006 * near(b, 0.42, 0.1) * near(y, 0.183, 0.008) +
      0.007 * near(b, 0.7, 0.25) * near(y, 0.155, 0.025) -
      0.007 * near(b, 0.62, 0.2) * near(y, 0.09, 0.03) +
      0.008 * near(a, 0, 0.26) * near(y, 0.092, 0.007) +
      0.008 * near(a, 0, 0.24) * near(y, 0.074, 0.007) -
      0.004 * near(a, 0, 0.36) * near(y, 0.083, 0.004) +
      0.013 * near(a, 0, 0.3) * near(y, 0.035, 0.018);
    // The cap comes down behind the brow, over the ears.
    const rim = 0.232 - 0.23 * Math.min(1, Math.max(0, (b - 0.95) / 0.35)),
      cap = Math.min(1, Math.max(0, (y - rim) / 0.008)) * 0.013;
    const r = wide + face + (y > 0.02 ? cap : 0);
    return [r * Math.sin(t), chin + y, 0.03 + r * long * Math.cos(t)];
  }, bronze);
  if (kit.far) return;
  const at = (a: number, y: number, d: number): P3 => [a, base + y, d];
  // The cloth of the cap is knotted on the crown, and its two straps hang down.
  for (let i = 0; i < 4; i++) kit.lathe(at(-0.036 + i * 0.024, 0.795 - Math.abs(i - 1) * 0.006, 0.05 - i * 0.012), [[0, 0], [0.024, 0.014], [0.021, 0.034], [0, 0.046]], kit.sides(10), bronze);
  for (const s of [-1, 1]) kit.tube([at(s * 0.083, 0.62, 0.05), at(s * 0.084, 0.53, 0.066), at(s * 0.088, 0.45, 0.075), at(s * 0.09, 0.385, 0.12)], 0.009, bronze, 6);
  kit.lathe(at(0, 0.45, 0.01), [[0.09, -0.04], [0.08, 0.035], [0.066, 0.035]], kit.sides(24), bronze);
  // The book leans on his chest.
  const book = facing(0.06, 0.2, -4, base);
  kit.slab(book, [[-0.115, 0.17], [0.085, 0.09], [0.16, 0.32], [-0.045, 0.4]], -0.03, 0.03, light, { bevel: 0.006 });
  if (kit.fine) {
    const c = Math.cos(0.38),
      s = Math.sin(0.38);
    const page = new Frame(book.at(0.022, 0.245, 0.03), [book.r[0] * c, -s, book.r[2] * c], book.n, [book.r[0] * s, c, book.r[2] * s]);
    letters(kit, page, "LA", 0, 0.02, 0.028, 0, bronze, { weight: 0.24 });
    letters(kit, page, "COMMEDIA", 0, -0.022, 0.028, 0, bronze, { weight: 0.24 });
  }
  const hand = (sleeve: P3[], palm: P3, tips: P3[][]) => {
    kit.tube(sleeve, 0.042, bronze, 10);
    const [wrist] = sleeve.slice(-1);
    kit.tube([wrist, [0, 1, 2].map((i) => (wrist[i] + palm[i]) / 2) as P3, palm], 0.027, light, 8);
    kit.lathe([palm[0], palm[1] - 0.034, palm[2]], [[0, 0], [0.026, 0.012], [0.034, 0.034], [0.026, 0.056], [0, 0.068]], kit.sides(12), light);
    for (const tip of tips) kit.tube([palm, ...tip], 0.0105, light, 6);
  };
  hand([at(-0.25, 0.16, 0.1), at(-0.2, 0.12, 0.17), at(-0.13, 0.2, 0.225)], at(-0.075, 0.285, 0.245), [0, 1, 2, 3].map((i) => [at(-0.035, 0.29 + i * 0.022, 0.263), at(0.012, 0.302 + i * 0.022, 0.248)]));
  hand([at(0.27, 0.14, 0.08), at(0.22, 0.08, 0.17), at(0.13, 0.115, 0.225)], at(0.065, 0.13, 0.25), [...[0, 1, 2].map((i) => [at(0.02, 0.125 + i * 0.02, 0.262), at(-0.04, 0.15 + i * 0.02, 0.25)]), [at(0.03, 0.18, 0.258), at(0, 0.2, 0.247)]]);
}

export const dante: Site = {
  name: "Monument à Dante, parc Dante",
  roofs: [],
  origin: [-1082.1, 501],
  // The poet looks over the round square towards rue Dante.
  degrees: 124,
  radius: 2.5,
  build(kit) {
    pedestal(kit);
    bust(kit);
  },
};
