// List every shop front of the map to photograph and read: those of the drawn walls,
// each with its opening, and those that only the survey knows, each with its share of the wall.
import { files } from "./here.mjs";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { withShops } from "./app/villeray/shopFronts.ts";

const folder = new URL("district/", files);
const load = (name) => JSON.parse(gunzipSync(readFileSync(new URL(name + ".bin", folder))));
const stores = load("shops");
const read = new Set();
const units = [];
for (const raw of load("facades")) {
  const d = withShops(raw, stores);
  const wall = d.survey ?? [d.a, d.b];
  if (d.read) read.add(wall.join("/"));
  const w = Math.hypot(d.a[0] - d.b[0], d.a[1] - d.b[1]);
  // From the right end, seen from the street, to the left one.
  const at = (u) => d.a.map((v, i) => v + ((d.b[i] - v) * (w / 2 - u)) / w);
  (d.fronts ?? []).forEach((f, i) => {
    const [l, r, bottom, top] = f.opening;
    units.push({
      id: `${d.name}#${i}`, name: f.known ? f.name : "", address: d.name,
      a: at(r), b: at(l), bottom, top, drawn: true,
    });
  });
}
for (const s of stores)
  if (!read.has([s.faceA, s.faceB].join("/")))
    units.push({ id: s.key, name: s.name, address: s.address, a: s.a, b: s.b, bottom: 0, top: 3.2, drawn: false });
console.log(JSON.stringify(units));
