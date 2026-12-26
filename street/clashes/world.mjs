// The published map as the page builds it: the settled town, every drawn and borrowed front, and
// what stands on the streets. Nothing here needs a browser.
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { gunzipSync } from "node:zlib";

// Node's TypeScript loader needs the extensions omitted by the web bundler.
const root = new URL("../app/villeray/", import.meta.url).href;
const hooks = registerHooks({
  resolve(path, context, next) {
    if (context.parentURL?.startsWith(root) && path.startsWith(".") && !/\.\w+$/.test(path)) path += ".ts";
    return next(path, context);
  },
});
const load = (name) => import(`../app/villeray/${name}.ts`);
export const code = {
  ...(await load("facades")),
  ...(await load("geo")),
  ...(await load("joinery")),
  ...(await load("planting")),
  ...(await load("shops")),
  ...(await load("slabs")),
  ...(await load("town")),
  ...(await load("typical")),
  ...(await load("yardBars")),
  ...(await load("forest")),
  ...(await load("terraces")),
  lanes: await load("lanes"),
  posts: await load("driving/posts"),
  stations: await load("stationPlan"),
  streets: (await load("bustle/streets")).streets,
  path: await load("bustle/path"),
  covers: (await load("driving/town")).covers,
  masonry: (await load("masonry")).masonry,
  sites: (await load("landmarks/sites")).sites,
  siteSpruces: (await load("landmarks/index")).siteSpruces,
  clearDrawings: (await load("landmarks/index")).clearDrawings,
  withShops: (await load("shopFronts")).withShops,
  carModels: await load("carModels"),
};
hooks.deregister();

const here = new URL("../", import.meta.url);
export const bytes = (name) => gunzipSync(readFileSync(new URL(`public/${name}.bin`, here)));
export const read = (name) => JSON.parse(bytes(name));

/** Everything the audit needs, once. */
export function world() {
  const { settle, bindDrawings, typicals, borrowed, pavementHeight, sidewalkRise, height, frontKey } = code;
  const stores = read("district/shops"),
    parks = read("district/parks"),
    life = read("district/streetlife");
  const portraits = JSON.parse(gunzipSync(readFileSync(new URL("shop-portraits.bin", here))));
  const drawings = read("district/facades").map((d) => code.withShops(d, stores, portraits.drawn));
  code.clearDrawings(drawings);
  const { data, edges } = settle(read("district/district"), stores, { outlines: parks.outlines, replaced: parks.replaced, shore: parks.shore });
  const { heights } = data;
  const ground = (x, z) => height(heights, x, z),
    road = (x, z) => pavementHeight(heights, x, z),
    step = (x, z) => road(x, z) + sidewalkRise;
  const bound = bindDrawings(data.buildings, drawings);
  const plans = typicals(data, bound, (f) => edges.has(frontKey(f.a, f.b)));
  const shown = [...new Set(bound.values())];
  const lent = [];
  const around = borrowed(data, plans, step, ground);
  for (let i = -26; i <= 25; i++) for (let j = -23; j <= 22; j++) lent.push(...around(i, j, 80));
  return { data, parks, life, stores, bound, plans, shown, lent, ground, road, step };
}
