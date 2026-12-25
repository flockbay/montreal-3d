import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import sharp from "sharp";
import { pavementHeight, sidewalkGeometry, treeBeds } from "./app/villeray/slabs.ts";
import { inside } from "./app/villeray/geo.ts";
import { atOnce } from "./app/villeray/chores.ts";
import { pitGeometry, pitsAround } from "./app/villeray/treePits.ts";
const district = JSON.parse(
  gunzipSync(readFileSync("public/district/district.bin")),
);
test("surface scans preserve aggregate detail within the mobile download budget", async () => {
  let bytes = 0;
  for (const name of ["asphalt", "cracks", "concrete"]) {
    const buf = readFileSync("public/paving/" + name + ".webp");
    const image = sharp(buf);
    const { width, height } = await image.metadata();
    assert.equal(width, 1024);
    assert.equal(height, width);
    const stats = await image.stats();
    assert.ok(stats.channels[0].stdev > 10);
    bytes += buf.length;
  }
  assert.ok(bytes < 900000, String(bytes));
});
test("sidewalk follows each triangle of the terrain, including the diagonal", () => {
  const h = Array(513 * 449).fill(0);
  const i = 224 * 513 + 256;
  h[i + 1] = 100;
  h[i + 513] = 200;
  h[i + 514] = 400;
  assert.equal(pavementHeight(h, 2, 2), 0.75);
  assert.equal(pavementHeight(h, 6, 6), 2.75);
  assert.equal(pavementHeight(h, 4, 4), 1.5);
});
test("nearby slab tops clear the actual terrain across long spans and curves", () => {
  for (const [x, z] of [
    [170, 546],
    [120, 637],
    [-50, 850],
  ]) {
    const mesh = sidewalkGeometry(district.walk, district.heights, x, z);
    const { position: p, uv } = mesh.attributes;
    assert.ok(p.count > 50 && p.count < 180000);
    assert.ok(
      p.array.every(Number.isFinite) && uv.array.every(Number.isFinite),
    );
    let decks = 0,
      faces = 0;
    for (let i = 0; i < p.count; i += 3) {
      const average = (fn) => (fn(i) + fn(i + 1) + fn(i + 2)) / 3;
      const px = average((j) => p.getX(j)),
        pz = average((j) => p.getZ(j));
      const elevation =
        average((j) => p.getY(j)) - pavementHeight(district.heights, px, pz);
      if (uv.getY(i) === 0) {
        assert.ok(
          mesh.attributes.normal.getY(i) >= 0,
          "slab top must face the sky",
        );
        assert.ok(
          Math.abs(elevation - 0.105) < 0.001,
          "floating slab at " + px + " " + pz,
        );
        decks++;
      } else faces++;
    }
    assert.ok(decks && faces);
  }
});
test("a step to the side finds the sidewalks it knows, and draws the same as a fresh start", () => {
  const known = new Map();
  sidewalkGeometry(district.walk, district.heights, 120, 637, known);
  const stepped = sidewalkGeometry(district.walk, district.heights, 150, 660, known),
    fresh = sidewalkGeometry(district.walk, district.heights, 150, 660);
  for (const name of ["position", "uv", "normal"])
    assert.deepEqual(stepped.attributes[name].array, fresh.attributes[name].array);
  assert.ok([...known.values()].filter((w) => w.parts).length < known.size / 4, "far ones are let go");
});
test("the pond interior gets no sidewalk", () => {
  assert.equal(
    sidewalkGeometry(district.walk, district.heights, -300, 1100).attributes
      .position.count,
    0,
  );
});
test("tree beds lie on the local sidewalk and exclude street trees outside it", () => {
  const beds = treeBeds(district.walk, district.trees, inside, 120, 637);
  assert.ok(beds.length > 2 && beds.length < 120);
  for (const { x, z, outline } of beds) {
    assert.ok(inside([x, z], outline));
  }
});
test("tree pits are cut inside the sidewalk, clear of its kerb", () => {
  const pits = atOnce(pitsAround(district.walk, district.trees, 120, 637));
  assert.ok(pits.length > 2);
  for (const { x, z, along, half } of pits) {
    assert.ok(Math.abs(Math.hypot(...along) - 1) < 1e-9);
    assert.ok(half[0] >= 0.25 && half[0] <= 0.76);
    assert.ok(half[1] >= 0.2 && half[1] <= 0.56);
    assert.ok(district.walk.some((outline) => inside([x, z], outline)));
  }
  const { position, pit } = pitGeometry(pits, district.heights).attributes;
  assert.equal(position.count, pit.count);
  assert.ok(position.array.every(Number.isFinite));
});
