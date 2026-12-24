import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { Sight } from "./app/villeray/sight.ts";
import { chunksOf, outfit } from "./app/villeray/outfit.ts";

const camera = new T.PerspectiveCamera(48, 0.5, 0.1, 5000);
const lookAt = (x, y, z) => {
  camera.lookAt(x, y, z);
  camera.updateMatrixWorld();
};

test("what is in the picture is always seen, what lies behind is not", () => {
  const sight = new Sight();
  camera.position.set(0, 2, 0);
  lookAt(0, 2, -50);
  assert.ok(sight.update(camera));
  assert.ok(sight.sees(0, 2, -50, 1));
  assert.ok(!sight.sees(0, 2, 50, 1));
  // Small movements stay within the margin.
  lookAt(2, 2, -50);
  assert.ok(!sight.update(camera));
  const frustum = new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    ),
  );
  for (let x = -40; x <= 40; x += 2)
    if (frustum.containsPoint(new T.Vector3(x, 2, -60)))
      assert.ok(sight.sees(x, 2, -60, 0), String(x));
  lookAt(50, 2, 0);
  assert.ok(sight.update(camera));
  assert.ok(!sight.sees(0, 2, -50, 1));
});

test("vents behind the camera only cast shadows", () => {
  const things = outfit({ value: 0 });
  things.keep(
    "block",
    chunksOf([-50, 50].map((z) => ({
      kind: "vent",
      x: 0,
      y: 8,
      z,
      turn: 0,
      size: [1, 1, 1],
      color: "#ffffff",
    }))),
  );
  assert.ok(things.focus(0, 0, 60, 0));
  camera.position.set(0, 2, 0);
  lookAt(0, 2, -50);
  const sight = new Sight();
  sight.update(camera);
  things.look(sight);
  const counts = Object.fromEntries(
    things.children.map((m) => [m.name, [m.count, m.castShadow]]),
  );
  assert.deepEqual(counts, { "vent shade": [2, true], vent: [1, false] });
});
