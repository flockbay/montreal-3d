import * as T from "three";
import type { Stretch } from "../landmarks/kit.ts";
import type { Barrier, Breakables, Breaker } from "./breaking.ts";
import type { Wall } from "./obstacles.ts";
import { blank, rewrite } from "./patch.ts";

/** A stretch of a fence that is part of a model: where it stands, how tall it is and what it is made of. */
export type SiteFence = { key: string; line: [number, number, number, number]; tall: number; stuff: "iron" | "boards" };
/** A stretch is known by its model and its place in the plan of it. */
export const stretchKey = (site: number, { a, b }: Pick<Stretch, "a" | "b">) => [site, ...a, ...b].map((v) => Math.round(v * 100)).join();

type Numbers = Record<string, { array: Float32Array; size: number }>;
/** A stretch as it is in one of the models of a building: its corners there and their numbers. */
type Drawn = { mesh: T.Mesh; first: number; many: number; numbers: Numbers };

/** The iron and wooden fences that are part of the models of churches and public buildings. */
export function siteFences() {
  const drawn = new Map<string, Drawn[]>(),
    gone = new Set<string>();
  const hide = ({ mesh, first, many }: Drawn) => blank(mesh.geometry.attributes.position as T.BufferAttribute, first, many);
  /** Some of its corners as a shape in the world. */
  function shapeOf({ mesh, numbers, many }: Drawn, which: (x: number, z: number) => boolean) {
    const { array: at } = numbers.position,
      kept: number[] = [],
      p = new T.Vector3();
    for (let i = 0; i < many; i += 3) {
      p.set(0, 0, 0);
      for (let k = 0; k < 9; k++) p.setComponent(k % 3, p.getComponent(k % 3) + at[3 * i + k] / 3);
      p.applyMatrix4(mesh.matrixWorld);
      if (which(p.x, p.z)) kept.push(i, i + 1, i + 2);
    }
    if (!kept.length) return;
    const shape = new T.BufferGeometry();
    for (const [name, { array, size }] of Object.entries(numbers)) {
      const some = new Float32Array(kept.length * size);
      kept.forEach((from, i) => some.set(array.subarray(from * size, (from + 1) * size), i * size));
      shape.setAttribute(name, new T.BufferAttribute(some, size));
    }
    return shape.applyMatrix4(mesh.matrixWorld);
  }
  const shown = (key: string) => drawn.get(key)?.find(({ mesh }) => mesh.visible) ?? drawn.get(key)?.[0];
  return {
    /** Notes where the fences are in a model of a building, before its numbers go to the graphics chip. */
    watch(site: number, mesh: T.Mesh) {
      const { attributes, userData } = mesh.geometry;
      const stretches = userData.fences as Stretch[] | undefined;
      if (!stretches?.length) return;
      for (const stretch of stretches) {
        const { first, many } = stretch,
          key = stretchKey(site, stretch);
        const numbers = Object.fromEntries(
          Object.entries(attributes).map(([name, a]) => {
            // The fourth number of a normal only fills up a word.
            const size = name === "normal" ? 3 : a.itemSize;
            const array = Float32Array.from({ length: many * size }, (_, i) => a.getComponent(first + Math.floor(i / size), i % size));
            return [name, { array, size }];
          }),
        );
        const one: Drawn = { mesh, first, many, numbers };
        drawn.set(key, [...(drawn.get(key) ?? []), one]);
        if (gone.has(key)) hide(one);
      }
      // Damage survives a change of detail, but only live meshes need a copy of each fence.
      const release = () => {
        mesh.geometry.removeEventListener("dispose", release);
        for (const stretch of stretches) {
          const key = stretchKey(site, stretch);
          const kept = drawn.get(key)?.filter((part) => part.mesh !== mesh);
          if (kept?.length) drawn.set(key, kept);
          else drawn.delete(key);
        }
      };
      mesh.geometry.addEventListener("dispose", release);
    },
    /** What is needed to draw their pieces, once one of them is there. */
    breakables(): Breakables | undefined {
      const [some] = drawn.values();
      const shape = some && shapeOf(some[0], () => true);
      return shape && { samples: [{ material: some[0].mesh.material as T.Material, shape }] };
    },
    walls: (all: readonly SiteFence[], breaker: Breaker) =>
      all.map(({ key, line, tall, stuff }): Wall => {
        const [ax, az, bx, bz] = line,
          long = Math.hypot(bx - ax, bz - az);
        const barrier: Barrier = {
          a: [ax, az],
          b: [bx, bz],
          stuff,
          bay: long,
          parts(from, to) {
            const one = shown(key);
            const shape =
              one &&
              shapeOf(one, (x, z) => {
                const u = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / long;
                return u >= from - (from ? 0 : 1) && u < to + (to < long ? 0 : 1);
              });
            return shape ? [{ material: one.mesh.material as T.Material, shape }] : [];
          },
          show(on) {
            if (on) gone.delete(key);
            else gone.add(key);
            for (const one of drawn.get(key) ?? [])
              if (on) rewrite(one.mesh.geometry.attributes.position as T.BufferAttribute, one.first, one.numbers.position.array);
              else hide(one);
          },
        };
        return [...line, { stuff, tall, bay: long, fell: (one) => void breaker.tear(barrier, one) }];
      }),
  };
}
export type SiteFences = ReturnType<typeof siteFences>;
