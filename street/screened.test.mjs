import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { fixtures, screenOff } from "./app/villeray/screened.ts";

/** Houses that hide everything west of a line. */
const skyline = { on: true, hidesBox: (box) => box.max.x < 0 };
const shown = (mesh) => mesh.layers.isEnabled(0);

test("benches that were set out anew are looked for where they stand now", () => {
  const benches = new T.InstancedMesh(new T.BoxGeometry(2, 1, 1), new T.MeshBasicMaterial(), 4);
  const setOut = (...places) => {
    benches.count = places.length;
    places.forEach((x, i) => benches.setMatrixAt(i, new T.Matrix4().setPosition(x, 0, 0)));
    benches.instanceMatrix.needsUpdate = true;
    benches.computeBoundingSphere();
  };
  setOut(-300, -280);
  const fixed = fixtures([benches]);
  screenOff(fixed, skyline);
  assert.ok(!shown(benches));
  setOut(20, 40, 60);
  screenOff(fixed, skyline);
  assert.ok(shown(benches));
  setOut(-50);
  screenOff(fixed, skyline);
  assert.ok(!shown(benches));
});

test("a mesh that stays is hidden and shown again with the houses", () => {
  const wall = new T.Mesh(new T.BoxGeometry(2, 1, 1), new T.MeshBasicMaterial());
  wall.geometry.computeBoundingBox();
  wall.position.x = -9;
  wall.updateMatrixWorld();
  screenOff([wall], skyline);
  assert.ok(!shown(wall));
  screenOff([wall], { ...skyline, on: false });
  assert.ok(shown(wall));
});
