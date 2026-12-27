/** A number from 0 to 1 that always belongs to the same place. */
export const luckOf = (x: number, z: number) =>
  Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
