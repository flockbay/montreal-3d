import type { Post } from "./obstacles.ts";

type Rows = readonly (readonly number[])[];
export type Sidewalks = Record<
  "lamps" | "poles" | "signals" | "hydrants" | "post" | "buses",
  Rows
> & { signs?: Rows };
const thickness = {
  lamps: 0.12,
  poles: 0.17,
  signals: 0.13,
  hydrants: 0.16,
  post: 0.32,
} as const;

/** Everything thin that stops a car: trees by their height, poles and what else is bolted down. */
export function* solidPosts(things: Sidewalks, trees: Rows): Generator<Post> {
  for (const [x, z, tall] of trees)
    if (tall > 1.5) yield [x, z, Math.min(0.36, 0.05 + tall * 0.018)];
  for (const kind of Object.keys(thickness) as (keyof typeof thickness)[])
    for (const [x, z] of things[kind]) yield [x, z, thickness[kind]];
  for (const [x, z] of things.signs ?? []) yield [x, z, 0.05];
  for (const [x, z, heading, shelter] of things.buses) {
    yield [x, z, 0.05];
    if (!shelter) continue;
    // The glass back of the shelter.
    const c = Math.cos(heading),
      s = Math.sin(heading);
    for (const v of [1.8, 2.6, 3.4, 4.2, 5])
      yield [x - 1.3 * c + v * s, z + v * c + 1.3 * s, 0.6];
  }
}
