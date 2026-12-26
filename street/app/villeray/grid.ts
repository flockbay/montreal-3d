import type { Point } from "./geo.ts";

/** Metres between two heights of the ground. */
export const step = 8;
/**
 * Heights of the ground in centimetres, row after row from the north-west. Without a `middle` the
 * grid lies around the origin, and without `cells` it is as wide and as deep as an area.
 */
export type Heights = number[] & { middle?: Point; cells?: Point };
const origin: Point = [0, 0],
  area: Point = [512, 448];
export const middleOf = (heights: Heights) => heights.middle ?? origin;
/** How many cells there are from west to east, and from north to south. */
export const cellsOf = (heights: Heights) => heights.cells ?? area;
/** The middle of the ground that a grid covers and its size, in metres. */
export const boxOf = (heights: Heights): [x: number, z: number, wide: number, deep: number] => {
  const [x, z] = middleOf(heights),
    [columns, rows] = cellsOf(heights);
  return [x, z, columns * step, rows * step];
};
/** Whether a place lies on that ground, at least `margin` metres from its edge. */
export function covers(heights: Heights, x: number, z: number, margin = 0) {
  const [u, v, wide, deep] = boxOf(heights);
  return Math.abs(x - u) < wide / 2 - margin && Math.abs(z - v) < deep / 2 - margin;
}
