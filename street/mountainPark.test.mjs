import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { tileOf } from "./app/villeray/island/tiles.ts";
import version from "./app/villeray/island/version.json" with { type: "json" };

const root = new URL("public/mont-royal/", import.meta.url);
const island = new URL(`public/island/${version.folder}/near/`, import.meta.url);
const tiles = () => readdirSync(root).filter((n) => n.endsWith(".bin")).map((file) => {
  const bytes = readFileSync(new URL(file, root));
  assert.ok(bytes.length < 32000, file);
  return [file, JSON.parse(gunzipSync(bytes))];
});

test("mountain park tiles preserve surveyed benches, tables, feeders and species", () => {
  const all = tiles();
  const count = (...keys) => all.reduce((n, [, p]) => n + keys.reduce((v, k) => v + (p.items[k]?.length ?? 0), 0), 0);
  assert.equal(count("BNC", "stoneBench"), 229);
  assert.equal(count("stoneBench"), 10);
  assert.equal(count("TPN"), 114);
  assert.equal(count("feeder"), 7);
  assert.equal(count("FAB"), 18);
  assert.equal(count("POU"), 329);
  const stems = all.flatMap(([, p]) => p.trees.filter((t) => t[3] >= 0).map((t) => p.species[t[3]]));
  assert.ok(stems.length === 956);
  assert.ok(stems.includes("Acer saccharinum") && stems.includes("Quercus rubra"));
  assert.ok(all.some(([, p]) => p.paths.some(([kind, width]) => kind === "path" && width >= 4)));
  assert.ok(all.some(([, p]) => p.steps.length));
  assert.ok(all.some(([, p]) => p.shore.length));
});

test("park stems replace exactly the crowns of the island survey, including at tile edges", {
  skip: existsSync(new URL("5_7.bin", island)) ? false : "Run map.sh for the island data",
}, () => {
  for (const [file, park] of tiles()) {
    const bytes = gunzipSync(readFileSync(new URL(file, island)));
    const t = tileOf(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    const keys = new Set(Array.from(t.treeX, (x, i) => x * 10000 + t.treeZ[i]));
    for (const [x, z, h, species] of park.trees) {
      assert.ok(keys.has(x * 10000 + z), file + " " + x + "," + z);
      assert.ok(h > 0 && (species < 0 || park.species[species]));
    }
  }
});

test("park detail is local to near tiles and distinguishes woodland estimates from public stems", async () => {
  const { mountainTile, groveOf } = await import("./app/villeray/island/mountainPark.ts");
  assert.equal(mountainTile("near", 0, 0), undefined);
  assert.equal(mountainTile("middle", 5, 7), undefined);
  assert.equal(mountainTile("far", 5, 7), undefined);
  for (const [file, record] of tiles()) {
    const [i, j] = file.split(".")[0].split("_").map(Number);
    assert.equal(mountainTile("near", i, j), "/mont-royal/" + file);
    const { trees, forest, replaced } = groveOf(record, [512 * i, 512 * j]);
    assert.equal(trees.length, record.trees.filter((t) => t[3] !== -2).length);
    assert.equal(trees.length, forest.records.length);
    for (const [x, z] of record.trees) assert.ok(replaced.has(x * 10000 + z));
    for (const [n, [x, z]] of trees.entries()) {
      const [kind, diameter, , , height, radius] = forest.records[n];
      assert.ok(forest.species[kind][0] && diameter > 0 && radius > 0 && height > 0);
      assert.ok(replaced.has(Math.round((x - 512 * i) * 10) * 10000 + Math.round((z - 512 * j) * 10)));
    }
  }
});

test("the lake and summit use the park textures with their own shader cache key", async () => {
  const { groundLook } = await import("./app/villeray/island/looks.ts");
  const { plans } = await import("./app/villeray/island/shapes.ts");
  const { Texture } = await import("three");
  const cover = new Texture(), snow = { value: 0 }, aggregate = { value: new Texture() };
  const plain = groundLook(cover, plans.near, snow);
  const park = groundLook(cover, plans.near, snow, undefined, { lawn: new Texture(), scans: { aggregate } });
  assert.notEqual(plain.customProgramCacheKey(), park.customProgramCacheKey());
  const shader = { uniforms: {}, vertexShader: "", fragmentShader: "#include <map_fragment>" };
  park.onBeforeCompile(shader);
  assert.equal(shader.uniforms.aggregate, aggregate);
  assert.match(shader.fragmentShader, /texture2D\( lawn,/);
});

test("mapped trail widths and points line up across a change in ground resolution", async () => {
  const { trailStrokes } = await import("./app/villeray/island/cover.ts");
  const paths = [["bare", 4, [[511, 532], [612, 532]]]];
  assert.deepEqual(trailStrokes(paths, 1, 1, 512), [["#f0f", 4, [[-1, 20], [100, 20]]]]);
  assert.deepEqual(trailStrokes(paths, 1, 1, 2048), [["#f0f", 16, [[-4, 80], [400, 80]]]]);
});

test("shore and stair meshes follow the surveyed terrain within the mobile geometry budget", { skip: !existsSync(new URL("5_7.bin", island)) }, async () => {
  const { trailFurniture } = await import("./app/villeray/island/trails.ts");
  const { levelAt, plans } = await import("./app/villeray/island/shapes.ts");
  for (const [file, data] of tiles()) {
    const [i, j] = file.split(".")[0].split("_").map(Number);
    const bytes = gunzipSync(readFileSync(new URL(file, island)));
    const tile = tileOf(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    const level = (x, z) => levelAt(tile, plans.near, x - 512 * i, z - 512 * j);
    const solids = trailFurniture(data, level);
    assert.equal(solids.position.length > 0, data.steps.length + data.shore.length > 0);
    assert.ok(solids.position.length / 9 < 24000, file);
    assert.ok(solids.position.every(Number.isFinite));
    for (let n = 0; n < solids.position.length; n += 3) {
      const [x, y, z] = solids.position.slice(n, n + 3);
      assert.ok(Math.abs(y - level(x, z)) < 2.5, file + " " + [x, y, z]);
    }
  }
});

test("dense woodland has an understorey confined to the measured canopy", async () => {
  const { groveOf } = await import("./app/villeray/island/mountainPark.ts");
  let total = 0;
  for (const [file, data] of tiles()) {
    const [i, j] = file.split(".")[0].split("_").map(Number);
    assert.equal(data.shade.length, 64 * 64);
    const grove = groveOf(data, [i * 512, j * 512]);
    assert.ok(data.understorey.length < 850);
    for (const [x, z] of data.understorey) {
      assert.ok(data.shade[Math.floor(z / 80) * 64 + Math.floor(x / 80)] > 190);
      total++;
    }
    assert.equal(grove.forest.beds.length, data.understorey.length);
  }
  assert.ok(total > 500);
});

test("treads rise clear of the ground across the slope", async () => {
  const { trailFurniture } = await import("./app/villeray/island/trails.ts");
  const level = (x, z) => x * 0.45 + z * 0.15;
  const s = trailFurniture({ steps: [[3, 0.4, true, false, [[0, 0], [0, 4]]]], shore: [] }, level);
  let above = 0;
  for (let i = 0; i < s.position.length; i += 3) {
    const [x, y, z] = s.position.slice(i, i + 3);
    if (s.normal[i+1] > 0.5) {
      assert.ok(y > level(x, z) && y < level(1.5, z) + 0.28);
      above++;
    }
  }
  assert.ok(above >= 60);
});

test("steps across a hillside support both feet at one level and leave the slope beside them alone", async () => {
  const { trailFurniture } = await import("./app/villeray/island/trails.ts");
  const level = (x, z) => x * 0.45 + z * 0.15;
  const s = trailFurniture({ steps: [[3, 0.4, true, false, [[0, 0], [0, 4]]]], shore: [] }, level);
  assert.equal(s.floor(-1, 2), s.floor(1, 2));
  assert.ok(s.floor(0, 2) > level(1.5, 2));
  assert.equal(s.floor(2, 2), undefined);
});

test("furniture and walkers stand on the stone paving at Kondiaronk", async () => {
  const { lookoutHeight } = await import("./app/villeray/island/royal.ts");
  assert.equal(lookoutHeight(2696, 4596), 144.68);
  assert.ok(lookoutHeight(2673, 4584) > 145.4);
  assert.equal(lookoutHeight(2632, 4006), undefined);
});

test("mapped steps give way to the chalet landing and its paved terrace", async () => {
  const { trailFurniture } = await import("./app/villeray/island/trails.ts");
  const { lookoutHeight } = await import("./app/villeray/island/royal.ts");
  const [, data] = tiles().find(([file]) => file === "5_8.bin");
  const s = trailFurniture(data, () => 144.6);
  const onLanding = data.steps.filter(([, , , , line]) => line.every(([x, z]) => lookoutHeight(x, z) !== undefined));
  assert.ok(onLanding.length);
  for (const [, , , , [a, b]] of onLanding)
    assert.equal(s.floor((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), undefined);
});

test("Kondiaronk uses stone paving on the terrace and landing", { skip: !existsSync(new URL("5_8.bin", island)) }, async () => {
  const { royal } = await import("./app/villeray/island/royal.ts");
  const { stuffs } = await import("./app/villeray/island/dressing.ts");
  const bytes = gunzipSync(readFileSync(new URL("5_8.bin", island)));
  const t = tileOf(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const { shape } = royal(t, "near", 5, 8);
  assert.ok(shape.look.filter((value, n) => n % 4 === 3 && value === stuffs.paving).length >= 150);
});
