import { bindDrawings, type Drawing, type Drawings } from "./facades.ts";
import { inside, type District } from "./geo.ts";
import { complete, type Details, type Outlines } from "./homes.ts";
import { clearDrawings, clearSites } from "./landmarks/index.ts";
import {
  attachFronts,
  frontKey,
  shopPlaces,
  type ShopPlace,
  type Store,
} from "./shops.ts";
import type { Park } from "./park";
import type { RoofRecords } from "./roofs.ts";

/** The packed map files, before anything is read out of them. */
export type TownFiles = {
  district: ArrayBuffer;
  shops: ArrayBuffer;
  parks?: ArrayBuffer;
  homes?: ArrayBuffer;
  patterns?: ArrayBuffer;
  roofs?: ArrayBuffer;
};
/** A home without the parts that only its shape needs. */
export type Sketch = Drawing;
export function sketch(d: Drawing): Sketch {
  const { name, roof, a, b, height, projection, survey, piece, side, read } = d;
  const { hedges, paving, drive, drives, plaque, brick, iron, signs, fronts } = d;
  return {
    ...{ name, roof, a, b, height, projection, survey, piece, side, read },
    ...{ hedges, paving, drive, drives, plaque, brick, iron, signs, fronts },
    ...{ wall: [], boxes: [], rods: [], flight: [] },
  };
}
export type Town = {
  data: District;
  fields?: Park;
  shops: ShopPlace[];
  /** The walls that carry a shop. */
  edges: Set<string>;
  outlines: Outlines;
  /** The homes that others borrow their drawing from, complete from the start. */
  patterns: Map<Drawing, Drawing>;
  drawings: Drawings;
  records: RoofRecords;
};

const read = <A>(file: ArrayBuffer): Promise<A> =>
  new Response(
    new Blob([file]).stream().pipeThrough(new DecompressionStream("gzip")),
  ).json();

// The city moves benches and tables around, so some records sit on a playing field.
const played = [
  "clay",
  "sand",
  "green court",
  "blue court",
  "red court",
  "slate court",
  "rink",
  "pool",
];

/** Reads the map and fits its parts together: the same on the page as in its workers. */
export async function settleTown(files: TownFiles): Promise<Town> {
  const maybe = <A>(file?: ArrayBuffer) =>
    file ? read<A>(file) : Promise.resolve(undefined);
  const [data, stores, fields, homes, details, records] = await Promise.all([
    read<District>(files.district),
    read<Store[]>(files.shops),
    maybe<Park>(files.parks),
    maybe<Outlines>(files.patterns && files.homes),
    maybe<Details>(files.homes && files.patterns),
    maybe<RoofRecords>(files.roofs),
  ]);
  clearSites(data);
  if (fields) {
    // Stadiums and park shelters have their own drawing instead of a block.
    const drawn = new Set(fields.replaced);
    data.buildings = data.buildings.filter((b) => !drawn.has(b.id));
    const courts = played.flatMap((kind) => fields.outlines[kind] ?? []);
    const { items } = data.jarry;
    for (const kind of Object.keys(items) as (keyof typeof items)[])
      items[kind] = items[kind].filter(
        ([x, z]) => !courts.some((rings) => inside([x, z], rings)),
      );
  }
  attachFronts(stores, data.buildings);
  const shops = shopPlaces(stores, data.buildings);
  const edges = new Set(shops.map((r) => r.shop.edge));
  for (const r of shops)
    if (r.shop.style === "raised") edges.add(frontKey(r.shop.faceB, r.shop.b));
  const outlines = homes ?? { version: "", squares: [], homes: [] };
  const patterns = new Map(
    (details ?? []).map(([i, more]) => [
      outlines.homes[i],
      complete(outlines.homes[i], more),
    ]),
  );
  clearDrawings(outlines.homes);
  return {
    data,
    fields,
    shops,
    edges,
    outlines,
    patterns,
    drawings: bindDrawings(data.buildings, outlines.homes),
    records: records ?? {},
  };
}
