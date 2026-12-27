// The traffic lights that have no signals for people on foot, by the lists of the city. Who crosses there goes by the lights of the cars.
import areas from "./app/villeray/areas.json" with { type: "json" };
import plain from "./fixtures/plain-lights.json" with { type: "json" };

/** Tells of a place in the metres of a map whose middle is `origin` whether it is at one of them. */
export const plainLights =
  ([east, north] = areas[0].origin) =>
  ([x, z]) =>
    plain.at.some(([e, n]) => Math.hypot(e - east - x, north - n - z) < 35);
