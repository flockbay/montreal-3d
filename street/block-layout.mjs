// Reproject the viewer's wall panels to the same normalised frame as the crops.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";
import { observations } from "./app/villeray/observations.ts";
import { attachFronts } from "./app/villeray/shops.ts";

const load = (file) => JSON.parse(readFileSync(file));
const district = (name) =>
  JSON.parse(
    gunzipSync(
      readFileSync(
        new URL("./public/district/" + name + ".bin", import.meta.url),
      ),
    ),
  );
// The block studies were approved on the city's roofs and fronts alone.
export function mappedOnly(buildings) {
  for (const roof of buildings) {
    roof.faces = roof.faces.filter((f) => !f.side);
    for (const face of roof.faces) delete face.h;
  }
}
export function projectedLayouts(trial, features) {
  const { buildings } = district("district");
  mappedOnly(buildings);
  attachFronts(district("shops"), buildings);
  const elevations = observations(buildings, trial.observations);
  const source = new Map(features.map((row) => [row.address, row.views]));
  const result = [];
  for (const roof of buildings) {
    for (const face of roof.faces) {
      const layout = elevations.get(face);
      if (!layout) continue;
      const width = Math.hypot(face.a[0] - face.b[0], face.a[1] - face.b[1]);
      const height = roof.pitch?.eave ?? roof.h;
      const openings = layout.openings.map((p) => ({
        kind: p.kind,
        inferred: p.inferred,
        x: 0.5 - (p.u + p.w / 2) / width,
        y: 1 - (p.y + p.h / 2) / height,
        w: p.w / width,
        h: p.h / height,
      }));
      result.push({
        address: face.address,
        color: layout.color,
        views: source.get(face.address),
        openings,
      });
    }
  }
  return result;
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const [trial, features] = process.argv.slice(2);
  process.stdout.write(
    JSON.stringify(projectedLayouts(load(trial), load(features))) + "\n",
  );
}
