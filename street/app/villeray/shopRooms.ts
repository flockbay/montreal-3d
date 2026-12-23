import { tone } from "./craft.ts";
import { scenes, type Kind } from "./shopKinds.ts";
import type { Rect, ShopFront } from "./shopFronts.ts";
import type { Closer } from "./shopPortraits.ts";

export const shapes = [
  "box", "cylinder", "ball", "fruit", "shade", "torso", "chair", "plant", "bottle", "bicycle",
] as const;
export type Shape = (typeof shapes)[number];
// Drawn by the shader over the plain colour of a part.
export const finishes = {
  plain: 0, boards: 1, tiles: 2, packages: 3, books: 4, folds: 5, bottles: 6, mirror: 7, brick: 8, print: 9,
  // Only outside: the claddings of a front.
  bricks: 10, stones: 11, ribs: 12, planks: 13,
  // A sheet taped to the glass.
  notice: 14,
} as const;
type Finish = keyof typeof finishes;
/** Middle of the foot of a part, its size, its colour, a turn, a finish and its own light. */
export type Put = (
  shape: Shape,
  u: number, v: number, z: number,
  w: number, h: number, d: number,
  color: string,
  more?: { yaw?: number; finish?: Finish; glow?: number; pitch?: number },
) => void;

export function dice(seed: number) {
  let state = (seed * 7919 + 13) % 2147483647 || 1;
  const next = () => (state = (state * 16807) % 2147483647) / 2147483647;
  next();
  return Object.assign(next, {
    of: <V>(list: readonly V[]) => list[Math.floor(next() * list.length)],
    between: (a: number, b: number) => a + (b - a) * next(),
  });
}
type Dice = ReturnType<typeof dice>;

const walls: Partial<Record<Kind, string[]>> = {
  cafe: ["#e9dfcd", "#6f7f72", "#c9b79c", "#3f4a48"],
  restaurant: ["#8d3b2c", "#d8c3a0", "#4d5a50", "#c98f55"],
  bar: ["#3a2c28", "#2e3a3c"],
  hair: ["#e8e4dc", "#c8d0cf", "#d9c7bd"],
  clothes: ["#efeae2", "#dcd2cb", "#c4ccc9"],
  office: ["#d9d8d2", "#c9cfd0"],
};
const fabrics = ["#b3392f", "#27507c", "#d8a63a", "#3d7a5c", "#7a3e6b", "#d9d3c6", "#2c2c33", "#c96a86", "#4a9aa5", "#e6dfd0", "#8a5a3a"];
const tops = ["#e8e2d4", "#23252b", "#34506e", "#8f3a34", "#5f6b4e", "#c9b08a", "#7d7f86", "#c98f8a", "#3c3a3f"],
  bottoms = ["#2b3a52", "#23252b", "#8a7354", "#4d4f55", "#5b4636", "#d8cfbd"];
const packs = ["#c33a2c", "#e0b33a", "#2f6ba0", "#4b8a4d", "#e6e2d6", "#7b4a92", "#dd7a2e", "#c9d3d8"];

/** The room behind the glass: `z` runs from the glass (0) to the back (negative). `seen`: a photo says what hides the glass. */
export type Room = { left: number; right: number; floor: number; top: number; depth: number; sill: number; door?: Rect; random: Dice; put: Put; seen?: boolean };

export function roomOf(f: ShopFront, put: Put): Room {
  const [l, r, b, t] = f.opening;
  const random = dice(f.seed);
  const low = f.panes.filter((p) => p !== f.door && (!f.door || p[2] < f.door[2] + 1.2 ) && p[3] - p[2] > 0.6 && p[2] > b + 0.2).map((p) => p[2]);
  return {
    left: l - 0.3, right: r + 0.3, floor: b, top: Math.max(t + 0.2, b + 2.5),
    depth: random.between(3.4, 5.2), sill: low.length ? Math.min(...low) : b + 0.35,
    door: f.door, random, put, seen: Boolean(f.closer),
  };
}

/** Free stretches behind the windows, clear of the door. */
export function bays(room: Pick<Room, "left" | "right" | "door">, margin = 0.18): [number, number][] {
  const { left, right, door } = room;
  const [a, b] = [left + 0.35, right - 0.35];
  const spans: [number, number][] = door ? [[a, door[0] - margin], [door[1] + margin, b]] : [[a, b]];
  return spans.filter(([p, q]) => q - p > 0.5);
}
const spread = (a: number, b: number, step: number) => {
  const n = Math.max(1, Math.floor((b - a) / step));
  return Array.from({ length: n }, (_, i) => a + ((i + 0.5) * (b - a)) / n);
};

function shell(room: Room, wall: string, floor: string, finish: Finish, back: Finish = "plain") {
  const { left, right, top, depth, put } = room;
  const w = right - left,
    mid = (left + right) / 2,
    h = top - room.floor;
  put("box", mid, room.floor - 0.04, -depth / 2, w, 0.04, depth, floor, { finish });
  put("box", mid, top, -depth / 2, w, 0.04, depth, "#dcd9d0");
  put("box", mid, room.floor, -depth - 0.02, w, h, 0.04, wall, { finish: back });
  for (const s of [-1, 1])
    put("box", mid + s * (w / 2 + 0.02), room.floor, -depth / 2, 0.04, h, depth, tone(wall, 0.94));
  put("box", mid, room.floor, -depth + 0.015, w, 0.1, 0.03, tone(wall, 0.6));
}

function pendant(room: Room, u: number, z: number, drop: number, color: string, size = 0.32) {
  const { put, top } = room;
  put("cylinder", u, top - drop, z, 0.012, drop, 0.012, "#1b1b1b");
  put("shade", u, top - drop - size * 0.6, z, size, size * 0.6, size, color);
  put("ball", u, top - drop - size * 0.68, z, size * 0.36, size * 0.36, size * 0.36, "#ffd9a0", { glow: 3.2 });
}
function tubes(room: Room, rows = 2) {
  for (let i = 0; i < rows; i++)
    for (const u of spread(room.left, room.right, 2))
      room.put("box", u, room.top - 0.06, -0.9 - i * 1.5, 1.2, 0.05, 0.14, "#f4f6f2", { glow: 2.2 });
}
function spots(room: Room) {
  const { put, left, right, top } = room;
  put("box", (left + right) / 2, top - 0.12, -0.75, right - left - 0.5, 0.03, 0.03, "#222222");
  for (const u of spread(left + 0.3, right - 0.3, 0.8)) {
    put("cylinder", u, top - 0.27, -0.75, 0.08, 0.14, 0.08, "#222222", { pitch: 0.4 });
    put("ball", u, top - 0.3, -0.72, 0.06, 0.06, 0.06, "#ffe3b8", { glow: 4 });
  }
}

/** Shelves along a wall, filled with a drawn row of goods. */
function rack(room: Room, u: number, z: number, w: number, h: number, finish: Finish, frame: string, turn = 0, gap = 0.36, base = room.floor) {
  const { put, random } = room;
  const deep = 0.34,
    c = Math.cos(turn),
    s = Math.sin(turn);
  const at = (a: number, v: number, b: number, x: number, y: number, d: number, color: string, f: Finish = "plain") =>
    put("box", u + a * c + b * s, v, z - a * s + b * c, x, y, d, color, { yaw: turn, finish: f });
  at(0, base, -deep / 2, w, h, 0.03, tone(frame, 0.7));
  for (const e of [-1, 1]) at((e * w) / 2, base, 0, 0.04, h, deep, frame);
  const rows = Math.max(1, Math.floor(h / gap));
  for (let i = 0; i <= rows; i++) at(0, base + (i * h) / rows - 0.012, 0, w, 0.025, deep, frame);
  for (let i = 0; i < rows; i++) {
    const tall = h / rows - 0.06;
    // Rows stop short of each other in depth, so the shelves never read as one sheet.
    let left = -w / 2 + 0.04;
    while (left < w / 2 - 0.12) {
      const run = Math.min(random.between(0.25, 0.8), w / 2 - 0.04 - left);
      const share = random.between(0.62, 1);
      at(left + run / 2, base + (i * h) / rows + 0.013, random.between(-0.05, 0.05), run - 0.015, tall * share, deep * 0.72, random.of(packs), finish);
      left += run + (random() < 0.15 ? 0.12 : 0);
    }
  }
}
function counter(room: Room, u: number, z: number, w: number, body: string, top: string, finish: Finish = "plain") {
  const { put, floor } = room;
  put("box", u, floor, z, w, 0.98, 0.55, body, { finish });
  put("box", u, floor + 0.98, z + 0.02, w + 0.08, 0.045, 0.64, top);
  put("box", u - w * 0.25, floor + 1.025, z, 0.34, 0.26, 0.05, "#1f2224", { pitch: -0.25 });
}
function framed(room: Room, count: number) {
  const { put, random, left, right, depth, floor } = room;
  for (const u of spread(left + 0.4, right - 0.4, (right - left - 0.8) / Math.max(1, count))) {
    const w = random.between(0.4, 0.75), h = random.between(0.5, 0.8);
    put("box", u, floor + 1.35, -depth + 0.03, w, h, 0.03, random.of(["#2a2622", "#c9b184", "#efece4"]));
    put("box", u, floor + 1.4, -depth + 0.05, w - 0.1, h - 0.1, 0.02, random.of(fabrics), { finish: "print" });
  }
}
function plant(room: Room, u: number, z: number, h: number, v = room.floor) {
  const { put, random } = room;
  put("cylinder", u, v, z, h * 0.3, h * 0.27, h * 0.3, random.of(["#b4633f", "#e4e0d6", "#3c4445", "#c9b89b"]));
  put("plant", u, v + h * 0.22, z, h * 0.75, h * 0.8, h * 0.75, random.of(["#4d7a3c", "#3b6a3a", "#6b8f49"]), { yaw: random() * 6 });
}
function table(room: Room, u: number, z: number, top: string, chair: string) {
  const { put, random, floor } = room;
  const round = random() < 0.5;
  put("cylinder", u, floor, z, 0.36, 0.03, 0.36, "#26262a");
  put("cylinder", u, floor, z, 0.06, 0.72, 0.06, "#26262a");
  put(round ? "cylinder" : "box", u, floor + 0.72, z, 0.66, 0.035, 0.62, top);
  put("cylinder", u + 0.12, floor + 0.755, z + 0.05, 0.075, 0.08, 0.075, "#f0ece2");
  if (random() < 0.6) put("bottle", u - 0.15, floor + 0.755, z - 0.06, 0.07, 0.2, 0.07, random.of(["#3c5a3c", "#c9d6d8", "#a7402c"]));
  for (const s of [-1, 1])
    put("chair", u + s * 0.55, floor, z + random.between(-0.05, 0.05), 0.44, 0.86, 0.44, chair, { yaw: (s * Math.PI) / 2 + random.between(-0.25, 0.25) });
}
/** A dressed bust on a stand, or a whole outfit with a skirt or trousers. */
function mannequin(room: Room, u: number, v: number, z: number, h: number) {
  const { put, random } = room;
  const skin = random.of(["#e8e2d6", "#2b2b2d", "#d9c3a8"]),
    top = random.of(tops),
    low = random.of(bottoms),
    yaw = random.between(-0.5, 0.5),
    k = h / 1.75;
  put("cylinder", u, v, z, 0.34 * k, 0.02, 0.34 * k, "#8d9093");
  if (random() < 0.5) {
    put("shade", u, v + 0.52 * k, z, 0.5 * k, 0.52 * k, 0.4 * k, low, { finish: "folds", yaw });
    for (const s of [-1, 1]) put("cylinder", u + s * 0.08 * k, v + 0.02, z, 0.085 * k, 0.55 * k, 0.09 * k, skin);
  } else
    for (const s of [-1, 1]) put("cylinder", u + s * 0.09 * k, v + 0.04, z, 0.155 * k, 0.95 * k, 0.17 * k, low);
  put("torso", u, v + 0.92 * k, z, 0.46 * k, 0.6 * k, 0.27 * k, top, { yaw });
  for (const s of [-1, 1])
    put("cylinder", u + s * 0.235 * k * Math.cos(yaw), v + 0.86 * k, z - s * 0.235 * k * Math.sin(yaw), 0.085 * k, 0.6 * k, 0.09 * k, random() < 0.6 ? top : skin);
  put("cylinder", u, v + 1.48 * k, z, 0.09 * k, 0.1 * k, 0.09 * k, skin);
  put("ball", u, v + 1.53 * k, z, 0.17 * k, 0.24 * k, 0.2 * k, skin);
}
function garments(room: Room, a: number, b: number, z: number, high: number, long: number, wrapped = false) {
  const { put, random } = room;
  put("cylinder", (a + b) / 2, room.floor + high, z, 0.03, 0.03, b - a, "#a9adaf", { yaw: Math.PI / 2 });
  for (let u = a + 0.08; u < b - 0.05; u += random.between(0.07, 0.13)) {
    const h = long * random.between(0.75, 1.05);
    put("box", u, room.floor + high - h - 0.04, z, 0.05, h, 0.46, wrapped && random() < 0.6 ? "#dfe5e6" : random.of(random() < 0.35 ? fabrics : random() < 0.6 ? tops : bottoms), { finish: "folds", yaw: random.between(-0.2, 0.2) });
  }
}
function ledge(room: Room, color: string, deep = 0.6) {
  for (const [a, b] of bays(room)) room.put("box", (a + b) / 2, room.floor, -deep / 2 - 0.02, b - a + 0.2, room.sill - room.floor + 0.02, deep, color);
  return room.sill + 0.02;
}
const crate = (room: Pick<Room, "put" | "random">, u: number, v: number, z: number, w: number, d: number, fruit: string, size: number, pitch = 0.3) => {
  const { put, random } = room;
  const rise = Math.sin(pitch);
  put("box", u, v, z, w - 0.02, 0.1, d, "#b08a57", { pitch, finish: "boards" });
  const nx = Math.max(2, Math.floor(w / size)),
    nz = Math.max(2, Math.floor(d / size));
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const dz = ((j + 0.5) / nz - 0.5) * (d - 0.04);
      const s = size * random.between(0.95, 1.2);
      put("fruit", u + ((i + 0.5) / nx - 0.5) * (w - 0.05) + random.between(-0.01, 0.01), v + 0.075 - dz * rise + random() * 0.02, z + dz * Math.cos(pitch), s, s, s, tone(fruit, random.between(0.85, 1.15)));
    }
};
export const fruits: [string, number][] = [
  ["#c8321f", 0.085], ["#e8841a", 0.09], ["#e6c22a", 0.085], ["#7fae33", 0.09], ["#5b8c2c", 0.12], ["#b3202c", 0.07],
  ["#7a2c55", 0.085], ["#e06a2a", 0.1], ["#3f7a2e", 0.15], ["#c9a24a", 0.09], ["#5a2438", 0.06], ["#d9a441", 0.11],
];
export { crate };

const settings: Record<(typeof scenes)[Kind], (room: Room, kind: Kind) => void> = {
  tables(room, kind) {
    const { random, left, right, depth, put, floor } = room;
    const wall = random.of(walls[kind] ?? walls.cafe!);
    shell(room, wall, random.of(["#8a6240", "#6b4a34", "#a37c55"]), "boards", random() < 0.4 ? "brick" : "plain");
    const top = random.of(["#7b5133", "#d9d4c8", "#3a2b24"]),
      seat = random.of(["#1f2022", "#7a4a2c", "#a83a2b", "#c9b48e"]);
    for (const [a, b] of bays(room))
      for (const u of spread(a, b, 1.75)) {
        table(room, u, -0.62, top, seat);
        if (random() < 0.7) table(room, u + random.between(-0.2, 0.2), -1.95, top, seat);
      }
    const wide = (right - left) * 0.55,
      mid = left + (random() < 0.5 ? wide / 2 + 0.2 : right - left - wide / 2 - 0.2);
    counter(room, mid, -depth + 1.25, wide, random.of(["#3c4a44", "#6e4a32", "#e3ddd0"]), "#4a3426", "boards");
    put("box", mid + wide * 0.2, floor + 1.03, -depth + 1.2, 0.62, 0.4, 0.42, "#b9bdbf");
    rack(room, mid, -depth + 0.25, wide, 0.95, "bottles", "#4a3426", 0, 0.42, floor + 1.25);
    const shade = random.of(["#1d2021", "#b8863b", "#c0442e", "#e8e2d2"]);
    for (const u of spread(left + 0.3, right - 0.3, 1.25)) pendant(room, u, -0.75, 0.65 + random() * 0.15, shade);
    for (const u of spread(mid - wide / 2, mid + wide / 2, 0.9)) pendant(room, u, -depth + 1.3, 0.8, shade, 0.24);
    framed(room, 2);
    if (random() < 0.65) plant(room, right - 0.6, -0.45, random.between(0.8, 1.4));
    if (random() < 0.5) for (const u of spread(left + 0.5, right - 0.5, 1.4)) plant(room, u, -0.25, 0.42, room.top - 0.75);
  },
  bread(room, kind) {
    const { random, left, right, depth, put, floor } = room;
    shell(room, random.of(["#ece2cf", "#d9e0db", "#c8a77c"]), "#b9b2a4", "tiles", random() < 0.5 ? "tiles" : "plain");
    const base = ledge(room, "#7d5a3c", 0.5);
    const meat = kind === "butcher";
    for (const [a, b] of bays(room))
      for (const u of spread(a, b, 0.42)) {
        put("box", u, base, -0.28, 0.36, 0.03, 0.34, meat ? "#e9ecec" : "#a9834f");
        const tall = random() < 0.4;
        for (let i = 0; i < 5; i++)
          if (meat) put("ball", u + random.between(-0.12, 0.12), base + 0.03, -0.28 + random.between(-0.1, 0.1), 0.17, 0.09, 0.1, random.of(["#a83a34", "#c56a5a", "#8a2c2a"]), { yaw: random() * 3 });
          else if (tall) put("ball", u + (i - 2) * 0.065, base + 0.02, -0.28, 0.06, 0.07, 0.4, random.of(["#b87a38", "#c98d48", "#a5682c"]), { yaw: 0.15 });
          else put("ball", u + random.between(-0.11, 0.11), base + 0.02, -0.28 + random.between(-0.11, 0.11), 0.17, 0.12, 0.13, random.of(["#b87a38", "#d29a55", "#8c5426", "#e8d9bd"]), { yaw: random() * 3 });
      }
    const w = (right - left) * 0.7,
      mid = (left + right) / 2;
    put("box", mid, floor, -1.9, w, 0.72, 0.6, random.of(["#efe9dc", "#4d5b56", "#8a5f3d"]));
    // The lit case on the counter and the shelves behind it.
    put("box", mid, floor + 0.72, -2.14, w, 0.5, 0.06, "#efe4cc", { glow: 0.3 });
    const crumbs = meat ? ["#a83a34", "#c56a5a", "#8a2c2a", "#d9a08a"] : ["#b87a38", "#d29a55", "#8c5426", "#ecdcc0", "#7a3b2e"];
    for (const v of [0.74, 0.98]) {
      put("box", mid, floor + v - 0.02, -1.88, w, 0.015, 0.46, "#c9cdcb");
      for (let u = mid - w / 2 + 0.1; u < mid + w / 2 - 0.08; u += random.between(0.12, 0.2))
        put("fruit", u, floor + v, -1.74 - random() * 0.12, random.between(0.1, 0.16), random.between(0.06, 0.1), 0.2, random.of(crumbs));
    }
    put("box", mid, floor + 1.22, -1.9, w + 0.06, 0.03, 0.66, "#d6d9d8");
    if (meat) rack(room, mid, -depth + 0.25, w, 1.5, "packages", "#7d5a3c", 0, 0.38, floor + 0.75);
    else {
      put("box", mid, floor + 0.75, -depth + 0.08, w, 1.5, 0.03, "#8f6a47", { finish: "boards" });
      for (const v of [0.9, 1.3, 1.7]) {
        put("box", mid, floor + v, -depth + 0.28, w, 0.03, 0.36, "#7d5a3c");
        for (let u = mid - w / 2 + 0.16; u < mid + w / 2 - 0.12; u += random.between(0.2, 0.3))
          if (random() < 0.88) put("ball", u, floor + v + 0.03, -depth + 0.3, 0.2, random.between(0.12, 0.17), 0.3, random.of(["#b87a38", "#a5682c", "#c98d48", "#8c5426"]));
      }
    }
    for (const u of spread(left + 0.4, right - 0.4, 1.1)) pendant(room, u, -1.7, 0.6, random.of(["#23282a", "#b8863b"]), 0.3);
  },
  aisles(room, kind) {
    const { random, left, right, depth, put, floor } = room;
    shell(room, "#e4e4dc", kind === "pharmacy" ? "#d8dcda" : "#b8b5aa", "tiles");
    tubes(room, 3);
    const steel = kind === "pharmacy" ? "#f0f1ee" : "#8f9493";
    for (const [a, b] of bays(room)) {
      // Low stacks against the glass, then rows that run away from the street.
      let u = a;
      while (u < b - 0.3) {
        const w = random.between(0.3, 0.55);
        const n = 1 + Math.floor(random() * 3);
        for (let i = 0; i < n; i++) put("box", u + w / 2, floor + i * 0.27, -0.3, w - 0.02, 0.26, 0.34, random.of(packs), { finish: "packages", yaw: random.between(-0.05, 0.05) });
        u += w + (random() < 0.3 ? 0.35 : 0.03);
      }
      for (const v of spread(a, b, 1.35)) rack(room, v, -2.1, 1.9, 1.55, "packages", steel, Math.PI / 2);
    }
    // Lit coolers along the back.
    for (const u of spread(left + 0.1, right - 0.1, 0.85)) {
      put("box", u, floor, -depth + 0.35, 0.83, 2.05, 0.5, "#2a2d2f");
      put("box", u, floor + 0.18, -depth + 0.61, 0.72, 1.62, 0.02, "#dfe9ee", { finish: kind === "grocery" ? "bottles" : "packages", glow: 0.7 });
    }
    const side = random() < 0.5 ? left + 0.8 : right - 0.8;
    counter(room, side, -1.15, 1.1, "#7a6a58", "#d8d2c4", "packages");
  },
  produce(room) {
    const { random, left, right, depth, floor } = room;
    shell(room, "#dfe3d6", "#a9a698", "tiles");
    tubes(room, 3);
    for (const [a, b] of bays(room))
      for (const [row, z, v] of [[0, -0.35, 0.5], [1, -0.85, 0.85]] as const)
        for (const u of spread(a, b, 0.5)) {
          const [color, size] = random.of(fruits);
          crate(room, u, floor + v, z, 0.48, 0.44, color, size * (row ? 1.2 : 1));
          if (!row) room.put("box", u, floor, z, 0.48, v, 0.4, "#7f6a4c", { finish: "boards" });
        }
    for (const u of spread(left + 0.2, right - 0.2, 1.6)) rack(room, u, -depth + 0.25, 1.5, 1.9, "packages", "#b8b2a2");
    rack(room, left + 0.25, -2.4, 2.2, 1.7, "packages", "#b8b2a2", Math.PI / 2);
    rack(room, right - 0.25, -2.4, 2.2, 1.7, "bottles", "#b8b2a2", -Math.PI / 2);
  },
  chairs(room) {
    const { random, left, right, depth, put, floor } = room;
    shell(room, random.of(walls.hair!), random.of(["#c9c4b8", "#4a4d50", "#8a6240"]), random() < 0.5 ? "tiles" : "boards");
    const leather = random.of(["#1e1f22", "#7a2c26", "#5b3a26"]);
    // A row of stations along one side wall and the back.
    const side = random() < 0.5 ? 1 : -1;
    for (const u of spread(left + 0.4, right - 0.4, 1.35)) {
      put("box", u, floor + 0.95, -depth + 0.06, 0.8, 1.15, 0.05, "#2a2622");
      put("box", u, floor + 1.0, -depth + 0.1, 0.7, 1.05, 0.02, "#b9c6ca", { finish: "mirror" });
      put("box", u, floor + 0.8, -depth + 0.25, 1.05, 0.05, 0.36, "#5d4632");
      for (let i = 0; i < 4; i++) put("bottle", u - 0.35 + i * 0.13, floor + 0.85, -depth + 0.2, 0.055, 0.18, 0.055, random.of(packs));
    }
    for (const u of spread(left + 0.5, right - 0.5, 1.45)) {
      const z = random.between(-1.75, -1.35),
        yaw = side * random.between(0.5, 1.4);
      put("cylinder", u, floor, z, 0.52, 0.05, 0.52, "#b7bcbe");
      put("cylinder", u, floor, z, 0.1, 0.42, 0.1, "#b7bcbe");
      put("box", u, floor + 0.42, z, 0.56, 0.15, 0.55, leather, { yaw });
      put("box", u - Math.sin(yaw) * 0.27, floor + 0.55, z - Math.cos(yaw) * 0.27, 0.54, 0.6, 0.11, leather, { yaw, pitch: -0.12 });
      put("box", u - Math.sin(yaw) * 0.32, floor + 1.17, z - Math.cos(yaw) * 0.32, 0.26, 0.16, 0.09, leather, { yaw });
      for (const s of [-1, 1]) put("box", u + s * Math.cos(yaw) * 0.3, floor + 0.62, z - s * Math.sin(yaw) * 0.3, 0.06, 0.06, 0.42, "#c4c8ca", { yaw });
    }
    for (const [a, b] of bays(room)) {
      const u = random() < 0.5 ? a + 0.3 : b - 0.3;
      plant(room, u, -0.35, random.between(0.7, 1.25));
      if (b - a > 1.6) for (const v of [0, 0.62]) put("chair", (a + b) / 2 + v - 0.3, floor, -0.55, 0.5, 0.85, 0.5, "#2b2b2e", { yaw: 0.2 });
    }
    for (const u of spread(left + 0.4, right - 0.4, 1.3)) pendant(room, u, -1.5, 0.5, random.of(["#1e2021", "#c39a4c", "#f0ece2"]), 0.28);
  },
  garments(room) {
    const { random, left, right, depth, put, floor } = room;
    shell(room, "#e2e2da", "#b5b2a8", "tiles");
    tubes(room);
    counter(room, (left + right) / 2 + random.between(-0.4, 0.4), -1.7, (right - left) * 0.55, "#5d6f7c", "#e2ded2");
    garments(room, left + 0.2, right - 0.2, -2.7, 2.05, 1.15, true);
    garments(room, left + 0.2, right - 0.2, -3.2, 2.3, 1.1, true);
    // Round-doored machines along the back.
    for (const u of spread(left + 0.1, right - 0.1, 0.72)) {
      put("box", u, floor, -depth + 0.35, 0.68, 0.95, 0.6, "#e9ebea");
      put("cylinder", u, floor + 0.5, -depth + 0.66, 0.4, 0.04, 0.4, "#5a6468", { pitch: Math.PI / 2 });
    }
    for (const [a, b] of bays(room)) {
      if (b - a > 1.1) garments(room, a + 0.1, Math.min(b, a + 1.3), -0.6, 1.75, 1.05);
      plant(room, b - 0.25, -0.35, 0.8);
    }
  },
  mannequins(room) {
    const { random, left, right, depth, put } = room;
    shell(room, random.of(walls.clothes!), random.of(["#a37c55", "#c9c4b8"]), "boards");
    spots(room);
    const base = ledge(room, random.of(["#e6e0d4", "#4b3a2e", "#9d9a92"]), 0.8);
    for (const [a, b] of bays(room))
      for (const u of spread(a, b, 0.78)) if (random() < 0.55) mannequin(room, u, base, -random.between(0.3, 0.55), Math.min(1.72, room.top - base - 0.35));
    garments(room, left + 0.3, right - 0.3, -2.2, 1.45, 0.95);
    garments(room, left + 0.3, right - 0.3, -depth + 0.4, 1.95, 1.0);
    put("box", (left + right) / 2, room.floor, -depth + 0.7, 1.4, 1, 0.5, "#ded8cb");
    framed(room, 2);
  },
  rolls(room) {
    const { random, left, right, depth, put, floor } = room;
    shell(room, "#ddd6c6", "#8f7a60", "boards");
    tubes(room);
    const base = ledge(room, "#cfc6b4", 0.7);
    for (const [a, b] of bays(room)) {
      let u = a + 0.05;
      while (u < b - 0.1) {
        const pick = random();
        if (pick < 0.35 && u < b - 0.5) {
          // Cloth hung from above in folds.
          const w = random.between(0.35, 0.6);
          put("box", u + w / 2, base, -0.42, w, room.top - base - 0.25, 0.05, random.of(fabrics), { finish: "folds" });
          u += w + 0.03;
        } else if (pick < 0.5 && u < b - 0.6) {
          mannequin(room, u + 0.28, base, -0.4, Math.min(1.7, room.top - base - 0.3));
          u += 0.6;
        } else {
          put("cylinder", u + 0.06, base, -random.between(0.15, 0.5), 0.12, random.between(0.8, 1.35), 0.12, random.of(fabrics), { pitch: random.between(-0.12, 0) });
          u += 0.13;
        }
      }
    }
    for (const z of [-1.7, -2.7])
      for (let i = 0; i < (right - left - 0.6) / 0.17; i++) {
        put("cylinder", left + 0.35 + i * 0.17, floor + 0.75, z, 0.15, 0.15, 1, random.of(fabrics));
        if (random() < 0.7) put("cylinder", left + 0.42 + i * 0.17, floor + 0.89, z, 0.15, 0.15, 0.95, random.of(fabrics));
      }
    for (const u of spread(left + 0.1, right - 0.1, 0.4)) put("box", u, floor, -depth + 0.2, 0.36, 2.3, 0.2, random.of(fabrics), { finish: "folds" });
  },
  cases(room, kind) {
    const { random, left, right, depth, put, floor } = room;
    shell(room, random.of(["#e2ded4", "#c7ccca", "#d6c6ae"]), "#9a958a", "tiles");
    spots(room);
    const base = ledge(room, random.of(["#efeae0", "#30343a", "#6d5a48"]), 0.55);
    for (const [a, b] of bays(room))
      for (const u of spread(a, b, 0.36)) {
        const h = random.between(0.08, 0.4),
          z = -random.between(0.15, 0.42);
        put("box", u, base, z, 0.28, h, 0.24, random.of(["#e9e5da", "#c9c3b4", "#3a3d40"]));
        if (kind === "jewels") {
          put("torso", u, base + h, z, 0.17, 0.22, 0.09, random.of(["#22262c", "#efe9dc"]));
          put("cylinder", u, base + h + 0.13, z + 0.045, 0.09, 0.008, 0.02, "#d9b04a", { glow: 0.3 });
        } else if (kind === "electronics") put("box", u, base + h, z, 0.2, 0.15, 0.02, "#15181c", { pitch: -0.3, finish: "mirror" });
        else if (random() < 0.4) put("bottle", u, base + h, z, 0.1, 0.24, 0.1, random.of(packs));
        else put("box", u, base + h, z, random.between(0.12, 0.24), random.between(0.1, 0.22), 0.1, random.of(packs), { finish: "packages", yaw: random.between(-0.4, 0.4) });
      }
    const w = right - left - 1;
    put("box", (left + right) / 2, floor, -2, w, 0.55, 0.5, "#5d4a3b");
    put("box", (left + right) / 2, floor + 0.55, -2, w, 0.4, 0.5, "#d9dedb", { finish: "packages", glow: 0.2 });
    for (const u of spread(left + 0.15, right - 0.15, 1.3)) rack(room, u, -depth + 0.25, 1.24, 2, "packages", "#efece4");
    framed(room, 1);
  },
  shoes(room) {
    const { random, left, right, depth, put, floor } = room;
    shell(room, "#d8cbb4", "#7b5b3e", "boards");
    tubes(room, 1);
    const base = ledge(room, "#6b4c33", 0.55);
    for (const [a, b] of bays(room))
      for (const level of [0, 0.34, 0.68]) {
        const z = -0.2 - level * 0.45;
        put("box", (a + b) / 2, base + level, z, b - a, 0.025, 0.24, "#8a6644");
        for (const u of spread(a, b, 0.3))
          for (const s of [-0.055, 0.055]) {
            const leather = random.of(["#2a1f1a", "#5a3420", "#8a5a34", "#1c1c1e", "#7a2723"]);
            put("ball", u + s, base + level + 0.02, z + 0.03, 0.09, 0.08, 0.25, leather);
            put("cylinder", u + s, base + level + 0.04, z - 0.05, 0.085, 0.1, 0.09, leather);
          }
      }
    counter(room, (left + right) / 2, -1.9, (right - left) * 0.6, "#7a5a3c", "#3e2c20", "boards");
    for (const u of spread(left + 0.1, right - 0.1, 1.2)) rack(room, u, -depth + 0.25, 1.15, 2, "packages", "#6b4c33", 0, 0.28);
    put("box", left + 0.6, floor + 1, -1.9, 0.5, 0.4, 0.3, "#3f5a4a");
  },
  flowers(room) {
    const { random, left, right, depth, put, floor } = room;
    shell(room, random.of(["#e7e3d6", "#7f8f7c"]), "#8f8a7e", "tiles", random() < 0.5 ? "brick" : "plain");
    const petals = ["#d8465a", "#e9b83a", "#f0ece2", "#c96aa8", "#8a5ac0", "#e8772e", "#f2a7b8"];
    const bunch = (u: number, v: number, z: number, size: number) => {
      const color = random.of(petals);
      put("cylinder", u, v, z, size * 0.5, size * 0.75, size * 0.5, random.of(["#9aa3a5", "#3f4c48", "#d9d3c4"]));
      put("plant", u, v + size * 0.55, z, size * 1.05, size, size * 1.05, "#4f7d3c", { yaw: random() * 6 });
      for (let i = 0; i < 11; i++) {
        const a = random() * 6.3, q = random() * size * 0.42;
        put("fruit", u + Math.cos(a) * q, v + size * random.between(1.15, 1.6), z + Math.sin(a) * q, size * 0.24, size * 0.2, size * 0.24, tone(color, random.between(0.85, 1.1)));
      }
    };
    for (const [a, b] of bays(room))
      for (const [z, v, size] of [[-0.3, 0.25, 0.32], [-0.7, 0.6, 0.36], [-1.15, 0.95, 0.4]]) {
        put("box", (a + b) / 2, floor, z, b - a, v, 0.38, "#8a6a48", { finish: "boards" });
        for (const u of spread(a, b, 0.36)) bunch(u, floor + v, z, size);
      }
    for (const u of spread(left + 0.4, right - 0.4, 0.9)) plant(room, u, -0.5, 0.5, room.top - 0.8);
    counter(room, (left + right) / 2, -depth + 1.2, 1.6, "#6e5138", "#d9d2c2", "boards");
    for (const u of spread(left + 0.3, right - 0.3, 1)) plant(room, u, -depth + 0.4, random.between(1.1, 1.8));
    for (const u of spread(left + 0.5, right - 0.5, 1.4)) pendant(room, u, -1.6, 0.55, "#26302b", 0.3);
  },
  books(room) {
    const { random, left, right, depth, put, floor } = room;
    shell(room, "#d9ccb2", "#8a6240", "boards");
    const base = ledge(room, "#6b4a30", 0.6);
    for (const [a, b] of bays(room))
      for (const u of spread(a, b, 0.24)) {
        put("box", u, base + random() * 0.05, -0.2, 0.17, 0.25, 0.025, random.of(fabrics), { finish: "print", pitch: -0.25 });
        put("box", u, base + 0.18, -0.45, 0.17, 0.25, 0.03, random.of(fabrics), { finish: "print", pitch: -0.2 });
        put("box", u, base, -0.45, 0.22, 0.18, 0.2, "#8a6644");
      }
    put("box", (left + right) / 2, floor, -1.9, (right - left) * 0.55, 0.75, 0.9, "#6b4a30");
    for (const u of spread(left + 0.8, right - 0.8, 0.26)) put("box", u, floor + 0.75, -1.9, 0.19, random.between(0.05, 0.22), 0.26, random.of(fabrics), { yaw: random.between(-0.2, 0.2) });
    for (const u of spread(left + 0.1, right - 0.1, 1.15)) rack(room, u, -depth + 0.25, 1.1, 2.3, "books", "#6b4a30", 0, 0.3);
    rack(room, left + 0.25, -2.2, 2.6, 2.1, "books", "#6b4a30", Math.PI / 2, 0.3);
    rack(room, right - 0.25, -2.2, 2.6, 2.1, "books", "#6b4a30", -Math.PI / 2, 0.3);
    for (const u of spread(left + 0.4, right - 0.4, 1.4)) pendant(room, u, -1.4, 0.55, "#274a3c", 0.34);
  },
  bicycles(room) {
    const { random, left, right, depth, put, floor } = room;
    shell(room, "#dcdcd4", "#8d8a82", "tiles");
    tubes(room);
    for (const [a, b] of bays(room, 0.1))
      for (const u of spread(a, b, 1.5)) put("bicycle", u, floor, -0.5, 1, 1, 1, random.of(["#b3392f", "#27507c", "#2c2c2e", "#3d7a5c", "#d8a63a"]), { yaw: random.between(-0.25, 0.25) });
    for (const u of spread(left + 0.4, right - 0.4, 0.55)) put("bicycle", u, floor, -2.2, 1, 1, 1, random.of(fabrics), { yaw: 1.2 });
    for (const u of spread(left + 0.6, right - 0.6, 1.6)) put("bicycle", u, floor + 1.25, -depth + 0.4, 1, 1, 1, random.of(fabrics));
    counter(room, right - 1.1, -depth + 1, 1.4, "#4a4f52", "#b08a57");
  },
  sofa(room) {
    const { random, left, right, depth, put, floor } = room;
    shell(room, random.of(["#cfc8ba", "#8b9a94", "#d9d2c6"]), "#a37c55", "boards");
    spots(room);
    for (const [a, b] of bays(room)) {
      const w = Math.min(1.9, b - a - 0.1),
        mid = (a + b) / 2,
        cloth = random.of(["#5d7a86", "#a8553c", "#c9bca4", "#4a5a48"]);
      if (w > 1.2) {
        put("box", mid, floor + 0.12, -0.85, w, 0.32, 0.85, cloth);
        put("box", mid, floor + 0.4, -1.2, w, 0.45, 0.2, tone(cloth, 0.92));
        for (const s of [-1, 1]) put("box", mid + s * (w / 2 - 0.09), floor + 0.12, -0.85, 0.18, 0.5, 0.85, tone(cloth, 0.95));
        for (const s of [-1, 1]) put("box", mid + s * w * 0.25, floor + 0.5, -1.0, 0.4, 0.36, 0.12, random.of(fabrics), { pitch: -0.25, yaw: s * 0.2 });
      } else put("chair", mid, floor, -0.7, 0.55, 0.95, 0.55, "#7a4a2c", { yaw: 0.4 });
      const u = random() < 0.5 ? a + 0.15 : b - 0.15;
      put("cylinder", u, floor, -0.5, 0.26, 0.02, 0.26, "#2a2a2c");
      put("cylinder", u, floor, -0.5, 0.025, 1.35, 0.025, "#2a2a2c");
      put("shade", u, floor + 1.3, -0.5, 0.42, 0.3, 0.42, "#f2e2c0", { glow: 0.9 });
    }
    framed(room, 4);
    rack(room, left + 0.9, -depth + 0.3, 1.3, 1.6, "books", "#6b4a30");
    put("box", right - 1.1, floor, -depth + 0.4, 1.4, 0.8, 0.45, "#7a5a3c", { finish: "boards" });
    plant(room, right - 1.4, -depth + 0.4, 0.6, floor + 0.8);
    plant(room, right - 0.55, -1.9, 1.5);
  },
  waiting(room) {
    const { random, left, right, depth, put, floor } = room;
    shell(room, random.of(["#dfe3e0", "#d5dde0", "#e4ddd0"]), "#a9a49a", "tiles");
    tubes(room, 2);
    for (const [a, b] of bays(room)) {
      for (const u of spread(a, b, 0.62)) if (random() < 0.8) put("chair", u, floor, -0.55, 0.52, 0.84, 0.5, random.of(["#2c4a63", "#2b2b2e"]), { yaw: Math.PI });
      if (random() < 0.7) plant(room, a + 0.2, -0.3, random.between(0.8, 1.3));
      // Slatted blinds, lowered over part of the window.
      const drop = room.seen ? 0 : random.between(0.35, 1.1);
      for (let v = 0; v < drop; v += 0.045) put("box", (a + b) / 2, room.top - 0.25 - v, -0.05, b - a + 0.3, 0.006, 0.035, "#dcd8cd", { pitch: 0.5 });
    }
    counter(room, (left + right) / 2, -2.6, (right - left) * 0.5, random.of(["#8a6a48", "#e9e7e0"]), "#f0eee6", "boards");
    framed(room, 3);
    put("box", left + 0.7, floor, -depth + 0.4, 0.5, 1.3, 0.55, "#b9bdbd");
  },
  // Frosted glass or blinds before a plain counter: a shop that keeps its trade to itself.
  screened(room) {
    const { random, left, right, depth, put, floor, top, door, sill } = room;
    shell(room, random.of(["#dcdad2", "#d3d8d8", "#e2dccf"]), random.of(["#a9a49a", "#9a8a74"]), "tiles");
    tubes(room, 2);
    counter(room, (left + right) / 2, -2.3, Math.max(1.2, (right - left) * 0.45), random.of(["#8a6a48", "#d9d7d0", "#5b6468"]), "#efede5", "boards");
    const spans = door ? [[left, door[0] - 0.03], [door[1] + 0.03, right]] : [[left, right]];
    const frosted = random() < 0.5,
      height = Math.min(1.15, (top - sill) * 0.6);
    for (const [a, b] of spans) {
      if (b - a < 0.2) continue;
      if (frosted) put("box", (a + b) / 2, sill - 0.1, -0.02, b - a, height + 0.1, 0.01, "#dfe6e5");
      else for (let v = top - 0.1; v > sill + 0.25; v -= 0.06) put("box", (a + b) / 2, v, -0.05, b - a, 0.008, 0.045, "#dcd8cd", { pitch: 0.75 });
    }
    for (const [a, b] of bays(room)) if (random() < 0.5) plant(room, random() < 0.5 ? a + 0.2 : b - 0.2, -0.45, random.between(0.9, 1.4));
    framed(room, 2);
    put("box", left + 0.8, floor, -depth + 0.4, 0.8, 1.2, 0.45, "#a9aaa6");
  },
  toys(room) {
    const { random, left, right, depth, put, floor } = room;
    shell(room, "#f0dfae", "#c98f55", "boards");
    tubes(room);
    const bright = ["#d8412f", "#2f7fc0", "#f0b92a", "#4aa04a", "#e8772e"];
    for (const [a, b] of bays(room))
      for (const u of spread(a, b, 0.3)) {
        put("box", u, floor, -0.4 - random() * 0.5, 0.26, 0.26 * (1 + Math.floor(random() * 3)), 0.26, random.of(bright));
        if (random() < 0.4) put("ball", u, floor, -1.1, 0.3, 0.3, 0.3, random.of(bright));
        // Paper cut-outs taped to the glass.
        if (random() < 0.8 && !room.seen) put("ball", u, room.sill + random.between(0.15, 0.7), -0.03, 0.16, 0.16, 0.01, random.of(bright));
      }
    for (const u of spread(left + 0.8, right - 0.8, 1.2)) { put("cylinder", u, floor, -2, 0.8, 0.5, 0.8, random.of(bright)); put("chair", u + 0.5, floor, -2, 0.32, 0.55, 0.32, random.of(bright)); }
    for (const u of spread(left + 0.1, right - 0.1, 1.2)) rack(room, u, -depth + 0.25, 1.1, 1.3, "packages", "#e8c98e", 0, 0.42);
    framed(room, 5);
  },
  studio(room) {
    const { random, left, right, depth, put, floor } = room;
    shell(room, random.of(["#e6e2d8", "#cdd5d2"]), "#b98d5e", "boards", random() < 0.5 ? "brick" : "plain");
    spots(room);
    for (const u of spread(left + 0.3, right - 0.3, 1.25)) put("box", u, floor + 0.3, -depth + 0.05, 1.2, 1.9, 0.03, "#aebcc0", { finish: "mirror" });
    put("cylinder", (left + right) / 2, floor + 1, -depth + 0.2, 0.05, 0.05, right - left - 0.8, "#8a6240", { yaw: Math.PI / 2 });
    for (const [a, b] of bays(room)) {
      plant(room, a + 0.25, -0.4, random.between(0.9, 1.5));
      if (b - a > 1.5) { put("box", b - 0.7, floor + 0.38, -0.5, 1.1, 0.06, 0.36, "#8a6240"); for (const s of [-0.45, 0.45]) put("box", b - 0.7 + s, floor, -0.5, 0.05, 0.38, 0.32, "#2a2a2c"); }
    }
    for (let i = 0; i < 6; i++) put("cylinder", left + 0.5 + i * 0.17, floor, -depth + 0.5, 0.14, 0.62, 0.14, random.of(fabrics));
    for (const u of spread(left + 0.6, right - 0.6, 1.6)) pendant(room, u, -1.8, 0.5, "#efe9db", 0.42);
  },
};

/** A plain room with a counter, for a photographed shop that names no trade. */
function bare(room: Room) {
  const { random, left, right, depth, put, floor } = room;
  shell(room, random.of(["#dcdad2", "#c9cfcc", "#d8cbb8", "#a9aca8"]), random.of(["#a9a49a", "#8a6a48", "#6d6a66"]), random() < 0.5 ? "tiles" : "boards");
  if (random() < 0.5) tubes(room, 2);
  else for (const u of spread(left + 0.4, right - 0.4, 1.5)) pendant(room, u, -1.3, 0.6, random.of(["#23282a", "#e8e2d2", "#b8863b"]));
  counter(room, (left + right) / 2, -depth + 1.3, Math.max(1.2, (right - left) * 0.45), random.of(["#8a6a48", "#d9d7d0", "#5b6468"]), "#efede5", "boards");
  if (random() < 0.6) rack(room, left + 0.3, -2, 1.8, 1.6, "packages", "#b8b2a2", Math.PI / 2);
  for (const [a, b] of bays(room)) if (random() < 0.4) plant(room, random() < 0.5 ? a + 0.2 : b - 0.2, -0.45, random.between(0.7, 1.2));
  framed(room, 2);
}

/** An entrance that stands back from the street: paving, a ceiling, glass sides and its doors. */
function alcove(put: Put, frame: string, { at: [l, r, b, t], deep, doors, floor }: Closer["recesses"][number]) {
  const mid = (l + r) / 2,
    w = r - l,
    h = t - b;
  put("box", mid, b - 0.03, -deep / 2, w, 0.035, deep, floor, { finish: "tiles" });
  put("box", mid, t - 0.02, -deep / 2, w, 0.04, deep, "#cfccc4");
  put("ball", mid, t - 0.09, -deep / 2, 0.16, 0.08, 0.16, "#ffe6bf", { glow: 1.6 });
  // The display windows turn the corner on both sides.
  for (const [x, s] of [[l, 1], [r, -1]]) {
    put("box", x + s * 0.02, b + 0.42, -deep / 2, 0.02, h - 0.46, deep, "#59666b", { finish: "mirror" });
    put("box", x + s * 0.03, b, -deep / 2, 0.05, 0.42, deep, tone(frame, 0.9));
    put("box", x + s * 0.03, t - 0.12, -deep / 2, 0.05, 0.1, deep, frame);
    put("box", x + s * 0.03, b, -0.03, 0.06, h, 0.06, frame);
  }
  // Far enough behind the doors that the pressed depth of the room keeps them apart.
  put("box", mid, b, -deep - 0.35, w, h, 0.02, "#2b3032");
  for (const d of doors) {
    const [x0, x1, low, high] = d.at,
      head = d.rail ?? high,
      leaf = d.leaf ?? frame;
    const z = -deep;
    const n = d.kind === "double_door" ? 2 : d.kind === "door" ? 1 : (d.panes ?? 1);
    const step = (x1 - x0) / n;
    const bar = d.kind === "window" ? 0.06 : 0.1;
    if (low - b > 0.02) put("box", (x0 + x1) / 2, b, z, x1 - x0, low - b, 0.06, d.kind === "window" ? (d.base ?? leaf) : "#a5a39c");
    for (let i = 0; i < n; i++) {
      const a = x0 + i * step,
        c = a + step;
      put("box", (a + c) / 2, low + 0.1, z - 0.02, step - bar, head - low - 0.12, 0.01, "#46545a", { finish: "mirror" });
      for (const x of [a + bar / 2, c - bar / 2]) put("box", x, low, z, bar, head - low, 0.05, leaf);
      put("box", (a + c) / 2, low, z, step, d.kind === "window" ? 0.4 : 0.2, 0.045, leaf);
      if (d.kind !== "window") put("cylinder", i ? a + 0.16 : c - 0.16, low + 0.75, z + 0.06, 0.03, 0.5, 0.03, "#c9ccce");
    }
    put("box", (x0 + x1) / 2, head - 0.08, z, x1 - x0, 0.09, 0.06, leaf);
    if (high - head > 0.15) put("box", (x0 + x1) / 2, head, z - 0.02, x1 - x0, high - head, 0.01, "#4c5a60", { finish: "mirror" });
  }
}

/** What hides part of the glass: film, paper, notices, cloth or blinds. */
function covered(put: Put, seed: number, [[l, r, b, t], kind, share, color]: Closer["covers"][number]) {
  const random = dice(seed + Math.round((l + 30) * 17));
  const w = r - l,
    h = t - b,
    mid = (l + r) / 2;
  if (w < 0.1 || h < 0.1) return;
  if (kind === "film" || kind === "paper") {
    put("box", mid, b, -0.02, w, h * share, 0.006, color, kind === "paper" ? { finish: "folds" } : {});
  } else if (kind === "blinds") {
    for (let v = t - 0.03; v > t - h * share; v -= 0.055) put("box", mid, v, -0.05, w, 0.008, 0.045, color, { pitch: 0.75 });
  } else if (kind === "curtain") {
    const side = share < 0.8 ? (w * share) / 2 : w / 2;
    for (const s of [-1, 1]) put("box", mid + (s * (w - side)) / 2, b, -0.1, side, h, 0.05, color, { finish: "folds" });
  } else {
    // As many sheets as it takes to hide that share of the glass.
    const tall = Math.min(h * 0.8, share > 0.5 ? 1.1 : 0.62),
      wide = Math.min(w * 0.9, tall * 0.72);
    const n = Math.max(1, Math.min(8, Math.round((share * w * h) / (tall * wide))));
    const columns = Math.max(1, Math.min(n, Math.floor(w / (wide + 0.04))));
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / columns);
      const v = t - 0.1 - tall * (row + 1) - row * 0.05;
      if (v < b) break;
      const u = l + ((i % columns) + 0.5) * (w / columns);
      put("box", u, v, -0.02, wide * random.between(0.85, 1), tall * random.between(0.85, 1), 0.006, i % 3 ? tone(color, random.between(0.75, 1.1)) : color, { finish: "notice" });
    }
  }
}

/** Fills the room of a shop according to what it sells, or to what its photo shows. */
export function furnish(f: ShopFront, put: Put) {
  const { closer } = f;
  if (!closer) {
    const room = roomOf(f, put);
    // Half of the shops that name no trade keep it behind blinds or frosted glass.
    if (f.kind === "neutral" && f.seed % 2) bare(room);
    else settings[scenes[f.kind]](room, f.kind);
    return room;
  }
  // Nothing of the room may stand in the entrance. Only its floor and ceiling run on behind it.
  const clear: Put = (shape, u, v, z, w, h, d, color, more) => {
    const inside = closer.recesses.some(({ at: [l, r], deep }) => u + w / 2 > l + 0.02 && u - w / 2 < r - 0.02 && z + d / 2 > -deep - 0.1 && !(d > 2 && w > 2) && v < f.opening[3]);
    if (!inside) put(shape, u, v, z, w, h, d, color, more);
  };
  const widest = [...closer.recesses].sort((p, q) => q.at[1] - q.at[0] - (p.at[1] - p.at[0]))[0];
  const room = roomOf(widest ? { ...f, door: widest.at } : f, clear);
  if (f.kind === "neutral") bare(room);
  else settings[scenes[f.kind]](room, f.kind);
  for (const r of closer.recesses) alcove(put, f.frame, r);
  for (const c of closer.covers) covered(put, f.seed, c);
  return room;
}
