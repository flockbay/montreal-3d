import type { CarModel } from "../carModels.ts";

/** Where the wheels of a model turn: front and rear axle, height of the hubs and half the track. */
export const axlesOf = ({ axles, hub }: Pick<CarModel, "axles" | "hub">) =>
  [axles[0], axles[1], hub[1], hub[2]] as const;
