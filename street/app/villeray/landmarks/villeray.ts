import type { Models } from "./index.ts";
import { openGround } from "./pit.ts";
import plan from "./stadium.json" with { type: "json" };
import { sites } from "./sites.ts";

/** What is modelled by hand in Villeray: its churches and public buildings, and the stadium of Parc Jarry. */
export const models: Models = {
  sites,
  openGround,
  arena: {
    needed: (x, z, range) => range >= 165 || Math.hypot(x - plan.site[0], z - plan.site[1]) < 650,
    load: async () => (await import("./stadium.ts")).stadium,
  },
};
