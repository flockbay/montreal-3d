import * as T from "three";
import { rounds, type Body } from "./car.ts";
import { rewrite } from "./patch.ts";
import { squash } from "./timber.ts";

/** The bushes and flowers of one mesh: their matrices, and the box on the ground that holds them. */
type Bed = { mesh: T.InstancedMesh; places: Float32Array; box: [x0: number, z0: number, x1: number, z1: number] };
/** How one gives way, and the height of the ground that it stands on. */
type Pressed = { way: ReturnType<typeof squash>; foot: number };

const keyOf = (x: number, z: number) => Math.round(x * 100) + "," + Math.round(z * 100);

/** The bushes and flowers before the homes, which bend under a car. They come and go with the fronts. */
export function frontShrubs() {
  const beds = new Map<T.InstancedMesh, Bed>(),
    pressed = new Map<string, Pressed>(),
    moving = new Set<string>();
  const place = new T.Matrix4(),
    press = new T.Matrix4(),
    axis = new T.Vector3();
  function show({ mesh, places }: Bed, i: number, how?: Pressed) {
    const at = i * 16;
    place.fromArray(places, at);
    if (how) {
      const [x, z] = [places[at + 12], places[at + 14]],
        { way, foot } = how,
        [u, w] = way.lean,
        angle = Math.hypot(u, w);
      place.elements[12] = place.elements[14] = 0;
      place.elements[13] -= foot;
      press.makeScale(way.wide, way.tall, way.wide);
      place.premultiply(press);
      if (angle) place.premultiply(press.makeRotationAxis(axis.set(u / angle, 0, w / angle), angle));
      place.premultiply(press.makeTranslation(x, foot, z));
    }
    rewrite(mesh.instanceMatrix, i, place.elements);
  }
  /** Draws the bushes of these places as they are now. */
  function refresh(which: (key: string) => boolean) {
    for (const bed of beds.values())
      for (let i = 0; i < bed.places.length; i += 16) {
        const key = keyOf(bed.places[i + 12], bed.places[i + 14]);
        if (which(key)) show(bed, i / 16, pressed.get(key));
      }
  }
  return {
    /** Keeps an eye on a mesh of bushes, before its numbers go to the graphics chip. Those that lie down do so at once. */
    watch(mesh: T.InstancedMesh) {
      const places = Float32Array.from(mesh.instanceMatrix.array),
        box: Bed["box"] = [Infinity, Infinity, -Infinity, -Infinity],
        bed = { mesh, places, box };
      for (let i = 0; i < places.length; i += 16) {
        const [x, z] = [places[i + 12], places[i + 14]],
          how = pressed.get(keyOf(x, z));
        box[0] = Math.min(box[0], x);
        box[1] = Math.min(box[1], z);
        box[2] = Math.max(box[2], x);
        box[3] = Math.max(box[3], z);
        if (how) show(bed, i / 16, how);
      }
      beds.set(mesh, bed);
      mesh.addEventListener("dispose", () => beds.delete(mesh));
    },
    /** Those a car touches now for the first time, by their places and how wide they are. */
    struck(b: Body, ground: (x: number, z: number) => number): [x: number, foot: number, z: number, wide: number][] {
      const found: [number, number, number, number][] = [];
      if (Math.hypot(b.vx, b.vz) < 0.6) return found;
      const spots = rounds(b),
        reach = b.long + 1;
      for (const { places, box } of beds.values()) {
        if (b.x < box[0] - reach || b.x > box[2] + reach || b.z < box[1] - reach || b.z > box[3] + reach) continue;
        for (let i = 0; i < places.length; i += 16) {
          const [x, z] = [places[i + 12], places[i + 14]];
          if (Math.abs(x - b.x) > reach || Math.abs(z - b.z) > reach) continue;
          const wide = Math.hypot(places[i], places[i + 1], places[i + 2]);
          if (!spots.some(([p, q]) => Math.hypot(p - x, q - z) < b.wide + wide * 0.3)) continue;
          const key = keyOf(x, z);
          if (pressed.has(key)) continue;
          const foot = ground(x, z);
          pressed.set(key, { way: squash(b), foot });
          moving.add(key);
          found.push([x, foot, z, wide]);
        }
      }
      return found;
    },
    /** Goes on for a moment. Says how many came to lie, or nothing while all is still. */
    advance(dt: number) {
      if (!moving.size) return;
      const now = new Set(moving);
      for (const key of now) if (!pressed.get(key)!.way.advance(dt)) moving.delete(key);
      refresh((key) => now.has(key));
      return now.size - moving.size;
    },
    /** All stand up again. Says whether any lay. */
    stand() {
      const lay = new Set(pressed.keys());
      pressed.clear();
      moving.clear();
      refresh((key) => lay.has(key));
      return lay.size > 0;
    },
  };
}
export type FrontShrubs = ReturnType<typeof frontShrubs>;
