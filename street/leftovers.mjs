import { area } from "./here.mjs";

/**
 * How much of what the rules forbid may still be on the map of each area. These are ceilings: lower one
 * when a rule gets better. An area without its own is held to those of the first.
 */
const first = {
  /** Metres of sidewalk through a post, and people on islands, of all that were looked at. */
  throughPosts: 0.004, onIslands: 0.004,
  /** Ways over a street with lights where nobody sees a walking signal. */
  withoutFigure: 0,
  /** Things that a car, a truck or a bus touches on its way. */
  touched: 4,
  /** Crowns that reach more than a metre into a wall. */
  crownsInWalls: 25,
  /** Points of lanes that touch the works of the summer. */
  lanesInWorks: 0,
  /** Pairs that stand in each other, by class. */
  pairs: { "gallery x pole": 3, "gallery x window": 12, "tree x yard fence": 0 },
};
const others = {
  "petite-patrie": {
    // One corner beside a park, which the map takes for an island, and the corner of a street that is newer than its photo.
    throughPosts: 0.006, onIslands: 0.011, withoutFigure: 4,
    touched: 11, crownsInWalls: 30, lanesInWorks: 1,
    pairs: { "gallery x pole": 13, "gallery x window": 15, "tree x yard fence": 1 },
  },
};
export const leftovers = { ...first, ...others[area.slug] };
