import type { Point } from "./geo.ts";
import { areas as all, shiftOf, type Area } from "./place.ts";
import { zoneOf, type Zone, type ZoneOutline } from "./zone.ts";

/** Another area built in detail whose map overlaps this one. */
export type Neighbour = {
  area: Area;
  /** Its zone, in the metres of the map one is in. */
  zone: ZoneOutline;
  /** What to add to a place on this map to find it on the other. */
  shift: Point;
};
/** Metres that someone has to be deeper in the other zone than in their own, so that nobody goes to and fro. */
const over = 12;
/** Two zones with less than this between them touch. */
const touching = 30;

export async function neighboursOf(
  area: Area,
  read: (path: string) => Promise<unknown>,
  areas: readonly Area[] = all,
): Promise<Neighbour[]> {
  const beside = areas.filter((a) => a !== area && [0, 1].every((k) => Math.abs(shiftOf(area, a)[k]) < (a.size[k] + area.size[k]) / 2));
  const found = await Promise.all(
    beside.map(async (other) => {
      const drawn = (await read(`${other.base}/place/zone.json`).catch(() => undefined)) as Zone | undefined;
      if (!drawn) return [];
      const shift = shiftOf(area, other);
      const outline = drawn.outline.map(([x, z]): Point => [x - shift[0], z - shift[1]]);
      return [{ area: other, shift, zone: zoneOf({ ...drawn, outline }) }];
    }),
  );
  return found.flat();
}
/** The area that someone has come into from their own zone, if any. */
export const entered = (own: Pick<ZoneOutline, "away">, beside: readonly Neighbour[], x: number, z: number) => {
  const away = own.away(x, z);
  return away > 0 ? beside.find(({ zone }) => away - zone.away(x, z) > over) : undefined;
};
/** Whether the map goes on in detail there, on the other side of the outline. */
export const goesOn = (beside: readonly Neighbour[], x: number, z: number) => beside.some(({ zone }) => zone.away(x, z) < touching);
/** The nearest of the others, and how many metres it is to its zone. */
export function nearest(beside: readonly Neighbour[], x: number, z: number) {
  return beside
    .map((neighbour) => ({ neighbour, away: neighbour.zone.away(x, z) }))
    .sort((a, b) => a.away - b.away)[0] as { neighbour: Neighbour; away: number } | undefined;
}
