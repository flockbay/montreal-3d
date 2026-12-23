import assert from "node:assert/strict";
import test from "node:test";
import { PerspectiveCamera, Vector3 } from "three";
import {
  glide,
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

test("keys glide over the ground the way the camera faces", () => {
  const camera = new PerspectiveCamera(48, 1, 1, 9000);
  const target = new Vector3(10, 4, 20);
  // Seen from the east, so ahead is west and right is north.
  camera.position.set(110, 104, 20);
  glide(camera, target, 30, 0);
  assert.ok(target.distanceTo(new Vector3(-20, 4, 20)) < 1e-6);
  glide(camera, target, 0, 5);
  assert.ok(target.distanceTo(new Vector3(-20, 4, 15)) < 1e-6);
  assert.ok(camera.position.distanceTo(new Vector3(80, 104, 15)) < 1e-6);
});
