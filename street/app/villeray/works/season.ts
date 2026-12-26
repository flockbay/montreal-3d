import type { Surface } from "../roadworks";
import { onGround } from "../stationPlan.ts";
import { villeray } from "../zone.ts";
import { worksFor } from "./feed.ts";
import { aroundPosts, layout, type Worksite } from "./setup.ts";
import { sitesOf, type Named } from "./places.ts";
import type { Upright } from "../streetStands.ts";
import type { Listed } from "./records.ts";

export type SeasonWorks = {
  sites: Worksite[];
  /** The day of the city's list, and whether it was read from the city just now. */
  date: string;
  live: boolean;
};
const kept = async (snowy: boolean) =>
  (await (snowy ? import("./winter.json") : import("./summer.json"))).default as unknown as Listed;

/** The works of the snowy or of the green streets, each set up in its own place. */
export async function worksOf(
  snowy: boolean,
  axes: Surface["axes"],
  names: readonly Named[],
  raised: (x: number, z: number) => boolean,
  signal: AbortSignal,
  /** Trees, lamps and whatever else stays where it is. */
  posts: readonly Upright[] = [],
): Promise<SeasonWorks> {
  const within = (x: number, z: number) => villeray.away(x, z) < 0;
  const { listed, live } = await worksFor(snowy, kept, within, signal);
  const { sites } = sitesOf(
    listed,
    axes,
    names,
    within,
    (x, z, room) => onGround(x, z, room, (s) => (snowy ? s.winter : s.summer)),
    raised,
  );
  return { sites: sites.map((s) => aroundPosts(layout(s, axes), posts)), date: listed.date, live };
}
