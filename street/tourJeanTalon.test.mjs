import assert from "node:assert/strict";
import test from "node:test";
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { carve } from "./app/villeray/landmarks/index.ts";
import { tourJeanTalon } from "./app/villeray/landmarks/petite-patrie/tourJeanTalon.ts";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

test("Tour Jean-Talon steps back in five bays above a low podium at the Métro entrance", () => {
  const { buildings, heights } = JSON.parse(gunzipSync(readFileSync("public/areas/petite-patrie/district/district.bin")));
  const roof = buildings.find((b) => b.id === tourJeanTalon.roofs[0]);
  assert.ok(roof.faces.some((f) => f.address === "522 rue Jean-Talon Est"));
  assert.deepEqual(tourJeanTalon.origin, roof.center);
  for (const level of [0, 1, 2]) {
    const kit = carve(tourJeanTalon, level, heights);
    const mesh = new Mesh(kit.geometry(), new MeshBasicMaterial({ side: DoubleSide }));
    const front = [-21, -12, -4, 5, 14].map((x) =>
      new Raycaster(new Vector3(x, 20, 45), new Vector3(0, 0, -1)).intersectObject(mesh)[0].point.z);
    for (let i = 1; i < front.length; i++) assert.ok(front[i - 1] - front[i] > 2.2);
    const roofAt = (x, z) => new Raycaster(new Vector3(x, 60, z), new Vector3(0, -1, 0)).intersectObject(mesh)[0].point.y;
    assert.ok(roofAt(12, -25) < 9);
    assert.ok(Math.abs(roofAt(4, 9) - roof.h) < 2);
    assert.ok(kit.triangles < [22000, 9000, 2500][level], String(kit.triangles));
  }
});
