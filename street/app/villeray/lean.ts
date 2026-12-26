import * as T from "three";
import { sent } from "./uploads.ts";

/** Corners up to which two bytes tell them apart. */
const short = 65535;
/** An index in as few bytes as the number of corners allows. */
export const listed = (index: ArrayLike<number>, corners: number) =>
  corners <= short ? Uint16Array.from(index) : Uint32Array.from(index);

/**
 * Keeps every corner of a shape without an index once, where neighbours share all there is to
 * know of it. Triangles stay as they are and in their order.
 */
export function welded(g: T.BufferGeometry) {
  const all = Object.values(g.attributes) as T.BufferAttribute[],
    { count } = g.attributes.position;
  const bytes = all.map(({ array }) => new Uint8Array(array.buffer, array.byteOffset, array.byteLength)),
    wide = bytes.map((b) => b.length / count);
  // An open table twice as large as it can fill, with numbers of corners from 1 up.
  const room = 2 ** Math.ceil(Math.log2(count * 2)),
    table = new Uint32Array(room),
    index = new Uint32Array(count),
    from = new Uint32Array(count);
  const same = (a: number, b: number) =>
    bytes.every((list, n) => {
      for (let k = 0; k < wide[n]; k++) if (list[a * wide[n] + k] !== list[b * wide[n] + k]) return false;
      return true;
    });
  let kept = 0;
  for (let i = 0; i < count; i++) {
    let hash = 2166136261;
    bytes.forEach((list, n) => {
      for (let k = i * wide[n], end = k + wide[n]; k < end; k++) hash = Math.imul(hash ^ list[k], 16777619);
    });
    let at = (hash ^ (hash >>> 15)) & (room - 1);
    while (table[at] && !same(from[table[at] - 1], i)) at = (at + 1) & (room - 1);
    if (!table[at]) {
      from[kept] = i;
      table[at] = ++kept;
    }
    index[i] = table[at] - 1;
  }
  for (const a of all) {
    const { array, itemSize } = a;
    const own = new (array.constructor as new (n: number) => typeof array)(kept * itemSize);
    for (let i = 0; i < kept; i++) for (let k = 0; k < itemSize; k++) own[i * itemSize + k] = array[from[i] * itemSize + k];
    Object.assign(a, { array: own, count: kept });
  }
  return g.setIndex(new T.BufferAttribute(listed(index, kept), 1));
}

const seen = new WeakSet<object>();
/** Fewer corners than this are not worth a second look. */
const least = 1000;
/**
 * Writes a shape that never changes in fewer bytes before the graphics chip gets it: directions in
 * two bytes each instead of four, which is finer than a hundredth of a degree, and corners by numbers as short as they can be.
 */
export function trimmed(g: T.BufferGeometry) {
  const { index, attributes } = g,
    { normal, position } = attributes;
  const fresh = (a: T.BufferAttribute | T.InterleavedBufferAttribute | null | undefined): a is T.BufferAttribute => {
    if (!(a instanceof T.BufferAttribute) || !a.array || a.usage !== T.StaticDrawUsage || seen.has(a) || sent(a)) return false;
    seen.add(a);
    return true;
  };
  if (!position || position.count < least || g instanceof T.InstancedBufferGeometry) return g;
  if (fresh(index) && index.array instanceof Uint32Array && position.count <= short)
    index.array = listed(index.array, position.count);
  if (fresh(normal) && normal.array instanceof Float32Array && normal.itemSize === 3) {
    const { array, count } = normal,
      short = new Int16Array(count * 4);
    for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) short[4 * i + k] = Math.round(array[3 * i + k] * 32767);
    Object.assign(normal, { array: short, itemSize: 4, normalized: true });
  }
  return g;
}
