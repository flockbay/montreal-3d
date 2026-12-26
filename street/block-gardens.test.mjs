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
      !/\.(ts|json)$/.test(path)
    )
      return next(path + ".ts", context);
    return next(path, context);
  },
});
const { details } = await import("./app/villeray/model.ts");
const { gardens, modelOf, nursery } = await import("./app/villeray/gardens.ts");
const { Sight } = await import("./app/villeray/sight.ts");
const { blades } = await import("./app/villeray/grass.ts");
hooks.deregister();

const read = (name) => JSON.parse(gunzipSync(readFileSync("public/" + name + ".bin")));
const drawn = (garden) => {
  const count = { near: 0, middle: 0, meshes: 0, triangles: 0 };
  for (const mesh of garden.getObjectByName("close").children) {
    if (!mesh.visible) continue;
    const { instanceCount, index, drawRange } = mesh.geometry;
    const [part, level] = mesh.name.split(" ");
    if (part === "leaves") count[level] += instanceCount;
    count.meshes++;
    count.triangles += (instanceCount * Math.min(index.count, drawRange.count)) / 3;
  }
  return count;
};
test("only trees near the camera are drawn leaf by leaf", () => {
  const garden = gardens(read("district/district"), read("greenery/forest"));
  const camera = new T.PerspectiveCamera(42, 1.5, 0.5, 6000),
    sight = new Sight();
  const from = (x, y, z) => {
    camera.position.set(x, y, z);
    camera.lookAt(-250, 0, 1017);
    camera.updateMatrixWorld();
    sight.update(camera);
    garden.look(sight);
    return drawn(garden);
  };
  const edge = from(-268, 16, 1058);
  assert.ok(edge.near > 0 && edge.middle > edge.near, JSON.stringify(edge));
  assert.ok(edge.triangles < 2.2e6, JSON.stringify(edge));
  const high = from(-250, 900, 1300);
  assert.deepEqual([high.near, high.middle], [0, 0]);
  garden.setSeason("winter");
  const winter = from(-268, 16, 1058);
  assert.ok(winter.triangles < 2.2e6, JSON.stringify(winter));
});
test("The lawn grows only around someone standing on it without snow", () => {
  const land = { snow: { value: 0 } };
  const lawn = blades(read("district/district").heights, land, new T.Texture(), new T.Vector2(), new T.Vector4(), false);
  const camera = new T.PerspectiveCamera();
  const shown = (above) => {
    camera.position.set(3, 40 + above, -2);
    camera.updateMatrixWorld();
    lawn.follow(camera, 40);
    return lawn.visible;
  };
  assert.ok(shown(1.7) && !shown(60));
  land.snow.value = 1;
  assert.ok(!shown(1.7));
  assert.ok(lawn.children.every((m) => m.geometry.instanceCount < 40000));
  lawn.drain();
});
test("every habit has a model at every age", () => {
  for (const form of new Set(nursery.map(([form]) => form)))
    for (const age of form === "shrub" || form === "hedge" ? ["young"] : ["young", "grown", "great"])
      for (const i of [0, 1, 7]) assert.ok(modelOf(form, age, i) >= 0);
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
test("each mapped shrub has a planted base and a stem in the same visibility group", () => {
  const plants = JSON.parse(readFileSync("fixtures/fronts.json")).flatMap((d) => d.hedges ?? []);
  const { frontage } = gardens(
    read("district/district"),
    read("greenery/forest"),
    undefined,
    plants,
  );
  assert.ok(plants.length);
  const [x, z] = plants[0];
  for (const name of ["soil", "stems"]) {
    const beds = frontage.children.filter((m) => m.name === name);
    assert.equal(beds.reduce((n, m) => n + m.count, 0), plants.length);
    const m = new T.Matrix4();
    const places = beds.flatMap((bed) =>
      Array.from({ length: bed.count }, (_, i) => {
        bed.getMatrixAt(i, m);
        return [m.elements[12], m.elements[14]];
      }),
    );
    assert.ok(places.some(([u, v]) => Math.hypot(u - x, v - z) < 0.001));
  }
});
