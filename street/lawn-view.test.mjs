import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { lawnSeen } from "./app/villeray/lawnView.ts";

const camera = (yaw, pitch, aspect = 1.6, fov = 60) => {
  const c = new T.PerspectiveCamera(fov, aspect, 0.07, 4000);
  c.position.set(31, 2.4, -57);
  c.rotation.set(pitch, yaw, 0, "YXZ");
  c.updateMatrixWorld();
  c.updateProjectionMatrix();
  return c;
};
const far = 19;

test("every spot of lawn in the picture is grown, whichever way the camera looks", () => {
  for (let yaw = 0; yaw < 6.3; yaw += 0.37)
    for (const pitch of [0.3, 0, -0.2, -0.6, -1.1, -1.5])
      for (const aspect of [0.46, 1.6]) {
        const c = camera(yaw, pitch, aspect, 80);
        const [x0, z0, x1, z1] = lawnSeen(c, far);
        const view = new T.Frustum().setFromProjectionMatrix(
          new T.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse),
        );
        for (let x = -far; x <= far; x += 1.7)
          for (let z = -far; z <= far; z += 1.7) {
            if (Math.hypot(x, z) > far) continue;
            const p = new T.Vector3(31 + x, 0, -57 + z);
            if (view.containsPoint(p))
              assert.ok(p.x >= x0 && p.x <= x1 && p.z >= z0 && p.z <= z1, `${yaw} ${pitch} ${x} ${z}`);
          }
      }
});

test("what lies behind the camera is left out", () => {
  const [x0, z0, x1, z1] = lawnSeen(camera(0, -0.1), far);
  assert.ok((x1 - x0) * (z1 - z0) < 0.6 * (2 * far) ** 2);
});
