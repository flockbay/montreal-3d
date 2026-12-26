import type { Sight } from "./sight.ts";

// Metres along each side of the squares in which parked cars are looked at together.
const side = 64;
// How far a car reaches around its middle, and one on its way until the lists are sorted again.
const reach = 3,
  roaming = 12;

/**
 * The most cars that can stand within each distance of anyone, or a little more: those in the
 * squares around, and some that drive by.
 */
export function crowded(cars: readonly (readonly number[])[], limits: number[]) {
  const squares = new Map<number, number>();
  const row = 4096;
  for (const [x, z] of cars) {
    const key = Math.floor(x / side) * row + Math.floor(z / side);
    squares.set(key, (squares.get(key) ?? 0) + 1);
  }
  return limits.map((limit) => {
    const steps = Math.ceil(limit / side);
    if (steps * 2 + 1 > 20) return cars.length;
    let most = 0;
    for (const key of squares.keys()) {
      let here = 0;
      for (let a = -steps; a <= steps; a++)
        for (let b = -steps; b <= steps; b++) here += squares.get(key + a * row + b) ?? 0;
      most = Math.max(most, here);
    }
    return Math.min(cars.length, most + 100);
  });
}

type Awake = { has(car: number): boolean };
type List = { cars: Int32Array; count: number };
const put = (list: List, car: number) => void (list.cars[list.count++] = car);

/**
 * Sorts cars into levels by their distance from the eye, and in each level into those on their
 * way, the resting ones in sight, and the others, which only cast shadows: those `beside` the
 * viewer, and the `rest`. `rows` holds eight numbers for each car, of which the first four are its
 * place and heading.
 */
export function carLists(rows: Float32Array, limits: number[]) {
  const many = rows.length / 8;
  const list = (): List => ({ cars: new Int32Array(many), count: 0 });
  const levels = limits.map(() => ({ going: list(), seen: list(), beside: list(), rest: list() }));
  const far = limits.map((l) => l * l);
  // Cars that left their place are looked at one by one from then on.
  const strayed = new Uint8Array(many),
    strays: number[] = [];
  const squares = new Map<string, number[]>();
  for (let n = 0; n < many; n++) {
    const key = Math.floor(rows[n * 8] / side) + "," + Math.floor(rows[n * 8 + 2] / side);
    const cars = squares.get(key);
    if (cars) cars.push(n);
    else squares.set(key, [n]);
  }
  // The middle of each square and the furthest that a car in it lies from there.
  const balls = [...squares.values()].map((cars) => {
    const middle = [0, 1, 2].map((k) => {
      const at = cars.map((n) => rows[n * 8 + k]);
      return (Math.min(...at) + Math.max(...at)) / 2;
    });
    const around = Math.max(...cars.map((n) => Math.hypot(...middle.map((m, k) => rows[n * 8 + k] - m))));
    return { cars, x: middle[0], y: middle[1], z: middle[2], around };
  });
  return {
    levels,
    /** A car leaves the place where it was parked. */
    stray(car: number) {
      if (strayed[car]) return;
      strayed[car] = 1;
      strays.push(car);
    },
    /**
     * Those out of sight are kept as far as `casting` metres, and count as beside the viewer up to
     * `close` metres. The `driven` car always counts as close. The one drawn `apart` is never in sight.
     */
    sort(
      eye: { x: number; y: number; z: number },
      sight: Pick<Sight, "sees">,
      awake: Awake,
      driven: number,
      hidden: ((x: number, z: number, heading: number) => boolean) | undefined,
      casting: number,
      close: number,
      apart = -1,
    ) {
      for (const { going, seen, beside, rest } of levels)
        going.count = seen.count = beside.count = rest.count = 0;
      const { x: ex, y: ey, z: ez } = eye;
      const cast = casting * casting,
        near = close * close;
      // `known` says that the whole square is out of sight.
      const one = (n: number, known: boolean) => {
        const i = n * 8,
          x = rows[i],
          y = rows[i + 1],
          z = rows[i + 2];
        const d = (x - ex) * (x - ex) + (y - ey) * (y - ey) + (z - ez) * (z - ez);
        // The driver looks at their own car all the time, from wherever the camera hangs.
        let level = 0;
        if (n !== driven) while (level < far.length && d >= far[level]) level++;
        if (level === far.length || (d < 900 && hidden?.(x, z, rows[i + 3]))) return;
        if (n === apart) put(levels[level].beside, n);
        else if (awake.has(n)) {
          // They cast no shadow into the maps, and may soon come into sight.
          if (n === driven || sight.sees(x, y, z, roaming)) put(levels[level].going, n);
        } else if (!known && sight.sees(x, y, z, reach)) put(levels[level].seen, n);
        else if (d < cast) put(d < near ? levels[level].beside : levels[level].rest, n);
      };
      for (const n of strays) one(n, false);
      for (const { cars, x, y, z, around } of balls) {
        const away = Math.sqrt((x - ex) * (x - ex) + (z - ez) * (z - ez)) - around;
        if (away > limits[limits.length - 1]) continue;
        const known = !sight.sees(x, y, z, around + reach);
        if (known && away > casting) continue;
        for (const n of cars) if (!strayed[n]) one(n, known);
      }
    },
  };
}
