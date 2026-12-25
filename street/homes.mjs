// Divide the drawn homes into the files the viewer loads: what the page needs of all of them at
// once, their shells by blocks of buildings, the homes that others borrow from, and the details of
// each square. What only the drawings decide is worked out here: who borrows from whom, and what
// their paths and driveways take from the ground.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { bindDrawings } from "./app/villeray/facades.ts";
import { height } from "./app/villeray/geo.ts";
import { complete, divide, quads, shells, sketch } from "./app/villeray/homes.ts";
import { joinery } from "./app/villeray/joinery.ts";
import { clearDrawings } from "./app/villeray/landmarks/index.ts";
import { withShops } from "./app/villeray/shopFronts.ts";
import { frontKey } from "./app/villeray/shops.ts";
import { pavementHeight, sidewalkRise } from "./app/villeray/slabs.ts";
import { settle } from "./app/villeray/town.ts";
import { borrowed, borrowedShops, typicals, writePlans } from "./app/villeray/typical.ts";

const folder = "public/district/";
// More patterns would slow the first visit and hardly change a street.
const most = 200;
const read = (name) => JSON.parse(gunzipSync(readFileSync(folder + name + ".bin")));
const packed = readFileSync(folder + "facades.bin");
const stores = read("shops");
const portraits = JSON.parse(gunzipSync(readFileSync("shop-portraits.bin")));
const drawings = JSON.parse(gunzipSync(packed)).map((d) => withShops(d, stores, portraits.drawn));
// The same walls with plain shop fronts, which decide who lends to whom.
const common = JSON.parse(gunzipSync(packed)).map((d) => withShops(d, stores));
const { buildings } = read("district");
const records = read("roofs");
const { outlines: grounds, replaced, shore } = read("parks");
clearDrawings(drawings);

const uses = new Map();
for (const { sections } of typicals({ buildings }, bindDrawings(buildings, common)).values())
  for (const { model } of sections)
    if (model) uses.set(model.drawing.name, (uses.get(model.drawing.name) ?? 0) + 1);
const lenders = new Set(
  [...uses].sort((p, q) => q[1] - p[1]).slice(0, most).map(([name]) => name),
);

const { data, edges, fields } = settle(read("district"), stores, { outlines: grounds, replaced, shore });
const { outlines, squares } = divide(drawings, "", stores, portraits.plain);
const { homes } = outlines;
const lending = Object.values(squares)
  .flatMap((s) => s.homes)
  .filter(([i]) => lenders.has(drawings[i].name));
const patterns = new Map(lending.map(([i, more]) => [homes[i], complete(homes[i], more)]));
const bound = bindDrawings(data.buildings, homes);
const plans = typicals(data, bound, (f) => edges.has(frontKey(f.a, f.b)), patterns);
const step = (x, z) => pavementHeight(data.heights, x, z) + sidewalkRise,
  ground = (x, z) => height(data.heights, x, z);
const { cuts, hedges, walks } = joinery(
  [...new Set(bound.values())],
  step,
  data,
  borrowed(data, plans, step, ground),
).outlines();
const blocks = shells(homes, data.buildings, records);
// Tenths of a millimetre are fine enough for the edge of a path.
const fine = (value) =>
  JSON.parse(JSON.stringify(value, (_, v) => (typeof v === "number" ? Math.round(v * 1e4) / 1e4 : v)));
const town = {
  squares: Object.keys(squares),
  blocks: Object.keys(blocks),
  homes: homes.map(sketch),
  lent: borrowedShops(data, plans, step, ground).map(sketch),
  plans: writePlans(data, plans, homes, patterns),
  cuts: fine(cuts.map(quads)),
  hedges: fine(hedges),
  walks: fine(walks),
};
const version = createHash("sha256")
  .update(JSON.stringify([drawings, portraits.plain, town, records]))
  .digest("hex")
  .slice(0, 10);

const write = (name, value) => {
  const bytes = gzipSync(JSON.stringify(value), { level: 9 });
  writeFileSync(folder + name + ".bin", bytes);
  return bytes.length;
};
const total = (sizes) => sizes.reduce((sum, n) => sum + n, 0);
const divided = (name, files) => {
  rmSync(folder + name, { recursive: true, force: true });
  mkdirSync(folder + name);
  return Object.entries(files).map(([key, file]) => write(`${name}/${version}-${key}`, file));
};
write("grounds", fields);
const borrowedFrom = write(
  "patterns",
  lending.map(([i]) => [i, { ...patterns.get(homes[i]), name: undefined }]),
);
const shelled = divided("shells", blocks),
  sizes = divided("homes", squares);
console.log(
  `${drawings.length} fronts: ${write("homes", { version, ...town })} bytes for all,`,
  `${lending.length} patterns of ${uses.size} homes borrowed from ${borrowedFrom} bytes,`,
  `${shelled.length} blocks of shells ${total(shelled)} bytes,`,
  `${sizes.length} squares, largest ${Math.max(...sizes)} of ${total(sizes)} bytes`,
);
