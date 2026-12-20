import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import test from "node:test";
import * as T from "three";
import { terrainTiles } from "./app/villeray/terrain.ts";

const { heights } = JSON.parse(
  gunzipSync(readFileSync("public/district/district.bin")),
);
const tiles = terrainTiles(heights);
test("terrain keeps every elevation, map coordinate, triangle and smooth normal at tile boundaries", () => {
  const grid = new T.PlaneGeometry(4096, 3584, 512, 448);
  grid.rotateX(-Math.PI / 2);
  heights.forEach((h, i) => grid.attributes.position.setY(i, h / 100));
  grid.computeVertexNormals();
  const first = tiles[0];
  for (const key of ["position", "normal", "uv"]) {
    const attr = first.attributes[key];
    for (const tile of tiles) assert.equal(tile.attributes[key], attr);
    assert.equal(attr.count, grid.attributes[key].count);
    let delta = 0;
    attr.array.forEach((v, i) => {
      delta = Math.max(delta, Math.abs(v - grid.attributes[key].array[i]));
    });
    assert.ok(delta < 1e-6, key + " error " + delta);
  }
  const seen = new Uint8Array(512 * 448);
  for (const tile of tiles) {
    for (
      let i = tile.drawRange.start;
      i < tile.drawRange.start + tile.drawRange.count;
      i += 6
    ) {
      const index = tile.index.array;
      const a = index[i],
        column = a % 513,
        row = Math.floor(a / 513);
      const cell = row * 512 + column;
      assert.ok(column < 512 && row < 448);
      seen[cell]++;
      for (let j = 0; j < 6; j++)
        assert.equal(index[i + j], grid.index.array[6 * cell + j]);
    }
  }
  assert.ok(seen.every((n) => n === 1));
});
test("tile bounds contain all referenced points and cull distant ground at street level", () => {
  const point = new T.Vector3();
  const camera = new T.PerspectiveCamera(48, 390 / 844, 0.35, 940);
  camera.position.set(154, 25, 665);
  camera.lookAt(154, 9, 640);
  camera.updateMatrixWorld();
  const frustum = new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    ),
  );
  let count = 0;
  for (const tile of tiles) {
    const { start, count: n } = tile.drawRange;
    for (let i = start; i < start + n; i++) {
      point.fromBufferAttribute(tile.attributes.position, tile.index.array[i]);
      assert.ok(tile.boundingSphere.containsPoint(point));
    }
    if (frustum.intersectsSphere(tile.boundingSphere)) count += n / 3;
  }
  assert.ok(count > 0 && count < 150000, "terrain triangles " + count);
});
