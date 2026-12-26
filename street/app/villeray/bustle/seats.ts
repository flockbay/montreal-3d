import type { Floor } from "../onfoot/frontFloors.ts";

/** A place to sit: where, which way one looks, and how often someone is there, from 0 to 1. */
export type Seat = {
  x: number;
  z: number;
  /** How high the feet are, where that is not the ground. */
  y?: number;
  heading: number;
  often: number;
};
/** The recordings sit on a chair this high. */
const chair = 0.46;

/** Two places on each bench of the parks. A bench looks along z before it is turned. */
export const benches = (sites: readonly (readonly number[])[]): Seat[] =>
  sites.flatMap(([x, z, angle = 0]) =>
    [-0.45, 0.45].map((aside) => ({
      x: x + Math.cos(angle) * aside - Math.sin(angle) * 0.06,
      z: z - Math.sin(angle) * aside - Math.cos(angle) * 0.06,
      heading: angle - Math.PI / 2,
      often: 0.3,
    })),
  );

/** Places on the lower steps of stairs, looking out to the street. */
export const stoops = (
  floors: readonly Floor[],
  /** What the feet of someone rest on there, at about this height. */
  under: (x: number, z: number, y: number) => number,
): Seat[] =>
  floors.flatMap(([top, , ax, az, bx, bz, cx, cz, dx, dz]) => {
    const out = [(cx + dx - ax - bx) / 2, (cz + dz - az - bz) / 2],
      long = Math.hypot(...out),
      wide = Math.hypot(bx - ax, bz - az);
    const [x, z] = [(ax + bx + cx + dx) / 4, (az + bz + cz + dz) / 4];
    const ahead = (far: number) => under(x + (out[0] / long) * far, z + (out[1] / long) * far, top - chair);
    const foot = ahead(0.42),
      high = top - foot;
    // The feet rest where the stairs end.
    if (Math.abs(ahead(0.8) - foot) > 0.08) return [];
    // One step of a stair is as high as a chair. Porches are deeper.
    if (long > 0.45 || long < 0.1 || wide < 0.7 || high < 0.38 || high > 0.5) return [];
    const aside = wide > 1.3 ? 0.35 : 0;
    return {
      x: x + ((bx - ax) / wide) * aside,
      z: z + ((bz - az) / wide) * aside,
      y: top - chair,
      heading: Math.atan2(-out[1], out[0]),
      often: 0.09,
    };
  });
