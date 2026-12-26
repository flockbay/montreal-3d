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

/** The plain city around the map, which has no outlines of streets. */
export type Beyond = {
  /** Whether a place lies out there. */
  holds(x: number, z: number): boolean;
  ground(x: number, z: number): number;
  /** How far one can go from the middle of the map, east and south. */
  reach: Point;
};
// Metres from its middle within which the map knows the height of the ground, and where it ends.
const mapped: Point = [2048, 1792],
  edge: Point = [2040, 1784];

/** Metres along a side of the squares by which the town learns what stands in them. */
const yard = 80;
/** The things of a list by the square that their middle lies in. */
export function bySquare<K>(things: K[], middle: (thing: K) => Point) {
  const squares = new Map<string, number[]>();
  things.forEach((thing, n) => {
    const key = middle(thing).map((v) => Math.floor(v / yard)).join(),
      own = squares.get(key);
    if (own) own.push(n);
    else squares.set(key, [n]);
  });
  return (i: number, j: number) => (squares.get([i, j].join()) ?? []).map((n) => things[n]);
}

/** What stands in a square of the map, asked for as a car gets near. Nothing means that it is not known yet. */
export type Source = (i: number, j: number) => Promise<{ walls?: Wall[]; posts?: Post[] }> | undefined;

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
  /** The city around the map, once it is there. */
  beyond: () => Beyond | undefined = () => undefined,
) {
  const solid = obstacles();
  for (const p of posts) solid.post(p);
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
    asked = new Set<string>(),
    sources: Source[] = [async (i, j) => ({ walls: await fronts(i, j) })];
  const over = (x: number, z: number, [u, v]: Point) => Math.abs(x) > u || Math.abs(z) > v;
  return {
    solid,
    /** Has the car ask here too for what stands in the squares around it. */
    ask: (source: Source) => void sources.push(source),
    closed: (x: number, z: number) => over(x, z, beyond()?.reach ?? edge) || closed(x, z),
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
            j = Math.floor((z + dz) / yard);
          sources.forEach((source, n) => {
            const key = [i, j, n].join();
            if (asked.has(key)) return;
            const answer = source(i, j);
            if (!answer) return;
            asked.add(key);
            answer.then(
              ({ walls, posts }) => {
                walls?.forEach((w) => solid.wall(w));
                posts?.forEach((p) => solid.post(p));
              },
              () => asked.delete(key),
            );
          });
        }
    },
    under(x: number, z: number): Ground {
      if (onWalk(x, z)) return "walk";
      // Its streets are only painted, so the car rolls everywhere as on asphalt.
      return onRoad(x, z) || beyond()?.holds(x, z) ? "road" : "grass";
    },
    /** Whether a building covers a place. */
    roofed,
    /** Whether people walk there: on the pavement of a block, where no building covers it. */
    paved: (x: number, z: number) => onWalk(x, z) && !onIsland(x, z) && !roofed(x, z),
    /** How high a wheel stands. */
    level(x: number, z: number) {
      const land = over(x, z, mapped) ? beyond() : undefined;
      return land
        ? land.ground(x, z)
        : pavementHeight(plan.heights, x, z) + (onWalk(x, z) ? sidewalkRise : 0);
    },
  };
}
export type DrivenTown = ReturnType<typeof drivenTown>;
