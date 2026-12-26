import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { frontShrubs } from "./app/villeray/driving/frontShrubs.ts";
import { body } from "./app/villeray/driving/car.ts";

function bed() {
  const mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 3);
  [3, 3.4, 30].forEach((x, i) => mesh.setMatrixAt(i, new T.Matrix4().makeScale(0.6, 1, 0.6).setPosition(x, 0.5, 0)));
  return mesh;
}
const rolling = (x) => Object.assign(body(x, 0, 0, 2.2, 0.9), { vx: 8 });
const tall = (mesh, i) => new T.Vector3().setFromMatrixColumn(new T.Matrix4().fromArray(mesh.instanceMatrix.array, i * 16), 1).length();

test("bushes before a home lie down under a car, once, and stay so when the front is built again", () => {
  const shrubs = frontShrubs(),
    mesh = bed();
  shrubs.watch(mesh);
  assert.deepEqual(shrubs.struck(Object.assign(rolling(1.5), { vx: 0.1 }), () => 0), [], "a car at rest bends nothing");
  assert.equal(shrubs.struck(rolling(1.5), () => 0).length, 2);
  assert.deepEqual(shrubs.struck(rolling(1.5), () => 0), []);
  let frames = 0;
  while (shrubs.advance(1 / 60) !== undefined && frames < 100) frames++;
  assert.ok(frames > 5 && frames < 30, "they take a moment: " + frames);
  assert.ok(tall(mesh, 0) < 0.6 && tall(mesh, 1) < 0.6);
  assert.equal(tall(mesh, 2), 1, "those out of reach stand");

  mesh.dispose();
  const again = bed();
  shrubs.watch(again);
  assert.ok(tall(again, 0) < 0.6 && tall(again, 2) === 1);
  assert.deepEqual(shrubs.struck(rolling(1.5), () => 0), [], "the front that went away is forgotten");
  shrubs.stand();
  assert.equal(tall(again, 0), 1);
  assert.equal(shrubs.struck(rolling(1.5), () => 0).length, 2);
});

test("bushes answer when the graphics chip alone holds their places", () => {
  const shrubs = frontShrubs(),
    mesh = bed();
  shrubs.watch(mesh);
  mesh.instanceMatrix.array = null;
  assert.equal(shrubs.struck(rolling(1.5), () => 0).length, 2);
  shrubs.advance(1);
  assert.ok(tall(mesh, 0) < 0.6);
  assert.equal(mesh.instanceMatrix.updateRanges.length, 2, "only what changed is sent");
});
