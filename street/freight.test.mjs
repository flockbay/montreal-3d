import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { pack, unpack } from "./app/villeray/freight.ts";
import { pieces, sides } from "./app/villeray/pieces.ts";
import { Sheets } from "./app/villeray/roofs.ts";

const camera = new T.PerspectiveCamera(48, 1, 0.1, 5000);
const render = { getRenderTarget: () => ({ height: 1000 }) };
/** What a worker's message does to its contents. */
const sent = (group) => {
  const { load, transfer } = pack(group);
  return structuredClone(load, { transfer });
};
function range(mesh, x, y, z) {
  camera.position.set(x, y, z);
  camera.updateMatrixWorld();
  mesh.onBeforeRender(render, null, camera);
  return { ...mesh.geometry.drawRange };
}
function roofs(name) {
  const sheet = new Sheets();
  for (let i = 0; i < 40; i++) {
    const x = i * 20,
      s = 0.1 + (i % 7);
    sheet.fan(
      [[x, 8, 0], [x, 8, s], [x + s, 8, s], [x + s, 8, 0]],
      [0, 1, 0],
      new T.Color("#884422"),
      2,
      ([x, , z]) => [x, z],
      i,
    );
  }
  const material = new T.Material();
  material.name = name;
  const group = new T.Group();
  group.add(...sheet.meshes(material, 150));
  return group;
}

test("a group arrives with the same shapes, and draws the same parts of them", () => {
  const group = roofs("roofs"),
    look = new T.Material();
  const before = group.children.map((m) => [
    [...m.geometry.attributes.position.array],
    [...m.geometry.index.array],
    range(m, 60, 40, 30),
    range(m, 60, 2, 30),
    m.boundingSphere.radius,
    [...m.userData.owners],
  ]);
  const made = unpack(sent(group), { roofs: look });
  assert.equal(made.children.length, before.length);
  const [first, second] = made.children;
  assert.equal(first.geometry, second.geometry, "pieces share one shape");
  assert.equal(first.material, look);
  made.children.forEach((m, i) =>
    assert.deepEqual(
      [
        [...m.geometry.attributes.position.array],
        [...m.geometry.index.array],
        range(m, 60, 40, 30),
        range(m, 60, 2, 30),
        m.boundingSphere.radius,
        [...m.userData.owners],
      ],
      before[i],
    ),
  );
  assert.ok(first.geometry.attributes.normal.normalized);
  assert.ok(first.geometry.boundingBox && first.geometry.boundingSphere);
});

test("groups keep their names and what hangs in them", () => {
  const group = roofs("roofs"),
    far = new T.Group();
  far.name = "far";
  group.children[0].castShadow = true;
  group.children[0].name = "roofs";
  far.add(group.children.at(-1));
  group.add(far);
  const made = unpack(sent(group), { roofs: new T.Material() });
  assert.equal(made.getObjectByName("far").children.length, 1);
  assert.equal(made.getObjectByName("roofs").castShadow, true);
  assert.equal(made.getObjectByName("far").children[0].castShadow, false);
});
