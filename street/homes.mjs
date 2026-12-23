// Divide the drawn homes into the files the viewer loads: every home in outline,
// the homes that others borrow from, and the details of each square.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { bindDrawings } from "./app/villeray/facades.ts";
import { divide } from "./app/villeray/homes.ts";
import { withShops } from "./app/villeray/shopFronts.ts";
import { typicals } from "./app/villeray/typical.ts";

const folder = "public/district/";
// More patterns would slow the first visit and hardly change a street.
const most = 200;
const packed = readFileSync(folder + "facades.bin");
const stores = JSON.parse(gunzipSync(readFileSync(folder + "shops.bin")));
const portraits = JSON.parse(gunzipSync(readFileSync("shop-portraits.bin")));
const drawings = JSON.parse(gunzipSync(packed)).map((d) => withShops(d, stores, portraits.drawn));
// The same walls with plain shop fronts, which decide who lends to whom.
const common = JSON.parse(gunzipSync(packed)).map((d) => withShops(d, stores));
const { buildings } = JSON.parse(gunzipSync(readFileSync(folder + "district.bin")));

const version = createHash("sha256").update(JSON.stringify([drawings, portraits.plain])).digest("hex").slice(0, 10);
const { outlines, squares } = divide(drawings, version, stores, portraits.plain);
const write = (name, value) => {
  const bytes = gzipSync(JSON.stringify(value), { level: 9 });
  writeFileSync(folder + name + ".bin", bytes);
  return bytes.length;
};

const uses = new Map();
for (const { sections } of typicals({ buildings }, bindDrawings(buildings, common)).values())
  for (const { model } of sections)
    if (model) uses.set(model.drawing.name, (uses.get(model.drawing.name) ?? 0) + 1);
const lenders = new Set(
  [...uses].sort((p, q) => q[1] - p[1]).slice(0, most).map(([name]) => name),
);

rmSync(folder + "homes", { recursive: true, force: true });
mkdirSync(folder + "homes");
const sizes = Object.entries(squares).map(([key, rows]) =>
  write(`homes/${version}-${key}`, rows),
);
const patterns = Object.values(squares)
  .flatMap((s) => s.homes)
  .filter(([i]) => lenders.has(drawings[i].name));
console.log(
  `${drawings.length} fronts: outline ${write("homes", outlines)} bytes,`,
  `${patterns.length} patterns of ${uses.size} homes borrowed from ${write("patterns", patterns)} bytes,`,
  `${sizes.length} squares, largest ${Math.max(...sizes)} bytes`,
);
