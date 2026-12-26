import type { Point } from "../geo";
import type { Body } from "./car.ts";

/**
 * What it takes to break something: the energy in kilojoules, and the weight in tonnes that the car
 * then pushes ahead of it. `sound` is what one hears, `bend` how far what stands beside it is pulled
 * along, in radians.
 */
export type Strength = {
  energy: number;
  weight: number;
  sound: "wood" | "wire" | "iron" | "glass" | "hollow" | "leaves" | "stone";
  bend?: number;
  /** From this energy on it gives way a little and still stands. */
  dents?: number;
};
/** Everything that gives way before a car. What is not here stands: houses, stairs, old trees. */
export const strengths = {
  // Barriers, for each panel between two posts.
  wire: { energy: 3.5, weight: 0.03, sound: "wire", bend: 0.75 },
  iron: { energy: 9, weight: 0.05, sound: "iron", bend: 0.4 },
  picket: { energy: 1.6, weight: 0.015, sound: "wood", bend: 0.2 },
  boards: { energy: 4, weight: 0.045, sound: "wood", bend: 0.14 },
  hedge: { energy: 5, weight: 0.03, sound: "leaves", bend: 0.25 },
  // Things.
  bench: { energy: 6, weight: 0.07, sound: "wood" },
  table: { energy: 8, weight: 0.12, sound: "wood" },
  tub: { energy: 9, weight: 0.25, sound: "hollow" },
  sign: { energy: 2, weight: 0.018, sound: "hollow" },
  board: { energy: 5, weight: 0.06, sound: "wood" },
  bin: { energy: 1, weight: 0.03, sound: "hollow" },
  mailbox: { energy: 12, weight: 0.09, sound: "iron" },
  hydrant: { energy: 24, weight: 0.12, sound: "iron" },
  rack: { energy: 6, weight: 0.03, sound: "iron" },
  bicycle: { energy: 0.4, weight: 0.014, sound: "iron" },
  shelter: { energy: 30, weight: 0.25, sound: "glass" },
  chair: { energy: 0.15, weight: 0.006, sound: "wood" },
  grill: { energy: 0.6, weight: 0.04, sound: "iron" },
  pots: { energy: 0.8, weight: 0.04, sound: "hollow" },
  bistro: { energy: 0.7, weight: 0.02, sound: "iron" },
  stall: { energy: 4, weight: 0.09, sound: "wood" },
  tyres: { energy: 0.4, weight: 0.03, sound: "hollow" },
  net: { energy: 2, weight: 0.03, sound: "wire" },
  goal: { energy: 5, weight: 0.12, sound: "wire" },
  bed: { energy: 7, weight: 0.12, sound: "wood" },
  // Tall things, which fall over their foot. A street lamp shears off its bolts, as it is made to.
  lamp: { energy: 32, weight: 0.17, sound: "iron" },
  signal: { energy: 24, weight: 0.12, sound: "iron" },
  pole: { energy: 700, weight: 0.4, sound: "wood", dents: 40 },
  mast: { energy: 34, weight: 0.3, sound: "iron" },
  hoop: { energy: 14, weight: 0.09, sound: "iron" },
  // Masonry, for each stretch between two joints.
  blocks: { energy: 32, weight: 0.35, sound: "stone" },
  lowWall: { energy: 22, weight: 0.3, sound: "stone" },
  // Larger things, which fall apart.
  frame: { energy: 34, weight: 0.3, sound: "iron" },
  toy: { energy: 10, weight: 0.1, sound: "hollow" },
  slab: { energy: 26, weight: 0.4, sound: "stone" },
  roof: { energy: 34, weight: 0.3, sound: "wood" },
  bleacher: { energy: 32, weight: 0.32, sound: "iron" },
  dock: { energy: 4, weight: 0.05, sound: "iron" },
  kiosk: { energy: 14, weight: 0.12, sound: "hollow" },
  rental: { energy: 0.8, weight: 0.024, sound: "iron" },
  barrier: { energy: 1.2, weight: 0.03, sound: "wire" },
  pump: { energy: 16, weight: 0.18, sound: "iron" },
  bollard: { energy: 26, weight: 0.06, sound: "iron" },
  // What hangs on a house, which itself takes the blow.
  pane: { energy: 3, weight: 0.02, sound: "glass" },
  door: { energy: 60, weight: 0.05, sound: "wood", dents: 14 },
  railing: { energy: 8, weight: 0.04, sound: "iron" },
  column: { energy: 14, weight: 0.05, sound: "iron" },
  pathLamp: { energy: 12, weight: 0.06, sound: "iron" },
} as const satisfies Record<string, Strength>;
export type Stuff = keyof typeof strengths;

/** The slowest speed at which a car of so many tonnes breaks it, in metres per second. */
export const breaksAt = ({ energy }: Pick<Strength, "energy">, mass: number) => Math.sqrt((2 * energy) / mass);
/** The speed that breaking it takes from a car. */
export function slowedBy({ energy, weight }: Strength, mass: number, pace: number) {
  const left = Math.sqrt(Math.max(0, pace * pace - (2 * energy) / mass));
  return pace - (left * mass) / (mass + weight);
}

/** Something that gave way: the panels between two places, or the place of a thing twice. */
export type Broken = {
  frail: Frail;
  from: Point;
  to: Point;
  /** Where the car met it, how hard, and how the car moved. */
  at: Point;
  hard: number;
  by: Body;
  /** It only gave way a little, and still stands. */
  dented?: boolean;
};
/** Things of one kind that give way, and who takes them out of the picture. */
export type Frail = {
  stuff: Stuff;
  /** How tall it stands. A camera looks over what is low. */
  tall: number;
  /** Metres from post to post. What has none breaks as a whole. */
  bay?: number;
  /** All walls and posts with this record are one thing and go together. */
  whole?: boolean;
  /** Whether it is there at this time of year, and was not taken along by something else. */
  standing?: () => boolean;
  fell: (one: Broken) => void;
};
/** How many panels stand between the ends of a barrier of this length. */
export const baysIn = (length: number, bay: number) => Math.max(1, Math.round(length / bay));
/** One and the same record for all things of a kind and about a height. */
export function frailKinds(make: (stuff: Stuff, tall: number) => Frail) {
  const known = new Map<string, Frail>();
  return (stuff: Stuff, height: number) => {
    const tall = Math.round(height * 5) / 5,
      key = stuff + tall;
    if (!known.has(key)) known.set(key, make(stuff, tall));
    return known.get(key)!;
  };
}
