import type { Site } from "../index.ts";
import { between, circle, facing, reach, rect, type Finish, type Frame, type Kit, type P2 } from "../kit.ts";
import { box, flatRoof, letters, shell } from "../parts.ts";

const brick: Finish = ["brick", "#30292a"];
const red: Finish = ["paint", "#9b302e"];
const aluminium: Finish = ["metal", "#c3c2b9"];
const steel: Finish = ["metal", "#383638"];
const concrete: Finish = ["limestone", "#99948a"];
const roof: Finish = ["gravel", "#bcbcb8"];
const dark: Finish = ["glass", "#23313b"];
const light: Finish = ["glass", "#546b7a"];
const glass: Finish = ["glass", "#425665"];

// The two parts of municipal roof 15, starting at rue Saint-Urbain. See docs/mile-ex.md.
const south: P2[] = [
  [-70.18, 36.36], [-1.33, 36.16], [-1.46, -9.58], [-2.97, -9.58], [-2.97, -13.39],
  [-6.95, -13.38], [-6.95, -12.31], [-31.82, -12.24], [-31.84, -9.49], [-39.41, -9.48],
  [-39.41, -12.27], [-69.06, -12.18], [-69.05, -9.39], [-70.32, -9.39],
];
const north: P2[] = [
  [5.8, 35.65], [51.97, 35.79], [52.16, -48.49], [38.88, -48.52], [39.04, -55.85],
  [3.17, -55.91], [3.15, -41.27], [4.95, -41.18], [4.93, -39.19], [6.22, -39.18], [6.13, -2.64],
];
const top = 20.99;
const levels = [5.05, 9.09, 13.13, 17.17];

function ribbon(kit: Kit, wall: Frame, a: number, b: number, y: number, h = 1.91) {
  const pane = y < 4 ? dark : glass;
  kit.panel(wall, rect(a, y, b, y + h), pane, 0.04);
  if (kit.far) return;
  const panes = Math.max(1, Math.round((b - a) / 1.8)), width = (b - a) / panes;
  for (const edge of [y, y + h]) kit.panel(wall, rect(a, edge - 0.04, b, edge + 0.04), aluminium, 0.065);
  for (let i = 1; i < panes; i++) {
    const x = a + width * i;
    if (kit.fine && i % 4 === 0 && i % 5 !== 1) kit.panel(wall, rect(x - 0.32, y, x, y + h), steel, 0.05);
    if (i % 5 === 1 && y > 4) kit.panel(wall, rect(x - width, y, x, y + h), light, 0.05);
    if (kit.fine || i % 4 === 0) kit.panel(wall, rect(x - 0.033, y, x + 0.033, y + h), aluminium, 0.075);
  }
}

/** The spandrels turn red at a different bay on each floor around the loading court. */
function courtyard(kit: Kit, wall: Frame, starts: number[], ends: number[]) {
  for (const [i, start] of starts.entries()) {
    const y = i ? levels[i - 1] + 1.91 : 3.04;
    const high = levels[i] ?? top, end = ends[i];
    if (start < end) kit.panel(wall, rect(start, y, end, high), red, 0.055);
    if (kit.fine)
      for (let x = start + 0.45; x < end; x += 0.45)
        kit.panel(wall, rect(x - 0.009, y, x + 0.009, high), ["paint", "#73292b"], 0.065);
  }
}

function entry(kit: Kit, wall: Frame, address: string, x: number) {
  const at = wall.at(x, 0), floor = kit.ground(at[0], at[2]) + 0.05;
  kit.panel(wall, rect(x - 4.1, floor - 0.1, x + 4.1, 3.08), dark, 0.09);
  if (kit.far) return;
  kit.slab(wall, rect(x - 4.2, 2.75, x + 4.2, 3.16), 0.04, 0.46, steel);
  for (let i = -2; i <= 2; i++) {
    const a = x + i * 1.14;
    kit.panel(wall, rect(a - 0.05, floor, a + 0.05, 2.75), aluminium, 0.12);
    if (i === 2) continue;
    kit.panel(wall, rect(a + 0.05, floor, a + 1.09, floor + 2.36), glass, 0.11);
    letters(kit, wall, address[i + 2], a + 0.57, floor + 0.86, 0.87, 0.14, aluminium);
    if (kit.fine) {
      const u = a + (i % 2 ? 0.13 : 1.01);
      kit.slab(wall, rect(u, floor + 0.8, u + 0.04, floor + 1.4), 0.11, 0.21, aluminium);
    }
  }
  kit.panel(wall, rect(x - 2.3, floor + 2.32, x + 2.3, floor + 2.4), aluminium, 0.13);
}

function wing(kit: Kit, plan: P2[]) {
  const long = plan === north;
  shell(kit, plan, -2, top, brick);
  flatRoof(kit, plan, top, roof, steel);
  for (const [i, p] of plan.entries()) {
    const q = plan[(i + 1) % plan.length], length = reach(p, q);
    if (length < 7) continue;
    const wall = between(p, q);
    const alley = long ? i === 10 : i === 1;
    const loading = long && i === 1;
    const dock = !long && (i === 6 || i === 10);
    if (alley) {
      for (const y of [0.45, ...levels])
        for (let x = 2; x + 2.8 < length; x += 6.25)
          ribbon(kit, wall, x, x + 2.8, y);
      continue;
    }
    for (const y of levels) ribbon(kit, wall, 0, length, y);
    if (loading || dock) {
      const start = loading ? 67 : 0;
      if (start) ribbon(kit, wall, 0, start, 0.55, 2.49);
      const count = loading ? 4 : 5;
      for (let k = 0; k < count; k++) {
        const a = start + (k + 0.5) * (length - start) / count;
        kit.panel(wall, rect(a - 1.8, -1.55, a + 1.8, 3.05), concrete, 0.05);
        if (kit.fine)
          for (let y = -1; y < 3; y += 0.48)
            kit.panel(wall, rect(a - 1.8, y, a + 1.8, y + 0.04), steel, 0.08);
      }
    } else ribbon(kit, wall, 0, length, 0.55, 2.49);
    if (i === 0) entry(kit, wall, long ? "6666" : "6650", long ? 16 : 58);
    if (long && i === 9) courtyard(kit, wall, [8, 19, 27, 12, 27], Array(5).fill(length));
    if (!long && (dock || i === 9)) {
      const ends = [66, 66, 45, 25, 10].map((extent) => Math.min(length, extent + p[0] + 1.46));
      courtyard(kit, wall, [0, 0, 0, 0, 0], ends);
    }
  }
}

export const mileEx: Site = {
  name: "O Mile-Ex",
  origin: [-1229.2, 953.7],
  degrees: 213,
  roofs: [15],
  closed: [south, north],
  radius: 80,
  build(kit) {
    wing(kit, south);
    wing(kit, north);
    // The red passage joins the lofts above a walk through to the parking court.
    const bridge: P2[] = [[-1.44, -1.38], [6.13, -2.64], [6.15, -10.61], [-1.46, -9.58]];
    shell(kit, bridge, 4.05, top, red);
    flatRoof(kit, bridge, top, roof, red);
    kit.face(bridge.map(([x, z]): [number, number, number] => [x, 4.05, z]).reverse(), aluminium);
    for (const i of [0, 2]) {
      const wall = between(bridge[i], bridge[i + 1]);
      for (const y of levels) ribbon(kit, wall, 1.6, 5.2, y, 1.54);
      if (kit.fine)
        for (let x = 0.08; x < 7.58; x += 0.16)
          kit.panel(wall, rect(x, 4.05, x + 0.018, top), ["paint", "#762525"], 0.016);
    }
    // A low canopy and the brick riser at the far side of the courtyard.
    box(kit, [4.6, -1, -31.5], [3.3, 23.8, 2.25], brick);
    box(kit, [1.6, 3.82, -41.4], [7.4, 0.35, 17], steel, { under: true, top: roof });
    for (const z of [-49, -42, -34]) box(kit, [-1.6, -1, z], [0.2, 4.85, 0.2], steel);
    if (kit.far) return;
    for (const [x, z] of [[-20, -4], [-48, 12], [19, -18], [29, -43]]) {
      box(kit, [x, top - 0.5, z], [5, 1.65, 3], concrete);
      box(kit, [x, top + 1.15, z], [5.12, 0.1, 3.12], steel);
    }
    // Loading platform and guardrails at the back of the south wing.
    box(kit, [-43, -0.4, -13.65], [51, 1.52, 3.4], concrete);
    if (kit.fine) {
      const wall = facing(-43, -15.36, 180);
      for (const y of [1.6, 2.13]) kit.block(wall, 0, 51, y, y + 0.06, 0, 0.06, red);
      for (let a = -25.5; a <= 25.5; a += 3) kit.block(wall, a, 0.065, 1.09, 2.19, 0, 0.06, red);
      for (const x of [-0.8, 5.45])
        for (const z of [5, 13, 21]) {
          const y = kit.ground(x, z);
          box(kit, [x, y - 0.2, z], [0.75, 0.95, 2.4], concrete);
          box(kit, [x, y + 0.75, z], [0.64, 0.22, 2.25], ["paint", "#4d6234"]);
        }
    }
    const sign = facing(21.8, 35.78);
    kit.slab(sign, rect(-1.1, 3.26, 1.1, 4.98), 0, 0.65, steel);
    kit.panel(sign, rect(-0.88, 4.15, -0.68, 4.85), aluminium, 0.66);
    kit.panel(sign, circle(-0.49, 4.17, 0.39, 18), aluminium, 0.665, [circle(-0.49, 4.17, 0.18, 16)]);
    letters(kit, sign, "E", 0.45, 3.86, 0.94, 0.66, aluminium, { weight: 0.23 });
    letters(kit, sign, "HAVIOUR", 0, 3.38, 0.26, 0.66, aluminium);
  },
};
