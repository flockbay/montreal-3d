import type { Site } from "../index.ts";
import { caserne31 } from "./caserne31.ts";
import { marketAnnex } from "./marketAnnex.ts";
import { marketChalet } from "./marketChalet.ts";
import { marketHall } from "./marketHall.ts";
import { middleWalk, sheds } from "./marketSheds.ts";

export const market: Site[] = [marketHall, middleWalk, ...sheds, marketChalet, marketAnnex, caserne31];
