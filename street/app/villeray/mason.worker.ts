import { pack } from "./freight.ts";
import { height } from "./geo.ts";
import { surroundings, type Seen, type Square } from "./homes.ts";
import { joinery, size } from "./joinery.ts";
import { masonry } from "./masonry.ts";
import { carve } from "./landmarks/index.ts";
import { adopt } from "./landmarks/signs.ts";
import { sites } from "./landmarks/sites.ts";
import type { MasonTasks } from "./mason.ts";
import { observations } from "./observations.ts";
import { chunksOf } from "./outfit.ts";
import { frontSolids } from "./driving/frontSolids.ts";
import { frontKey } from "./shops.ts";
import { pavementHeight, sidewalkRise } from "./slabs.ts";
import { serve } from "./tasks.ts";
import { settleTown, sketch, type TownFiles } from "./town.ts";
import { borrowed, borrowedShops, typicals } from "./typical.ts";
import { unpacked } from "./unpacked.ts";
import * as T from "three";

/** The map files, each promised until the page hands it over. */
const here: Partial<Record<keyof TownFiles, (bytes?: ArrayBuffer) => void>> = {};
const file = (name: keyof TownFiles) =>
  new Promise<ArrayBuffer | undefined>((come) => (here[name] = come));
const files: TownFiles = {
  district: file("district"),
  shops: file("shops"),
  parks: file("parks"),
  homes: file("homes"),
  patterns: file("patterns"),
  roofs: file("roofs"),
};
async function open(
  ...[records, phone, origin]: Parameters<MasonTasks["open"]>
) {
  const town = await settleTown(files);
  const { data, drawings, edges, patterns, outlines } = town;
  const elevations = observations(data.buildings, records);
  const guests = typicals(
    data,
    drawings,
    (f) => elevations.has(f) || edges.has(frontKey(f.a, f.b)),
    patterns,
  );
  const step = (x: number, z: number) =>
    pavementHeight(data.heights, x, z) + sidewalkRise;
  const ground = (x: number, z: number) => height(data.heights, x, z);
  const found: Square[] = [];
  const nearby = surroundings(
    outlines,
    (square) => found.push(square),
    new AbortController().signal,
    async (file) => {
      const response = await fetch(origin + file);
      if (!response.ok) throw Error("Missing " + file);
      return unpacked(response);
    },
  );
  const drawn = [...new Set(drawings.values())],
    lent = borrowed(data, guests, step, ground);
  return {
    homes: outlines.homes,
    solids: (x: number, z: number) =>
      frontSolids(
        [
          ...drawn.filter(
            ({ a, b }) =>
              Math.floor((a[0] + b[0]) / 2 / size) === x &&
              Math.floor((a[1] + b[1]) / 2 / size) === z,
          ),
          ...lent(x, z, size),
        ],
        step,
        data,
        step,
      ),
    guests,
    data,
    found,
    nearby,
    shops: borrowedShops(data, guests, step, ground),
    walls: masonry(data, town.records, elevations, drawings, guests, phone),
    fronts: joinery(
      drawn,
      step,
      data,
      lent,
    ),
  };
}
let yard: ReturnType<typeof open> | undefined;
/** What the photos show of shops in the squares that came since the last answer. */
function shown(found: Square[]) {
  const news = found.splice(0);
  return {
    shops: Object.assign({}, ...news.map((s) => s.shops)) as Square["shops"],
    seen: news.flatMap(({ homes }) =>
      homes.flatMap(([i, { shops, looks }]): [number, Seen][] =>
        shops || looks ? [[i, { shops, looks }]] : [],
      ),
    ),
  };
}
const sent = (group: T.Object3D) => {
  const { load, transfer } = pack(group);
  return [load, transfer] as [typeof load, ArrayBuffer[]];
};
/** Waits for the details of the homes in and around a square of fronts. */
async function furnished(x: number, z: number) {
  const { nearby, fronts } = await yard!;
  await nearby.approach((x + 0.5) * size, (z + 0.5) * size, size / 2 + 30);
  return fronts;
}

serve<MasonTasks>({
  file: async (name, bytes) => [here[name]!(bytes)],
  async open(...args) {
    yard = open(...args);
    const { walls, homes, shops, guests, data } = await yard;
    return [
      {
        places: walls.places,
        homes: homes.map(sketch),
        shops: shops.map(sketch),
        guests: data.buildings.flatMap((b, i) =>
          b.faces.flatMap((f, k): [number, number][] =>
            guests.has(f) ? [[i, k]] : [],
          ),
        ),
      },
    ];
  },
  async fronts() {
    const { group, ...rest } = (await yard!).fronts.outlines();
    const [load, transfer] = sent(group);
    return [{ load, ...rest }, transfer];
  },
  solids: async (x, z) => [(await yard!).solids(x, z)],
  plain: async (key) => sent((await yard!).walls.plain(key)),
  municipal: async () => sent((await yard!).walls.municipal()),
  async monument(site, level, signs) {
    adopt(signs);
    const { data } = await yard!;
    const shape = carve(sites[site], level, data.heights).geometry();
    return sent(new T.Group().add(new T.Mesh(shape)));
  },
  async full(key) {
    const { group, things, cover } = (await yard!).walls.full(key);
    const [load, transfer] = sent(group);
    const chunks = chunksOf(things);
    for (const { packed } of chunks)
      transfer.push(
        packed.matrices.buffer as ArrayBuffer,
        packed.colors.buffer as ArrayBuffer,
      );
    transfer.push(cover.buffer as ArrayBuffer);
    return [{ load, chunks, cover }, transfer];
  },
  async approach(x, z, near) {
    const { nearby, found } = await yard!;
    await nearby.approach(x, z, near);
    return [shown(found)];
  },
  async frontsFull(x, z) {
    const made = (await furnished(x, z)).full(x, z);
    const [full, some] = sent(made.full),
      [plants, more] = sent(made.plants);
    return [{ full, plants }, [...some, ...more]];
  },
  async frontsPlain(x, z) {
    return sent((await furnished(x, z)).plain(x, z));
  },
});
