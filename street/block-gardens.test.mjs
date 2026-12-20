import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import * as T from "three";
import { nearWalls } from "./app/villeray/observations.ts";

// Node's TypeScript loader needs the extensions omitted by the web bundler.
const root = new URL("./app/villeray/", import.meta.url).href;
const hooks = registerHooks({
  resolve(path, context, next) {
    if (
      context.parentURL?.startsWith(root) &&
      path.startsWith("./") &&
      !path.endsWith(".ts")
    )
      return next(path + ".ts", context);
    return next(path, context);
  },
});
const { gardens } = await import("./app/villeray/model.ts");
hooks.deregister();

test("district tree detail follows camera distance within the four-street instance budget", () => {
  const data = JSON.parse(
    gunzipSync(readFileSync("public/district/district.bin")),
  );
  const faces = data.buildings
    .flatMap((b) => b.faces)
    .filter((f) =>
      /^7[34]\d\d.* (Henri-Julien|Berri|De Chateaubriand|Saint-Denis)$/.test(
        f.address,
      ),
    );
  const inRange = nearWalls(faces, 15);
  const count = data.trees.filter(
    ([x, z, , pine]) => !pine && inRange(x, z),
  ).length;
  assert.ok(count > 100);
  const garden = gardens(
    data,
    [],
    new Map(faces.map((f) => [f, { openings: [], color: null }])),
  );
  garden.updateMatrixWorld(true);
  const camera = new T.PerspectiveCamera();
  let bytes = 0,
    trunks = 0;
  for (const tile of garden.children.filter((o) => o.isLOD)) {
    const [near, far] = tile.levels.map((l) => l.object);
    camera.position.copy(tile.position);
    camera.updateMatrixWorld();
    tile.update(camera);
    assert.ok(near.visible && !far.visible);
    camera.position.y += 300;
    camera.updateMatrixWorld();
    tile.update(camera);
    assert.ok(!near.visible && far.visible);
    trunks += far.children[0].count;
    for (const mesh of near.children) {
      bytes +=
        mesh.instanceMatrix.array.byteLength +
        (mesh.instanceColor?.array.byteLength ?? 0);
    }
  }
  assert.equal(trunks, count);
  assert.ok(
    bytes > 0 && bytes <= 1024 * 1024,
    bytes + " branch and leaf bytes",
  );
});
