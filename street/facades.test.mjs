import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { atStreet, height, places, inside } from "./app/villeray/geo.ts";
import {
  bindDrawings,
  frontageFrame,
  facadeMeshes,
  wallRing,
} from "./app/villeray/facades.ts";
import { streetEye } from "./app/villeray/observations.ts";
import { Vector3 } from "three";
const asset = (name) =>
  JSON.parse(gunzipSync(readFileSync("public/district/" + name + ".bin")));
const district = asset("district");
const drawings = asset("facades");
const map = bindDrawings(district.buildings, drawings, new Set());
const roofs = new Set(drawings.map((d) => d.roof));
test("each drawing maps once, including paired fragments and shared roofs", () => {
  assert.equal(map.size, 48);
  assert.equal(new Set(map.values()).size, 46);
  assert.equal(bindDrawings(district.buildings, drawings, roofs).size, 0);
  for (const d of drawings) {
    assert.ok(
      places(district, map).some(
        (p) => p.name === d.name && map.get(p.face) === d,
      ),
    );
    const m = frontageFrame(d, 2);
    const mid = atStreet(d.a, d.b, 0.21);
    const p = new Vector3().applyMatrix4(m);
    assert.ok(p.distanceTo(new Vector3(mid[0], 2, mid[1])) < 0.0001);
    const left = new Vector3(-1, 0, 0).applyMatrix4(m);
    assert.ok(
      Math.hypot(left.x - d.b[0], left.z - d.b[1]) <
        Math.hypot(left.x - d.a[0], left.z - d.a[1]),
    );
    assert.ok(m.determinant() > 0);
  }
});
test("only the two covered balcony projections leave the rendered footprint", () => {
  const r = district.buildings.find((b) => b.id === 391);
  const ring = wallRing(r, map);
  assert.equal(r.rings[0].length - ring.length, 4);
  for (const d of drawings.filter((d) => d.projection)) {
    const p = atStreet(d.a, d.b, 1);
    assert.ok(inside(p, r.rings));
    assert.ok(!inside(p, [ring]));
  }
});
test("all stops have a street camera and render finite boxes, rails and curved treads", () => {
  const { poles } = asset("streets");
  for (const [face, d] of map) {
    const f = { ...face, a: d.a, b: d.b };
    for (const aspect of [390 / 844, 1440 / 900]) {
      assert.ok(
        streetEye(
          f,
          d.height,
          aspect,
          district.trees,
          poles,
          (x, z) => !district.buildings.some((b) => inside([x, z], b.rings)),
        ),
        d.name,
      );
    }
  }
  const group = facadeMeshes(drawings, (x, z) =>
    height(district.heights, x, z),
  );
  let boxes = 0,
    steps = 0;
  for (const m of group.children) {
    if (m.isInstancedMesh) {
      boxes += m.count;
      assert.ok(m.instanceMatrix.array.every(Number.isFinite));
    } else {
      steps += m.geometry.attributes.position.count;
      assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
    }
  }
  assert.ok(boxes > 20000);
  assert.ok(steps > 10000);
});
test("approach slabs meet sloped terrain at the sidewalk", async () => {
  const { Matrix4 } = await import("three");
  const terrain = (x, z) => height(district.heights, x, z);
  let count = 0;
  for (const d of drawings) {
    const i = d.boxes.findIndex((b) => b[6] === "#b3ac9c" && b[4] === 0.03);
    if (i === -1) continue;
    const slab = new Matrix4();
    facadeMeshes([d], terrain).children[0].getMatrixAt(i, slab);
    const end = new Vector3(0, 0.5, 0.5).applyMatrix4(slab);
    const rise = end.y - terrain(end.x, end.z);
    assert.ok(
      rise > 0 && rise < 0.05,
      d.name + " has " + rise + " m at the sidewalk",
    );
    count++;
  }
  assert.equal(count, 18);
});
