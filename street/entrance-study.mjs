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

export function groupPorches(panels) {
  const copy = panels.map((p) => ({ ...p }));
  const groups = [];
  const sill = (p) => p.y - p.h / 2;
  const ground = copy
    .filter((p) => p.kind === "door" && sill(p) < 2.12)
    .sort((a, b) => a.u - b.u);
  for (const p of ground) {
    const group = groups.at(-1),
      prev = group?.at(-1);
    if (
      prev &&
      p.u - prev.u - (prev.w + p.w) / 2 <= 0.38 &&
      group.every((q) => Math.abs(sill(p) - sill(q)) <= 0.15)
    )
      group.push(p);
    else groups.push([p]);
  }
  for (const group of groups) {
    if (group.length < 2) continue;
    const left = group[0].u - group[0].w / 2,
      right = group.at(-1).u + group.at(-1).w / 2;
    const level = group.reduce((sum, p) => sum + sill(p), 0) / group.length;
    const center = (left + right) / 2;
    const clearance = ground
      .filter((q) => !group.includes(q))
      .map((q) => Math.abs(q.u - center) - q.w / 2);
    const span = Math.min(
      right - left + 0.32,
      ...clearance.map((x) => 2 * x - 0.12),
    );
    if (span < right - left) continue;
    for (const p of group) {
      const head = p.y + p.h / 2;
      p.y = (head + level) / 2;
      p.h = head - level;
      p.porch = p === group[0] ? { center, span } : false;
    }
  }
  return copy;
}

function variant(layout, source, face, roof, shop, entrance) {
  const { flight: params, steps, shape } = source;
  const width = Math.hypot(face.b[0] - face.a[0], face.b[1] - face.a[1]),
    height = roof.pitch?.eave ?? roof.h;
  const front = shop
    ? Math.min(4.05, Math.max(2.74, height / roof.stories))
    : 0;
  const visible = layout.openings.filter(
    (p) => !shop || p.y - p.h / 2 >= front - 0.1,
  );
  let panels = source.shared ? groupPorches(visible) : visible;
  if (entrance) {
    if (shop) throw Error("Storefront access requires separate review");
    const bays =
      entrance.bays ??
      entrance.centers.map((x) => [x, entrance.width, entrance.top]);
    const doors = bays.map(([x, size, top]) => ({
      kind: "door",
      u: width * (0.5 - x),
      w: size,
      h: 2.24,
      y: top + 1.12,
      porch: false,
    }));
    panels = panels
      .filter((p) => {
        if (
          entrance.landing &&
          p.kind === "balcony" &&
          0.5 - p.u / width < entrance.landing[1] + 0.05 &&
          0.5 - p.u / width > entrance.landing[0] - 0.05
        )
          return false;
        if (entrance.entranceBand && (p.kind === "balcony" || p.kind === "door")) {
          const [left, right, ceiling] = entrance.entranceBand;
          const x = 0.5 - p.u / width;
          if (x >= left && x <= right && p.y - p.h / 2 < ceiling) return false;
        }
        if (entrance.garage) {
          const [x, span, ceiling] = entrance.garage;
          if (
            Math.abs(width / 2 - p.u - x) < (span + p.w) / 2 &&
            p.y - p.h / 2 < ceiling
          )
            return false;
        }
        if (p.kind === "door" && p.y - p.h / 2 < 2.12) return false;
        if (p.kind !== "window" && !(entrance.landing && p.kind === "door"))
          return true;
        return !doors.some(
          (d) =>
            Math.abs(d.u - p.u) < (d.w + p.w) / 2 &&
            Math.abs(d.y - p.y) < (d.h + p.h) / 2,
        );
      })
      .concat(entrance.bays ? [] : doors);
  }
  const flight = steps ?? (params ? flightMesh(params) : null);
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
  if (source.shared) {
    const [mid, h, size, depth] = source.shared.deck;
    const deck = panels.find(
      (p) =>
        p.kind === "balcony" &&
        Math.abs(p.y - p.h / 2 - h) < 0.001 &&
        Math.abs(width / 2 - p.u - mid) < 0.001,
    );
    const doors = panels.filter(
      (p) =>
        p.kind === "door" &&
        Math.abs(p.y - p.h / 2 - h) < 0.001 &&
        Math.abs(width / 2 - p.u - mid) + p.w / 2 < size / 2,
    );
    if (!deck || doors.length !== source.shared.doors.length)
      throw Error("Detached threshold at " + face.address);
    deck.depth = depth;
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
    shared: source.shared,
    panels,
    boxes,
    flight,
    shape: shape ?? (flight ? "curve" : null),
    joint,
    door: layout.doorColor,
    iron: layout.ironColor,
  };
}

export function study(
  rails = false,
  landings = false,
  pairs = false,
  windows = false,
  entrances = {},
) {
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
  const keys = windows
    ? ["trial", "landings", "windows"]
    : landings
      ? ["trial", pairs ? "independent" : "rails", "landings"]
      : rails
        ? ["trial", "model", "rails"]
        : ["trial", "threshold-restricted", "model"];
  if (rails) {
    const studyHashes = json(work + "rails/hashes.json");
    if (studyHashes.baseline !== hashes.model)
      throw Error("Study baseline changed");
    hashes.rails = studyHashes.model;
  }
  if (landings) {
    const manifest = json(work + "landings/hashes.json");
    if (manifest.baseline !== hashes.rails)
      throw Error("Stair baseline changed");
    hashes.landings = manifest.model;
    hashes.independent = manifest.independent;
  }
  if (windows) {
    const manifest = json(work + "windows/hashes.json");
    if (manifest.baseline !== hashes.landings)
      throw Error("Landing baseline changed");
    hashes.windows = manifest.model;
  }
  const variants = keys.map((key) => {
    const path =
      key === "independent"
        ? work + "landings/independent.json"
        : key === "rails" || key === "landings" || key === "windows"
          ? work + key + "/model.json"
          : key === "model"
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
      const models = variants.map(({ layout, input }, index) =>
        variant(
          layout.get(face),
          input.get(face.address),
          face,
          roof,
          shop,
          index === 2 ? entrances[face.address] : undefined,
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
  const pairs = process.argv.includes("--pairs");
  const windows = process.argv.includes("--windows");
  const landings = windows || pairs || process.argv.includes("--landings");
  const rails = landings || process.argv.includes("--rails");
  const rows = study(rails, landings, pairs, windows);
  if (windows) {
    writeFileSync(
      file(work + "windows/index.html"),
      page(rows, true, true, true),
    );
  } else if (pairs) {
    const matched = rows.filter((row) => row.models[2].shared?.independent);
    if (!matched.length) throw Error("No matching pairs");
    writeFileSync(
      file(work + "landings/pairs.html"),
      page(matched, true, true),
    );
  } else {
    const out = work + (landings ? "landings/" : rails ? "rails/" : "");
    const report = rows.map(({ name, width, height, models, shop }) => ({
      name,
      width,
      height,
      shop,
      models: models.map(({ panels, joint }) => ({ panels, joint })),
    }));
    writeFileSync(file(out + "rendered.json"), JSON.stringify(report));
    if (!process.argv.includes("--measure"))
      writeFileSync(file(out + "index.html"), page(rows, rails, landings));
  }
}

export function fitDistance(house, aspect, angle, tilt) {
  const { height: h, width: w, models } = house;
  let distance = Math.max(h + 1.4, (w + 1.8) / aspect) * 1.9 + 1;
  const slope = Math.tan((31 * Math.PI) / 360) * 0.9;
  for (const [x, y, z] of models[2].flight?.flat() ?? []) {
    const side = (x - w / 2) * Math.cos(angle) - (z - 0.75) * Math.sin(angle);
    const front = (x - w / 2) * Math.sin(angle) + (z - 0.75) * Math.cos(angle);
    for (const dy of [-0.14, 1.04]) {
      const up = y + dy - h * 0.48;
      const depth = front * Math.cos(tilt) + up * Math.sin(tilt);
      const vertical = up * Math.cos(tilt) - front * Math.sin(tilt);
      distance = Math.max(
        distance,
        depth + Math.max(Math.abs(side) / aspect, Math.abs(vertical)) / slope,
      );
    }
  }
  return distance;
}

export function page(rows, rails = false, landings = false, windows = false) {
  const photos = json(
    work +
      (windows ? "windows/" : landings ? "landings/" : rails ? "rails/" : "") +
      "photos.json",
  );
  const selected = rows
    .filter((r) => Object.hasOwn(photos, r.name))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((r) => ({ ...r, ...photos[r.name] }));
  if (windows)
    selected.sort((a, b) => b.summary.duplicates - a.summary.duplicates);
  else if (rails) {
    const priority = (r) =>
      r.summary.status === "added" ? (r.summary.marked ? 0 : 1) : 2;
    selected.sort((a, b) => priority(a) - priority(b));
  }
  return bundle(selected);
}

export function bundle(selected, template = "entrance-study.html") {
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
  return readFileSync(file(template), "utf8")
    .replace("/*geometry*/", readFileSync(file("study-geometry.js"), "utf8"))
    .replace(
      "<head>",
      "<head>\n<!--\n" +
        readFileSync(file("node_modules/three/LICENSE"), "utf8") +
        "\n-->",
    )
    .replace("/*framing*/", fitDistance.toString())
    .replace("/*imports*/", JSON.stringify({ imports: bundled }))
    .replace(
      "ENTRANCE_ROWS",
      JSON.stringify(selected).replaceAll("<", "\\u003c"),
    );
}
