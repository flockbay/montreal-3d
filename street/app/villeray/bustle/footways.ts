import { axisPoint, lengthOf } from "../axes.ts";
import type { Point } from "../geo.ts";
import { groupFor, type Turn } from "./lights.ts";
import { bend, path, pointAt, type Path } from "./path.ts";
import { around, type Arm, type StreetPlan, type Streets } from "./streets.ts";

export type Footway = {
  path: Path;
  /** The corners it joins. */
  ends: [number, number];
  /** What a walker minds before going across a street. */
  across?: { turn?: Turn; group: number };
};
/** Ways on from a corner: a footway, and whether it is walked from its end. */
export type Onward = { way: Footway; back: boolean };

const places = Array.from({ length: 13 }, (_, k) => 0.7 + k * 0.3);

/** The sidewalks, the corners and the crossings between them, worked out where someone walks. */
export function footways(
  { axes }: Pick<StreetPlan, "axes">,
  town: Pick<Streets, "nodes" | "arms" | "ends" | "parts" | "turns">,
  /** Whether a walker fits there: on a sidewalk, and clear of posts and bins. */
  open: (x: number, z: number) => boolean,
  /** Whether a sidewalk is closed, so that people take the other one. */
  barred: (axis: number, side: 1 | -1) => boolean = () => false,
) {
  const { nodes, arms, ends, parts, turns } = town;
  const corner = (axis: number, end: 0 | 1, side: 1 | -1) =>
    axis * 4 + end * 2 + (side > 0 ? 1 : 0);
  const nodeOf = (id: number) => ends[id >> 2][(id >> 1) & 1];

  /** Where along an axis people cross it, near one of its ends. */
  function crossing(axis: number, end: 0 | 1) {
    const [points] = axes[axis];
    const long = lengthOf(points);
    const [a, b] = parts[axis];
    const node = ends[axis][end];
    const far = end ? long - b : a;
    if (arms[node].length < 3) return end ? long : 0;
    const me = arms[node].find((o) => o.axis === axis && o.end === end)!;
    let kerb = 0;
    for (const other of arms[node]) {
      const slant = Math.abs(Math.sin(other.heading - me.heading));
      if (other === me || slant < 0.35) continue;
      const [, right, left] = axes[other.axis];
      kerb = Math.max(kerb, Math.max(right, left) / slant);
    }
    const at = Math.min(long * 0.45, Math.max(far - 2.9, kerb + 1.3));
    return end ? long - at : at;
  }

  const walked = new Map<number, Path>();
  function sidewalk(axis: number, side: 1 | -1) {
    const key = axis * 2 + (side > 0 ? 1 : 0);
    const known = walked.get(key);
    if (known) return known;
    const [points, right, left] = axes[axis];
    const kerb = side > 0 ? right : left;
    const from = crossing(axis, 0),
      to = crossing(axis, 1);
    const n = Math.max(1, Math.ceil((to - from) / 2));
    const spot = (i: number, out: number) =>
      axisPoint(points, from + ((to - from) * i) / n, side * (kerb + out));
    // The middle of a usual sidewalk, unless something stands there.
    const usual = 1.1;
    const out = around(
      n + 1,
      (i, aside) => !open(...spot(i, usual + aside)),
      places.map((p) => p - usual),
    );
    const line = path(out.map((aside, i) => spot(i, usual + aside)));
    walked.set(key, line);
    return line;
  }
  const endOf = (id: number): Point => {
    const { points } = sidewalk(id >> 2, id & 1 ? 1 : -1);
    return points[id & 2 ? points.length - 1 : 0];
  };

  const onward = new Map<number, Onward[]>(),
    made = new Map<string, Footway>();
  const way = (a: number, b: number, lay: () => Path, across?: Footway["across"]) => {
    const key = Math.min(a, b) + "," + Math.max(a, b);
    let found = made.get(key);
    if (!found) made.set(key, (found = { path: lay(), ends: [a, b], across }));
    return { way: found, back: found.ends[0] !== a };
  };
  /** The heading out of a crossing beside an arm. */
  const outward = (id: number) =>
    arms[nodeOf(id)].find(
      (o) => o.axis === id >> 2 && o.end === ((id >> 1) & 1),
    )!.heading;

  /** Where someone can go from a corner. */
  function from(id: number): Onward[] {
    const known = onward.get(id);
    if (known) return known;
    const axis = id >> 2,
      end = ((id >> 1) & 1) as 0 | 1,
      side = id & 1 ? 1 : -1;
    const node = nodeOf(id);
    const list: Onward[] = [];
    const other = corner(axis, end ? 0 : 1, side);
    list.push(
      way(Math.min(id, other), Math.max(id, other), () => sidewalk(axis, side)),
    );
    list[0].back = end === 1;
    if (arms[node].length > 2 || turns.has(node)) {
      const over = corner(axis, end, side > 0 ? -1 : 1);
      const turn = turns.get(node);
      list.push(
        way(id, over, () => path([endOf(id), endOf(over)]), {
          turn,
          group: turn ? groupFor(turn, outward(id)) : 0,
        }),
      );
    }
    // Round the corner to the next street on that side.
    const row = [...arms[node]].sort((a, b) => a.heading - b.heading);
    const me = row.findIndex((o) => o.axis === axis && o.end === end);
    const onRight = (o: Arm, right: boolean) =>
      corner(o.axis, o.end, (o.end ? -1 : 1) * (right ? 1 : -1) > 0 ? 1 : -1);
    const right = onRight(row[me], true) === id;
    const next = row[(me + (right ? row.length - 1 : 1)) % row.length];
    if (row.length > 1) {
      const there = onRight(next, !right);
      const a = endOf(id),
        b = endOf(there);
      const gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (gap < 34)
        list.push(
          way(id, there, () =>
            gap < 1.2
              ? path([a, b])
              : bend(a, outward(id) + Math.PI, b, outward(there)),
          ),
        );
    }
    if (barred(axis, side)) list.shift();
    onward.set(id, list);
    return list;
  }
  return {
    from,
    /** Sidewalks that come within reach of a place. */
    near(x: number, z: number, reach: number) {
      const found: { axis: number; side: 1 | -1 }[] = [];
      axes.forEach(([points], axis) => {
        const long = lengthOf(points);
        for (let s = 0; s <= long; s += 25) {
          const [u, v] = axisPoint(points, s, 0);
          if (Math.hypot(u - x, v - z) > reach) continue;
          for (const side of [1, -1] as const) if (!barred(axis, side)) found.push({ axis, side });
          break;
        }
      });
      return found;
    },
    /** The sidewalk along one side of a street. */
    beside: (axis: number, side: 1 | -1) => from(corner(axis, 0, side))[0].way,
    nodes,
    endOf,
  };
}
export type Footways = ReturnType<typeof footways>;

/** A point along a footway, walked either way. */
export const onWay = ({ path }: Footway, s: number, back: boolean) =>
  pointAt(path, back ? path.long - s : s);
