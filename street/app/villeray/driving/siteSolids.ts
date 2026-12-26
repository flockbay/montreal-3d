import { carve, placed } from "../landmarks/index.ts";
import { sites } from "../landmarks/sites.ts";
import { height } from "../geo.ts";
import { pavementHeight } from "../slabs.ts";
import type { Post, Wall } from "./obstacles.ts";
import { traced } from "./traced.ts";

type Found = { walls: Wall[]; posts: Post[] };
const known = new Map<(typeof sites)[number], Found>();

/** The stairs, fences and walls of the churches and public buildings in a square of `size` metres, from their models. */
export function siteSolids(i: number, j: number, size: number, heights: number[]): Found {
  const holds = (x: number, z: number) => Math.floor(x / size) === i && Math.floor(z / size) === j;
  const found: Found = { walls: [], posts: [] };
  for (const site of sites) {
    const [x, z] = site.origin,
      away = Math.hypot(Math.max(0, i * size - x, x - (i + 1) * size), Math.max(0, j * size - z, z - (j + 1) * size));
    // Fences reach further than the building.
    if (away > site.radius + 40) continue;
    if (!known.has(site)) {
      const at = placed(site),
        shape = carve(site, 1, heights).geometry(),
        points = Float32Array.from(shape.attributes.position.array),
        base = height(heights, x, z);
      for (let k = 0; k < points.length; k += 3) [points[k], points[k + 2]] = at(points[k], points[k + 2]);
      // The model has its own foot, from which its heights are measured.
      known.set(site, traced(points, shape.index?.array, (u, v) => pavementHeight(heights, u, v) - base));
      shape.dispose();
    }
    const { walls, posts } = known.get(site)!;
    found.walls.push(...walls.filter(([a, b, c, d]) => holds((a + c) / 2, (b + d) / 2)));
    found.posts.push(...posts.filter(([u, v]) => holds(u, v)));
  }
  return found;
}
