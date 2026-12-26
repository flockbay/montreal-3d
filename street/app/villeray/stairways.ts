import { strides, type Drawing } from "./facades.ts";

type Part = NonNullable<Drawing["parts"]>[number];
/** The steps seen from above, with the height that each leads down from. */
type Step = { corners: [x: number, z: number][]; y: number };

const stepsOf = (d: Drawing): Step[] =>
  strides(d).map(({ a, b }) => ({
    corners: [a[0], a[1], b[1], b[0]].map(([x, , z]) => [x, z]),
    y: Math.max(a[0][1], a[1][1], b[0][1], b[1][1]),
  }));

/** Metres from a point to the edge of a step, seen from above: negative outside it. */
function within({ corners }: Step, x: number, z: number) {
  let area = 0,
    least = Infinity;
  corners.forEach(([a, b], i) => {
    const [c, d] = corners[(i + 1) % 4];
    area += a * d - c * b;
  });
  corners.forEach(([a, b], i) => {
    const [c, d] = corners[(i + 1) % 4],
      long = Math.hypot(c - a, d - b);
    if (long > 0.01) least = Math.min(least, (Math.sign(area) * ((c - a) * (z - b) - (d - b) * (x - a))) / long);
  });
  return least;
}

/** The step without the edges that its own railing stands on. */
function narrowed({ corners: [a, b, c, d], y }: Step): Step {
  const share = Math.min(0.4, 0.05 / Math.max(0.01, Math.hypot(a[0] - b[0], a[1] - b[1])));
  const toward = (p: [number, number], q: [number, number]): [number, number] => [p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share];
  return { corners: [toward(a, b), toward(b, a), toward(c, d), toward(d, c)], y };
}

/** How far below a balcony a step still belongs to the way onto it. */
const head = 0.45,
  slice = 0.04;

/** Opens a railing where the steps of a stair go through it: that of a balcony, or that of the steps to a door. */
function opened(part: Part, steps: Step[]): Part[] {
  const [kind, b0, b1, r0, r1, ...rest] = part,
    [x, y, z, u, v, w, tall] = rest as number[];
  const long = Math.hypot(u - x, w - z);
  if (long < 0.2) return [part];
  const inner = steps.map(narrowed);
  const barred = (t: number) => {
    const high = y + ((v - y) * t) / long;
    return inner.some((s) => s.y > high - head && s.y < high + tall && within(s, x + ((u - x) * t) / long, z + ((w - z) * t) / long) > 0);
  };
  const runs: [number, number][] = [];
  const count = Math.ceil(long / slice);
  for (let i = 0; i <= count; i++) {
    const t = (i * long) / count,
      last = runs[runs.length - 1];
    if (barred(t)) continue;
    if (last && t - last[1] < (1.5 * long) / count) last[1] = t;
    else runs.push([t, t]);
  }
  if (runs.length === 1 && runs[0][1] - runs[0][0] > long - 0.01) return [part];
  const at = (t: number) => [x + ((u - x) * t) / long, y + ((v - y) * t) / long, z + ((w - z) * t) / long];
  // What is left of a railing keeps its bars. A stub between a stair and a corner holds nobody.
  return runs
    .filter(([from, to]) => to - from > 0.2)
    .sort((p, q) => q[1] - q[0] - (p[1] - p[0]))
    .map(([from, to], i): Part => [kind, ...(i ? [b0, b0, r0, r0] : [b0, b1, r0, r1]), ...at(from), ...at(to), ...rest.slice(6)]  as Part);
}

/** Moves the foot of a balcony's post out of the steps, along the balcony that it holds. */
function aside(part: Part, steps: Step[], decks: Part[]): number {
  const [x, top, z, , foot] = part.slice(5) as number[];
  // Two bars side by side, unless it is a single one.
  const half = ["pole", "wood", "none"].includes(String(part[12])) ? 0.06 : 0.1;
  const near = steps.filter((s) => s.y > foot && s.y < top + head);
  const barred = (u: number) => near.some((s) => within(s, u, z) > -half);
  if (!barred(x)) return 0;
  const held = decks.filter(([, , , , , u, y, , w]) => Math.abs(x - +u) < +w / 2 + 0.1 && Math.abs(+y - top) < 0.4);
  for (let far = 0.04; far < 0.7; far += 0.04)
    for (const way of [-Math.sign(x - +(held[0]?.[5] ?? 0)) || 1, Math.sign(x - +(held[0]?.[5] ?? 0)) || -1]) {
      const u = x + way * far;
      if (!barred(u) && held.some(([, , , , , m, , , w]) => Math.abs(u - +m) < +w / 2)) return way * far;
    }
  return 0;
}

/** The same home with its outside stairs free to walk on: no railing across them, and no post in them. */
export function clearStairs(d: Drawing): Drawing {
  const steps = stepsOf(d);
  if (!steps.length || !d.parts) return d;
  const decks = d.parts.filter((p) => p[0] === "deck");
  let { rods, boxes } = d;
  const parts = d.parts.flatMap((part): Part[] => {
    if (part[0] === "rail") return opened(part, steps);
    if (part[0] !== "post") return [part];
    const by = aside(part, steps, decks);
    if (!by) return [part];
    const [, b0, b1, r0, r1] = part;
    rods = rods.map((r, i) => (i < r0 || i >= r1 ? r : [[r[0][0] + by, r[0][1], r[0][2]], [r[1][0] + by, r[1][1], r[1][2]], ...r.slice(2)] as typeof r));
    boxes = boxes.map((b, i) => (i < b0 || i >= b1 ? b : (b.with(0, b[0] + by) as typeof b)));
    return [part.map((v, i) => (i === 5 || i === 8 ? +v + by : v)) as Part];
  });
  return { ...d, parts, rods, boxes };
}
