import type { Site } from "../index.ts";
import { dante } from "./dante.ts";
import { defense } from "./defense.ts";
import { delacroix } from "./delacroix.ts";
import { gateways } from "./gateways.ts";
import { mileEx } from "./mileEx.ts";

export const littleItaly: Site[] = [defense, dante, ...gateways, delacroix, mileEx];
