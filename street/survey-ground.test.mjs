import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { pavementHeight } from "./app/villeray/slabs.ts";
import test from "node:test";
import assert from "node:assert/strict";
test("packed entrance paving meets the terrain along the full survey", async () => {
  const row = JSON.parse(fs.readFileSync("app/villeray/captures.json")).find(
    (r) => r.side === 1 && r.segment === 1120075,
  );
  const glb = gunzipSync(fs.readFileSync("public/blocks/" + row.frontage));
  const g = JSON.parse(glb.subarray(20, 20 + glb.readUint32LE(12)).toString());
  g.materials = g.materials.map(({ name }) => ({ name }));
  const header = Buffer.from(
    JSON.stringify(g).padEnd(glb.readUint32LE(12), " "),
  );
  header.copy(glb, 20);

  const { scene } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(
      glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength),
      "",
    );
  scene.updateMatrixWorld(true);
  const d = JSON.parse(
    gunzipSync(fs.readFileSync("public/district/district.bin")),
  );
  const r = row;
  const [a, b] = r.axis;
  const p = JSON.parse(fs.readFileSync("../ios/App/Drolet.json")).spans.filter(
    (s) => s.side === 1,
  );
  const counts = p.map((s) => []);
  function delta(x, v, z) {
    return (
      r.base +
      v -
      pavementHeight(
        d.heights,
        r.origin[0] + x * a - z * b,
        r.origin[1] + x * b + z * a,
      )
    );
  }
  scene.traverse((o) => {
    if (
      !o.isMesh ||
      o.material.name !== "concrete" ||
      !o.parent.children.some((c) => c.material?.name === "cement") ||
      o.parent.children.length !== 3
    )
      return;
    const pos = o.geometry.attributes.position,
      idx = o.geometry.index,
      at = (i) =>
        new T.Vector3()
          .fromBufferAttribute(pos, idx.getX(i))
          .applyMatrix4(o.matrixWorld);

    for (let i = 0; i < idx.count; i += 3) {
      let v = at(i),
        u = at(i + 1),
        w = at(i + 2),
        norm = new T.Triangle(v, u, w).getNormal(new T.Vector3());
      if (norm.y < 0.95) continue;
      const tri = new T.Triangle(v, u, w),
        center = tri.getMidpoint(new T.Vector3());
      let index = p.findIndex((s) => center.x > s.start && center.x < s.end);
      if (index >= 0) counts[index].push([delta(...center), tri.getArea()]);
    }
  });

  assert.equal(counts.filter((c) => c.length).length, p.length);
  const bad = counts.filter((c) => c.some(([y]) => y < 0.065 || y > 0.17));
  assert.equal(
    bad.length,
    0,
    "buried or floating paving on " +
      bad.length +
      "/" +
      counts.length +
      " frontages",
  );
});
