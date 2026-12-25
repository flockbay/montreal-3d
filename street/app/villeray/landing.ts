import type { Point } from "./geo";

/** Where a visit without an address starts: beside the car that waits there. */
export const startSpot: Point = [165, 530];

// What a link can ask to see. Everything else in an address only changes how it looks.
const sights = ["q", "at", "tree", "shop", "route", "pole", "crossing", "facades", "trial"];
/** Whether an address asks for nothing in particular, so that the visit starts at the wheel. */
export const frontDoor = ({ search, hash }: Pick<Location, "search" | "hash">) => {
  const params = new URLSearchParams(search);
  return !hash && !sights.some((name) => params.has(name));
};
