import type { Forest } from "../forest";
import type { District, Point } from "../geo.ts";
import type { Post } from "../driving/obstacles.ts";
import { benches } from "../bustle/seats.ts";
import type { Ground } from "./tiles.ts";

export type MountainPark = {
  shade: number[];
  understorey: Point[];
  paths: [Ground, number, Point[]][];
  steps: [width: number, spacing: number, timber: boolean, rail: boolean, points: Point[]][];
  shore: Point[][];
  items: Record<string, number[][]>;
  species: string[];
  /** Local decimetres, fifths of a metre high, species index or a laser crown (-1, -2 over a trail), trunk cm. */
  trees: [number, number, number, number, number][];
};

const tiles = new Set("2_10 3_6 3_7 3_9 3_10 4_6 4_7 4_8 4_9 4_10 5_6 5_7 5_8 5_9 5_10 6_6 6_7 6_8".split(" "));
export function mountainTile(kind: string, i: number, j: number) {
  const key = i + "_" + j;
  return kind === "near" && tiles.has(key) ? "/mont-royal/" + key + ".bin" : undefined;
}

// The laser measures the top of a crown. Where no species is known, mix the mountain's three main stands.
const woodland = ["Acer saccharum", "Quercus rubra", "Fraxinus americana"];
export function groveOf(data: MountainPark, [west, north]: Point) {
  const trees: District["trees"] = [], posts: Post[] = [];
  const forest: Forest = { species: [...data.species, ...woodland].map((name) => [name, ""]), records: [], beds: [] };
  const replaced = new Set<number>();
  for (const [u, v, h, kind, diameter] of data.trees) {
    replaced.add(u * 10000 + v);
    if (kind === -2) continue;
    const x = west + u / 10, z = north + v / 10, height = h / 5;
    const mix = Math.sin(x * 0.043 + z * 0.017) + Math.cos(z * 0.051) + Math.sin(u * 7 + v);
    const species = kind >= 0 ? kind : data.species.length + (mix > 0.6 ? 1 : mix < -1.1 ? 2 : 0);
    const trunk = diameter || Math.round(height * 2.5);
    const radius = Math.min(7.5, height * (0.32 + 0.045 * Math.sin(x * 7 + z)) + 0.25);
    trees.push([x, z, height, radius]);
    forest.records.push([species, trunk, 0, 0, height, radius, 1, diameter ? 0 : 1]);
    posts.push([x, z, Math.max(0.08, trunk / 200)]);
  }
  for (const [u, v] of data.understorey)
    forest.beds.push([west + u / 10, north + v / 10, (u * 7 + v) % 6.28, 0.9 + (v % 9) / 10]);
  const { items } = data;
  const seats = benches([...(items.BNC ?? []), ...(items.stoneBench ?? [])]);
  for (const [kind, list] of Object.entries(items)) {
    const long = ["BNC", "stoneBench", "TPN", "SUV", "sign"].includes(kind);
    const radius = kind === "TPN" || kind === "planter" ? 0.6 : long || kind === "POU" ? 0.3 : 0.14;
    for (const [x, z, a] of list)
      for (const offset of long ? [-0.59, 0, 0.59] : [0])
        posts.push([x + offset * Math.cos(a), z - offset * Math.sin(a), radius]);
  }
  return { trees, forest, replaced, posts, seats };
}
