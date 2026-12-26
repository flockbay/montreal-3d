import type { BufferAttribute } from "three";

type Numbers = Float32Array | Uint16Array | Uint8Array | Int16Array;
/**
 * Changes a stretch of an attribute that may live on the graphics chip alone. three.js wants an array of
 * the full length to send a part of it, so a borrowed one carries the new numbers there.
 */
export function rewrite(attribute: BufferAttribute, from: number, values: ArrayLike<number>) {
  const { itemSize } = attribute;
  const held = attribute as BufferAttribute & { array: Numbers | null };
  if (!held.array) held.array = new Float32Array(attribute.count * itemSize);
  held.array.set(values, from * itemSize);
  attribute.addUpdateRange(from * itemSize, values.length);
  attribute.needsUpdate = true;
}
/** Takes points out of the picture: they fall together under the ground, where they cover nothing. */
export const blank = (attribute: BufferAttribute, from: number, many: number) => {
  const nowhere = new Float32Array(many * attribute.itemSize);
  for (let i = 1; i < nowhere.length; i += attribute.itemSize) nowhere[i] = -50;
  rewrite(attribute, from, nowhere);
};
