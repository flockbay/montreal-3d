import * as T from "three";

// Numbers in no more room than they need: a phone has little of it.

/** Directions, with a byte for each part. */
export function directions(floats: ArrayLike<number>) {
  const n = floats.length / 3,
    bytes = new Int8Array(4 * n);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++) bytes[4 * i + k] = Math.round(floats[3 * i + k] * 127);
  return new T.BufferAttribute(bytes, 4, true);
}
/** Colours from 0 to 1, opaque. */
export function tints(floats: ArrayLike<number>) {
  const n = floats.length / 3,
    parts = new Uint16Array(4 * n);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++)
      parts[4 * i + k] = Math.round(T.MathUtils.clamp(floats[3 * i + k], 0, 1) * 65535);
    parts[4 * i + 3] = 65535;
  }
  return new T.BufferAttribute(parts, 4, true);
}
/** Numbers with three digits that matter. */
export const halves = (floats: ArrayLike<number>, size: number) =>
  new T.Float16BufferAttribute(Uint16Array.from(floats, T.DataUtils.toHalfFloat), size);

/**
 * Lets every two triangles that follow each other share the corners they have in common, given
 * as the numbers of each corner by name. The triangles keep their order.
 */
export function paired(columns: Record<string, ArrayLike<number>>, count: number) {
  const each = Object.values(columns).map((c) => [c, c.length / count] as const);
  const same = (a: number, b: number) => {
    for (const [c, size] of each)
      for (let k = 0; k < size; k++) if (c[a * size + k] !== c[b * size + k]) return false;
    return true;
  };
  const index = new Uint32Array(count),
    kept: number[] = [];
  for (let i = 0; i < count; i++) {
    const second = i % 6 > 2;
    let twin = -1;
    if (second)
      for (let j = i - (i % 6); j < i - (i % 3) && twin < 0; j++) if (same(j, i)) twin = index[j];
    index[i] = twin < 0 ? kept.push(i) - 1 : twin;
  }
  return {
    index,
    columns: Object.fromEntries(
      Object.entries(columns).map(([name, c]) => {
        const size = c.length / count,
          own = new Float32Array(kept.length * size);
        kept.forEach((from, to) => {
          for (let k = 0; k < size; k++) own[to * size + k] = c[from * size + k];
        });
        return [name, own];
      }),
    ),
  };
}
