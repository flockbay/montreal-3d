import type { Models } from "./index.ts";
import { openGround } from "./pit.ts";
import { sites } from "./sites.ts";

/** What is modelled by hand in Villeray: its churches and public buildings, and the stadium of Parc Jarry. */
export const models: Models = {
  sites,
  openGround,
  arena: async () => (await import("./stadium.ts")).stadium,
};
