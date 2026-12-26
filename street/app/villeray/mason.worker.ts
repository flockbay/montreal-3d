import { pack } from "./freight.ts";
import { height } from "./geo.ts";
import {
  blockOf,
  blocksOf,
  library,
  surroundings,
  type Seen,
  type Shells,
  type Square,
} from "./homes.ts";
import { bindDrawings, type Drawing } from "./facades.ts";
import { joinery, size, span } from "./joinery.ts";
import { masonry } from "./masonry.ts";
import { carve, models } from "./landmarks/index.ts";
import { adopt } from "./landmarks/signs.ts";
import { welded } from "./lean.ts";
import type { MasonTasks } from "./mason.ts";
import { observations } from "./observations.ts";
import { chunksOf } from "./outfit.ts";
import { frontSolids } from "./driving/frontSolids.ts";
import { siteSolids } from "./driving/siteSolids.ts";
import { frontFloors } from "./onfoot/frontFloors.ts";
import type { Facts } from "./place.ts";
import { pavementHeight, sidewalkRise } from "./slabs.ts";
import { serve } from "./tasks.ts";
import { settleTown, type TownFiles } from "./town.ts";
import { borrowed, readPlans } from "./typical.ts";
import { unpacked } from "./unpacked.ts";
import * as T from "three";

/** The map files, each promised until the page hands it over. */
const here: Partial<Record<keyof TownFiles, (content?: never) => void>> = {};
const file = <A = ArrayBuffer>(name: keyof TownFiles) =>
  new Promise<A | undefined>((come) => (here[name] = come));
const files: TownFiles = {
  facts: file<Facts>("facts"),
  district: file("district"),
  shops: file("shops"),
  grounds: file("grounds"),
  homes: file("homes"),
};
async function open(
  ...[records, phone, folder]: Parameters<MasonTasks["open"]>
) {
  const { data, town } = await settleTown(files);
  const { homes, version } = town;
  const drawings = bindDrawings(data.buildings, homes);
  const elevations = observations(data.buildings, records);
  const read = async (file: string) => {
    const response = await fetch(folder + "/district/" + file + ".bin");
    if (!response.ok) throw Error("Missing " + file);
    return unpacked(response);
  };
  // The homes that others borrow from, complete.
  const patterns = new Map<Drawing, Drawing>();
  const lenders = library<[number, Partial<Drawing>][]>(read, (found) => {
    for (const [i, more] of found) patterns.set(homes[i], { ...homes[i], ...more });
  });
  const lending = async () => {
    if (town.plans.length) await lenders.bring("patterns");
  };
  lending().catch(() => {});
  const guests = readPlans(data, town.plans, homes, patterns);
  const roofs: Shells["roofs"] = {};
  const blocks = new Set(town.blocks),
    own = blocksOf(homes, data.buildings);
  const shells = library<Shells>(
    (key) => read(`shells/${version}-${key}`),
    (found) => {
      for (const [i, shell] of found.homes) Object.assign(homes[i], shell);
      Object.assign(roofs, found.roofs);
    },
  );
  /** Brings the walls, stairs and roofs of some blocks of buildings. */
  const shelled = (keys: Iterable<string>) =>
    Promise.all([...new Set(keys)].filter((key) => blocks.has(key)).map(shells.bring));
  const step = (x: number, z: number) =>
    pavementHeight(data.heights, x, z) + sidewalkRise;
  const ground = (x: number, z: number) => height(data.heights, x, z);
  const found: Square[] = [];
  const nearby = surroundings(
    town,
    (square) => found.push(square),
    new AbortController().signal,
    async (file) => {
      const response = await fetch(folder + file);
      if (!response.ok) throw Error("Missing " + file);
      return unpacked(response);
    },
    ({ homes }) => shelled(homes.map(([i]) => own[i])),
  );
  const drawn = [...new Set(drawings.values())],
    lent = borrowed(data, guests, step, ground);
  // The blocks that hold the homes of each region of fronts.
  const regions = new Map<string, Set<string>>();
  homes.forEach(({ a }, i) => {
    const region = regionOf(a);
    if (!regions.has(region)) regions.set(region, new Set());
    regions.get(region)!.add(own[i]);
  });
  /** The drawings whose fronts stand in a square. */
  const within = (x: number, z: number) => [
    ...drawn.filter(
      ({ a, b }) =>
        Math.floor((a[0] + b[0]) / 2 / size) === x &&
        Math.floor((a[1] + b[1]) / 2 / size) === z,
    ),
    ...lent(x, z, size),
  ];
  return {
    lending,
    shelled,
    regions,
    solids(x: number, z: number) {
      const found = frontSolids(within(x, z), step, data, step);
      const { walls, posts, fences } = siteSolids(x, z, size, data.heights);
      found.walls.push(...walls);
      return { ...found, posts, fences };
    },
    floors: (x: number, z: number) => [...frontFloors(within(x, z), step), ...siteSolids(x, z, size, data.heights).floors],
    data,
    found,
    nearby,
    walls: masonry(data, roofs, elevations, drawings, guests, phone),
    fronts: joinery(drawn, step, data, lent),
  };
}
const regionOf = (a: readonly number[]) =>
  a.map((n) => Math.floor(n / size / span)).join("/");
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
  const { nearby, fronts, lending } = await yard!;
  await Promise.all([
    nearby.approach((x + 0.5) * size, (z + 0.5) * size, size / 2 + 30),
    lending(),
  ]);
  return fronts;
}
/** The files of a block of buildings and of those around it. */
const about = (key: string) => {
  const [x, z] = key.split(" ").map(Number);
  return [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => `${x + i}_${z + j}`));
};

serve<MasonTasks>({
  file: async (name, content) => [here[name]!(content as never)],
  async open(...args) {
    yard = open(...args);
    const { walls, regions } = await yard;
    return [{ places: walls.places, regions: [...regions.keys()] }];
  },
  async outline(region) {
    const { fronts, regions, shelled } = await yard!;
    await shelled(regions.get(region) ?? []);
    return sent(fronts.outline(region).group);
  },
  async solids(x, z) {
    await furnished(x, z);
    return [(await yard!).solids(x, z)];
  },
  async trims(x, z) {
    const trims = (await furnished(x, z)).trims(x, z),
      { places, colors, surfaces } = trims;
    return [trims, [places, colors, surfaces].map((a) => a.buffer as ArrayBuffer)];
  },
  async floors(x, z) {
    await furnished(x, z);
    return [(await yard!).floors(x, z)];
  },
  async plain(key) {
    const { walls, shelled } = await yard!;
    await shelled([key.replace(" ", "_")]);
    return sent(walls.plain(key));
  },
  async municipal() {
    const { walls, shelled, data } = await yard!;
    await shelled(data.buildings.map((b) => blockOf(b.center)));
    return sent(walls.municipal());
  },
  async monument(site, level, signs) {
    adopt(signs);
    const { data } = await yard!;
    const shape = welded(carve(models.sites[site], level, data.heights).geometry());
    return sent(new T.Group().add(new T.Mesh(shape)));
  },
  async full(key) {
    const { walls, shelled, lending } = await yard!;
    await Promise.all([shelled(about(key)), lending()]);
    const { group, things, cover } = walls.full(key);
    const [load, transfer] = sent(group);
    const chunks = chunksOf(things);
    if (chunks.length) {
      const { places, tints } = chunks[0].packed.block;
      transfer.push(...[places, tints.all, tints.which].map((list) => list.buffer as ArrayBuffer));
    }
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
