import { inside, ringBounds, type Point } from "../geo.ts";
import { pavementHeight, sidewalkRise } from "../slabs.ts";
import { obstacles, type Post, type Wall } from "./obstacles.ts";

type Rings = Point[][];
export type TownPlan = {
  walk: Rings[];
  road: Rings[];
  junction: Rings[];
  heights: number[];
  /** Numbers of the `walk` outlines that nobody walks along: on islands, and mere kerbs. */
  unwalked?: number[];
};
export type Ground = "road" | "walk" | "grass";
const cell = 16;

/** Finds which outlines cover a point. */
export function covers(outlines: Rings[]) {
  const squares = new Map<number, Rings[]>();
  const key = (i: number, j: number) => i * 4096 + j;
  for (const rings of outlines) {
    const [x0, z0, x1, z1] = ringBounds(rings);
    for (let i = Math.floor(x0 / cell); i * cell <= x1; i++)
      for (let j = Math.floor(z0 / cell); j * cell <= z1; j++) {
        const k = key(i, j);
        squares.set(k, [...(squares.get(k) ?? []), rings]);
      }
  }
  return (x: number, z: number) =>
    squares
      .get(key(Math.floor(x / cell), Math.floor(z / cell)))
      ?.some((rings) => inside([x, z], rings)) ?? false;
}

/** The town as a driver meets it: what is under the wheels and what stands in the way. */
export function drivenTown(
  plan: TownPlan,
  /** The buildings around a point, asked for as the car gets near. */
  buildings: (x: number, z: number) => Iterable<{ rings: Rings }>,
  posts: Iterable<Post>,
  /** What stands before the fronts of a square, which takes a moment to come. */
  fronts: (x: number, z: number) => Promise<Wall[]> = async () => [],
  /** Water, closed grounds and whatever else has no outline here. */
  closed: (x: number, z: number) => boolean = () => false,
) {
  const solid = obstacles();
  for (const p of posts) solid.post(p);
  for (const [a, b] of [
    [-2040, -1784],
    [2040, -1784],
    [2040, 1784],
    [-2040, 1784],
    [-2040, -1784],
  ].flatMap((p, i, all) => (i ? [[all[i - 1], p]] : [])))
    solid.wall([a[0], a[1], b[0], b[1]]);
  const onWalk = covers(plan.walk),
    onRoad = covers([...plan.road, ...plan.junction]),
    onIsland = covers((plan.unwalked ?? []).map((n) => plan.walk[n]));
  const outer = new Map<Rings, ReturnType<typeof ringBounds>>();
  /** Whether a building covers a place. */
  const roofed = (x: number, z: number) => {
    for (const { rings } of buildings(x, z)) {
      let box = outer.get(rings);
      if (!box) outer.set(rings, (box = ringBounds(rings)));
      if (x < box[0] || z < box[1] || x > box[2] || z > box[3]) continue;
      if (inside([x, z], rings)) return true;
    }
    return false;
  };
  const built = new Set<unknown>(),
    asked = new Set<string>();
  const yard = 80;
  return {
    solid,
    closed,
    fence(walls: Iterable<Wall>) {
      for (const w of walls) solid.wall(w);
    },
    /** Readies what stands within reach of a car. */
    approach(x: number, z: number) {
      for (const dx of [-32, 0, 32])
        for (const dz of [-32, 0, 32])
          for (const b of buildings(x + dx, z + dz))
            if (!built.has(b)) {
              built.add(b);
              b.rings.forEach((ring) => solid.outline(ring));
            }
      for (const dx of [-30, 30])
        for (const dz of [-30, 30]) {
          const i = Math.floor((x + dx) / yard),
            j = Math.floor((z + dz) / yard),
            key = i + "," + j;
          if (asked.has(key)) continue;
          asked.add(key);
          fronts(i, j).then(
            (walls) => walls.forEach((w) => solid.wall(w)),
            () => asked.delete(key),
          );
        }
    },
    under(x: number, z: number): Ground {
      return onWalk(x, z) ? "walk" : onRoad(x, z) ? "road" : "grass";
    },
    /** Whether people walk there: on the pavement of a block, where no building covers it. */
    paved: (x: number, z: number) => onWalk(x, z) && !onIsland(x, z) && !roofed(x, z),
    /** How high a wheel stands. */
    level: (x: number, z: number) =>
      pavementHeight(plan.heights, x, z) + (onWalk(x, z) ? sidewalkRise : 0),
  };
}
export type DrivenTown = ReturnType<typeof drivenTown>;
