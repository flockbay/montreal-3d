import type { Floor } from "./frontFloors.ts";

/** What is lower than this is the pavement itself, and nobody gets higher than the other on outside steps. */
const least = 0.06,
  most = 6;
/** Triangles smaller than this are mouldings. */
const smallest = 0.015;

/** The steps, landings and terraces of a building that was drawn: its level faces near the ground. */
export function siteFloors(positions: ArrayLike<number>, level: (x: number, z: number) => number, base: number): Floor[] {
  const found: Floor[] = [];
  const round = (v: number) => Math.round(v * 1000) / 1000;
  for (let i = 0; i < positions.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = Array.from({ length: 9 }, (_, k) => positions[i + k]);
    const high = Math.max(ay, by, cy);
    if (high - Math.min(ay, by, cy) > 0.12) continue;
    const area = ((bz - az) * (cx - ax) - (bx - ax) * (cz - az)) / 2;
    // Only faces that look up can be stood on.
    if (area < smallest) continue;
    const ground = level(ax, az);
    if (high < ground + least || high > ground + most) continue;
    found.push([base + high, base + high - 0.14, ax, az, bx, bz, cx, cz].map(round));
  }
  return found;
}
