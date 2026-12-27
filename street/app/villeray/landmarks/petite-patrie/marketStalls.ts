import { facing, Frame, type Finish, type Kit, type P2, type P3 } from "../kit.ts";
import { letters } from "../parts.ts";

/** Numbers that are the same on every visit. */
export function dice(seed: number) {
  let a = seed * 7919 + 13;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export type Dice = ReturnType<typeof dice>;
export const pick = <V>(roll: Dice, list: readonly V[]) => list[Math.floor(roll() * list.length)];

/** A level rectangle in plan, seen from above or from below. */
export function level(kit: Kit, [u0, v0]: P2, [u1, v1]: P2, y: number, f: Finish, down = false) {
  const ring: P3[] = [[u0, y, v1], [u1, y, v1], [u1, y, v0], [u0, y, v0]];
  kit.face(down ? ring.reverse() : ring, f);
}
/** A plain box between two corners in plan and two heights. */
export function crate(kit: Kit, [u0, v0]: P2, [u1, v1]: P2, y0: number, y1: number, f: Finish, { lid = f, under = false }: { lid?: Finish | null; under?: boolean } = {}) {
  const plan: P2[] = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]];
  plan.forEach(([a, b], i) => {
    const [c, d] = plan[(i + 1) % 4];
    kit.face([[a, y0, b], [c, y0, d], [c, y1, d], [a, y1, b]], f);
  });
  if (lid) level(kit, [u0, v0], [u1, v1], y1, lid);
  if (under) level(kit, [u0, v0], [u1, v1], y0, f, true);
}
/** A straight bar of w across and h high, whose top runs from a to b. */
export function beam(kit: Kit, a: P3, b: P3, w: number, h: number, f: Finish, ends = false) {
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1,
    [x, z] = [(-(b[2] - a[2]) / l) * (w / 2), ((b[0] - a[0]) / l) * (w / 2)];
  const at = ([u, y, v]: P3, s: number, down: number): P3 => [u + x * s, y - down, v + z * s];
  kit.face([at(a, 1, h), at(b, 1, h), at(b, 1, 0), at(a, 1, 0)], f);
  kit.face([at(b, -1, h), at(a, -1, h), at(a, -1, 0), at(b, -1, 0)], f);
  kit.face([at(a, -1, h), at(b, -1, h), at(b, 1, h), at(a, 1, h)], f);
  kit.face([at(a, 1, 0), at(b, 1, 0), at(b, -1, 0), at(a, -1, 0)], f);
  if (!ends) return;
  kit.face([at(a, -1, h), at(a, 1, h), at(a, 1, 0), at(a, -1, 0)], f);
  kit.face([at(b, 1, h), at(b, -1, h), at(b, -1, 0), at(b, 1, 0)], f);
}
/** A cloth, a board or a pane that is seen from both sides. */
export function sheet(kit: Kit, ring: P3[], f: Finish, back: Finish = f) {
  kit.face(ring, f);
  kit.face([...ring].reverse(), back);
}

/** Paving that follows the ground in squares of about `step` metres. */
export function floor(kit: Kit, [u0, v0]: P2, [u1, v1]: P2, f: Finish, lift: number, step = 4.5) {
  const m = Math.max(1, Math.round((u1 - u0) / step)),
    n = Math.max(1, Math.round((v1 - v0) / step));
  const at = (i: number, j: number): P3 => {
    const u = u0 + ((u1 - u0) * i) / m,
      v = v0 + ((v1 - v0) * j) / n;
    return [u, kit.ground(u, v) + lift, v];
  };
  for (let i = 0; i < m; i++)
    for (let j = 0; j < n; j++) {
      const [a, b, c, d] = [at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j)];
      kit.face([a, b, c], f);
      kit.face([a, c, d], f);
    }
}

/** A round fruit from above: a few sides that lean in to its top. */
export function fruit(kit: Kit, [u, y, v]: P3, r: number, f: Finish, sides = 5, tall = 0.95, turn = 0, round = false) {
  const ring = Array.from({ length: sides }, (_, i): [P3, P3] => {
    const t = turn + (2 * Math.PI * i) / sides,
      [s, c] = [Math.sin(t), Math.cos(t)];
    return [[u + r * s, y, v + r * c], [s * 0.87, 0.35, c * 0.87]];
  });
  const top: P3 = [u, y + r * tall, v];
  if (round) {
    // A second ring halfway up, for what lies close to the eye.
    const high = ring.map(([p, n]): [P3, P3] => [[u + (p[0] - u) * 0.68, y + r * tall * 0.74, v + (p[2] - v) * 0.68], [n[0] * 0.75, 0.66, n[2] * 0.75]]);
    ring.forEach(([p, n], i) => {
      const j = (i + 1) % sides,
        [q, m] = ring[j];
      kit.quad([p, q, high[j][0], high[i][0]], [n, m, high[j][1], high[i][1]], [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]], f);
      kit.vertex(high[i][0], high[i][1], 0, 0, f);
      kit.vertex(high[j][0], high[j][1], 0.1, 0, f);
      kit.vertex(top, [0, 1, 0], 0.05, 0.1, f);
    });
    return;
  }
  ring.forEach(([p, n], i) => {
    const [q, m] = ring[(i + 1) % sides];
    kit.vertex(p, n, 0, 0, f);
    kit.vertex(q, m, 0.1, 0, f);
    kit.vertex(top, [0, 1, 0], 0.05, 0.1, f);
  });
}

type Heap = { shape: "ball" | "long" | "bunch" | "punnet"; colours: readonly string[]; r?: number };
/** What the farmers of Québec bring from June to October, and what comes from further away. */
export const produce: Record<string, Heap> = {
  tomatoes: { shape: "ball", colours: ["#a3190f", "#b3260f", "#951410"] },
  peppers: { shape: "ball", colours: ["#a5160f", "#c78a0c", "#c4500c", "#2f5f1d"], r: 0.078 },
  greenPeppers: { shape: "ball", colours: ["#2c5c1b", "#366b20"], r: 0.076 },
  oranges: { shape: "ball", colours: ["#c65f0a", "#cf6d0e"], r: 0.07 },
  lemons: { shape: "ball", colours: ["#cba216", "#d2ad22"] },
  apples: { shape: "ball", colours: ["#8f1a18", "#a02a1c", "#87912c"] },
  peaches: { shape: "ball", colours: ["#c56a30", "#b84a2a", "#cf8a3e"] },
  onions: { shape: "ball", colours: ["#a9763a", "#b5854a"] },
  redOnions: { shape: "ball", colours: ["#5e1c38", "#6d2440"] },
  potatoes: { shape: "ball", colours: ["#8d6a42", "#9a784d"] },
  aubergines: { shape: "long", colours: ["#22132b", "#2c1838"], r: 0.062 },
  courgettes: { shape: "long", colours: ["#2d5420", "#c59a18", "#35602a"] },
  carrots: { shape: "long", colours: ["#c2560f", "#cc6414"], r: 0.042 },
  corn: { shape: "long", colours: ["#76913a", "#89a148", "#c9b04a"], r: 0.052 },
  leeks: { shape: "long", colours: ["#b9c49a", "#54803a", "#cfd3ba"], r: 0.045 },
  radishes: { shape: "ball", colours: ["#a3193f", "#b12a50"], r: 0.05 },
  lettuce: { shape: "bunch", colours: ["#55852a", "#679636", "#4a7726"] },
  redLettuce: { shape: "bunch", colours: ["#5a2a2a", "#4f7328", "#6a3432"] },
  herbs: { shape: "bunch", colours: ["#2c5a1c", "#376b24", "#254f1a"] },
  cabbages: { shape: "bunch", colours: ["#7f9a5c", "#8ea86a", "#53305a"] },
  cauliflowers: { shape: "bunch", colours: ["#c9c2a6", "#d0c9b0"] },
  strawberries: { shape: "punnet", colours: ["#a3141a", "#b01c1e"] },
  raspberries: { shape: "punnet", colours: ["#9c1836", "#a92342"] },
  blueberries: { shape: "punnet", colours: ["#25305c", "#2d3a68"] },
  goldenBerries: { shape: "punnet", colours: ["#c68f1a", "#b9301c"] },
};
const usual = Object.keys(produce);

/** A slanted tray of w by l metres filled with one kind. The frame runs along its front edge, b up the slope and d out of the heap. */
function tray(kit: Kit, top: Frame, a: number, b: number, w: number, l: number, kind: string, roll: Dice, close = false) {
  const { shape, colours, r = 0.066 } = produce[kind],
    colour = pick(roll, colours);
  const bed: P3[] = [top.at(a - w / 2, b, 0.05), top.at(a + w / 2, b, 0.05), top.at(a + w / 2, b + l, 0.05), top.at(a - w / 2, b + l, 0.05)];
  if (shape === "punnet") {
    // Baskets of berries side by side.
    kit.face(bed, ["paint", "#3f6b45"]);
    const [m, n] = [3, 3];
    for (let i = 0; i < m; i++)
      for (let j = 0; j < n; j++) {
        const [x, y] = [a - w / 2 + (w * (i + 0.5)) / m, b + (l * (j + 0.5)) / n],
          [p, q] = [(w / m) * 0.43, (l / n) * 0.43],
          f: Finish = ["gravel", pick(roll, colours)];
        const foot: P2[] = [[-p, -q], [p, -q], [p, q], [-p, q]];
        const tip = top.at(x, y, 0.13);
        foot.forEach(([s, t], k) => {
          const [c, d] = foot[(k + 1) % 4];
          kit.face([top.at(x + s, y + t, 0.085), top.at(x + c, y + d, 0.085), tip], f);
        });
      }
    return;
  }
  kit.face(bed, ["gravel", colour]);
  const shade = colours.map((c): Finish => ["paint", c]);
  if (shape === "long") {
    const n = Math.max(3, Math.round(w / (r * 2.5)));
    for (const layer of close ? [0, 1] : [0])
      for (let i = 0; i < n - layer; i++) {
        const x = a - w / 2 + r + ((w - 2 * r) * (i + layer * 0.5)) / (n - 1) + (roll() - 0.5) * r,
          h = 0.05 + layer * r * 1.5,
          lean = (roll() - 0.5) * 0.08,
          f = pick(roll, shade);
        const [p0, p1] = [b + 0.03 + roll() * 0.05, b + l - 0.03 - roll() * 0.05];
        const ridge = [top.at(x, p0 + 0.03, h + r * 1.5), top.at(x + lean, p1 - 0.03, h + r * 1.5)],
          left = [top.at(x - r, p0, h), top.at(x + lean - r, p1, h)],
          right = [top.at(x + r, p0, h), top.at(x + lean + r, p1, h)];
        const n1 = top.dir(-0.8, 0, 0.6),
          n2 = top.dir(0.8, 0, 0.6),
          up = top.n;
        const uv: P2[] = [[0, 0], [0, 0], [0, 0], [0, 0]];
        kit.quad([left[0], ridge[0], ridge[1], left[1]], [n1, up, up, n1], uv, f);
        kit.quad([ridge[0], right[0], right[1], ridge[1]], [up, n2, n2, up], uv, f);
        kit.face([left[0], right[0], ridge[0]], f);
      }
    return;
  }
  const size = shape === "bunch" ? 0.135 : r,
    m = Math.max(2, Math.floor(w / (size * 2.05))),
    n = Math.max(2, Math.floor(l / (size * 2.05)));
  for (let i = 0; i < m; i++)
    for (let j = 0; j < n; j++) {
      const [s, t] = [(i + 0.5) / m, (j + 0.5) / n];
      // Heaped up in the middle.
      const mound = 0.13 * (1 - (2 * s - 1) ** 2) * (1 - (2 * t - 1) ** 2) * (shape === "ball" ? 1 : 0.4);
      const p = top.at(a - w / 2 + w * s + (roll() - 0.5) * size * 0.5, b + l * t + (roll() - 0.5) * size * 0.5, 0.05 + mound);
      fruit(kit, p, size * (0.95 + roll() * 0.2), pick(roll, shade), 5, shape === "bunch" || !close ? 0.8 : 1.05, roll() * 6, close || shape === "bunch");
    }
}

export const wood: Finish = ["boards", "#8a6a44"];
const lugs = ["#2f5fa0", "#35803f", "#b8b6ac", "#9a2a22"] as const;
const card: Finish = ["paint", "#cfcdbf"];

/** A slanted table of fruit and vegetables that faces along the frame, w metres wide from its middle at a. */
function counterBare(kit: Kit, stand: Frame, w: number, roll: Dice, { skirt = ["paint", "#1f5a38"] as Finish, kinds = usual, deep = 1.3, round = true } = {}) {
  const low = 0.72,
    high = 1.12;
  const rise = Math.hypot(deep, high - low),
    slope: P3 = stand.dir(0, (high - low) / rise, -deep / rise);
  const top = new Frame(stand.at(0, low, 0), stand.r, stand.dir(0, deep / rise, (high - low) / rise), slope);
  if (kit.far) {
    kit.face([stand.at(-w / 2, 0, 0), stand.at(w / 2, 0, 0), stand.at(w / 2, low, 0), stand.at(-w / 2, low, 0)], skirt);
    kit.face([top.at(-w / 2, 0), top.at(w / 2, 0), top.at(w / 2, rise), top.at(-w / 2, rise)], ["paint", pick(roll, produce[pick(roll, kinds)].colours)]);
    return;
  }
  // Four sides under the slanted top.
  const box = [[-w / 2, 0], [w / 2, 0], [w / 2, -deep], [-w / 2, -deep]] as P2[];
  box.forEach(([a, d], i) => {
    const [c, e] = box[(i + 1) % 4],
      h = (x: number) => (x ? high : low);
    kit.face([stand.at(a, 0, d), stand.at(c, 0, e), stand.at(c, h(e), e), stand.at(a, h(d), d)], skirt);
  });
  kit.face([top.at(-w / 2, 0), top.at(w / 2, 0), top.at(w / 2, rise), top.at(-w / 2, rise)], wood);
  const across = Math.max(2, Math.round(w / 0.62)),
    each = w / across,
    rows = 2,
    l = rise / rows;
  let kind = pick(roll, kinds);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < across; i++) {
      if (roll() < 0.72) kind = pick(roll, kinds);
      const a = -w / 2 + each * (i + 0.5);
      if (kit.fine) tray(kit, top, a, l * j + 0.03, each - 0.05, l - 0.06, kind, roll, round && !j);
      else {
        const c: Finish = ["gravel", pick(roll, produce[kind].colours)],
          h = 0.13,
          mid = top.at(a, l * (j + 0.5), h);
        const ring = [top.at(a - each / 2 + 0.03, l * j + 0.03, 0.02), top.at(a + each / 2 - 0.03, l * j + 0.03, 0.02), top.at(a + each / 2 - 0.03, l * (j + 1) - 0.03, 0.02), top.at(a - each / 2 + 0.03, l * (j + 1) - 0.03, 0.02)];
        ring.forEach((p, k) => kit.face([p, ring[(k + 1) % 4], mid], c));
      }
    }
  if (!kit.fine) return;
  // Thin boards between the heaps, and the raised lip in front.
  for (let i = 0; i <= across; i++) {
    const a = -w / 2 + each * i;
    sheet(kit, [top.at(a, 0, 0), top.at(a, rise, 0), top.at(a, rise, 0.12), top.at(a, 0, 0.12)], skirt);
  }
  for (const b of [0, l, rise]) sheet(kit, [top.at(-w / 2, b, 0), top.at(w / 2, b, 0), top.at(w / 2, b, 0.12), top.at(-w / 2, b, 0.12)], skirt);
  // Prices on small cards.
  for (let i = 0; i < across; i++) {
    if (roll() < 0.35) continue;
    const a = -w / 2 + each * (i + 0.35 + roll() * 0.3),
      j = roll() < 0.5 ? 0.96 : 1.9,
      f: Finish = roll() < 0.25 ? ["paint", "#1f2422"] : roll() < 0.2 ? ["paint", "#cdb83e"] : card,
      at = (x: number, y: number, d = 0) => { const p = top.at(a + x, l * j, 0.1); return [p[0] + stand.n[0] * d, p[1] + y, p[2] + stand.n[2] * d] as P3; };
    sheet(kit, [at(-0.1, 0.06), at(0.1, 0.06), at(0.1, 0.27), at(-0.1, 0.27)], f);
    const ink: Finish = f[1] === "#1f2422" ? card : ["paint", "#26221f"];
    kit.face([at(-0.07, 0.19, 0.006), at(0.05, 0.19, 0.006), at(0.05, 0.225, 0.006), at(-0.07, 0.225, 0.006)], ink);
    kit.face([at(-0.04, 0.09, 0.006), at(0.07, 0.09, 0.006), at(0.07, 0.155, 0.006), at(-0.04, 0.155, 0.006)], ink);
  }
}

/** Shelves of potted flowers and herbs, w metres wide, that face along the frame. */
function flowersBare(kit: Kit, stand: Frame, w: number, roll: Dice) {
  const tones = ["#b3225a", "#c9a21a", "#8e2fa0", "#c2521a", "#c9c3c0", "#a3151f", "#5a4fb0"] as const;
  const steps = [[0.35, 0.45], [0.75, 0.9], [1.15, 1.35]];
  steps.forEach(([y, d], k) => {
    const shelf: P2 = [y - 0.05, y];
    if (kit.far && k) return;
    if (!kit.fine) {
      kit.face([stand.at(-w / 2, k ? y - 0.35 : 0, -d + 0.45), stand.at(w / 2, k ? y - 0.35 : 0, -d + 0.45), stand.at(w / 2, y + 0.25, -d + 0.45), stand.at(-w / 2, y + 0.25, -d + 0.45)], ["paint", "#2f5a25"]);
      kit.face([stand.at(-w / 2, y + 0.25, -d + 0.45), stand.at(w / 2, y + 0.25, -d + 0.45), stand.at(w / 2, y + 0.25, -d), stand.at(-w / 2, y + 0.25, -d)], ["gravel", pick(roll, tones)]);
      return;
    }
    sheet(kit, [stand.at(-w / 2, shelf[1], -d + 0.42), stand.at(w / 2, shelf[1], -d + 0.42), stand.at(w / 2, shelf[1], -d), stand.at(-w / 2, shelf[1], -d)], ["metal", "#8c8f8e"]);
    const n = Math.round(w / 0.3);
    let tone = pick(roll, tones);
    for (let i = 0; i < n; i++) {
      if (roll() < 0.3) tone = pick(roll, tones);
      const p = stand.at(-w / 2 + (w * (i + 0.5)) / n, y, -d + 0.21);
      // A pot, its leaves and what is in bloom.
      kit.lathe(p, [[0.075, 0], [0.1, 0.16]], 5, ["paint", roll() < 0.5 ? "#7c3d25" : "#2b2b2a"], { flat: true });
      fruit(kit, [p[0], p[1] + 0.13, p[2]], 0.17, ["paint", roll() < 0.5 ? "#2f5e22" : "#3f7029"], 5, 0.9, roll(), true);
      if (roll() < 0.8)
        for (let q = 0; q < 4; q++) {
          const t = q * 1.6 + roll();
          fruit(kit, [p[0] + Math.sin(t) * 0.09, p[1] + 0.2 + roll() * 0.07, p[2] + Math.cos(t) * 0.09], 0.075, ["paint", tone], 4, 0.8, t);
        }
    }
  });
  if (kit.fine) for (const s of [-1, 1]) kit.tube([stand.at((s * w) / 2, 0, 0), stand.at((s * w) / 2, 1.9, -1.35)], 0.02, ["metal", "#8c8f8e"], 4);
}

/** A bushel basket full of tomatoes or apples. */
export function basket(kit: Kit, p: P3, roll: Dice, colours: readonly string[]) {
  if (kit.far) return;
  const [u, y, v] = p;
  kit.lathe(p, [[0.17, 0], [0.225, 0.29]], kit.fine ? 9 : 5, ["boards", "#a07c4e"], { flat: true });
  if (!kit.fine) return fruit(kit, [u, y + 0.27, v], 0.22, ["gravel", colours[0]], 6, 0.6);
  kit.lathe(p, [[0.214, 0.18], [0.224, 0.23]], 9, ["paint", "#6b4a2a"], { flat: true });
  fruit(kit, [u, y + 0.24, v], 0.215, ["paint", colours[0]], 7, 0.5);
  for (let i = 0; i < 9; i++) {
    const t = i * 2.4,
      r = 0.06 * Math.sqrt(i + 0.3);
    fruit(kit, [u + r * Math.sin(t), y + 0.355 - r * 0.42, v + r * Math.cos(t)], 0.064, ["paint", pick(roll, colours)], 5, 1, t, true);
  }
}
/** Bushels on a blue pallet or a cart, m by n. */
export function pallet(kit: Kit, u: number, v: number, m: number, n: number, roll: Dice, colours: readonly string[], y = kit.ground(u, v)) {
  if (kit.far) return;
  const [a, b] = [m * 0.48, n * 0.48];
  crate(kit, [u - a / 2, v - b / 2], [u + a / 2, v + b / 2], y + 0.02, y + 0.16, ["boards", roll() < 0.6 ? "#2c5592" : "#8a6d49"]);
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) basket(kit, [u - a / 2 + 0.48 * (i + 0.5), y + 0.16, v - b / 2 + 0.48 * (j + 0.5)], roll, colours);
}

/** Boxes and plastic bins in uneven piles behind the tables. */
function storesBare(kit: Kit, stand: Frame, w: number, roll: Dice) {
  if (kit.far) return;
  const n = Math.floor(w / 0.62);
  for (let i = 0; i < n; i++) {
    const high = 2 + Math.floor(roll() * 5),
      bin = roll() < 0.6;
    const colour: Finish = bin ? ["paint", pick(roll, lugs)] : ["boards", "#9b7a50"];
    const [x, h] = [-w / 2 + 0.62 * (i + 0.5), 0.27];
    for (let k = 0; k < (kit.fine ? high : 1); k++) {
      const [p, q] = [stand.at(x - 0.28, 0, -0.42), stand.at(x + 0.28, 0, 0)];
      crate(kit, [Math.min(p[0], q[0]), Math.min(p[2], q[2])], [Math.max(p[0], q[0]), Math.max(p[2], q[2])], p[1] + h * k, p[1] + (kit.fine ? h * (k + 1) - 0.03 : h * high), colour);
    }
  }
}

/** Dried peppers, garlic or onions that hang in strings under an awning. */
function stringsBare(kit: Kit, frame: Frame, a0: number, a1: number, y: number, roll: Dice) {
  if (!kit.fine) return;
  const [dark, light, l] = roll() < 0.55 ? ["#8e1410", "#a52314", 0.75] : ["#b7ab92", "#c4baa4", 0.5];
  for (let a = a0; a < a1; a += 0.24) {
    const p = frame.at(a, y - (l as number) * (0.8 + roll() * 0.4), 0);
    for (let k = 0; k < 4; k++) fruit(kit, [p[0], p[1] + ((l as number) * k) / 4, p[2]], 0.075, ["paint", k % 2 ? (light as string) : (dark as string)], 4, 3, k);
  }
}

/** A market umbrella. */
export function umbrella(kit: Kit, u: number, v: number, colour: string, r = 1.45) {
  const y = kit.ground(u, v) + 0.03,
    n = kit.sides(8);
  if (kit.far) return;
  const f: Finish = ["paint", colour];
  kit.lathe([u, y, v], [[r, 2.2], [r, 2.35], [0.05, 2.85], [0, 2.9]], n, f, { flat: true });
  kit.lathe([u, y, v], [[0, 2.8], [r - 0.02, 2.28]], n, f, { flat: true });
  kit.tube([[u, y, v], [u, y + 2.8, v]], 0.025, ["paint", "#8a7f6c"], 5);
}

export type Cloth = { stripes: readonly [string, string]; every?: number };
/** Awnings of the market gardeners, all seen on their stalls. */
export const cloths = {
  green: { stripes: ["#17553a", "#c4c6bb"], every: 0.2 },
  emerald: { stripes: ["#0f6f57", "#a3aaa4"], every: 0.62 },
  white: { stripes: ["#c9c7bf", "#bfbdb4"], every: 1.8 },
  grey: { stripes: ["#6f716e", "#c3c3bc"], every: 0.17 },
  navy: { stripes: ["#1c2f5c", "#17664a"], every: 0.5 },
  red: { stripes: ["#a12025", "#c9c4bb"], every: 0.4 },
  yellow: { stripes: ["#c39a24", "#2d4c86"], every: 0.45 },
} satisfies Record<string, Cloth>;

/** A sloped cloth from a wall at (0, high) down to d in front of it, with a hem, seen from above and below. */
export function awning(kit: Kit, frame: Frame, a0: number, a1: number, high: number, low: number, d: number, { stripes, every = 0.4 }: Cloth) {
  const n = kit.far ? 1 : Math.max(1, Math.round((a1 - a0) / (kit.fine ? every : Math.max(every, 0.5))));
  const inner: Finish = ["paint", stripes[1]];
  for (let i = 0; i < n; i++) {
    const [a, b] = [a0 + ((a1 - a0) * i) / n, a0 + ((a1 - a0) * (i + 1)) / n],
      f: Finish = ["paint", stripes[i % 2]];
    kit.face([frame.at(a, low, d), frame.at(b, low, d), frame.at(b, high, 0), frame.at(a, high, 0)], f);
    if (kit.far) continue;
    sheet(kit, kit.fine ? [frame.at(a, low - 0.2, d), frame.at((a + b) / 2, low - 0.26, d), frame.at(b, low - 0.2, d), frame.at(b, low, d), frame.at(a, low, d)] : [frame.at(a, low - 0.22, d), frame.at(b, low - 0.22, d), frame.at(b, low, d), frame.at(a, low, d)], f);
  }
  kit.face([frame.at(a0, high, 0), frame.at(a1, high, 0), frame.at(a1, low, d), frame.at(a0, low, d)], inner);
  if (kit.far) return;
  // The cheeks at both ends.
  for (const a of [a0, a1]) sheet(kit, [frame.at(a, low, 0), frame.at(a, low, d), frame.at(a, high, 0)], ["paint", stripes[0]]);
  if (kit.fine) for (const s of [0, 1]) kit.tube([frame.at(a0 + (a1 - a0) * s, low, d - 0.02), frame.at(a0 + (a1 - a0) * s, 0, d - 0.02)], 0.025, ["metal", "#8e9190"], 5);
}

/** A painted board with a name, w metres wide around a. */
export function board(kit: Kit, frame: Frame, a: number, y: number, w: number, h: number, text: string, back: string, ink: string) {
  if (kit.far) return;
  sheet(kit, [frame.at(a - w / 2, y, 0.03), frame.at(a + w / 2, y, 0.03), frame.at(a + w / 2, y + h, 0.03), frame.at(a - w / 2, y + h, 0.03)], ["paint", back]);
  if (kit.fine) letters(kit, frame.move(0, 0, 0.03), text, a, y + h * 0.27, h * 0.46, 0.012, ["paint", ink], { weight: 0.15 });
}
export const names = ["FRUITS ET LÉGUMES", "TOMATES DU QUÉBEC", "FRAISES", "FINES HERBES", "MAÏS SUCRÉ", "POMMES", "BLEUETS", "FLEURISTE"] as const;

/** A picnic table along the frame. */
export function picnic(kit: Kit, u: number, v: number, turn: number, colour = "#1f6a62") {
  if (kit.far) return;
  const f: Finish = ["boards", colour],
    F = facing(u, v, turn, kit.ground(u, v) + 0.12);
  const plank = (d0: number, d1: number, y: number) => {
    const ring = [F.at(-0.95, y, d1), F.at(0.95, y, d1), F.at(0.95, y, d0), F.at(-0.95, y, d0)];
    sheet(kit, ring, f);
    if (kit.fine) for (const d of [d0, d1]) sheet(kit, [F.at(-0.95, y - 0.05, d), F.at(0.95, y - 0.05, d), F.at(0.95, y, d), F.at(-0.95, y, d)], f);
  };
  plank(-0.38, 0.38, 0.75);
  plank(-0.85, -0.57, 0.45);
  plank(0.57, 0.85, 0.45);
  if (!kit.fine) return;
  for (const a of [-0.7, 0.7]) {
    beam(kit, F.at(a, 0.42, -0.82), F.at(a, 0.42, 0.82), 0.05, 0.09, f, true);
    for (const s of [-1, 1]) beam(kit, F.at(a, 0.09, s * 0.72), F.at(a, 0.74, s * 0.25), 0.05, 0.09, f, true);
  }
}

/** Stands keep dry under the roofs and awnings. */
const dry = <A extends unknown[]>(draw: (kit: Kit, ...rest: A) => void) => (kit: Kit, ...rest: A) => kit.sheltered(() => draw(kit, ...rest));
export const counter = dry(counterBare),
  flowers = dry(flowersBare),
  stores = dry(storesBare),
  strings = dry(stringsBare);
