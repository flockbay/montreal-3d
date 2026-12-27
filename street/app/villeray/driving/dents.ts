import { builds, type Build } from "./builds.ts";
import { faultless, kerbed, rough, wound, type Faults } from "./faults.ts";

/** How many points of a car are remembered along it, upwards and across. */
export const grid = { long: 12, tall: 4, wide: 6 } as const;
/** The furthest that a point can move, in metres, which is 127 in the record. */
export const most = 0.6;
/** How the records of all cars lie beside each other: so many across, in rows. */
export const abreast = 4;

/** A blow as the car feels it: ahead of its middle and to its right. */
export type Blow = {
  x: number;
  z: number;
  /** Which way it is pushed in, as long as 1. */
  dx: number;
  dz: number;
  /** The change of its speed, in metres per second, and how much of that this point took. */
  speed: number;
  share: number;
  /** Something as high as the car, unlike the bumper of another one. */
  flat: boolean;
  /** How thick a post was, or 0. */
  round: number;
};
/** What is left of a car. All but `crush` from 0 to 1. */
export type Harm = {
  total: number;
  front: number;
  /** Bent to its right side, from -1 to 1. */
  bent: number;
  /** Metres that its front, back, right and left are pushed in. */
  crush: Float32Array;
  /** What broke behind the metal. */
  faults: Faults;
};
/** The whole record of a car, to go along with it. */
export type Worn = { harm: Harm; points: Int8Array };
type Size = readonly [long: number, wide: number, tall: number];

const { long: I, tall: J, wide: K } = grid;
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

/** How far the front gives way at a change of speed. */
export const crumple = (speed: number) => clamp((speed - 1.2) * 0.05, 0, 0.56);

/**
 * The damage of up to so many cars. Each has a loose net of points around it, and a record of how
 * far each of them moved and how worn the paint is there.
 */
export function dents(cars: number) {
  const wide = I * abreast,
    deep = K * Math.ceil(cars / abreast);
  const data = new Int8Array(wide * J * deep * 4);
  /** The first number of a point in the picture of all records. */
  const at = (slot: number, i: number, j: number, k: number) =>
    4 * ((slot % abreast) * I + i + wide * (j + J * (Math.floor(slot / abreast) * K + k)));
  const records = new Map<number, { slot: number; harm: Harm }>();
  const free = Array.from({ length: cars }, (_, n) => cars - 1 - n);
  let version = 0,
    mended = 0;

  function record(car: number) {
    let r = records.get(car);
    if (!r) {
      if (!free.length)
        // Maps keep the order in which things came.
        for (const other of records.keys())
          if (other !== marks.keep) {
            marks.mend(other);
            break;
          }
      r = { slot: free.pop()!, harm: { total: 0, front: 0, bent: 0, crush: new Float32Array(4), faults: faultless() } };
    } else records.delete(car);
    records.set(car, r);
    return r;
  }
  function press(n: number, by: number, limit: number) {
    data[n] = clamp(data[n] + Math.round((by / most) * 127), Math.round((-limit / most) * 127), Math.round((limit / most) * 127));
  }
  const wear = (n: number, by: number) => {
    data[n] = Math.min(127, data[n] + Math.round(by * 127));
  };
  /** Works out from the points what the driving needs to know. */
  function weigh({ slot, harm }: { slot: number; harm: Harm }) {
    const face = (axis: number, sign: number, i: number | undefined, k: number | undefined) => {
      let sum = 0;
      const n = i === undefined ? I : K;
      for (let m = 0; m < n; m++)
        sum += sign * data[at(slot, i ?? m, 1, k ?? m) + axis];
      return Math.max(0, ((sum / n) * most) / 127) * 0.8;
    };
    harm.crush[0] = face(0, -1, I - 1, undefined);
    harm.crush[1] = face(0, 1, 0, undefined);
    harm.crush[2] = face(2, -1, undefined, K - 1);
    harm.crush[3] = face(2, 1, undefined, 0);
    const side = (k: number) => (-data[at(slot, I - 1, 1, k)] * most) / 127;
    const right = side(K - 1) + side(K - 2),
      left = side(0) + side(1);
    harm.front = clamp(harm.crush[0] / 0.3, 0, 1);
    harm.bent = clamp((right - left) * 1.6, -1, 1);
  }

  const marks = {
    data,
    at,
    /** Width, height and depth of the picture of all records. */
    size: [wide, J, deep] as const,
    /** A car whose record is never given to another one. */
    keep: -1,
    /** Grows with every change. */
    get version() {
      return version;
    },
    /** Grows when a record is given back, which may be of a car that rests. */
    get mended() {
      return mended;
    },
    /** The number of its record, from 1, or 0 without one. */
    row: (car: number) => (records.get(car)?.slot ?? -1) + 1,
    harm: (car: number): Harm | undefined => records.get(car)?.harm,
    any: () => records.size > 0,
    /** Every damaged car. */
    each: () => records.entries() as Iterable<[number, { harm: Harm }]>,
    hit(car: number, [long, half, tall]: Size, blow: Blow, build: Build = builds.sedan) {
      const { dx, dz, speed, share, flat, round } = blow;
      const deep = crumple(speed) * Math.min(1, share * 1.2) * (round ? 1.35 : 1);
      if (deep <= 0) return;
      const r = record(car),
        x = clamp(blow.x, -long, long),
        z = clamp(blow.z, -half, half);
      const along = Math.abs(dx),
        reach = 0.55 + deep * 1.7,
        spread = round ? 0.3 + round * 0.5 : 0.5;
      // A nose has room to fold. Behind a door sits somebody.
      const limitX = 0.08 + 0.44 * along,
        limitZ = 0.26;
      for (let k = 0; k < K; k++)
        for (let j = 0; j < J; j++)
          for (let i = 0; i < I; i++) {
            const px = ((i / (I - 1)) * 2 - 1) * long - x,
              pz = ((k / (K - 1)) * 2 - 1) * half - z,
              y = (j / (J - 1)) * tall;
            const inward = Math.max(0, px * dx + pz * dz),
              aside = px * dz - pz * dx;
            if (inward > 2.2) continue;
            const near = Math.exp(-((aside / spread) ** 2)),
              low = flat ? clamp(1.35 - y * 0.42, 0.3, 1) : clamp(1.75 - y * 1.15, 0.06, 1);
            const n = at(r.slot, i, j, k),
              pushed = deep * near * low * Math.max(0, 1 - inward / reach);
            press(n, pushed * dx, limitX);
            press(n + 2, pushed * dz, limitZ);
            // What is shoved together from the front rises behind it, and the edge sags.
            const fold = Math.exp(-(((inward - 0.75) / 0.42) ** 2)) * clamp((y - 0.4) * 2, 0, 1) * clamp(1.9 - y, 0, 1);
            press(n + 1, deep * near * along * (0.8 * fold - (inward < 0.2 && y < 0.3 ? 0.3 : 0)), 0.2);
            wear(n + 3, near * low * Math.exp(-inward / 0.32) * (0.2 + speed * 0.06) * share);
            // Glass above it cracks from the jolt.
            if (speed > 7 && y > 0.8 && y < 1.6)
              wear(n + 3, (speed - 5) * 0.075 * share * near * clamp(1 - inward / 2.2, 0, 1));
          }
      r.harm.total = Math.min(1, r.harm.total + Math.max(0, speed - 1.5) * 0.045 * share);
      weigh(r);
      wound(r.harm.faults, blow, [long, half], build);
      version++;
    },
    /** A wheel goes over a kerb at so many metres per second. */
    kerb(car: number, wheel: number, pace: number, build: Build) {
      if (Math.abs(pace) > rough) kerbed(record(car).harm.faults, wheel, pace, build);
    },
    /** Rubs off paint on a line along a side. */
    scrape(car: number, [long, half, tall]: Size, x0: number, z0: number, x1: number, z1: number, much: number) {
      if (much * 127 < 0.5) return;
      const r = record(car);
      const ex = x1 - x0,
        ez = z1 - z0,
        whole = ex * ex + ez * ez;
      for (let k = 0; k < K; k++)
        for (let i = 0; i < I; i++) {
          const px = ((i / (I - 1)) * 2 - 1) * long - x0,
            pz = ((k / (K - 1)) * 2 - 1) * half - z0;
          const t = whole ? clamp((px * ex + pz * ez) / whole, 0, 1) : 0;
          const away = Math.hypot(px - ex * t, pz - ez * t);
          if (away > 0.42) continue;
          for (let j = 0; j < J; j++) {
            const y = (j / (J - 1)) * tall;
            wear(at(r.slot, i, j, k) + 3, much * (1 - away / 0.42) * clamp(1.9 - y * 1.3, 0, 1));
          }
        }
      r.harm.total = Math.min(1, r.harm.total + much * 0.02);
      version++;
    },
    /** What there is to take along of a damaged car. */
    worn(car: number): Worn | undefined {
      const r = records.get(car);
      if (!r) return;
      const points = new Int8Array(I * J * K * 4);
      for (let k = 0; k < K; k++)
        for (let j = 0; j < J; j++) {
          const n = at(r.slot, 0, j, k);
          points.set(data.subarray(n, n + I * 4), (k * J + j) * I * 4);
        }
      return { harm: structuredClone(r.harm), points };
    },
    /** Gives a car the record that another one had. */
    wear(car: number, { harm, points }: Worn) {
      const r = record(car);
      Object.assign(r.harm, structuredClone(harm));
      for (let k = 0; k < K; k++)
        for (let j = 0; j < J; j++) {
          const n = (k * J + j) * I * 4;
          data.set(points.subarray(n, n + I * 4), at(r.slot, 0, j, k));
        }
      version++;
    },
    /** Makes a car whole. */
    mend(car: number) {
      const r = records.get(car);
      if (!r) return;
      mended++;
      records.delete(car);
      free.push(r.slot);
      r.harm.crush.fill(0);
      for (let k = 0; k < K; k++)
        for (let j = 0; j < J; j++) {
          const n = at(r.slot, 0, j, k);
          data.fill(0, n, n + I * 4);
        }
      version++;
    },
    mendAll() {
      for (const car of [...records.keys()]) this.mend(car);
    },
  };
  return marks;
}
export type Dents = ReturnType<typeof dents>;
