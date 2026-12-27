import { ringBounds } from "../geo.ts";
import type { StreetsHere } from "./bustle.ts";
import type { Works } from "./streets.ts";

// Traffic reaches 300 m around the player. After moving 200 m there are still
// 140 m in hand while the next lanes and sidewalks are laid out.
const reach = 640;
export const leavesCentre = (centre: { x: number; z: number }, x: number, z: number) =>
  Math.hypot(x - centre.x, z - centre.z) >= 200;

/** Keeps whole streets through the square, including those whose ends are both outside. */
export function streetsAround(city: StreetsHere, works: Works | undefined, x: number, z: number) {
  const kept: number[] = [];
  const axes = city.axes.filter(([points], index) => {
    const [west, north, east, south] = ringBounds([points]);
    if (west > x + reach || east < x - reach || north > z + reach || south < z - reach) return false;
    kept.push(index);
    return true;
  });
  // Signals and stops at the far end of a block may stand beyond the square.
  const near = ([u, v]: readonly number[]) => Math.abs(u - x) < reach + 160 && Math.abs(v - z) < reach + 160;
  const plan: StreetsHere = {
    ...city,
    axes,
    beside: city.beside && kept.map((index) => city.beside![index]),
    signals: city.signals.filter(near),
    stops: city.stops.filter(near),
    buses: city.buses.filter(near),
  };
  const local: Works | undefined = works && {
    takes: works.takes,
    at: (axis) => works.at(kept[axis]),
    shut: (axis, way) => works.shut(kept[axis], way),
    barred: (axis, side) => works.barred(kept[axis], side),
  };
  return { plan, works: local };
}
