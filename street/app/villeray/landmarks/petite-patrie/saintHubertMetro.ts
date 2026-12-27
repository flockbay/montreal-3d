import { strip } from "../frontage.ts";
import type { Site } from "../index.ts";
import { between, facing, rect, type Finish, type Kit, type P2 } from "../kit.ts";
import { emblem, leaning, swingDoors } from "../metro.ts";
import { flatRoof } from "../parts.ts";

const brick: Finish = ["brick", "#743f31"];
const pale: Finish = ["limestone", "#979183"];
const zinc: Finish = ["metal", "#a6a49e"];
const shadow: Finish = ["dark", "#262a2a"];
const glass: Finish = ["glass", "#40535c"];
const sky: Finish = ["glass", "#8ca8a4"];
const felt: Finish = ["gravel", "#777774"];

// The street runs obliquely to both sides of the stairwell.
const outline: P2[] = [[0, 0], [10.84, -2.65], [10.92, -12], [0, -12]];
const street = between(outline[0], outline[1]);
const high = 5.79;

function doors(kit: Kit) {
  const l = 0.48, r = 6.03, height = 2.65;
  const [u, , v] = street.at(3, 0);
  const ground = kit.ground(u, v);
  kit.panel(street, rect(0, -1, l, high), brick);
  kit.panel(street, rect(r, -1, 11.16, high), brick);
  kit.panel(street, rect(l, -1, r, 0.1), pale, -1.48);
  kit.panel(street, rect(l, 0.1, r, height), shadow, -1.47);
  for (const side of [street.move(l, 0).turn(90), street.move(r, 0).turn(-90)]) {
    const width = side.n[0] > 0 ? 1.49 : -1.49;
    kit.panel(side, rect(Math.min(0, width), -1, Math.max(width, 0), height), brick);
  }
  const p = (x: number, y: number, d: number) => street.at(x, y, d);
  kit.face([p(l, ground, 0), p(r, ground, 0), p(r, ground, -1.49), p(l, ground, -1.49)], pale);
  swingDoors(kit, street, 3.25, ground + 0.02, 3.18, height - ground - 0.02, -1.42, "JEAN-TALON");
  for (const [a, b] of [[l, 1.66], [4.84, r]]) {
    kit.panel(street, rect(a, ground + 0.52, b, height), glass, -1.43);
    strip(kit, street, a, ground, b, ground + 0.52, -1.24, pale, -1.47);
  }
  // A folded steel hood above the recessed door.
  const end: P2[] = [[0, 3.28], [1.45, height], [1.48, height], [1.48, high], [0, high]];
  kit.slab(street.move(l, 0).turn(90), end, 0, r - l, zinc, { bevel: 0, back: true });
  if (!kit.far) for (let i = 1; i < 6; i++) {
    const x = l + (r - l) * i / 6;
    kit.panel(street, rect(x - 0.01, 3.28, x + 0.01, high), shadow, 0.012);
  }
  const sign = street.move(9.78, 0, 0.67).turn(90);
  kit.slab(sign, rect(-0.7, 3.49, 0.7, 5.23), -0.095, 0.095, zinc, { back: true });
  for (const side of [sign, sign.turn(180)]) emblem(kit, side, 0, 3.54, 1.32, 0.102);
}

function skylight(kit: Kit) {
  const front = -3.54, rear = -11.8;
  const profile: P2[] = [[10.83, -0.8], [13.84, -0.8], [13.84, 1.42], [12.12, 4.55], [10.83, 4.55]];
  const pane: P2[] = [[10.89, 0.94], [13.46, 0.94], [13.46, 1.38], [11.99, 3.73], [10.89, 3.73]];
  kit.slab(facing(0, front), profile, rear - front, 0, pale, { bevel: 0, back: true });
  for (const [v, turn] of [[front, 0], [rear, 180]]) {
    const wall = facing(0, v, turn), sign = turn ? -1 : 1;
    kit.panel(wall, pane.map(([x, y]) => [x * sign, y]), glass, 0.014);
    if (!kit.far) {
      kit.band(wall, pane.map(([x, y]) => [x * sign, y]), 0, 0.055, 0.015, 0.065, zinc, { closed: true, bevel: 0 });
      strip(kit, wall, 12.02 * sign - 0.03, 0.94, 12.02 * sign + 0.03, 3.69, 0.07, zinc);
    }
  }
  const slope = leaning([13.84, 1.42, front], [13.84, 1.42, rear], [12.12, 4.55, front]);
  const width = front - rear - 0.48;
  kit.panel(slope, rect(0.24, 0.04, width + 0.24, 3.55), sky, 0.025);
  if (kit.far) return;
  strip(kit, slope, 0.24, 3.03, width + 0.24, 3.15, 0.19, zinc);
  for (let i = 0; i <= 8; i++) {
    const x = 0.24 + i * width / 8;
    strip(kit, slope, x - 0.025, 0.04, x + 0.025, 3.55, 0.08, zinc, 0.02);
  }
}

export const saintHubertMetro: Site = {
  name: "Métro Jean-Talon, accès Plaza Saint-Hubert",
  roofs: [14],
  origin: [-1190.56, -156.96],
  degrees: 123.2,
  radius: 19,
  party: [{ side: "left", at: 0 }, { side: "rear", at: -12 }],
  build(kit) {
    doors(kit);
    for (let i = 1; i < outline.length; i++) {
      const a = outline[i], b = outline[(i + 1) % outline.length];
      kit.panel(between(a, b), rect(0, -1, Math.hypot(a[0] - b[0], a[1] - b[1]), high), brick);
    }
    flatRoof(kit, outline, high, felt, zinc, { parapet: 0.18, out: 0.04, h: 0.14 });
    skylight(kit);
  },
};
