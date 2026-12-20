import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import sharp from "sharp";

export const sector = (x) => Math.min(5, Math.max(0, Math.floor((x - 9) / 38)));
export function ground(samples, x) {
  const i = samples.findIndex((r) => r[0] >= x);
  if (i <= 0) return samples[i === 0 ? 0 : samples.length - 1][1];
  const [a, h] = samples[i - 1],
    [b, k] = samples[i];
  return h + ((k - h) * (x - a)) / (b - a);
}
export const publicTexture = (name) =>
  /^(masonry\d+|front\d+_(stone|metal|leaf|frame)\d*|pane_\d*(warm|linen|smoke|cool)\d*|wood|concrete|stone|glass|blueglass|skyglass|curtain|drape|sash|brick|umber|tan|soil|asphalt|bark|honey)$/.test(
    name,
  );
const whole = new Set([
  "Road and sidewalks",
  "Paths and iron fences",
  "Street lighting and cables",
]);
export function select(nodes, id, even, samples) {
  const picked = [];
  for (const n of nodes) {
    if (even && n.name === "Rue Drolet") continue;
    const x = n.translation[0] * (even ? -1 : 1);
    const group = whole.has(n.name)
      ? "road"
      : n.name === "Front gardens"
        ? "garden"
        : sector(x);
    if (group !== id) continue;
    const item = {
      mesh: n.mesh,
      translation: n.translation,
      rotation: n.rotation,
      scale: n.scale,
    };
    if (even) {
      assert(!n.rotation);
      item.translation = [x, ground(samples, x) + 0.034, -n.translation[2]];
      item.rotation = [0, 1, 0, 0];
    }
    if (n.name.startsWith("Car ")) item.name = n.name;
    picked.push(item);
  }
  return picked;
}
export function parse(buf) {
  const n = buf.readUInt32LE(12);
  return [JSON.parse(buf.subarray(20, n + 20)), buf.subarray(28 + n)];
}
function writeGLB(file, doc, bin) {
  const json = Buffer.from(JSON.stringify(doc));
  const size = (json.length + 3) & ~3;
  const prefix = Buffer.alloc(28 + size, 32);
  [0x46546c67, 2, prefix.length + bin.length, size, 0x4e4f534a].forEach(
    (v, i) => prefix.writeUInt32LE(v, i * 4),
  );
  json.copy(prefix, 20);
  prefix.writeUInt32LE(bin.length, 20 + size);
  prefix.writeUInt32LE(0x004e4942, 24 + size);
  writeFileSync(file, prefix);
  writeFileSync(file, bin, { flag: "a" });
}
export async function prepare(doc, bin, limitPixels = 768) {
  for (const image of doc.images || []) {
    assert(publicTexture(image.name), image.name);
    const view = doc.bufferViews[image.bufferView];
    const at = view.byteOffset || 0;
    const bytes = bin.subarray(at, at + view.byteLength);
    const limit = Math.min(
      limitPixels,
      image.name.startsWith("masonry") ? 768 : 384,
    );
    const packed = await sharp(bytes)
      .resize(limit, limit, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 83, mozjpeg: true })
      .toBuffer();
    if (packed.length < bytes.length) {
      packed.copy(bytes);
      view.byteLength = packed.length;
      image.mimeType = "image/jpeg";
    }
  }
}
export function packPart(doc, bin, nodes, name, out, work, options = ["-vtf"]) {
  const input = join(work, "slice.glb"),
    output = join(work, "block.glb");
  writeGLB(input, prune(doc, nodes), bin);
  execFileSync(
    "node_modules/.bin/gltfpack",
    [
      "-i",
      input,
      "-o",
      output,
      "-cc",
      "-ce",
      "ext",
      "-vp",
      "16",
      "-kn",
      ...options,
    ],
    { stdio: "inherit" },
  );
  const bytes = readFileSync(output);
  const [data] = parse(bytes);
  assert(
    data.meshes.length &&
      data.extensionsRequired.includes("EXT_meshopt_compression"),
  );
  for (const i of data.images || []) assert(!i.uri);
  assert(
    !/xavier|\.ts\.net|\.jpg|\.heic|private\/|op:\/\//i.test(
      JSON.stringify(data),
    ),
  );
  const file =
    name +
    "-" +
    createHash("sha256").update(bytes).digest("hex").slice(0, 12) +
    ".bin";
  const zipped = gzipSync(bytes, { level: 7 });
  writeFileSync(join(out, file), zipped);

  console.log(name, nodes.length, data.images?.length || 0, zipped.length);
  return file;
}
async function build(src, out, work) {
  const { datum, section } = JSON.parse(
    readFileSync(join(src, "entrances/frontage.json")),
  );
  const grade = section.map((a) => [a[0], +(a[5] - datum).toFixed(3)]);
  const files = {};
  const { hours } = JSON.parse(readFileSync(join(src, "entrances/sun.json")));
  mkdirSync(out, { recursive: true });
  for (const even of [false, true]) {
    const [doc, bin] = parse(
      readFileSync(join(src, even ? "even/phone.glb" : "entrances/drolet.glb")),
    );
    await prepare(doc, bin);
    if (!even) clearFrontages(doc, bin);
    for (const id of [...(even ? [] : ["road", "garden"]), 0, 1, 2, 3, 4, 5]) {
      const nodes = select(doc.nodes, id, even, grade);
      assert(nodes.length);
      const name = typeof id === "number" ? (even ? "even" : "odd") + id : id;
      files[name] = packPart(doc, bin, nodes, name, out, work);
    }
  }
  writeFileSync("app/route-data.json", JSON.stringify({ grade, files, hours }));
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const work = mkdtempSync(join(tmpdir(), "drolet-"));
  try {
    await build(process.argv[2], process.argv[3], work);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

export function prune(doc, nodes) {
  const r = structuredClone({
    ...doc,
    nodes,
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
  });
  function keep(items, field, table) {
    const ids = [...new Set(items.map((i) => i[field]))];
    r[table] = ids.map((id) => r[table][id]);
    for (const item of items) item[field] = ids.indexOf(item[field]);
  }
  keep(r.nodes, "mesh", "meshes");
  keep(
    r.meshes.flatMap((m) => m.primitives),
    "material",
    "materials",
  );
  keep(
    r.materials.flatMap((m) =>
      [
        m.pbrMetallicRoughness?.baseColorTexture,
        m.pbrMetallicRoughness?.metallicRoughnessTexture,
        m.normalTexture,
        m.emissiveTexture,
        m.occlusionTexture,
      ].filter(Boolean),
    ),
    "index",
    "textures",
  );
  keep(r.textures, "source", "images");
  return r;
}

// The private road mesh includes proxy houses and their planting beds.
export function placeholder(material, x, z) {
  return (
    x >= 8.8 &&
    x <= 241.1 &&
    z > 7.7 &&
    [
      "stone",
      "slate",
      "tan",
      "honey",
      "white",
      "umber",
      "brick",
      "soil",
    ].includes(material)
  );
}
function clearFrontages(doc, bin) {
  const road = doc.nodes.find((n) => n.name === "Road and sidewalks");
  function read(id) {
    const a = doc.accessors[id],
      v = doc.bufferViews[a.bufferView];
    const type = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[
      a.componentType
    ];
    assert(!v.byteStride);
    return new type(
      bin.buffer,
      bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0),
      a.count * (a.type === "VEC3" ? 3 : 1),
    );
  }
  let count = 0;
  const mesh = doc.meshes[road.mesh];
  mesh.primitives = mesh.primitives.filter((p) => {
    const points = read(p.attributes.POSITION),
      idx = read(p.indices);
    const mat = doc.materials[p.material].name;
    let j = 0;
    for (let i = 0; i < idx.length; i += 3) {
      const centroid = (axis) =>
        road.translation[axis] +
        (points[3 * idx[i] + axis] +
          points[3 * idx[i + 1] + axis] +
          points[3 * idx[i + 2] + axis]) /
          3;
      if (placeholder(mat, centroid(0), centroid(2))) {
        count++;
        continue;
      }
      for (let a = 0; a < 3; a++) idx[j++] = idx[i + a];
    }
    doc.accessors[p.indices].count = j;
    return j > 0;
  });
  assert(count > 0);
}
