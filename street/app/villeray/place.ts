import list from "./areas.json" with { type: "json" };
import { openFuel, type FuelList } from "./fuelPlan.ts";
import { modelHere, modelsOf } from "./landmarks/index.ts";
import { dock, type Station } from "./stationPlan.ts";
import { outlineHere, type Zone } from "./zone.ts";
import type { Point } from "./geo.ts";

/** A part of the city with a map of its own. */
export type Area = {
  slug: string;
  name: string;
  /** The middle of its map in the city's grid (EPSG:2950): metres east and north. */
  origin: Point;
  /** Metres from west to east and from north to south. */
  size: Point;
  /** The folder of its files, below the root of the site. */
  base: string;
  /** Where a visit without an address starts: beside a car that waits there. */
  start: Point;
  /** The boroughs its map touches, as the city's list of street works writes them. */
  boroughs: string[];
};
export const areas = list as unknown as readonly Area[];
/** The area of a link. One without or with an unknown `area` means the first. */
export const areaOf = (search: string) => {
  const asked = new URLSearchParams(search).get("area");
  return areas.find((a) => a.slug === asked) ?? areas[0];
};
/** How far places move between the maps of two areas: add it to a place in the first. */
export const shiftOf = (from: Area, to: Area): Point => [from.origin[0] - to.origin[0], to.origin[1] - from.origin[1]];

/** What someone wrote down about an area, apart from its map. Whatever is missing is not there. */
export type Facts = {
  area: Area;
  zone?: Zone;
  bixiStations?: Station[];
  fuelStations?: FuelList;
};
const lists = ["zone", "bixiStations", "fuelStations"] as const;
/** Fetches what is known about an area. */
export async function factsOf(area: Area, read: (path: string) => Promise<unknown>): Promise<Facts> {
  const found = await Promise.all(lists.map((name) => read(`${area.base}/place/${name}.json`).catch(() => undefined)));
  return { area, ...Object.fromEntries(lists.map((name, i) => [name, found[i]])) };
}
/** Everything here is about this area from now on. A page and each of its workers has one at a time. */
export async function settleIn({ area, zone, bixiStations, fuelStations }: Facts) {
  modelHere(await modelsOf(area.slug));
  outlineHere(area, zone);
  dock(bixiStations);
  openFuel(fuelStations);
}
