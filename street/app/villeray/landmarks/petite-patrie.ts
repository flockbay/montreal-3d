import type { Models } from "./index.ts";
import { littleItaly } from "./petite-patrie/italy.ts";
import { market } from "./petite-patrie/market.ts";
import { parishes } from "./petite-patrie/parishes.ts";
import { plaza } from "./petite-patrie/plaza.ts";
import { rails } from "./petite-patrie/rails.ts";
import { saintDenis } from "./petite-patrie/saintDenis.ts";

/** What is modelled by hand in La Petite-Patrie, one list for each part of it. */
export const models: Models = {
  sites: [...market, ...littleItaly, ...saintDenis, ...plaza, ...parishes, ...rails],
};
