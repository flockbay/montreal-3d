import type { Post, Wall } from "./obstacles.ts";
import type { Broken, Frail, Stuff } from "./strength.ts";

type Rows = readonly (readonly number[])[];
export type Sidewalks = Record<"lamps" | "poles" | "signals", Rows>;
/** What a car can knock over on the sidewalks. */
export type Knocked = "hydrants" | "post" | "signs" | "buses" | "racks" | "shelters";
export type Furniture = Record<"hydrants" | "post" | "buses", Rows> & { signs?: Rows; racks?: Rows };
const thickness = { lamps: 0.12, poles: 0.17, signals: 0.13 } as const;

/** How far from its middle a tree stops a car, by its height. */
export const trunkOf = (tall: number) => Math.min(0.36, 0.05 + tall * 0.018);
/**
 * Everything thin that stops a car: trees by their height, lamps, poles and signals. Trees
 * whose thickness in centimetres is known can break.
 */
export function* solidPosts(things: Sidewalks, trees: Rows, girths?: readonly number[]): Generator<Post> {
  for (const [index, [x, z, tall]] of trees.entries())
    if (tall > 1.5) yield girths ? [x, z, trunkOf(tall), { index, girth: girths[index] }] : [x, z, trunkOf(tall)];
  for (const kind of Object.keys(thickness) as (keyof typeof thickness)[])
    for (const [x, z] of things[kind]) yield [x, z, thickness[kind]];
}

/** How thick each thing on the sidewalk is, what breaks and how tall it stands. */
const knocked: Record<Exclude<Knocked, "shelters">, [radius: number, stuff: Stuff, tall: number]> = {
  hydrants: [0.16, "hydrant", 0.8],
  post: [0.32, "mailbox", 1.2],
  signs: [0.05, "sign", 2.6],
  buses: [0.05, "sign", 2.9],
  racks: [0.1, "rack", 1.05],
};
/** Hydrants, mailboxes, signs, bicycle racks and bus shelters, which give way. */
export function sidewalkThings(
  things: Furniture,
  fell: (kind: Knocked, row: readonly number[], one: Broken) => void = () => {},
): { walls: Wall[]; posts: Post[] } {
  const posts: Post[] = [],
    walls: Wall[] = [];
  for (const kind of Object.keys(knocked) as (keyof typeof knocked)[]) {
    const [radius, stuff, tall] = knocked[kind];
    for (const row of things[kind] ?? [])
      posts.push([row[0], row[1], radius, undefined, undefined, { stuff, tall, fell: (one) => fell(kind, row, one) }]);
  }
  for (const row of things.buses) {
    const [x, z, heading, shelter] = row;
    if (!shelter) continue;
    // Its glass back and its two ends, open to the road.
    const c = Math.cos(heading),
      s = Math.sin(heading);
    const at = (u: number, v: number) => [x + u * c + v * s, z - u * s + v * c] as const;
    const frail: Frail = { stuff: "shelter", tall: 2.45, whole: true, fell: (one) => fell("shelters", row, one) };
    const [back, front, from, to] = [-2, -0.55, 1.6, 5.2];
    walls.push([...at(back, from), ...at(back, to), frail]);
    // People who look for a way around things find posts.
    for (let v = from; v <= to; v += 0.9) posts.push([...at(back, v), 0.12, undefined, undefined, frail]);
    for (const v of [from, to]) walls.push([...at(back, v), ...at(front, v), frail]);
  }
  return { walls, posts };
}
