import * as T from "three";

/**
 * The places and tints of a repeated shape in fewer numbers, for as long as nobody draws it: a place
 * without what it shares with most others, and a tint as its number in a list. Nothing is rounded.
 */
export type Folded = {
  /** One place after the other, with as many numbers as `held` has. */
  places: Float32Array;
  /** Which of the sixteen numbers of a place are there. */
  held: number[];
  tints?: { all: Float32Array; which: Uint8Array | Uint16Array | Uint32Array };
};
// What stands upright, whichever way it faces, and what leans as well.
const upright = [0, 2, 5, 8, 10, 12, 13, 14],
  leaning = [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14],
  whole = Array.from({ length: 16 }, (_, k) => k);
const plain = new T.Matrix4().elements;

export function folded(places: ArrayLike<number>, tints?: ArrayLike<number>): Folded {
  const same = (held: number[]) => {
    const others = whole.filter((k) => !held.includes(k));
    for (let i = 0; i < places.length; i += 16) for (const k of others) if (places[i + k] !== plain[k]) return false;
    return true;
  };
  const held = [upright, leaning].find(same) ?? whole,
    count = places.length / 16,
    short = new Float32Array(count * held.length);
  for (let i = 0; i < count; i++) for (let k = 0; k < held.length; k++) short[i * held.length + k] = places[16 * i + held[k]];
  if (!tints) return { places: short, held };
  const known = new Map<string, number>(),
    all: number[] = [];
  const which = Array.from({ length: tints.length / 3 }, (_, i) => {
    const tint = [tints[3 * i], tints[3 * i + 1], tints[3 * i + 2]],
      key = tint.join();
    let at = known.get(key);
    if (at === undefined) {
      known.set(key, (at = known.size));
      all.push(...tint);
    }
    return at;
  });
  const List = known.size <= 256 ? Uint8Array : known.size <= 65536 ? Uint16Array : Uint32Array;
  return { places: short, held, tints: { all: Float32Array.from(all), which: List.from(which) } };
}

/** An attribute whose numbers are written out when someone first asks for them, as the graphics chip does. */
function later(count: number, size: number, open: () => Float32Array) {
  const attribute = new T.InstancedBufferAttribute(new Float32Array(0), size);
  Object.assign(attribute, { count });
  Object.defineProperty(attribute, "array", {
    configurable: true,
    get() {
      return (this.array = open());
    },
    set(value) {
      Object.defineProperty(this, "array", { value, writable: true, configurable: true, enumerable: true });
    },
  });
  return attribute;
}
/** Writes out some of the places, from the `at`th place of a list on. */
export function writePlaces({ places, held }: Folded, from: number, count: number, into: Float32Array, at = 0) {
  const many = held.length;
  for (let i = 0; i < count; i++) {
    const to = 16 * (at + i),
      own = many * (from + i);
    for (let k = 0; k < 16; k++) into[to + k] = plain[k];
    for (let k = 0; k < many; k++) into[to + held[k]] = places[own + k];
  }
  return into;
}
type Tints = NonNullable<Folded["tints"]>;
export function writeTints({ all, which }: Tints, from: number, count: number, into: Float32Array, at = 0) {
  for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) into[3 * (at + i) + k] = all[3 * which[from + i] + k];
  return into;
}
export function placesOf(folded: Folded) {
  const count = folded.places.length / folded.held.length;
  return later(count, 16, () => writePlaces(folded, 0, count, new Float32Array(count * 16)));
}
export const tintsOf = (tints: Tints) =>
  later(tints.which.length, 3, () => writeTints(tints, 0, tints.which.length, new Float32Array(tints.which.length * 3)));
