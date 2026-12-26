import type { Driven } from "./driving/car.ts";
import type { Worn } from "./driving/dents.ts";
import type { View } from "./driving/follower.ts";
import type { CarSound } from "./driving/sound.ts";
import type { Point } from "./geo.ts";
import type { Stance } from "./keepsake.ts";
import type { Seen } from "./onfoot/over.ts";
import type { Area } from "./place.ts";
import type { Season } from "./seasons.ts";

/** Which way a camera looks that hangs behind someone. */
export type Hung<V> = { view: V; way: number; tilt: number; glance: number };
/** What a car looks like: its shape and paint as numbers of the fleet, and what crashes did to it. */
export type Look = { shape: number; paint: number; worn?: Worn };
/** How a car moves, apart from how it is built. */
export type Motion = Omit<Driven, "build" | "limp" | "crush" | "long" | "wide" | "mass" | "base">;
/**
 * Someone who comes out of the area beside this one, with all that goes along. Places are those of
 * the map they come to.
 */
export type Arrival = {
  /** Where they are, or where they take a car. */
  spot: Point;
  hour: number;
  still: boolean;
  season: Season;
  /** The keys that are held down. */
  keys: Set<string>;
  sound?: CarSound;
  car?: { look: Look; motion: Motion; camera: Hung<View> };
  foot?: { heading: number; camera: Hung<Seen> };
  /** For whoever only looks about at eye level. */
  stance?: Stance;
};
export type Departure = { area: Area; arrival: Arrival };

/** The motion of a car, on a map that lies so much aside. */
export function motionOf({ build, limp, crush, long, wide, mass, base, ...rest }: Driven, [u, v]: Point): Motion {
  return structuredClone({ ...rest, x: rest.x + u, z: rest.z + v });
}
/** Keeps up with what is held down while nobody else listens. */
export function heldMeanwhile(keys: Set<string>, window: EventTarget, signal: AbortSignal) {
  window.addEventListener("keydown", (e) => void ((e as KeyboardEvent).metaKey || keys.add((e as KeyboardEvent).key.toLowerCase())), { signal });
  window.addEventListener("keyup", (e) => void keys.delete((e as KeyboardEvent).key.toLowerCase()), { signal });
  window.addEventListener("blur", () => keys.clear(), { signal });
}
