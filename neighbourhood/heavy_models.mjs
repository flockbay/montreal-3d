/**
 * The buses and trucks of Montréal, drawn by this project from what photographs of its streets show.
 * Colours and shapes are those of the real ones. No emblem of a carrier or a maker is drawn.
 *
 * Each has five drawings, from the one seen from its seat to the one far down the street.
 */
import { bus } from "./heavy_bus.mjs";
import { ambulance, firetruck, schoolbus } from "./heavy_service.mjs";
import { boxtruck, dump, garbage } from "./heavy_trucks.mjs";

export const heavies = { bus, garbage, boxtruck, dump, firetruck, ambulance, schoolbus };
