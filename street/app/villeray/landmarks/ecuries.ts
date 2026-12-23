import type { Site } from "./index.ts";
import { facade, holes, strip, walls } from "./frontage.ts";
import { between, reach, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "./kit.ts";
import { box, flatRoof, letters, vent } from "./parts.ts";

const brick: Finish = ["brick", "#654a42"];
const black: Finish = ["metal", "#26282a"];
const cladding: Finish = ["metal", "#33363a"];
const pane: Finish = ["glass", "#46586a"];
const dim: Finish = ["glass", "#23292d"];
const green: Finish = ["paint", "#5fae5c"];
const white: Finish = ["paint", "#d9d9d6"];
const print: Finish = ["paint", "#77787a"];
const concrete: Finish = ["limestone", "#a39c90"];
const membrane: Finish = ["gravel", "#4f4f4e"];
const metal: Finish = ["metal", "#8a8c88"];

// Heights as read off the photographs, with the sidewalk at the foot.
const foot = 0.25;
const [high, low, sill, lintel] = [11, 7.7, 4.85, 4.7];

/** Dark glass in a black grid across the upper floor. */
const curtain = (a0: number, a1: number, panes: number): Opening => ({ loop: rect(a0, 4.95, a1, 7.45), columns: panes, bar: 0.1, frameWidth: 0.12, depth: 0.14, glass: pane, frame: black });

const dark = (middles: number[], y: number, w: number, h: number): Opening[] => holes(middles, y, w, h, { glass: dim, frame: black, depth: 0.25, rows: h > 2 ? 2 : 1 });

/** The entrance: a glass front under a curved black canopy with the name on it. */
function entrance(kit: Kit, wall: Frame, a0: number, a1: number) {
  const m = (a0 + a1) / 2,
    w = a1 - a0;
  strip(kit, wall, a0, 3.35, a1, sill, 0.1, black);
  letters(kit, wall, "AUX ÉCURIES", m + 0.15, 3.95, 0.36, 0.1, green, { weight: 0.2, spacing: 0.2 });
  if (kit.far) return;
  // The canopy bows out over the door.
  const last = kit.fine ? 8 : 3;
  const rim = Array.from({ length: last + 1 }, (_, i): P2 => {
    const s = (2 * i) / last - 1;
    return [m + s * (w / 2 + 0.25), 0.35 + 1.05 * (1 - s * s)];
  });
  const at = (y: number) => rim.map(([a, d]): P3 => wall.at(a, y, d));
  const back = (y: number) => [wall.at(rim[last][0], y, 0), wall.at(rim[0][0], y, 0)];
  kit.face([...at(4.62), ...back(4.62)], cladding);
  kit.face([...at(4.5), ...back(4.5)].reverse(), black);
  rim.slice(1).forEach(([a, d], i) => {
    const [b, e] = rim[i];
    kit.face([wall.at(b, 4.5, e), wall.at(a, 4.5, d), wall.at(a, 4.62, d), wall.at(b, 4.62, e)], black);
  });
  if (kit.fine) for (const [a, d] of [rim[2], rim[6]]) kit.tube([wall.at(a, 4.5, d), wall.at(a, 3.7, 0.1)], 0.02, black, 4);
  letters(kit, wall, "7285", m, 3.05, 0.16, -0.14, white);
}

/** Leaves over a part of a wall, cut to the uneven edge that ivy grows to. */
function ivy(kit: Kit, wall: Frame, loop: P2[], step: number) {
  const shades: Finish[] = [["leaves", "#3f4f2e"], ["leaves", "#4a5a35"], ["leaves", "#55663d"], ["leaves", "#47553a"]];
  kit.panel(wall, loop, shades[0], 0.09);
  if (kit.far) return;
  const inside = (x: number, y: number) =>
    loop.reduce((odd, [u, v], i) => {
      const [s, t] = loop[(i + 1) % loop.length];
      return v > y !== t > y && x < ((s - u) * (y - v)) / (t - v) + u ? !odd : odd;
    }, false);
  const [xs, ys] = [loop.map((p) => p[0]), loop.map((p) => p[1])];
  const each = kit.fine ? step : step * 2.4;
  let k = 0;
  for (let y = Math.min(...ys); y < Math.max(...ys); y += each)
    for (let x = Math.min(...xs); x < Math.max(...xs); x += each) {
      k++;
      const jitter = (n: number) => (((Math.sin(k * n) * 43758.5453) % 1) + 1) % 1;
      const [a, b] = [x + jitter(12.9) * each, y + jitter(78.2) * each];
      if (!inside(a, b)) continue;
      const r = each * (0.55 + 0.35 * jitter(3.7)),
        d = 0.12 + 0.13 * jitter(5.1),
        turn = jitter(9.3) * 6.3;
      const tuft = [0, 1, 2, 3, 4].map((n) => {
        const t = turn + (n * 2 * Math.PI) / 5;
        return wall.at(a + r * Math.cos(t), b + r * Math.sin(t), d + (n % 2 ? 0.07 : 0) - 0.05);
      });
      kit.face(tuft, shades[1 + (k % 3)]);
    }
}

function build(kit: Kit) {
  const [w, split, end] = [38.32, 19.2, 24.7];
  // The tall old workshop on the left.
  const left: P2[] = [[-0.05, 0], [18.4, 0], [18.4, -24.4], [2.6, -24.5], [-2.8, -24.5], [-2.8, -18.3], [-0.05, -18.3]];
  const tallest = between(left[0], left[1], -foot);
  walls(kit, left, [-1.5, high], brick, foot, {
    0: () => [
      ...dark([0.85], 2.5, 1.4, 7.9),
      ...dark([6.35, 8.6, 12.4], 7.6, 1.35, 2.5),
      ...dark([4.2, 10], 7.6, 1, 2.5),
      { loop: rect(11.2, 0.4, 13, 3.4), glass: black, frame: black, depth: 0.35 },
    ],
    3: (_, l) => dark([l / 2], 6, 1.2, 1.8),
  });
  ivy(kit, tallest, [[1.7, 0.6], [1.7, 9.4], [2.6, 10.6], [5.4, 10.7], [5.5, 9], [7.2, 10], [7.6, 8], [9.4, 7.4], [9.6, 9.6], [10.6, 10.2], [11.4, 8.8], [11.6, 7.6], [14, 7.5], [16, 6.6], [16.1, 3], [13.1, 3], [13.1, 3.5], [11, 3.5], [10.9, 0.6]], 0.27);
  // A white panel hangs beside the entrance.
  kit.block(tallest, 17.05, 1.95, 2.9, 7.6, 0.02, 0.1, white, 0);
  if (kit.fine) for (let i = 0; i < 9; i++) strip(kit, tallest, 16.35, 3.3 + i * 0.48, 16.95 + ((i * 7) % 5) * 0.2, 3.42 + i * 0.48, 0.106, print, 0.1);
  flatRoof(kit, left, high - foot, membrane, black, { parapet: 0.4, h: 0.2, out: 0.14 });
  // The dark lookout set in its corner, over the stairs.
  const box0 = between([15.2, 0.12], [18.95, 0.12], -foot);
  facade(kit, box0, rect(0, 8.35, 3.75, 9.85), cladding, [{ loop: rect(0.35, 8.65, 3.4, 9.5), glass: dim, frame: black, columns: 3, depth: 0.1 }]);
  box(kit, [17.07, 9.85 - foot, -1.9], [4.4, 0.25, 4.5], black);
  kit.panel(between([18.95, 0.12], [18.95, -4], -foot), rect(0, 7.3, 4.12, 9.85), cladding);

  // The long low part: brick below and dark glass above, from the entrance to the drive.
  const right: P2[] = [[18.4, 0], [w, 0], [38.6, -12.6], [18.4, -12.6]];
  const face = between(right[0], right[1], -foot),
    l = reach(right[0], right[1]);
  const shift = 18.4;
  kit.panel(face, rect(0, -1.5, 0.8, low), brick);
  facade(kit, face, rect(split - shift, sill, l, low), black, [curtain(split - shift + 0.15, end - shift, 3), curtain(end - shift + 0.5, 34 - shift, 5), curtain(34.5 - shift, l - 0.3, 2)]);
  facade(kit, face, rect(split - shift, -1.5, end - shift, sill), black, [{ loop: rect(split - shift + 0.15, 0.45, end - shift - 0.15, 3.35), columns: 4, bar: 0.09, frameWidth: 0.12, depth: 0.16, glass: dim, frame: black }]);
  facade(kit, face, rect(end - shift, -1.5, l, lintel), brick, dark([26, 28.9, 31.9, 35.6].map((u) => u - shift), 1.5, 1.7, 1.6));
  kit.panel(face, rect(end - shift, lintel, l, sill), black);
  entrance(kit, face, split - shift, end - shift);
  ivy(kit, face, [[33.6 - shift, 0.5], [33.8 - shift, 4.3], [35 - shift, 4.65], [l, 4.7], [l, 0.5], [36.6 - shift, 0.5], [36.6 - shift, 3], [34.7 - shift, 3], [34.7 - shift, 0.5]], 0.27);
  const flank = between(right[1], right[2], -foot);
  kit.panel(flank, rect(0, -1.5, 12.6, low), brick);
  ivy(kit, flank, [[0, 0.5], [0, 7.2], [1.4, 6.6], [2.8, 4], [4, 1.5], [4.2, 0.5]], 0.27);
  flatRoof(kit, right, low - foot, membrane, black, { parapet: 0.3, h: 0.16, out: 0.12 });

  // The hall behind, which reaches across the end of the drive.
  const hall: P2[] = [[18.4, -12.6], [43.14, -12.6], [43.55, -27.6], [16.2, -27.7], [16.2, -24.4], [18.4, -24.4]];
  walls(kit, hall, [-1.5, 6.4], brick, foot, { 0: (_, l) => [{ loop: rect(l - 3.4, 0.3, l - 1, 3), glass: black, frame: black, depth: 0.2 }] });
  flatRoof(kit, hall, 6.4 - foot, membrane, black, { parapet: 0.3, h: 0.1 });
  for (const [u, v] of [[24, -18], [31, -21], [38, -17]]) vent(kit, u, 6.1 - foot, v, metal, 0.9, 0.3);
  if (!kit.far) box(kit, [28, 6.1 - foot, -16], [2.4, 1.3, 1.6], metal);

  // The low wall by the sidewalk that bicycles lean on.
  const wall = between([15.2, 4.2], [27, 4.2]);
  const y = kit.ground(21, 4.2);
  if (!kit.far) kit.slab(wall, rect(0, y - 0.6, 11.8, y + 0.62), -0.3, 0, concrete, { bevel: 0, back: true });
  if (!kit.far) kit.face([wall.at(0, y + 0.62, 0), wall.at(11.8, y + 0.62, 0), wall.at(11.8, y + 0.62, -0.3), wall.at(0, y + 0.62, -0.3)], concrete);
}

export const ecuries: Site = {
  name: "Aux Écuries",
  roofs: [405],
  origin: [1055.92, -589.93],
  degrees: 32.63,
  radius: 52,
  build,
};
