import type { Outfit } from "./streetOutfit";

/** Points along every rack and every station of rented bicycles. */
export const bikeStands = ({ racks, bixi }: Pick<Outfit, "racks" | "bixi">) => [
  ...racks.map(([x, z]) => [x, z]),
  ...bixi.flatMap(([x, z, h, n]) =>
    Array.from({ length: Math.ceil(n / 3) + 1 }, (_, i) => {
      const u = (i * 3 - n / 2) * 0.66;
      return [x + Math.sin(h) * u, z + Math.cos(h) * u];
    }),
  ),
];
