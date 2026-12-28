import { ringBounds, type Point } from "./geo.ts";
import { plots as all, type Plot } from "./place.ts";
import { zoneOf, type Zone, type ZoneOutline } from "./zone.ts";

/** Where an area lies that is built in detail, in the metres of the page. */
export type ZoneThere = { plot: Plot; zone: ZoneOutline };
/** The zones of all areas that have one drawn. */
export async function zonesOf(read: (path: string) => Promise<unknown>, plots: readonly Plot[] = all): Promise<ZoneThere[]> {
  const found = await Promise.all(
    plots.map(async (plot) => {
      const drawn = (await read(`${plot.base}/place/zone.json`).catch(() => undefined)) as Zone | undefined;
      return drawn ? [{ plot, zone: zoneOf(drawn) }] : [];
    }),
  );
  return found.flat();
}

type Travel = { x: number; z: number; vx: number; vz: number; range: number; phone: boolean };

/** A driver needs the streets a few seconds ahead. The wider aerial view needs every direction. */
export function nextArea(
  zones: ZoneThere[],
  up: string[],
  { x, z, vx, vz, range, phone }: Travel,
  visited?: string,
): { raise?: string; leave?: string } {
  const above = range >= 165;
  // In flight a phone uses the island layer until the focus actually enters another district.
  const ahead = phone ? (above ? 0 : 110) : above ? 650 : 180;
  const behind = phone ? (above ? 80 : 360) : above ? 1100 : 520;
  const seconds = above ? 0 : Math.min(9, (behind - ahead - 30) / Math.max(1, Math.hypot(vx, vz)));
  const near = zones.map(({ plot, zone }) => {
    const away = zone.away(x, z);
    const soon = vx || vz ? Math.min(away, zone.away(x + seconds * vx, z + seconds * vz)) : away;
    return { slug: plot.slug, away, soon };
  });
  const last = up.length > 1 && near.filter((q) => up.includes(q.slug) && q.slug !== visited).sort((a, b) => b.away - a.away)[0];
  if (last && last.away > behind) return { leave: last.slug };
  const next = near.filter((q) => !up.includes(q.slug) && q.soon < ahead).sort((a, b) => a.soon - b.soon)[0];
  if (!next) return {};
  if (above && phone && near.some((q) => up.includes(q.slug) && q.away <= 0)) return {};
  if (phone && up.length >= 2)
    return last && last.away > 0 && next.away < last.away - 40 ? { leave: last.slug } : {};
  return { raise: next.slug };
}

/** Metres of surrounding blocks and skyline. Distant land stays in the coarse island mesh. */
export function tileRadius(phone: boolean, range: number) {
  if (range < 165) return phone ? { near: 350, middle: 1200 } : { near: 550, middle: 2200 };
  return { near: range >= 1200 ? 0 : phone ? 600 : 1000, middle: phone ? 2600 : 5000 };
}

/** Nearest first. Four 2 km squares cover a phone even at the junction of four tiles. */
export function skylineTiles<T>(nearest: T[], phone: boolean) {
  return phone ? nearest.slice(0, 4) : nearest;
}

/** A district shares one water surface and reflection camera across its basins. */
export function waterInView(pond: Point[][], pools: Point[][][]) {
  const boxes = [pond, ...pools].filter((rings) => rings.length).map(ringBounds);
  return (x: number, z: number, range: number) =>
    boxes.length > 0 && (range >= 165 || boxes.some(([a, b, c, d]) =>
      x > a - 350 && x < c + 350 && z > b - 350 && z < d + 350));
}
