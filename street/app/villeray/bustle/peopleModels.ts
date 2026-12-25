import type { Move } from "./walkers.ts";

/** How many texels hold one corner, and how its numbers are scaled. */
export const texels = 3;
export const fine = 8000;
type Head<M extends string> = {
  people: {
    name: string;
    /** What someone of a street crew does, which decides the tool that they hold. */
    job?: string;
    /** Metres that a person moves in one round of a movement, and its seconds. */
    moves: Record<Exclude<M, "ride">, [number, number]>;
    /** Where each bone starts in the shape at rest. */
    joints: [number, number, number][];
  }[];
  bones: number;
  moves: Record<M, number>;
  levels: [rows: number, corners: number][][];
};

/** The people as they come from the bake: their shapes in three levels, and how their bones move. */
export function peopleModels<M extends string = Move>(packed: ArrayBuffer) {
  const size = new DataView(packed).getUint32(0, true);
  const head: Head<M> = JSON.parse(
    new TextDecoder().decode(new Uint8Array(packed, 4, size)),
  );
  const frames = Object.values<number>(head.moves).reduce((a, b) => a + b, 0);
  let at = 4 + size;
  const poses = new Uint16Array(
    packed,
    at,
    head.people.length * frames * head.bones * 12,
  );
  at += poses.byteLength;
  /** Numbers side by side, each less the one before. */
  const planes = (rows: number, fields: number) => {
    const steps = new Uint16Array(packed, at, rows * fields);
    at += steps.byteLength;
    return Array.from({ length: fields }, (_, f) => {
      const plane = new Int16Array(rows);
      let v = 0;
      for (let i = 0; i < rows; i++) plane[i] = v += steps[f * rows + i];
      return plane;
    });
  };
  const levels = head.levels.map((shapes) => {
    const count = Math.max(...shapes.map(([, corners]) => corners));
    const store = new Int16Array(shapes.length * count * texels * 4);
    shapes.forEach(([rows, corners], who) => {
      const fields = planes(rows, 12),
        [order] = planes(corners, 1);
      let k = who * count * texels * 4;
      for (let i = 0; i < corners; i++) {
        const row = order[i] & 0xffff;
        for (const field of fields) store[k++] = field[row];
      }
    });
    return { count, store };
  });
  let from = 0;
  const starts = Object.fromEntries(
    Object.entries<number>(head.moves).map(([move, n]) => [move, (from += n) - n]),
  ) as Record<M, number>;
  return {
    people: head.people,
    bones: head.bones,
    frames,
    /** The first frame of each movement, and how many it has. */
    starts,
    counts: head.moves,
    poses,
    levels,
  };
}
export type PeopleModels<M extends string = Move> = ReturnType<typeof peopleModels<M>>;

/** The two frames between which a movement stands, and how far from the first to the second. */
export function framesAt<M extends string>(
  { starts, counts }: Pick<PeopleModels<M>, "starts" | "counts">,
  move: M,
  /** Rounds of the movement so far. */
  rounds: number,
): [number, number, number] {
  const n = counts[move];
  const t = (((rounds % 1) + 1) % 1) * n,
    k = Math.min(n - 1, Math.floor(t));
  return [starts[move] + k, starts[move] + ((k + 1) % n), t - k];
}
