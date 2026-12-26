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

// No front brings anything itself.
const alone = { passing: () => undefined, stirs: () => 0, whole: () => "no" };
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
  assert.ok(things.focus(0, 0, 60, alone));
  camera.position.set(0, 2, 0);
  lookAt(0, 2, -50);
  const sight = new Sight();
  sight.update(camera);
  things.look(sight, alone);
  const counts = Object.fromEntries(
    things.children.map((m) => [m.name, [m.count, m.castShadow]]),
  );
  assert.deepEqual(counts, { "vent shade": [2, true], vent: [1, false] });
});

test("the balconies of a square give way as its fronts come, and come back when they leave", () => {
  const things = outfit({ value: 0 });
  const rail = (x) => ({ kind: "post", x, y: 3, z: -30, turn: 0, size: [1, 1, 1], color: "#ffffff", street: true });
  things.keep("block", chunksOf([rail(65), rail(95)]));
  camera.position.set(80, 2, 20);
  lookAt(80, 2, -50);
  const sight = new Sight();
  sight.update(camera);
  let state = "no",
    stirs = 0;
  const fronts = { passing: () => ({ share: 0.25 }), stirs: () => stirs, whole: (square) => (square === "0/-1" ? state : "no") };
  const counts = (now) => {
    state = now;
    stirs++;
    things.look(sight, fronts);
    return Object.fromEntries(things.children.filter((m) => m.visible).map((m) => [m.name, m.count]));
  };
  things.focus(60, 0, 60, fronts);
  assert.deepEqual(counts("no"), { "post shade": 2, post: 2 });
  assert.deepEqual(counts("coming"), { "post shade": 1, post: 1, "post leaving": 1 });
  assert.deepEqual(counts("yes"), { "post shade": 1, post: 1 });
  assert.deepEqual(counts("leaving"), { "post shade": 2, post: 1, "post coming": 1 });
});

test("on the way the margin lies ahead, so it lasts twice as long, and what is in the picture stays seen", () => {
  const sight = new Sight(),
    frustum = new T.Frustum();
  let looks = 0,
    metres = 0;
  // Along a street with a bend in it, half a metre in each frame.
  for (let i = 0, x = 0, z = 0, yaw = 0; i < 300; i++) {
    if (i > 100 && i < 180) yaw += 0.02;
    x -= Math.sin(yaw) * 0.5;
    z -= Math.cos(yaw) * 0.5;
    if (i <= 100) metres += 0.5;
    camera.position.set(x, 2, z);
    lookAt(x - Math.sin(yaw) * 50, 1, z - Math.cos(yaw) * 50);
    if (sight.update(camera, true) && i <= 100) looks++;
    assert.ok(sight.eye.distanceTo(camera.position) <= sight.slack);
    frustum.setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    for (let u = -30; u <= 30; u += 3)
      for (let v = -30; v <= 30; v += 3) {
        const spot = new T.Vector3(x + u, 1, z + v);
        if (frustum.containsPoint(spot)) assert.ok(sight.sees(spot.x, 1, spot.z, 0), `${i} ${u} ${v}`);
      }
  }
  assert.ok(metres / looks > 2.2, `${looks} looks in ${metres} m`);
});

test("a camera set down elsewhere is seen from there, not from ahead of it", () => {
  const sight = new Sight();
  camera.position.set(0, 2, 0);
  lookAt(0, 2, -50);
  sight.update(camera, true);
  camera.position.set(40, 2, 0);
  lookAt(40, 2, -50);
  assert.ok(sight.update(camera, true));
  assert.equal(sight.eye.distanceTo(camera.position), 0);
});

test("only a camera that jumps past the margin asks for everything at once", () => {
  const sight = new Sight();
  const at = (z, yaw = 0) => {
    camera.position.set(0, 2, z);
    lookAt(-50 * Math.sin(yaw), 2, z - 50 * Math.cos(yaw));
    return sight.update(camera, true);
  };
  at(0);
  for (let i = 1; i < 40; i++) {
    at(-0.5 * i);
    assert.ok(!sight.abrupt || i < 3, String(i));
  }
  assert.ok(at(-20, 1.2) && sight.abrupt && sight.before === sight.turn);
});
