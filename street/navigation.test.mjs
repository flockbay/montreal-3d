import assert from "node:assert/strict";
import test from "node:test";
import { PerspectiveCamera, Vector3 } from "three";
import {
  groundPoint,
  transformMap,
  zoomScale,
} from "./app/villeray/navigation.ts";
test("drag and anchored zoom keep a tilted street under the same finger", () => {
  const camera = new PerspectiveCamera(48, 1.6, 0.2, 9500);
  const target = new Vector3(50, 8, 100);
  camera.position.setFromSphericalCoords(140, 0.9, 0.8).add(target);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const from = [-0.3, 0.32],
    to = [0.21, -0.15];
  const a = groundPoint(camera, target, from);
  transformMap(camera, target, from, to, 0.6, 0.2, 0);
  assert.ok(Math.abs(camera.position.distanceTo(target) - 84) < 0.001);
  assert.ok(a.distanceTo(groundPoint(camera, target, to)) < 1e-5);
});
test("wheel units and pinch zoom are bounded", () => {
  assert.ok(zoomScale(100, 0) > 1);
  assert.ok(zoomScale(-3, 1) < 1);
  assert.ok(zoomScale(-9999, 0) >= 0.45);
  assert.equal(zoomScale(0, 0), 1);
});
