import test from "node:test";
import assert from "node:assert/strict";
import { Group, Mesh, MeshLambertMaterial, BoxGeometry } from "three";
import { emptySurface } from "./app/villeray/empty.ts";
import { frontages } from "./app/villeray/facades.ts";

test("a surface still to come has all that three.js picks a program by", () => {
  const { position, normal } = emptySurface().attributes;
  assert.deepEqual([position.count, position.itemSize], [0, 3]);
  assert.deepEqual([normal.count, normal.itemSize], [0, 3]);
});

test("outlines of a region are readied in their own materials before they stand in the street", async () => {
  const treads = new MeshLambertMaterial();
  treads.name = "treads";
  const steps = new Mesh(new BoxGeometry(), treads),
    region = new Group().add(steps);
  const readied = [];
  let changes = 0;
  const street = frontages(
    new Group(),
    { outline: async () => region, full: () => ({ full: new Group(), plants: new Group() }), plain: () => new Group() },
    [],
    undefined,
    undefined,
    undefined,
    () => changes++,
    ["0/0"],
    async (part) => {
      assert.equal(steps.parent, region);
      assert.notEqual(steps.material, treads);
      readied.push(part);
    },
  );
  street.horizon(0, 0, 500);
  street.advance();
  while (!changes) await new Promise((next) => setTimeout(next));
  assert.deepEqual(readied, [region]);
  street.advance();
  assert.equal(steps.parent, street);
});
