import { unpack, type Load } from "./freight.ts";
import type { Cut, Joiner, Patch } from "./facades.ts";
import type { Seen } from "./homes.ts";
import type { Observation } from "./observations.ts";
import type { Chunk } from "./outfit.ts";
import type { Portrait } from "./shopPortraits";
import { layout, type Layout } from "./landmarks/signs.ts";
import { crew } from "./tasks.ts";
import type { Cover } from "./skyline.ts";
import type { Sketch, TownFiles } from "./town.ts";
import * as T from "three";

export type MasonTasks = {
  /** Hands over one of the map files, or tells that it does not come. */
  file: (name: keyof TownFiles, bytes?: ArrayBuffer) => void;
  open: (
    records: Observation[],
    phone: boolean,
    origin: string,
  ) => {
    /** The blocks of buildings there are. */
    places: string[];
    homes: Sketch[];
    /** The borrowed drawings that have a shop at street level. */
    shops: Sketch[];
    /** The walls that borrow a drawing, by building and face. */
    guests: [building: number, face: number][];
  };
  /** Every front in outline, with what its paths and driveways cut out of the ground. */
  fronts: () => {
    load: Load;
    cuts: Cut[];
    hedges: [number, number, number][];
    walks: Patch[];
  };
  /** Buildings by block, plainly or with everything on them. */
  /** Stairs, porches and fences in a square of fronts, as lines on the ground. */
  solids: (x: number, z: number) => [number, number, number, number][];
  plain: (key: string) => Load;
  full: (key: string) => { load: Load; chunks: Chunk[]; cover: Cover };
  municipal: () => Load;
  /** A finer model of a landmark, by its place in the list, with the signs where the page has them. */
  monument: (site: number, level: number, signs: Layout) => Load;
  /** The details of the homes around a spot, and what they show of shops. */
  approach: (
    x: number,
    z: number,
    near: number,
  ) => { shops: Record<string, Portrait>; seen: [home: number, seen: Seen][] };
  /** The fronts of a square of 80 m. */
  frontsFull: (x: number, z: number) => { full: Load; plants: Load };
  frontsPlain: (x: number, z: number) => Load;
};
const names = ["district", "shops", "parks", "homes", "patterns", "roofs"] as const;
/** Makes the shapes of the buildings and their fronts outside the page's own thread. */
export function mason(
  files: TownFiles,
  records: Observation[],
  phone: boolean,
  signal: AbortSignal,
) {
  // A mason holds every drawing, which a phone can hardly spare. One without work goes home, and
  // the next task calls another.
  const { ask, first: opened } = crew<MasonTasks, ReturnType<MasonTasks["open"]>>(
    () => new Worker(new URL("./mason.worker.ts", import.meta.url), { type: "module" }),
    (ask) => {
      const built = ask("open", records, phone, location.origin);
      // Each file is read there while the others are still on their way.
      const handed = names.map(async (name) => ask("file", name, await files[name]));
      return Promise.all([built, ...handed]).then(([answer]) => answer);
    },
    phone ? 8000 : 60000,
    signal,
  );
  const join: Joiner = {
    async full(x, z) {
      const { full, plants } = await ask("frontsFull", x, z);
      return { full: unpack(full), plants: unpack(plants) };
    },
    plain: async (x, z) => unpack(await ask("frontsPlain", x, z)),
  };
  return {
    opened,
    join,
    fronts: ask("fronts").then(({ load, cuts, ...rest }) => ({
      ...rest,
      outlines: unpack(load),
      cuts: cuts.map(({ axis, span }) => ({
        axis: new T.Vector4().copy(axis),
        span: new T.Vector4().copy(span),
      })),
    })),
    solids: (x: number, z: number) => ask("solids", x, z),
    plain: (key: string) => ask("plain", key),
    full: (key: string) => ask("full", key),
    municipal: () => ask("municipal"),
    async monument(site: number, level: number) {
      const group = unpack(await ask("monument", site, level, layout()));
      return (group.children[0] as T.Mesh).geometry;
    },
    approach: (x: number, z: number, near: number) =>
      ask("approach", x, z, near),
  };
}
export type Mason = Awaited<ReturnType<typeof mason>>;
