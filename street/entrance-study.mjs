import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { observations } from "./app/villeray/observations.ts";
import { attachFronts, shopPlaces, frontKey } from "./app/villeray/shops.ts";
import { furnish } from "./app/villeray/elevation.ts";

const file = (name) => new URL(name, import.meta.url);
const json = (name) => JSON.parse(readFileSync(file(name)));
const district = (name) =>
  JSON.parse(
    gunzipSync(readFileSync(file("public/district/" + name + ".bin"))),
  );
const work = "../runs/assemblies/";
export function flightMesh(params) {
  const [side, start, rise, span, radius, straight, depth, end] = params;
  if (!(
    params.every(Number.isFinite) &&
    Math.abs(side) === 1 &&
    rise > 0 &&
    rise < 8 &&
    span > 0 &&
    radius > span / 2 &&
    straight >= 0 &&
    depth >= span / 2 &&
    end >= depth + radius
  ))
    throw Error("Invalid flight dimensions");
  const n = Math.round(rise / 0.175);
  const arc = straight + (radius * Math.PI) / 2;
  return Array.from({ length: n + 1 }, (_, i) => {
    const s = ((arc + end - depth - radius) * i) / n;
    const theta = Math.min(Math.PI / 2, Math.max(s - straight, 0) / radius);
    return [radius + span / 2, radius - span / 2].map((r) => [
      start + side * (Math.min(s, straight) + r * Math.sin(theta)),
      rise * (1 - i / n),
      depth + radius - r * Math.cos(theta) + Math.max(s - arc, 0),
    ]);
  });
}

function variant(layout, params, face, roof, shop) {
  const width = Math.hypot(face.b[0] - face.a[0], face.b[1] - face.a[1]),
    height = roof.pitch?.eave ?? roof.h;
  const front = shop
    ? Math.min(4.05, Math.max(2.74, height / roof.stories))
    : 0;
  const panels = layout.openings.filter(
    (p) => !shop || p.y - p.h / 2 >= front - 0.1,
  );
  const flight = params ? flightMesh(params) : null;
  let joint = false;
  if (params) {
    const [side, start, rise, , , , depth] = params;
    const deck = panels.find(
      (p) =>
        p.kind === "balcony" &&
        Math.abs(p.y - p.h / 2 - rise) < 0.0001 &&
        Math.abs(width / 2 - p.u + (side * p.w) / 2 - start) < 0.0001,
    );
    if (!deck || face.setback < depth * 2 || shop)
      throw Error("No clear deck at " + face.address);
    const door = panels.find(
      (p) =>
        p.kind === "door" &&
        Math.abs(p.y - p.h / 2 - rise) < 0.0001 &&
        Math.abs(p.u - deck.u) + p.w / 2 < deck.w / 2,
    );
    if (!door) throw Error("Missing door at " + face.address);
    deck.accessSide = -side;
    deck.depth = depth * 2;
  }
  const boxes = [];
  furnish(
    (...args) => boxes.push(args),
    panels,
    width,
    height,
    face.setback,
    roof.id,
    () => 0,
    layout.trimColor,
    layout.ironColor,
    front,
  );
  if (flight) {
    const contact = flight[0];
    joint = boxes.some(([u, y, v, w, h, d]) =>
      contact.every(
        ([x, top, z]) =>
          Math.abs(y + h / 2 - top) < 0.001 &&
          Math.abs(Math.abs(width / 2 - u - x) - w / 2) < 0.001 &&
          Math.abs(z - v) < d / 2,
      ),
    );
    if (!joint) throw Error("Detached flight " + face.address);
  }
  return {
    panels,
    boxes,
    flight,
    joint,
    door: layout.doorColor,
    iron: layout.ironColor,
  };
}

export function study() {
  const { buildings } = district("district"),
    shops = district("shops");
  attachFronts(shops, buildings);
  const edges = new Set();
  for (const { shop } of shopPlaces(shops, buildings)) {
    edges.add(shop.edge);
    if (shop.style === "raised") edges.add(frontKey(shop.faceB, shop.b));
  }
  const captures = json("app/villeray/captures.json");
  const surveyed = new Set(captures.flatMap((c) => c.roofs));
  const hashes = json(work + "study-hashes.json");
  const variants = ["trial", "threshold-restricted", "model"].map((key) => {
    const path =
      key === "model"
        ? work + "study-model.json"
        : "../runs/blocks/" + key + ".json";
    const raw = readFileSync(file(path));
    if (createHash("sha256").update(raw).digest("hex") !== hashes[key])
      throw Error("Stale inputs " + key);
    const rows = JSON.parse(raw).observations;
    return {
      layout: observations(buildings, surveyed, rows),
      input: new Map(rows.map((p) => [p.address, p])),
    };
  });
  const result = [];
  for (const roof of buildings)
    for (const face of roof.faces) {
      const entry = variants[0].layout.get(face);
      if (!entry) continue;
      const shop =
        edges.has(frontKey(face.a, face.b)) || face.use === "commercial";
      const models = variants.map(({ layout, input }) =>
        variant(
          layout.get(face),
          input.get(face.address).flight,
          face,
          roof,
          shop,
        ),
      );
      result.push({
        name: face.address,
        shop,
        width: Math.hypot(face.b[0] - face.a[0], face.b[1] - face.a[1]),
        height: roof.pitch?.eave ?? roof.h,
        color: entry.color,
        models,
      });
    }
  return result;
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const rows = study();
  const report = rows.map(({ name, width, height, models, shop }) => ({
    name,
    width,
    height,
    shop,
    models: models.map(({ panels, joint }) => ({ panels, joint })),
  }));
  writeFileSync(file(work + "rendered.json"), JSON.stringify(report));
  if (!process.argv.includes("--measure"))
    writeFileSync(file(work + "index.html"), page(rows));
}

export function page(rows) {
  const photos = json(work + "photos.json");
  const selected = rows
    .filter((r) => Object.hasOwn(photos, r.name))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((r) => ({ ...r, ...photos[r.name] }));
  const core = readFileSync(
    file("node_modules/three/build/three.core.min.js"),
  ).toString("base64");
  const module = readFileSync(
    file("node_modules/three/build/three.module.min.js"),
    "utf8",
  ).replaceAll("./three.core.min.js", "threecore");
  const bundled = {
    three:
      "data:text/javascript;base64," + Buffer.from(module).toString("base64"),
    threecore: "data:text/javascript;base64," + core,
  };
  return readFileSync(file("entrance-study.html"), "utf8")
    .replace(
      "<head>",
      "<head>\n<!--\n" +
        readFileSync(file("node_modules/three/LICENSE"), "utf8") +
        "\n-->",
    )
    .replace("/*imports*/", JSON.stringify({ imports: bundled }))
    .replace(
      "ENTRANCE_ROWS",
      JSON.stringify(selected).replaceAll("<", "\\u003c"),
    );
}
