import type { Site } from "../index.ts";
import { berchmans } from "./berchmans.ts";
import { centremarquette } from "./centremarquette.ts";
import { favreau } from "./favreau.ts";
import { incinerateur } from "./incinerateur.ts";
import { marquette } from "./marquette.ts";
import { protectrice } from "./protectrice.ts";

export const rails: Site[] = [incinerateur, favreau, berchmans, marquette, centremarquette, protectrice];
