import { tone } from "./craft.ts";
import { crate, dice, fruits, type Put } from "./shopRooms.ts";
import type { ShopFront, Span } from "./shopFronts.ts";
import type { Closer } from "./shopPortraits.ts";

/** What a shop puts on the sidewalk, in the frame of its wall: `z` runs from the wall to the road. */
export type Sidewalk = {
  // Metres from the wall to the road, and whether something already stands there.
  width: number;
  taken: (u: number, z: number, radius: number) => boolean;
  winter: boolean;
};
export type Board = { u: number; z: number; yaw: number };

/** Free stretches of the wall, clear of the shop's door and of every step and neighbour's door. */
export function freeSpans(f: Pick<ShopFront, "opening" | "door" | "busy">, least: number): Span[] {
  const gaps: Span[] = [...f.busy];
  if (f.door) gaps.push([f.door[0] - 0.45, f.door[1] + 0.45]);
  let spans: Span[] = [[f.opening[0], f.opening[1]]];
  for (const [l, r] of gaps)
    spans = spans.flatMap(([a, b]): Span[] => (r <= a || l >= b ? [[a, b]] : [[a, l], [r, b]]));
  return spans.filter(([a, b]) => b - a >= least);
}

/** Steps up to a door whose sill is high, unless the drawing has a stair there. */
export function doorSteps(f: Pick<ShopFront, "opening" | "door" | "busy">): [front: number, top: number][] {
  if (!f.door) return [];
  const sill = Math.min(f.door[2], 0.9);
  const [l, r] = f.door;
  if (sill < 0.24 || f.busy.some(([a, b]) => b > l && a < r)) return [];
  const n = Math.ceil(sill / 0.19) - 1;
  return Array.from({ length: n }, (_, i) => [0.32 * (n - i) + 0.06, ((i + 1) * sill) / (n + 1)]);
}

/** Room that must stay for people walking by. */
export const passage = 1.7;

/** Sets out tables, stands and planters. Returns the places of the boards that carry words. */
export function setOut(f: ShopFront, street: Sidewalk, put: Put): Board[] {
  const random = dice(f.seed + 5);
  const boards: Board[] = [];
  const { width, taken, winter } = street;
  const spans = freeSpans(f, 0.8);
  if (f.closer) return standing(f, f.closer.outside, street, put);
  const eats = f.kind === "cafe" || f.kind === "restaurant" || f.kind === "bar" || f.kind === "bakery";
  const deep = 1.45;
  const clear = (a: number, b: number, z: number) => {
    for (let u = a; u <= b; u += 0.4) if (taken(u, z, 0.5)) return false;
    return true;
  };
  let used = false;
  if (eats && random() < 0.62 && width > 0.3 + deep + passage) {
    const room = spans.filter(([a, b]) => b - a > 1.7).sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0];
    if (room && clear(room[0], room[1], 0.95)) {
      used = true;
      if (!winter) terrace(f, put, room[0], Math.min(room[1], room[0] + 5.5), deep);
    }
  }
  const sells = f.kind === "fruit" || (f.kind === "grocery" && random() < 0.35);
  if (sells && !used && width > 0.9 + passage)
    for (const [a, b] of spans)
      if (b - a > 1.1 && clear(a, b, 0.6)) {
        used = true;
        if (!winter) stalls(put, a + 0.05, Math.min(b, a + 4.5), f.seed);
      }
  if (f.kind === "flowers" && !used && !winter && width > 0.9 + passage)
    for (const [a, b] of spans) {
      used = true;
      for (let u = a + 0.25; u < b - 0.15; u += 0.42) {
        const h = random.between(0.3, 0.45);
        put("cylinder", u, 0, 0.45, 0.3, h, 0.3, random.of(["#8f989b", "#3f4c48"]));
        put("plant", u, h * 0.7, 0.45, 0.55, 0.6, 0.55, "#4f7d3c", { yaw: u * 9 });
        const color = random.of(["#d8465a", "#e9b83a", "#f0ece2", "#c96aa8", "#8a5ac0"]);
        for (let i = 0; i < 12; i++) put("fruit", u + random.between(-0.2, 0.2), h + random.between(0.12, 0.42), 0.45 + random.between(-0.18, 0.2), 0.09, 0.07, 0.09, tone(color, random.between(0.85, 1.1)));
      }
    }
  if (!used && random() < 0.3 && width > 1 + passage && f.door)
    // A pair of tubs beside the door.
    for (const u of [f.door[0] - 0.62, f.door[1] + 0.62])
      if (freeSpans({ ...f, door: undefined }, 0.4).some(([a, b]) => u > a + 0.2 && u < b - 0.2)) {
        put("box", u, 0, 0.42, 0.42, 0.42, 0.42, "#3b3f40");
        if (winter) put("shade", u, 0.42, 0.42, 0.5, 0.95, 0.5, "#2f4a34");
        else put("plant", u, 0.34, 0.42, 0.8, 0.85, 0.8, "#55803f", { yaw: u * 7 });
      }
  if (random() < (eats ? 0.6 : 0.22) && width > 2.6 && f.door) {
    const s = random() < 0.5 ? -1 : 1;
    const u = (f.door[0] + f.door[1]) / 2 + s * 1.05,
      z = used ? 1.95 : 0.95;
    if (width > z + 0.4 + passage && !taken(u, z, 0.5)) boards.push({ u, z, yaw: random.between(-0.2, 0.2) + Math.PI / 2 * (random() < 0.6 ? 1 : 0) });
  }
  if (random() < 0.24 && width > 3.6) {
    // A hoop near the curb, with a bicycle on it when the season allows.
    const u = random.between(f.opening[0], f.opening[1]),
      z = width - 0.75;
    if (!taken(u, z, 1.3)) {
      for (const x of [-0.38, 0.38]) put("cylinder", u + x, 0, z, 0.05, 0.82, 0.05, "#6d7274");
      put("box", u, 0.8, z, 0.8, 0.05, 0.05, "#6d7274");
      if (!winter || random() < 0.3) put("bicycle", u + 0.1, 0, z - 0.13, 1, 1, 1, random.of(["#27507c", "#2c2c2e", "#a8382c", "#3d7a5c", "#c9c4b8"]), { yaw: 0.05 });
    }
  }
  return boards;
}

/** Only what a photo shows before this shop, where there is room for it. */
function standing(f: ShopFront, things: Closer["outside"], { width, winter }: Sidewalk, put: Put): Board[] {
  const boards: Board[] = [];
  const reach = width || 6;
  let laid = false;
  for (const [kind, l, r, color] of things) {
    const w = Math.min(7, r - l),
      mid = (l + r) / 2;
    if (reach < 1.6 + passage && kind !== "bench" && kind !== "planter") continue;
    if (kind === "tables" || kind === "parasol") {
      if (!winter && !laid && w > 1.2) terrace(f, put, mid - w / 2, mid + w / 2, 1.45);
      laid = true;
    } else if (kind === "stall") {
      if (!winter && w > 0.8) stalls(put, mid - w / 2, mid + w / 2, f.seed);
    } else if (kind === "bench") {
      put("box", mid, 0.42, 0.42, w, 0.05, 0.4, color);
      put("box", mid, 0.66, 0.24, w, 0.26, 0.04, color);
      for (const s of [-1, 1]) put("box", mid + s * (w / 2 - 0.12), 0, 0.42, 0.07, 0.42, 0.36, tone(color, 0.6));
    } else if (kind === "planter") {
      const n = Math.max(1, Math.round(w / 1.1));
      for (let i = 0; i < n; i++) {
        const u = l + ((i + 0.5) * (r - l)) / n;
        put("box", u, 0, 0.38, Math.min(0.9, w / n - 0.05), 0.42, 0.38, color);
        put(winter ? "shade" : "plant", u, 0.34, 0.38, 0.7, winter ? 0.6 : 0.75, 0.6, winter ? "#4a4436" : "#55803f", { yaw: u * 7 });
      }
    } else if (kind === "board") {
      if (w < 1.6) boards.push({ u: mid, z: 0.95, yaw: 0.12 });
    } else if (!winter && w > 1) {
      // A deck, or the fence around a terrace.
      if (kind === "platform") put("box", mid, 0, 0.85, w, 0.14, 1.6, color);
      for (let u = mid - w / 2; u <= mid + w / 2 + 0.01; u += w / Math.max(1, Math.round(w / 1.2))) put("box", u, 0, 1.62, 0.07, 0.95, 0.07, color);
      for (const v of [0.35, 0.62, 0.9]) put("box", mid, v, 1.62, w, 0.09, 0.03, color);
    }
  }
  return boards;
}

function terrace(f: ShopFront, put: Put, a: number, b: number, deep: number) {
  const random = dice(f.seed + 11);
  const cloth = random.of(["#b3392f", "#e9e3d3", "#2f5d50", "#d8a63a", "#27435e"]),
    seat = random.of(["#23262a", "#a83a2b", "#7a5133", "#4f7a6c"]),
    top = random.of(["#8a6240", "#d9d4c8", "#2b2d30"]),
    tubs = random.of(["#3b3f40", "#8a6240", "#6b6f6d"]);
  const w = b - a,
    n = Math.max(1, Math.floor((w - 0.5) / 1.65)),
    step = (w - 0.5) / n;
  for (let i = 0; i < n; i++) {
    const u = a + 0.25 + (i + 0.5) * step,
      z = 0.2 + deep / 2;
    put("cylinder", u, 0, z, 0.42, 0.025, 0.42, "#26282b");
    put("cylinder", u, 0, z, 0.05, 0.72, 0.05, "#26282b");
    put(f.seed % 2 ? "cylinder" : "box", u, 0.72, z, 0.64, 0.03, 0.62, top);
    if (random() < 0.75) put("cylinder", u + 0.14, 0.75, z - 0.1, 0.075, 0.09, 0.075, "#f3efe6");
    if (random() < 0.5) put("bottle", u - 0.12, 0.75, z + 0.08, 0.06, 0.2, 0.06, "#7fa3a8");
    for (const s of [-1, 1]) put("chair", u + s * 0.56, 0, z + random.between(-0.08, 0.08), 0.44, 0.84, 0.44, seat, { yaw: -(s * Math.PI) / 2 + random.between(-0.35, 0.35) });
    if (i % 2 === 0 && step > 1.5) {
      // A parasol, open over its table.
      put("cylinder", u, 0, z, 0.045, 2.42, 0.045, "#d9d6cc");
      put("shade", u, 2.12, z, 2.0, 0.42, 1.9, cloth);
      put("ball", u, 2.52, z, 0.06, 0.07, 0.06, "#d9d6cc");
    }
  }
  // Tubs of green close the ends and part of the long side.
  const green = (u: number, z: number, x: number, d: number) => {
    put("box", u, 0, z, x, 0.44, d, tubs);
    put("box", u, 0.43, z, x - 0.05, 0.02, d - 0.05, "#2e241c");
    const run = Math.max(x, d);
    for (let k = 0; k < run / 0.24; k++) {
      const o = -run / 2 + 0.14 + k * 0.24;
      const at: [number, number] = x > d ? [u + o, z] : [u, z + o];
      put("plant", at[0], 0.4, at[1], 0.46, random.between(0.4, 0.62), 0.46, random.of(["#5a8a43", "#476f38", "#6f9450"]), { yaw: o * 9 });
      if (random() < 0.6) for (let q = 0; q < 4; q++) put("fruit", at[0] + random.between(-0.14, 0.14), random.between(0.62, 0.86), at[1] + random.between(-0.12, 0.14), 0.06, 0.05, 0.06, random.of(["#d8465a", "#efe9dc", "#c96aa8"]));
    }
  };
  for (const u of [a + 0.12, b - 0.12]) green(u, 0.2 + deep / 2, 0.26, deep * 0.82);
}

function stalls(put: Put, a: number, b: number, seed: number) {
  const random = dice(seed + 23);
  const n = Math.max(2, Math.floor((b - a) / 0.5)),
    w = (b - a) / n;
  for (const [z, v] of [[0.32, 0.82], [0.76, 0.5]])
    for (let i = 0; i < n; i++) {
      const [color, size] = random.of(fruits);
      const u = a + (i + 0.5) * w;
      crate({ put, random }, u, v, z, w - 0.02, 0.44, color, size, -0.36);
      if (i % 2 === 0) put("box", u, v + 0.16, z - 0.2, 0.17, 0.12, 0.01, "#f6d743");
    }
  for (const u of [a + 0.03, (a + b) / 2, b - 0.03]) {
    put("box", u, 0, 0.94, 0.05, 0.42, 0.05, "#7a5c3a");
    put("box", u, 0, 0.16, 0.05, 0.9, 0.05, "#7a5c3a");
    put("box", u, 0.4, 0.54, 0.05, 0.05, 0.82, "#7a5c3a");
  }
  put("box", (a + b) / 2, 0.3, 0.97, b - a, 0.16, 0.02, "#2f6a48");
}
