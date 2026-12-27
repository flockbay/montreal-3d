import { driver } from "../onfoot/driver.ts";
import type { Person, Shape } from "./folk.ts";
import { turnBy, worn, type Moves, type Pose, type Worn } from "./moves.ts";
import { dice, outdoors, persona, type Persona } from "./persona.ts";

/** Who drives a car, which always is the same person: their shape, and the number that their looks follow from. */
export function driverOf(shapes: readonly Pick<Shape, "name">[], car: number) {
  const luck = dice(car + 1),
    all = outdoors(shapes, ["teen", "adult", "adult", "elder"], true);
  return { shape: all[Math.floor(luck() * all.length)], seed: Math.floor(luck() * 1e9) };
}

/** A car that someone drives: its number, its row in the fleet, and where in it the driver sits. */
export type Driven = { car: number; row: Float32Array; hips: readonly [number, number, number] };

/** Those at the wheel of the cars in the traffic, each seated in their own. */
export function drivers(moves: Moves, shapes: readonly Shape[]) {
  const sits = driver(moves),
    [neck, head] = ["Neck", "Head"].map(moves.bone);
  const bodies = new Map<number, Worn>();
  const known = new Map<number, { person: Person; still: Pose; seen: number }>();
  let frame = 0,
    clock = 0;
  function meet({ car, hips }: Driven) {
    const { shape, seed } = driverOf(shapes, car);
    // Nobody keeps a coat or a tuque on in a warm car.
    const { dress, sex }: Persona = persona(shapes, shape, seed, false);
    if (!bodies.has(shape)) bodies.set(shape, worn(moves, shapes[shape]));
    const own = bodies.get(shape)!,
      still = sits.pose(own, hips, 0, moves.pose(), sex === "f");
    const person: Person = { x: 0, y: 0, z: 0, heading: 0, shape, tall: 1, slope: [0, 0], within: true, pose: moves.pose(), own, dress: { ...dress, covered: false } };
    return { person, still, seen: 0 };
  }
  return {
    /** Everyone who drives now, moved along with their car. */
    advance(cars: Iterable<Driven>, dt: number): Person[] {
      frame++;
      clock += dt;
      const all: Person[] = [];
      for (const driven of cars) {
        const { car, row } = driven;
        const one = known.get(car) ?? meet(driven);
        known.set(car, one);
        one.seen = frame;
        const { person, still } = one,
          { pose } = person;
        pose.turns.set(still.turns);
        pose.seat.set(still.seat);
        // Now and then they look aside.
        const look = 0.5 * Math.sin(clock * 0.31 + car * 1.7) ** 5;
        for (const b of [neck, head]) turnBy(pose.turns, b * 4, 0, Math.sin(look / 2), 0, Math.cos(look / 2));
        sits.tip(pose, row[6], row[7]);
        [person.x, person.y, person.z, person.heading] = row;
        all.push(person);
      }
      for (const [car, { seen }] of known) if (seen !== frame) known.delete(car);
      return all;
    },
  };
}
