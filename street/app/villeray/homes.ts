import type { Drawing } from "./facades";
import { unpacked } from "./unpacked.ts";

// The small pieces of a home, which only matter close by.
export type Detail = Pick<
  Drawing,
  "boxes" | "rods" | "parts" | "path" | "paths" | "rampRails" | "plants"
>;
// Every home in outline. `squares` lists the files that hold the rest.
export type Outlines = {
  version: string;
  squares: string[];
  homes: Drawing[];
};
export type Details = [index: number, detail: Detail][];

// Metres along each side of one file of details.
export const square = 320;
export const squareOf = ({ a, b }: Pick<Drawing, "a" | "b">) =>
  [0, 1].map((i) => Math.floor((a[i] + b[i]) / 2 / square)).join("_");

const area = ([, , , w, h, depth]: Drawing["boxes"][number]) =>
  w * Math.max(h, depth);
const cm = (n: number) => Math.round(n * 100) / 100;

function detail({
  boxes,
  rods,
  parts,
  path,
  paths,
  rampRails,
  plants,
}: Drawing): Detail {
  return { boxes, rods, parts, path, paths, rampRails, plants };
}

/** Walls, panes, balconies, stairs and entry paths: what a home shows from afar. */
export function outline(d: Drawing): Drawing {
  const paths = [d.path ?? [], d.paths ?? []].flat();
  const large = new Set<number>();
  if (d.parts?.length)
    for (const [kind, from, to] of d.parts) {
      if (!["window", "door", "deck"].includes(kind) || from === to) continue;
      let best = from;
      for (let i = from; i < to; i++)
        if (area(d.boxes[i]) > area(d.boxes[best])) best = i;
      large.add(best);
    }
  else
    d.boxes.forEach((box, i) => {
      if (area(box) > 0.8) large.add(i);
    });
  for (const i of paths) large.delete(i);
  const rounded = [...large].map(
    (i) =>
      d.boxes[i].map((v) =>
        typeof v === "number" ? cm(v) : v,
      ) as Drawing["boxes"][number],
  );
  const shown: Drawing = {
    ...d,
    boxes: [...paths.map((i) => d.boxes[i]), ...rounded],
    rods: [],
    path: paths.length ? 0 : undefined,
    paths: paths.length > 1 ? paths.slice(1).map((_, i) => i + 1) : undefined,
  };
  delete shown.parts;
  delete shown.rampRails;
  delete shown.plants;
  return shown;
}

/** One light file with every home, and the details by square. */
export function divide(drawings: Drawing[], version: string) {
  const squares: Record<string, Details> = {};
  drawings.forEach((d, i) => (squares[squareOf(d)] ??= []).push([i, detail(d)]));
  const outlines: Outlines = {
    version,
    squares: Object.keys(squares),
    homes: drawings.map(outline),
  };
  return { outlines, squares };
}

export const complete = (d: Drawing, more: Detail): Drawing => ({
  ...d,
  ...detail(more as Drawing),
});

/** Fetches the details around a spot and adds them to the homes they belong to. */
export function surroundings(
  { version, squares, homes }: Outlines,
  arrived: () => void,
  signal: AbortSignal,
  load: (file: string) => Promise<Details> = async (file) => {
    const response = await fetch(file, { signal });
    if (!response.ok) throw Error("Missing " + file);
    return unpacked(response);
  },
) {
  const known = new Set(squares);
  const state = new Map<string, "loading" | "ready">();
  const within = (x: number, z: number, near: number) => {
    const found: string[] = [];
    const at = (v: number) => Math.floor(v / square);
    for (let i = at(x - near); i <= at(x + near); i++)
      for (let j = at(z - near); j <= at(z + near); j++)
        if (known.has(i + "_" + j)) found.push(i + "_" + j);
    return found;
  };
  return {
    approach(x: number, z: number, near: number) {
      for (const key of within(x, z, near)) {
        if (state.has(key)) continue;
        state.set(key, "loading");
        load(`/district/homes/${version}-${key}.bin`)
          .then((rows) => {
            for (const [i, more] of rows) Object.assign(homes[i], detail(more as Drawing));
            state.set(key, "ready");
            if (!signal.aborted) arrived();
          })
          // The next visit to this spot tries again.
          .catch(() => state.delete(key));
      }
    },
    ready: (x: number, z: number, near: number) =>
      within(x, z, near).every((key) => state.get(key) === "ready"),
  };
}
