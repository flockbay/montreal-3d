import type { Drawing, Sign } from "./facades";
import type { Closer, Portrait } from "./shopPortraits";
import type { SignLook } from "./facades";
import { unpacked } from "./unpacked.ts";

// The small pieces of a home, which only matter close by.
export type Detail = Pick<
  Drawing,
  "boxes" | "rods" | "parts" | "path" | "paths" | "rampRails" | "plants"
> & {
  // By number: what photos show close by of its shops, and the letters of their signs.
  shops?: [number, Closer][];
  looks?: [number, SignLook][];
};
// Every home in outline. `squares` lists the files that hold the rest.
export type Outlines = {
  version: string;
  squares: string[];
  homes: Drawing[];
};
export type Details = [index: number, detail: Detail][];
/** One file: the homes of a square, and the shops on its walls that no drawing covers. */
export type Square = { homes: Details; shops: Record<string, Portrait> };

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
}: Omit<Detail, "shops" | "looks">): Detail {
  return { boxes, rods, parts, path, paths, rampRails, plants };
}
function photographed({ fronts, signs }: Drawing): Pick<Detail, "shops" | "looks"> {
  const shops = (fronts ?? []).flatMap((f, i): [number, Closer][] => (f.closer ? [[i, f.closer]] : []));
  const looks = (signs ?? []).flatMap((s, i): [number, SignLook][] => (s[8] ? [[i, s[8]]] : []));
  return { ...(shops.length ? { shops } : {}), ...(looks.length ? { looks } : {}) };
}
/** What the photos show of the shops of a home, added to its own fronts and signs. */
export type Seen = Pick<Detail, "shops" | "looks">;
export function show(d: Drawing, more: Seen) {
  for (const [i, closer] of more.shops ?? []) d.fronts![i].closer = closer;
  for (const [i, look] of more.looks ?? []) d.signs![i][8] = look;
}
/** Adds the details to a home. Its fronts and signs stay the same objects, which others hold. */
function fill(d: Drawing, more: Detail) {
  Object.assign(d, detail(more));
  show(d, more);
  return d;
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
    ...(d.fronts ? { fronts: d.fronts.map(({ closer: _, ...front }) => front) } : {}),
    ...(d.signs ? { signs: d.signs.map((s) => (s[8] ? (s.slice(0, s[7] ? 8 : 7) as Sign) : s)) } : {}),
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
export function divide(
  drawings: Drawing[],
  version: string,
  stores: (Pick<Drawing, "a" | "b"> & { key: string })[] = [],
  portraits: Record<string, Portrait> = {},
) {
  const squares: Record<string, Square> = {};
  const at = (place: Pick<Drawing, "a" | "b">) =>
    (squares[squareOf(place)] ??= { homes: [], shops: {} });
  drawings.forEach((d, i) => at(d).homes.push([i, { ...detail(d), ...photographed(d) }]));
  for (const s of stores) if (portraits[s.key]) at(s).shops[s.key] = portraits[s.key];
  const outlines: Outlines = {
    version,
    squares: Object.keys(squares),
    homes: drawings.map(outline),
  };
  return { outlines, squares };
}

export const complete = (d: Drawing, more: Detail): Drawing =>
  fill(
    {
      ...d,
      ...(more.shops ? { fronts: d.fronts!.map((f) => ({ ...f })) } : {}),
      ...(more.looks ? { signs: d.signs!.map((s) => [...s] as Sign) } : {}),
    },
    more,
  );

/** Fetches the details around a spot and adds them to the homes they belong to. */
export function surroundings(
  { version, squares, homes }: Outlines,
  arrived: (found: Square) => void,
  signal: AbortSignal,
  load: (file: string) => Promise<Square> = async (file) => {
    const response = await fetch(file, { signal });
    if (!response.ok) throw Error("Missing " + file);
    return unpacked(response);
  },
) {
  const known = new Set(squares);
  const state = new Map<string, "loading" | "ready">();
  const loads = new Map<string, Promise<void>>();
  const within = (x: number, z: number, near: number) => {
    const found: string[] = [];
    const at = (v: number) => Math.floor(v / square);
    for (let i = at(x - near); i <= at(x + near); i++)
      for (let j = at(z - near); j <= at(z + near); j++)
        if (known.has(i + "_" + j)) found.push(i + "_" + j);
    return found;
  };
  /** Loads the squares around a spot. Answers once all have arrived, or fails with one of them. */
  async function approach(x: number, z: number, near: number) {
    await Promise.all(
      within(x, z, near).map((key) => {
        if (!state.has(key)) {
          state.set(key, "loading");
          loads.set(
            key,
            load(`/district/homes/${version}-${key}.bin`).then(
              (found) => {
                for (const [i, more] of found.homes) fill(homes[i], more);
                state.set(key, "ready");
                if (!signal.aborted) arrived(found);
              },
              (error) => {
                // The next visit to this spot tries again.
                state.delete(key);
                throw error;
              },
            ),
          );
        }
        return loads.get(key);
      }),
    );
  }
  return {
    approach,
    ready: (x: number, z: number, near: number) =>
      within(x, z, near).every((key) => state.get(key) === "ready"),
  };
}
