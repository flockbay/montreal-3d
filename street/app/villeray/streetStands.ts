import { stationPoints } from "./stationPlan.ts";
import type { Outfit } from "./streetOutfit";

/** Every rack, and points along every station of rented bicycles. */
export const bikeStands = ({ racks }: Pick<Outfit, "racks">) => [
  ...racks.map(([x, z]) => [x, z]),
  ...stationPoints(),
];
