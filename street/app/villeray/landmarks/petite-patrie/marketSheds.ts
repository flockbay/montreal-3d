import type { Site } from "../index.ts";
import type { Point } from "../../geo.ts";
import { facing, type Finish, type Kit, type P2, type P3 } from "../kit.ts";
import { letters } from "../parts.ts";
import { awning, beam, board, cloths, counter, crate, dice, floor, flowers, level, names, pallet, pick, sheet, stores, strings, umbrella, type Cloth } from "./marketStalls.ts";

/** How far the market is turned on the map. */
export const degrees = 32.96;
const heart: Point = [-1330, 330];
/** A place in the plan of the whole market (u along its sheds, v towards avenue Shamrock) on the map. */
export function onMap(u: number, v: number): Point {
  const t = (degrees * Math.PI) / 180;
  return [heart[0] + u * Math.cos(t) - v * Math.sin(t), heart[1] + u * Math.sin(t) + v * Math.cos(t)];
}
/** The height that all roofs of the market are measured from, for a model whose own zero is at (u, v) of the plan. */
export const datum = (kit: Kit, u: number, v: number) => kit.ground(-u, -v);

export const concrete: Finish = ["limestone", "#918c81"];
export const smooth: Finish = ["paint", "#8b877d"];
const soffit: Finish = ["paint", "#7e7a72"];
export const cream: Finish = ["paint", "#b09c7c"];
export const green: Finish = ["metal", "#2f6553"];
export const asphalt: Finish = ["gravel", "#5c5b58"];
export const slab: Finish = ["limestone", "#87837a"];
const yellow: Finish = ["paint", "#b48a1c"];
const lamp: Finish = ["paint", "#dcdccf"];

/** A flat roof over a rectangle: its covering, a cream fascia under a metal edge, and what is seen from below. */
export function canopy(kit: Kit, [u0, v0]: P2, [u1, v1]: P2, top: number, thick: number, { cover, under, face = cream, edge = green }: { cover: Finish; under: Finish; face?: Finish; edge?: Finish }) {
  const plan: P2[] = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]];
  const cut = top - thick * 0.42;
  kit.course(plan, 0, [[-0.05, top - thick], [-0.05, cut]], face, { closed: true });
  kit.course(plan, 0, [[-0.05, cut], [0, cut], [0.02, top], [-0.22, top], [-0.22, top - 0.1]], edge, { closed: true });
  level(kit, [u0 + 0.2, v0 + 0.2], [u1 - 0.2, v1 - 0.2], top - 0.1, cover);
  level(kit, [u0 + 0.05, v0 + 0.05], [u1 - 0.05, v1 - 0.05], top - thick, under, true);
}

const half = 7.65,
  long = 44.3;
/** The concrete frame of a shed across its length: two posts that widen into a beam, with an arm to either side. */
function frame(kit: Kit, u: number, y: number, foot: number) {
  const w = 0.42,
    n = kit.fine ? 6 : 2;
  const [mid, spring, soft, top] = [3.72, 2.75, 3.55, 4.05];
  const right: P2[] = [[2.5, foot], [2.98, foot], [3.05, spring]];
  // The curve under the arm, then its tip.
  for (let i = 1; i <= n; i++) {
    const t = (Math.PI / 2) * (i / n);
    right.push([3.05 + 1.1 * (1 - Math.cos(t)), spring + (soft - spring) * Math.sin(t)]);
  }
  right.push([5.72, 3.82], [5.72, top]);
  const inner: P2[] = [[0, mid]];
  for (let i = n; i >= 0; i--) {
    const t = (Math.PI / 2) * (i / n);
    inner.push([2.45 - 1.0 * (1 - Math.cos(t)), spring + (soft + 0.05 - spring) * Math.sin(t)]);
  }
  const line = [...inner, ...right];
  // The far arm mirrors the near one, so the outline closes over the top of both.
  const loop: P2[] = [...line, ...line.slice().reverse().map(([a, b]): P2 => [-a, b]).slice(0, -1)];
  for (const turn of [90, -90]) kit.panel(facing(u, 0, turn, y).move(0, 0, w / 2), loop, smooth);
  kit.rim(facing(u, 0, 90, y), loop, -w / 2, w / 2, smooth);
}

export type Wing = {
  name: string;
  /** The middle of its roof in the plan of the market, and the end at which it meets the central passage. */
  at: P2;
  meets: "left" | "right";
  /** The colour of the panels that number its stalls, and the number at its street end. */
  panel: string;
  numbers: [string, string];
  roof: string;
  /** Paving to both sides of its middle. */
  court: P2;
  /** Awnings of its stalls on both long sides, from the street to the passage. */
  north: (keyof typeof cloths | "none")[];
  south: (keyof typeof cloths | "none")[];
  seed: number;
  /** Metres of asphalt beyond the posts on the side of the street. */
  apron?: number;
};

const stalls = 7,
  bay = 5.7;
/** One of the six concrete sheds, with its stalls in summer. */
export function shed(kit: Kit, wing: Wing) {
  const y = datum(kit, ...wing.at),
    roll = dice(wing.seed);
  const street = wing.meets === "right" ? -1 : 1;
  const [u0, u1] = [-long / 2, long / 2];
  floor(kit, [u0 - (street < 0 ? (wing.apron ?? 0.1) : 0), wing.court[0]], [u1 + (street > 0 ? 0.8 : 0), wing.court[1]], asphalt, 0.05);
  // The raised floor and the yellow line along its edge.
  const rise = (u: number, v: number) => kit.ground(u, v) + 0.16;
  kit.sheltered(() => floor(kit, [u0 + 0.6, -5.6], [u1 - 0.6, 5.6], slab, 0.16));
  for (const v of [-5.6, 5.6]) {
    const s = Math.sign(v),
      parts = 10;
    for (let i = 0; i < parts; i++) {
      const [a, b] = [i, i + 1].map((k) => u0 + 0.6 + ((long - 1.2) * k) / parts);
      const ring: P3[] = [[a, rise(a, v) - 0.3, v], [b, rise(b, v) - 0.3, v], [b, rise(b, v), v], [a, rise(a, v), v]];
      kit.face(s > 0 ? ring : ring.reverse(), slab);
    }
  }
  const tip = street * (long / 2 - 0.6);
  const end: P3[] = [[tip, rise(tip, 5.6) - 0.3, 5.6], [tip, rise(tip, -5.6) - 0.3, -5.6], [tip, rise(tip, -5.6), -5.6], [tip, rise(tip, 5.6), 5.6]];
  kit.face(street > 0 ? end : end.reverse(), yellow);
  if (kit.fine)
    for (const v of [-1.95, 1.95]) for (let i = 0; i < 8; i++) {
      const [a, b] = [i, i + 1].map((k) => u0 + 0.6 + ((long - 1.2) * k) / 8);
      kit.face([[a, rise(a, v) + 0.012, v + 0.05], [b, rise(b, v) + 0.012, v + 0.05], [b, rise(b, v) + 0.012, v - 0.05], [a, rise(a, v) + 0.012, v - 0.05]], yellow);
    }

  canopy(kit, [u0, -half], [u1, half], y + 4.92, 0.44, { cover: ["gravel", wing.roof], under: soffit });
  const [b0, b1] = [u0 + 0.75, u1 - 0.75];
  for (const v of [-5.5, -2.75, 0, 2.75, 5.5]) {
    if (kit.far && Math.abs(v) !== 5.5) continue;
    beam(kit, [b0, y + 4.49, v], [b1, y + 4.49, v], 0.3, 0.5, smooth, true);
  }
  const middle = (i: number) => (i - stalls / 2) * bay;
  for (let i = 0; i <= stalls; i++) {
    const u = middle(i);
    if (kit.far) {
      for (const v of [-2.75, 2.75]) beam(kit, [u - 0.25, y + 4, v], [u + 0.25, y + 4, v], 0.5, 4.4, smooth, true);
      continue;
    }
    frame(kit, u, y, Math.min(rise(u, -2.7), rise(u, 2.7)) - y - 0.12);
    // Panels between the beams number the stalls below.
    for (const s of [-1, 1])
      for (const v of [-1, 1]) {
        const F = facing(u, 0, s * 90, y).move(0, 0, 0.06);
        const [a, b] = v < 0 ? [-2.6, -0.15] : [0.15, 2.6];
        kit.face([F.at(a, 4.04), F.at(b, 4.04), F.at(b, 4.49), F.at(a, 4.49)], ["paint", wing.panel]);
        const [c, d] = v < 0 ? [-5.35, -2.9] : [2.9, 5.35];
        kit.face([F.at(c, 4.04), F.at(d, 4.04), F.at(d, 4.49), F.at(c, 4.49)], smooth);
        if (kit.fine && s === street && (i === 0 || i === stalls)) letters(kit, F, wing.numbers[v < 0 ? 0 : 1], v * 1.35, 4.13, 0.27, 0.012, ["paint", "#a5a297"], { weight: 0.22 });
      }
    if (!kit.fine || i === stalls) continue;
    // Lamps in every bay.
    for (const v of [-1.4, 1.4]) crate(kit, [u + bay / 2 - 0.3, v - 0.17], [u + bay / 2 + 0.3, v + 0.17], y + 3.92, y + 4.04, ["metal", "#6f716f"], { under: false });
    for (const v of [-1.4, 1.4]) level(kit, [u + bay / 2 - 0.27, v - 0.14], [u + bay / 2 + 0.27, v + 0.14], y + 3.915, lamp, true);
  }

  // Where the photos show a name, a painted board hangs under the awning.
  for (const side of [-1, 1] as const) {
    const cloth = side < 0 ? wing.north : wing.south;
    for (let i = 0; i < stalls; i++) {
      const u = middle(street < 0 ? i : stalls - 1 - i) + bay / 2,
        here = cloth[i];
      const g = kit.ground(u, side * 8);
      const F = facing(u, 0, side > 0 ? 0 : 180, g);
      const w = bay - 0.5;
      if (here === "none") {
        if (!kit.far && roll() < 0.8) stores(kit, F.move(0, 0.12, 5.2), w * 0.7, roll);
        continue;
      }
      const inside = F.move(0, 0.16);
      awning(kit, F.move(0, 0, 5.75), -bay / 2 + 0.02, bay / 2 - 0.02, y - g + 4.3, 2.45, 3.6, cloths[here] as Cloth);
      const green_ = roll() < 0.62;
      const skirt: Finish = green_ ? ["paint", "#1f5a38"] : ["boards", pick(roll, ["#8a6a44", "#7b2f26", "#c1bdb0", "#2f6b66"])];
      const bloom = roll() < 0.16;
      if (bloom) flowers(kit, F.move(0, 0.03, 8.9), w * 0.86, roll);
      else counter(kit, F.move(0, 0.03, 8.75), w * 0.86, roll, { skirt });
      // The table along the walk through the middle of the shed faces the other way.
      const I = facing(u, 0, side > 0 ? 180 : 0, kit.ground(u, side * 2) + 0.16).move(0, 0, -2.0);
      counter(kit, I, w - 0.75, roll, { skirt, deep: 1.15, round: false });
      if (kit.far) continue;
      if (roll() < 0.75) stores(kit, inside.move((roll() - 0.5) * 1.5, 0, 5.35), 1.9 + roll() * 1.4, roll);
      if (!kit.fine) continue;
      if (roll() < 0.5) strings(kit, F.move(0, 0, 9.0), -w / 2 + 0.3, w / 2 - 0.3, 2.45, roll);
      if (roll() < 0.55) board(kit, F.move(0, 0, 9.38), 0, 2.27, 3.3, 0.5, bloom ? "FLEURISTE" : pick(roll, names), pick(roll, ["#b9b6a8", "#1f4a34", "#8e1f1f", "#b99a2c"]), "#1d1c1a");
    }
  }
  // Bushels of tomatoes on pallets, and umbrellas at the street end.
  if (kit.far) return;
  for (const side of [-1, 1]) {
    const v = side * 10.2;
    if (v < wing.court[0] + 0.6 || v > wing.court[1] - 0.6) continue;
    for (const k of [0.62, 0.2]) {
      const u = street * Math.min(long * (k - 0.14) + street * (roll() - 0.5) * 3, long / 2 - 2.2);
      if (roll() < 0.6) pallet(kit, u, v - side * 0.35, 3, 2, roll, roll() < 0.7 ? ["#a3190f", "#b3260f"] : ["#8f1a18", "#a4972f"]);
    }
  }
  if (roll() < 0.8) umbrella(kit, street * (long / 2 + 0.3 - 1.2), 4.4 * (roll() < 0.5 ? 1 : -1), pick(roll, ["#b5a88c", "#2b8a72"]));
}

const wings: Wing[] = [
  { name: "north-west shed", at: [-39.25, -14.05], meets: "right", panel: "#17695c", numbers: ["225", "175"], roof: "#6c6c68", court: [-19.2, 13.45], north: ["none", "white", "grey", "none", "yellow", "emerald", "white"], south: ["navy", "navy", "red", "white", "emerald", "green", "none"], seed: 11 },
  { name: "north-east shed", at: [21.65, -14.05], meets: "left", panel: "#ad5a18", numbers: ["206", "201"], roof: "#b6b6b0", court: [-19.2, 13.45], north: ["emerald", "emerald", "white", "none", "grey", "white", "red"], south: ["green", "white", "white", "none", "navy", "grey", "emerald"], seed: 23 },
  { name: "west shed", at: [-39.25, 12.9], meets: "right", panel: "#17695c", numbers: ["160", "115"], roof: "#6c6c68", court: [-13.5, 13.1], north: ["green", "green", "white", "yellow", "none", "red", "white"], south: ["green", "green", "emerald", "grey", "white", "none", "navy"], seed: 37 },
  { name: "east shed", at: [21.65, 12.9], meets: "left", panel: "#a23c22", numbers: ["142", "143"], roof: "#6c6c68", court: [-13.5, 13.1], north: ["white", "white", "red", "green", "none", "emerald", "grey"], south: ["grey", "grey", "white", "none", "yellow", "navy", "green"], seed: 41 },
  { name: "south-west shed", at: [-39.7, 39.55], meets: "right", panel: "#6b8a2b", numbers: ["110", "047"], roof: "#6c6c68", court: [-13.55, 18.6], north: ["emerald", "white", "grey", "red", "none", "green", "white"], south: ["emerald", "emerald", "white", "white", "red", "grey", "green"], seed: 53, apron: -0.4 },
  { name: "south-east shed", at: [21.65, 39.55], meets: "left", panel: "#932028", numbers: ["078", "079"], roof: "#6c6c68", court: [-13.55, 18.6], north: ["white", "red", "red", "none", "green", "white", "navy"], south: ["yellow", "white", "emerald", "emerald", "green", "white", "grey"], seed: 67 },
];

/** The market sheds as models of their own, so that the fruit on their tables is only there from close by. */
export const sheds: Site[] = wings.map((wing) => ({
  name: `Marché Jean-Talon, ${wing.name}`,
  roofs: [],
  origin: onMap(...wing.at),
  degrees,
  radius: 30.5,
  build: (kit) => shed(kit, wing),
}));

const middle: P2 = [-8.8, 13.45];
const burgundy: Finish = ["paint", "#6d1f28"];
const steel: Finish = ["paint", "#2f353a"];
const glass: Finish = ["glass", "#5b7478"];

/** A green barrel vault of tinted glass over an opening in the roof. Its axis runs along u or along v. */
function vault(kit: Kit, u: number, v: number, l: number, w: number, base: number, along: "u" | "v") {
  const F = along === "u" ? facing(u, v, 0, base) : facing(u, v, 90, base);
  const wall = 0.85,
    rise = 1.65,
    n = kit.fine ? 10 : kit.far ? 4 : 6;
  // A low band of windows carries the vault.
  const box: P2[] = [[-l / 2, w / 2], [l / 2, w / 2], [l / 2, -w / 2], [-l / 2, -w / 2]];
  box.forEach(([a, d], i) => {
    const [c, e] = box[(i + 1) % 4];
    kit.face([F.at(a, 0, d), F.at(c, 0, e), F.at(c, wall, e), F.at(a, wall, d)], glass);
    kit.face([F.at(c, -0.6, e), F.at(a, -0.6, d), F.at(a, wall, d), F.at(c, wall, e)], ["paint", "#bfc9c6"]);
    if (kit.far) return;
    for (const h of [0.03, wall]) beam(kit, F.at(a, h + 0.05, d), F.at(c, h + 0.05, e), 0.1, 0.1, ["paint", "#1f4d40"]);
    const len = Math.hypot(c - a, e - d);
    if (kit.fine) for (let k = 0; k < len / 1.2; k++) {
      const t = (k + 0.5) / (len / 1.2);
      if (t < 1) kit.tube([F.at(a + (c - a) * t, 0, d + (e - d) * t), F.at(a + (c - a) * t, wall, d + (e - d) * t)], 0.03, ["paint", "#1f4d40"], 4);
    }
  });
  const arc = (i: number, grow = 0): P2 => {
    const t = Math.PI * (i / n);
    return [-(w / 2 + grow) * Math.cos(t), wall + (rise + grow) * Math.sin(t)];
  };
  for (let i = 0; i < n; i++) {
    const [[d0, h0], [d1, h1]] = [arc(i), arc(i + 1)];
    kit.face([F.at(-l / 2, h1, d1), F.at(-l / 2, h0, d0), F.at(l / 2, h0, d0), F.at(l / 2, h1, d1)].reverse(), ["metal", "#1f5a48"]);
    kit.face([F.at(-l / 2, h1, d1), F.at(-l / 2, h0, d0), F.at(l / 2, h0, d0), F.at(l / 2, h1, d1)], ["paint", "#c3cfcb"]);
  }
  for (const s of [-1, 1]) {
    const ring = Array.from({ length: n + 1 }, (_, i) => F.at((s * l) / 2, arc(i)[1], arc(i)[0]));
    kit.face(s < 0 ? [...ring].reverse() : ring, glass);
    kit.face(s < 0 ? ring : [...ring].reverse(), ["paint", "#ccd6d4"]);
  }
  if (!kit.fine) return;
  // Raised seams of the vault.
  for (let k = 0; k <= Math.round(l / 0.75); k++) {
    const a = -l / 2 + (l * k) / Math.round(l / 0.75);
    kit.tube(Array.from({ length: n + 1 }, (_, i) => F.at(a, arc(i, 0.02)[1], arc(i, 0.02)[0])), 0.03, ["metal", "#2c6d58"], 4);
  }
}

/** The covered walk from the hall down the middle of the market, between the sheds. */
function passage(kit: Kit) {
  const y = datum(kit, ...middle),
    roll = dice(5);
  const [n, s] = [-35.1, 34.9],
    w = 8.3;
  kit.sheltered(() => floor(kit, [-w, n], [w, s], ["limestone", "#6f665c"], 0.17));
  floor(kit, [-w, s], [w, s + 9.6], asphalt, 0.05);
  const holes: [number, number, number, "u" | "v"][] = [[-27.6, 8.2, 4.6, "u"], [-14.1, 11, 4.8, "v"], [-0.6, 8.2, 4.6, "u"], [12.7, 11, 4.8, "v"], [26, 8.2, 4.6, "u"]];
  // Low roofs at both sides and a higher one down the middle, open below the vaults.
  for (const side of [-1, 1]) {
    const [a, b] = [side * w, side * 5.4].sort((p, q) => p - q);
    canopy(kit, [a, n], [b, s], y + 5.02, 0.4, { cover: ["gravel", "#b3b2aa"], under: ["paint", "#a5a297"] });
  }
  const deck: Finish = ["gravel", "#84847e"],
    ceiling: Finish = ["paint", "#a5a297"];
  const top = y + 5.4,
    under = y + 4.95;
  let from = n;
  for (const [v, l, d, along] of [...holes, [s, 0, 0, "u"] as const]) {
    const [half_, wide] = along === "u" ? [d / 2, l / 2] : [l / 2, d / 2];
    for (const [a, b, p, q] of [[-5.4, 5.4, from, v - half_], [-5.4, -wide, v - half_, v + half_], [wide, 5.4, v - half_, v + half_]]) {
      if (q - p < 0.01 || !l && a !== -5.4) continue;
      level(kit, [a, p], [b, q], top, deck);
      level(kit, [a, p], [b, q], under, ceiling, true);
    }
    if (l) vault(kit, 0, v, l, d, top, along);
    from = v + half_;
  }
  for (const side of [-1, 1]) {
    const F = facing(side * 5.4, 0, side * 90);
    const a = side > 0 ? -s : n,
      b = side > 0 ? -n : s;
    kit.face([F.at(a, y + 4.6), F.at(b, y + 4.6), F.at(b, top), F.at(a, top)], green);
  }
  for (const [v, turn] of [[s, 0], [n, 180]]) {
    const F = facing(0, v, turn);
    kit.face([F.at(-5.4, under), F.at(5.4, under), F.at(5.4, top), F.at(-5.4, top)], cream);
  }
  // Red steel carries the middle roof between concrete posts at its edges.
  const bays = 11;
  for (let i = 0; i <= bays; i++) {
    const v = n + 0.6 + ((s - n - 1.2) * i) / bays;
    for (const side of [-1, 1]) {
      const g = kit.ground(side * 5.3, v);
      if (!kit.far || i % 2) beam(kit, [side * 5.3 - 0.11, under, v], [side * 5.3 + 0.11, under, v], 0.22, under - g, burgundy, true);
    }
    if (kit.far) continue;
    const [hi, lo] = [under - 0.02, under - 0.75];
    beam(kit, [-5.3, hi, v], [5.3, hi, v], 0.12, 0.12, burgundy);
    beam(kit, [-5.3, lo, v], [5.3, lo, v], 0.1, 0.1, burgundy);
    if (!kit.fine) continue;
    for (let k = 0; k < 8; k++) {
      const [a, b] = [-5.3 + (10.6 * k) / 8, -5.3 + (10.6 * (k + 1)) / 8];
      kit.tube([[a, k % 2 ? hi - 0.1 : lo, v], [b, k % 2 ? lo : hi - 0.1, v]], 0.035, burgundy, 4);
    }
    if (i === bays) continue;
    for (const u of [-3.2, 0, 3.2]) {
      const c = v + (s - n) / bays / 2;
      crate(kit, [u - 0.1, c - 1.1], [u + 0.1, c + 1.1], y + 3.98, y + 4.06, ["metal", "#8d8f8d"]);
      level(kit, [u - 0.09, c - 1.08], [u + 0.09, c + 1.08], y + 3.975, lamp, true);
    }
  }
  if (!kit.far) for (const side of [-1, 1]) for (const h of [under - 0.02, under - 0.75]) beam(kit, [side * 5.3, h, n], [side * 5.3, h, s], 0.12, 0.14, burgundy);
  // Dark glazing closes the ends of the courts above head height.
  for (const [v0, v1] of [[-19.65, -8.05], [7.35, 18.55]])
    for (const side of [-1, 1]) {
      const F = facing(side * (w - 0.35), (v0 + v1) / 2, side * 90),
        h = (v1 - v0) / 2;
      sheet(kit, [F.at(-h, y + 3.3), F.at(h, y + 3.3), F.at(h, y + 4.6), F.at(-h, y + 4.6)], ["glass", "#39464a"]);
      if (kit.far) continue;
      beam(kit, F.at(-h, y + 3.3), F.at(h, y + 3.3), 0.16, 0.3, steel);
      for (let k = 0; k <= 8; k++) beam(kit, F.at(-h + (2 * h * k) / 8 - 0.04, y + 4.6), F.at(-h + (2 * h * k) / 8 + 0.04, y + 4.6), 0.12, 1.3, steel, true);
      for (const a of [-h, -h / 3, h / 3, h]) beam(kit, F.at(a - 0.12, y + 3.05), F.at(a + 0.12, y + 3.05), 0.24, y + 3.05 - kit.ground(side * w, (v0 + v1) / 2), smooth, true);
    }
  // Islands of stalls with the main walk between them, cut where the sheds open on to it.
  const skirt: Finish = ["paint", "#1f5a38"];
  for (const [v0, v1] of [[-34.2, -29.4], [-25.2, -20.4], [-19.6, -14.2], [-13.4, -8.6], [-7.8, -2.9], [1.7, 6.6], [7.4, 12.4], [13.2, 18.2], [19, 24], [28.4, 33.6]])
    for (const side of [-1, 1]) {
      const v = (v0 + v1) / 2,
        l = v1 - v0,
        g = kit.ground(side * 4, v) + 0.17;
      const bloom = roll() < 0.18;
      const near = facing(side * 2.55, v, -side * 90, g),
        back = facing(side * 5.95, v, side * 90, g);
      if (bloom) flowers(kit, near, l - 0.3, roll);
      else counter(kit, near, l - 0.3, roll, { skirt, deep: 1.25 });
      if (kit.far) continue;
      counter(kit, back, l - 0.3, roll, { skirt, deep: 1.0, round: false });
      if (kit.fine && roll() < 0.6) {
        const B = facing(side * 2.75, v, -side * 90, y);
        board(kit, B, 0, 3.05, 3.4, 0.6, bloom ? "FLEURISTE" : pick(roll, names), pick(roll, ["#b9b6a8", "#1f4a34", "#8e1f1f", "#b99a2c"]), "#1d1c1a");
        for (const a of [-1.6, 1.6]) kit.tube([B.at(a, 3.6, 0), B.at(a, 4.2, 0)], 0.012, steel, 4);
      }
      if (roll() < 0.4) strings(kit, facing(side * 2.9, v, -side * 90, y), -l / 2 + 0.4, l / 2 - 0.4, 2.95, roll);
    }
  // The south end looks on the square under a striped awning.
  const S = facing(0, s, 0, kit.ground(0, s + 2));
  for (const [a, b, c] of [[-8.1, -2.6, "green"], [2.6, 8.1, "red"]] as const) {
    awning(kit, S, a, b, 3.6, 2.45, 2.4, cloths[c]);
    counter(kit, S.move((a + b) / 2, 0.05, 1.8), b - a - 0.6, roll, { skirt });
  }
  board(kit, S.move(0, y - S.o[1], 0.04), 0, 4.62, 6.2, 0.66, "MARCHÉ JEAN-TALON", "#8a9a2a", "#20211e");
  pallet(kit, -6.2, s + 4.4, 3, 2, roll, ["#a3190f", "#b3260f"]);
  if (!kit.far) umbrella(kit, 6, s + 5, "#b5a88c");
}

export const middleWalk: Site = {
  name: "Marché Jean-Talon, central walk",
  roofs: [],
  origin: onMap(...middle),
  degrees,
  radius: 45.5,
  build: passage,
};
