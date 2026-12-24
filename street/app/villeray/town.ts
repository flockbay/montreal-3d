import { bindDrawings, type Drawing, type Drawings } from "./facades.ts";
import { inside, type District } from "./geo.ts";
import { complete, type Details, type Outlines } from "./homes.ts";
import { clearDrawings, clearSites } from "./landmarks/index.ts";
import { unpacked } from "./unpacked.ts";
import {
  attachFronts,
  frontKey,
  shopPlaces,
  type ShopPlace,
  type Store,
} from "./shops.ts";
import type { Park } from "./park";
import type { RoofRecords } from "./roofs.ts";

type Arriving = Promise<ArrayBuffer | undefined>;
/** The packed map files, on their way. Each is read as soon as it is here. */
export type TownFiles = {
  district: Arriving;
  shops: Arriving;
  parks?: Arriving;
  homes?: Arriving;
  patterns?: Arriving;
  roofs?: Arriving;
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

async function read<A>(file?: Arriving): Promise<A | undefined> {
  const bytes = await file;
  return bytes && unpacked(new Response(bytes));
}
async function needed<A>(file: Arriving): Promise<A> {
  const found = await read<A>(file);
  if (!found) throw Error("Map unavailable");
  return found;
}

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
  const [data, stores, fields, homes, details, records] = await Promise.all([
    needed<District>(files.district),
    needed<Store[]>(files.shops),
    read<Park>(files.parks),
    read<Outlines>(files.homes),
    read<Details>(files.patterns),
    read<RoofRecords>(files.roofs),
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
  // The homes are drawn with both of their files or not at all.
  const outlines = (details && homes) ?? { version: "", squares: [], homes: [] };
  const patterns = new Map(
    ((homes && details) ?? []).map(([i, more]) => [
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
