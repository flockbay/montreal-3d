// columns.mjs <folder> : writes the map files of a finished build in columns, which halves what a visit downloads.
import { globSync, readFileSync, writeFileSync } from "node:fs";
import { deflateRawSync, gunzipSync, gzipSync } from "node:zlib";
import { inColumns, toColumns } from "./app/villeray/columns.ts";

const weigh = (bytes) => deflateRawSync(bytes, { level: 6 }).length;
let before = 0,
  after = 0;
// The car models are stored as numbers already, and no visit asks for the complete drawings.
for (const file of globSync(process.argv[2] + "/{district,greenery,around}/**/*.bin")) {
  if (file.endsWith("facades.bin")) continue;
  const packed = readFileSync(file),
    bytes = gunzipSync(packed);
  if (inColumns(bytes)) continue;
  const columns = gzipSync(toColumns(JSON.parse(bytes), weigh), { level: 9 });
  const best = columns.length < packed.length ? columns : packed;
  writeFileSync(file, best);
  before += packed.length;
  after += best.length;
}
console.log(`map files: ${before} bytes, ${after} in columns`);
