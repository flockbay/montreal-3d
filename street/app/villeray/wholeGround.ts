import { covers, type Heights } from "./grid.ts";
import { pavementHeight } from "./slabs.ts";

/** Metres from the edge of a map up to which its ground is known in detail. */
const edge = 18;

/** How high the ground is anywhere: as the maps that are up know it, and the plain city elsewhere. */
export function wholeGround() {
  const maps: Heights[] = [];
  let outer: ((x: number, z: number) => number) | undefined;
  /** Where nothing is known, the nearest height of a map that is up. */
  const beyond = (x: number, z: number) => (outer ? outer(x, z) : maps.length ? pavementHeight(maps[0], x, z) : 0);
  /** The height where a map that is up knows it. */
  const known = (x: number, z: number) => {
    const map = maps.find((one) => covers(one, x, z, edge));
    return map && pavementHeight(map, x, z);
  };
  return {
    /** A map comes up. Gives a way to take it down again. */
    join(map: Heights) {
      maps.push(map);
      return () => void maps.splice(maps.indexOf(map), 1);
    },
    /** Tells how high the plain city around the maps is. */
    surround: (height: typeof outer) => void (outer = height),
    beyond,
    known,
    at: (x: number, z: number) => known(x, z) ?? beyond(x, z),
  };
}
export type WholeGround = ReturnType<typeof wholeGround>;
