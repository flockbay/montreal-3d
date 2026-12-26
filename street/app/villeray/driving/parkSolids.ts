import { parkOffset, type Point } from "../geo.ts";
import type { Barrier, Breakables, Breaker } from "./breaking.ts";
import type { Post, Wall } from "./obstacles.ts";
import type { Part } from "./rubble.ts";
import { shards } from "./shards.ts";
import { type Broken, type Frail, type Stuff } from "./strength.ts";

export type FenceKind = "mesh" | "backstop" | "picket" | "board" | "wall" | "timber" | "kerb";
/** A drawing and which pieces of the whole it made. */
export type Recorded = { draw: () => void; from: number[]; to: number[] };
/** A piece of equipment at its place. */
export type Drawn = Recorded & { kind: string; site: number[] };
/** A straight stretch of fence, of which a part can be drawn too. */
export type Run = Recorded & { kind: FenceKind; h: number; a: Point; b: Point; part: (a: Point, b: Point, last: boolean) => void };

const stuffOf: Partial<Record<FenceKind, Stuff>> = { mesh: "wire", backstop: "wire", picket: "picket", board: "boards", wall: "blocks", timber: "boards" };
/** Metres from post to post. */
export const bayOf = (kind: FenceKind) => (kind === "backstop" ? 4 : 3);
/** A car drives over what is lower. */
const step = 0.35;

/** A roof on posts: its corners, its pieces, and the roof itself, which shows apart from them. */
export type Shelter = Recorded & { ring: Point[]; roof: () => Part[]; showRoof: (on: boolean) => void };

type Tools = {
  /** What a drawing makes, as shapes that can fly. */
  parts: (draw: () => void) => Part[];
  show: (one: Recorded, on: boolean) => void;
  /** How high the ground is. */
  level: (x: number, z: number) => number;
};

/** The same parts, each in at most so many pieces. */
export const broken = (whole: Part[], many: number) =>
  whole.flatMap(({ material, shape }) => shards(shape, many).map((piece): Part => ({ material, shape: piece })));
const corner = ([x, z, angle]: number[], u: number, v: number) => parkOffset([x, z, angle ?? 0], u, v) as Point;
/** The four sides of something that stands turned on its place. */
function sidesOf(site: number[], from: Point, to: Point, frail?: Frail): Wall[] {
  const ring = [corner(site, from[0], from[1]), corner(site, to[0], from[1]), corner(site, to[0], to[1]), corner(site, from[0], to[1])];
  return ring.map((a, i): Wall => [...a, ...ring[(i + 1) % 4], frail]);
}

/** What stands in the parks and around the schools, as a car meets it. */
export function parkSolids(
  { runs, spots, shelters }: { runs: readonly Run[]; spots: readonly Drawn[]; shelters: readonly Shelter[] },
  breaker: Breaker,
  { parts, show, level }: Tools,
): Omit<Breakables, "samples"> {
  const walls: Wall[] = [],
    posts: Post[] = [];
  for (const run of runs) {
    const { kind, h, a, b, part } = run,
      stuff = stuffOf[kind];
    if (h < step) continue;
    if (!stuff) {
      walls.push([...a, ...b]);
      continue;
    }
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]),
      at = (u: number): Point => [a[0] + ((b[0] - a[0]) * u) / long, a[1] + ((b[1] - a[1]) * u) / long];
    const barrier: Barrier = {
      a,
      b,
      stuff,
      bay: bayOf(kind),
      parts: (u, v) => parts(() => part(at(u), at(v), v > long - 0.05)),
      show: (on) => show(run, on),
    };
    walls.push([...a, ...b, { stuff, tall: h, bay: barrier.bay, fell: (one) => void breaker.tear(barrier, one) }]);
  }
  for (const spot of spots) {
    const { kind, site } = spot,
      [x, z, angle = 0, w = 0, d = 0, h = 0] = site;
    const fells = (stuff: Stuff, tall: number): Frail => ({
      stuff,
      tall,
      whole: true,
      fell: (one) =>
        breaker.fell({ key: spot, heading: angle, parts: () => parts(spot.draw), show: (on) => show(spot, on) }, one),
    });
    /** Parts that are too large to fly in one piece. */
    const apart = (stuff: Stuff, tall: number, many: number): Frail => ({
      ...fells(stuff, tall),
      fell: (one) =>
        breaker.fell({ key: spot, heading: angle, parts: () => broken(parts(spot.draw), many), show: (on) => show(spot, on) }, one),
    });
    const falls = (stuff: Stuff, tall: number, u = 0): Frail => ({
      stuff,
      tall,
      whole: true,
      fell(one) {
        const [px, pz] = corner(site, u, 0);
        breaker.topple({ key: spot, foot: [px, level(px, pz), pz], tall, parts: () => parts(spot.draw), show: (on) => show(spot, on) }, one);
      },
    });
    const across = (u: number, frail?: Frail): Wall => [...corner(site, u, -w / 2), ...corner(site, u, w / 2), frail];
    if (kind === "goal") {
      const deep = w > 6 ? 2 : 1.1,
        frail = fells("goal", d);
      walls.push(across(-deep, frail));
      for (const v of [-w / 2, w / 2]) walls.push([...corner(site, 0, v), ...corner(site, -deep, v), frail]);
    } else if (kind === "net") walls.push(across(0, fells("net", d)));
    else if (kind === "bench") walls.push([...corner(site, -w / 2, 0), ...corner(site, w / 2, 0), fells("bench", 0.5)]);
    else if (kind === "wicket") posts.push([x, z, 0.12, undefined, undefined, fells("chair", 0.7)]);
    else if (kind === "hoop") posts.push([...corner(site, -1.3, 0), 0.09, undefined, undefined, falls("hoop", 3.6, -1.3)]);
    else if (kind === "mast") posts.push([x, z, 0.13, undefined, undefined, falls("mast", 12)]);
    else if (kind === "pole") posts.push([x, z, 0.05, undefined, undefined, falls("pathLamp", 6)]);
    // A stage of a sculpture: its height comes after its radius.
    else if (kind === "disk" && w > step) posts.push([x, z, angle]);
    else if (kind === "box" && h > step) walls.push(...sidesOf(site, [-w / 2, -d / 2], [w / 2, d / 2]));
    else if (kind === "stand" || kind === "quarter")
      walls.push(...sidesOf(site, [-w / 2, -d / 2], [w / 2, d / 2], apart("bleacher", 1.5, 9)));
    else if (kind === "pyramid") walls.push(...sidesOf(site, [-w / 2, -d / 2], [w / 2, d / 2]));
  }
  for (const shelter of shelters) {
    const { ring, draw, roof, showRoof } = shelter;
    const [x, z] = [0, 1].map((k) => ring.reduce((n, p) => n + p[k], 0) / ring.length);
    const frail: Frail = {
      stuff: "roof",
      tall: 4,
      whole: true,
      fell: (one) =>
        breaker.fell(
          {
            key: shelter,
            heading: 0,
            parts: () => [...broken(parts(draw), 9), ...roof()],
            show(on) {
              show(shelter, on);
              showRoof(on);
            },
          },
          // The roof comes down on its posts rather than flying off.
          { ...one, hard: one.hard * 0.4, by: { ...one.by, vx: one.by.vx * 0.35, vz: one.by.vz * 0.35 } },
        ),
    };
    for (const [a, b] of ring) posts.push([x + (a - x) * 0.94, z + (b - z) * 0.94, 0.1, undefined, undefined, frail]);
  }
  return { walls, posts };
}

/** Half the length and width of what stands at many places, what gives way of it and how tall it is. What has one size is round. */
const fittings: Record<string, [size: readonly [long: number, wide?: number], stuff: Stuff | undefined, tall: number]> = {
  BNC: [[0.92, 0.32], "bench", 0.92],
  seat: [[0.9, 0.18], "bench", 0.45],
  TPN: [[0.92, 0.8], "table", 0.77],
  FAB: [[0.2], "kiosk", 1],
  SUV: [[1.02, 0.37], "rack", 0.8],
  POU: [[0.3], "bin", 0.95],
  planter: [[0.65], "tub", 0.9],
  sign: [[0.66, 0.05], "sign", 2],
  lamp: [[0.12], "pathLamp", 4.7],
  pingpong: [[1.37, 0.76], "slab", 0.8],
  plot: [[1.6, 0.62], "bed", 0.5],
};
/** Benches, tables, bins and garden beds of the parks as a car meets them. */
export function fittingSolids(
  items: Record<string, number[][]>,
  fell: (kind: string, site: number[], one: Broken) => void,
): { walls: Wall[]; posts: Post[] } {
  const walls: Wall[] = [],
    posts: Post[] = [];
  for (const [kind, [[long, wide], stuff, tall]] of Object.entries(fittings))
    for (const site of items[kind] ?? []) {
      const frail: Frail | undefined = stuff && { stuff, tall, whole: true, fell: (one) => fell(kind, site, one) };
      if (wide === undefined) posts.push([site[0], site[1], long, undefined, undefined, frail]);
      else walls.push(...sidesOf(site, [-long, -wide], [long, wide], frail));
    }
  return { walls, posts };
}
