import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import * as T from "three";
import { frontKey } from "./app/villeray/shops.ts";
import { observations, nearWalls } from "./app/villeray/observations.ts";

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
const { gardens, details } = await import("./app/villeray/model.ts");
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
  const inventory = JSON.parse(
    gunzipSync(readFileSync("public/greenery/forest.bin")),
  );
  const selected = data.trees
    .map(([x, z, , pine], i) => (!pine && inRange(x, z) ? i : -1))
    .filter((i) => i >= 0);
  const garden = gardens(
    { ...data, trees: selected.map((i) => data.trees[i]) },
    {
      ...inventory,
      records: selected.map((i) => inventory.records[i]),
      beds: inventory.beds.filter(([x, z]) => inRange(x, z)),
    },
  );
  garden.updateMatrixWorld(true);
  const camera = new T.PerspectiveCamera();
  let bytes = 0,
    trunks = 0;
  for (const tile of garden.getObjectByName("tiles").children) {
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
test("a registered storefront overrides the underlying residential entrance on Saint-Denis", () => {
  const read = (name) =>
    JSON.parse(gunzipSync(readFileSync("public/district/" + name + ".bin")));
  const { buildings, heights } = read("district");
  const address = "7497–7499 rue Saint-Denis";
  const b = buildings.find((b) => b.faces.some((f) => f.address === address));
  const f = b.faces.find((f) => f.address === address);
  assert.equal(f.use, "residential");
  const owned = read("shops").map((s) => frontKey(s.faceA, s.faceB));
  assert.ok(owned.includes(frontKey(f.a, f.b)));
  const model = { buildings: [{ ...b, faces: [f] }], heights };
  const elevation = observations(model.buildings, [
    {
      address,
      color: null,
      confidence: 0.7,
      openings: [{ kind: "door", x: 0.75, y: 0.665, w: 0.19, h: 0.24 }],
    },
  ]);
  function countInclinedPieces(keys) {
    const mesh = details(model, ...f.a, new Set(keys), elevation);
    const transform = new T.Matrix4();
    let rails = 0;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, transform);
      if (transform.elements[9] !== 0) rails++;
    }
    return rails;
  }
  assert.ok(countInclinedPieces([]) > 0);
  assert.equal(countInclinedPieces(owned), 0);
});
test("winter strips deciduous crowns at both distances, including larch, then restores the same summer trees", () => {
  const data = JSON.parse(
    gunzipSync(readFileSync("public/district/district.bin")),
  );
  const inventory = JSON.parse(
    gunzipSync(readFileSync("public/greenery/forest.bin")),
  );
  const forest = gardens(data, inventory);
  const tiles = forest.getObjectByName("tiles").children;
  const groves = forest.getObjectByName("groves");
  const grown = () =>
    groves.children
      .filter((m) => m.name === "leaves" && m.visible)
      .reduce((sum, m) => sum + m.count, 0);
  const leaves = (level) =>
    tiles.flatMap((tile) =>
      tile.levels[level].object.children.filter(
        (m) => m.name === "leaves" && m.visible,
      ),
    );
  const count = (level) => leaves(level).reduce((sum, m) => sum + m.count, 0);
  const summer = leaves(0).map((m) => m.instanceColor.array.slice());
  const evergreen = inventory.records.filter(([s]) =>
    /^(Pinus|Picea|Abies|Thuja|Juniperus|Tsuga)/.test(inventory.species[s][0]),
  ).length;
  for (const level of [0, 1]) assert.equal(count(level), 15011);
  assert.equal(grown(), 15011);
  assert.ok(groves.children.length < 100);
  forest.setSeason("autumn");
  assert.ok(
    leaves(0).some((m, i) => m.instanceColor.array[0] !== summer[i][0]),
  );
  forest.setSeason("winter");
  for (const level of [0, 1]) assert.equal(count(level), evergreen);
  assert.equal(grown(), evergreen);
  forest.setRange(2000);
  assert.ok(groves.visible && !forest.getObjectByName("tiles").visible);
  forest.setRange(400);
  assert.ok(!groves.visible && forest.getObjectByName("tiles").visible);
  forest.setSeason("summer");
  assert.deepEqual(
    leaves(0).map((m) => m.instanceColor.array),
    summer,
  );
});

test("each mapped shrub has a planted base and a stem in the same visibility group", () => {
  const read = (name) =>
    JSON.parse(gunzipSync(readFileSync("public/" + name + ".bin")));
  const plants = JSON.parse(readFileSync("fixtures/fronts.json")).flatMap((d) => d.hedges ?? []);
  const { frontage } = gardens(
    read("district/district"),
    read("greenery/forest"),
    undefined,
    plants,
  );
  assert.ok(plants.length);
  for (const name of ["soil", "stems"]) {
    const surface = frontage.getObjectByName(name);
    assert.equal(surface?.count, plants.length);
    const m = new T.Matrix4();
    surface.getMatrixAt(0, m);
    assert.ok(Math.abs(m.elements[12] - plants[0][0]) < 0.001);
    assert.ok(Math.abs(m.elements[14] - plants[0][1]) < 0.001);
  }
});
