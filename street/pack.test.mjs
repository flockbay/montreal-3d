import test from "node:test";
import assert from "node:assert/strict";
import { sector, ground, select, publicTexture } from "./pack.mjs";
test("both facades go in the same sector, with endpoints clamped", () => {
  assert.equal(sector(19), 0);
  assert.equal(sector(115), 2);
  assert.equal(sector(248), 5);
  assert.equal(sector(0), 0);
});
test("interpolates local grade in metres", () => {
  const samples = [
    [10, 0],
    [110, -1],
  ];
  assert.equal(ground(samples, 60), -0.5);
  assert.equal(ground(samples, 120), -1);
});
test("only house nodes from the even model survive, without survey extras", () => {
  const house = {
    name: "7342",
    translation: [-212, 0, -12],
    mesh: 1,
    extras: { secret: 1 },
  };
  const [n] = select([house, { name: "Rue Drolet", mesh: 0 }], 5, true, [
    [10, 0],
    [238, 0],
  ]);
  assert.equal(n.translation[0], 212);
  assert.equal(n.translation[2], 12);
  assert.ok(!n.extras);
  assert.equal(select([house], 1, true, [[0, 0]]).length, 0);
});
test("photo atlases and camera originals cannot ship", () => {
  assert.ok(publicTexture("masonry02"));
  for (const name of ["panes", "insets", "IMG_0352", "p3-03", "unknown"])
    assert.equal(publicTexture(name), false);
});
test("no duplicated texture archive in a streamed section", async () => {
  const { prune } = await import("./pack.mjs");
  const doc = {
    meshes: [
      { primitives: [{ material: 0 }] },
      { primitives: [{ material: 1 }] },
    ],
    materials: [
      { name: "a" },
      { pbrMetallicRoughness: { baseColorTexture: { index: 1 } } },
    ],
    textures: [{ source: 0 }, { source: 1 }],
    images: [{ name: "a" }, { name: "b" }],
  };
  const r = prune(doc, [{ mesh: 1 }]);
  assert.deepEqual(r.images, [{ name: "b" }]);
  assert.equal(r.textures[0].source, 0);
  assert.equal(r.meshes[0].primitives[0].material, 0);
  assert.equal(doc.meshes[1].primitives[0].material, 1);
});
test("remove the stand-ins built into the road without dropping curbs or cross streets", async () => {
  const { placeholder } = await import("./pack.mjs");
  assert.equal(placeholder("slate", 120, 11.9), true);
  assert.equal(placeholder("honey", 80, 18), true);
  assert.equal(placeholder("stone", 80, -12), false);
  assert.equal(placeholder("concrete", 80, 11), false);
  assert.equal(placeholder("tan", 249, 13), false);
});
