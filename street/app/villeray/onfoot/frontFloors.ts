import * as T from "three";
import { frontageFrame, strides, type Drawing } from "../facades.ts";

/** A level piece of floor: its height, its underside, and its corners as x and z in turn. */
export type Floor = number[];

/** The treads, porches and balconies of these fronts that someone can stand on. */
export function frontFloors(
  drawings: Drawing[],
  ground: (x: number, z: number) => number,
): Floor[] {
  const p = new T.Vector3();
  return drawings.flatMap((d) => {
    const frame = frontageFrame(d, ground((d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2));
    const floor = (top: number, under: number, corners: [x: number, z: number][]): Floor => {
      const high = p.set(0, top, 0).applyMatrix4(frame).y;
      return [
        high,
        high + under - top,
        ...corners.flatMap(([x, z]) => {
          p.set(x, 0, z).applyMatrix4(frame);
          return [p.x, p.z];
        }),
      ].map((v) => Math.round(v * 1000) / 1000);
    };
    const treads = strides(d).map(({ a, b }) => {
      const top = b[0][1] + (a[0][1] - b[0][1]) * 0.52;
      return floor(
        top,
        top - 0.12,
        [a[0], a[1], b[1], b[0]].map(([x, , z]) => [x, z]),
      );
    });
    const decks = d.boxes.flatMap(([x, y, z, w, h, depth, , tilt, turn, , roll]) => {
      const top = y + h / 2;
      // The steps of a porch are as narrow as a sill, and lie further out.
      const narrow = depth < 0.45 && (depth < 0.22 || w < 0.7 || h > 0.25 || top > 2);
      if (tilt || turn || roll || w < 0.5 || narrow || z + depth / 2 < 0.4 || top < 0.05 || top > 14)
        return [];
      const [l, r, n, f] = [x - w / 2, x + w / 2, z - depth / 2, z + depth / 2];
      return [floor(top, y - h / 2, [[l, n], [r, n], [r, f], [l, f]])];
    });
    return [...treads, ...decks];
  });
}
