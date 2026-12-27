import { areas, type Area } from "./place.ts";

// What a link can ask to see. Everything else in an address only changes how it looks.
const sights = ["q", "at", "tree", "shop", "route", "pole", "crossing", "facades", "trial"];
/** Whether an address asks for nothing in particular, so that the visit starts at the wheel. */
export const frontDoor = ({ search, hash }: Pick<Location, "search" | "hash">) => {
  const params = new URLSearchParams(search);
  return !hash && !sights.some((name) => params.has(name));
};
/** The address of the present view in another area. What a link asked to see stays behind. */
export function linkTo(area: Pick<Area, "slug">, href: string) {
  const url = new URL(href);
  for (const name of [...sights, "view", "look", "start"]) url.searchParams.delete(name);
  url.hash = "";
  if (area.slug === areas[0].slug) url.searchParams.delete("area");
  else url.searchParams.set("area", area.slug);
  return url.href;
}
