import { carve, placed } from "../landmarks/index.ts";
import { sites } from "../landmarks/sites.ts";
import { height } from "../geo.ts";
import type { Floor } from "../onfoot/frontFloors.ts";
import { siteFloors } from "../onfoot/siteFloors.ts";
import { pavementHeight } from "../slabs.ts";
import type { Post, Wall } from "./obstacles.ts";
import { stretchKey, type SiteFence } from "./siteFences.ts";
import { traced } from "./traced.ts";

type Found = { walls: Wall[]; posts: Post[]; fences: SiteFence[]; floors: Floor[] };
const known = new Map<(typeof sites)[number], Found>();

/** The stairs, fences, walls and steps to stand on of the churches and public buildings in a square of `size` metres, from their models. */
export function siteSolids(i: number, j: number, size: number, heights: number[]): Found {
  const holds = (x: number, z: number) => Math.floor(x / size) === i && Math.floor(z / size) === j;
  const found: Found = { walls: [], posts: [], fences: [], floors: [] };
  for (const site of sites) {
    const [x, z] = site.origin,
      away = Math.hypot(Math.max(0, i * size - x, x - (i + 1) * size), Math.max(0, j * size - z, z - (j + 1) * size));
    // Fences reach further than the building.
    if (away > site.radius + 40) continue;
    if (!known.has(site)) {
      const at = placed(site),
        kit = carve(site, 1, heights),
        shape = kit.geometry(),
        points = Float32Array.from(shape.attributes.position.array),
        base = height(heights, x, z);
      for (let k = 0; k < points.length; k += 3) [points[k], points[k + 2]] = at(points[k], points[k + 2]);
      // Its fences give way by themselves, so the lines around the rest leave them out.
      for (const { first, many } of kit.fences) for (let k = first; k < first + many; k++) points[3 * k + 1] = -1000;
      const fences = kit.fences.map((s): SiteFence => ({ key: stretchKey(sites.indexOf(site), s), line: [...at(...s.a), ...at(...s.b)] as SiteFence["line"], tall: s.tall, stuff: s.stuff }));
      const level = (u: number, v: number) => pavementHeight(heights, u, v) - base;
      // The model has its own foot, from which its heights are measured.
      known.set(site, {
        ...traced(points, shape.index?.array, level),
        fences,
        floors: siteFloors(points, level, base),
      });
      shape.dispose();
    }
    const { walls, posts, fences, floors } = known.get(site)!;
    found.walls.push(...walls.filter(([a, b, c, d]) => holds((a + c) / 2, (b + d) / 2)));
    found.floors.push(...floors.filter(([, , u, v]) => holds(u, v)));
    found.fences.push(...fences.filter(({ line: [a, b, c, d] }) => holds((a + c) / 2, (b + d) / 2)));
    found.posts.push(...posts.filter(([u, v]) => holds(u, v)));
  }
  return found;
}
