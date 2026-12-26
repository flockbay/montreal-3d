import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { shards } from "./app/villeray/driving/shards.ts";
import { merged } from "./app/villeray/driving/merged.ts";

const unit = new T.BoxGeometry(),
  grey = new T.Color("#888");
const stack = (...spots) => merged([[unit, spots.map(([x, y, z, w = 0.3]) => [new T.Matrix4().makeScale(w, 0.3, 0.3).setPosition(x, y, z), grey])]]);

test("a thing falls apart into whole boxes, neighbours together", () => {
  const shape = stack([0, 0, 0], [0.4, 0, 0], [5, 0, 0], [5.4, 0, 0], [0, 4, 0]);
  const parts = shards(shape, 3);
  assert.equal(parts.length, 3);
  assert.equal(parts.reduce((n, p) => n + p.attributes.position.count, 0), shape.attributes.position.count);
  for (const p of parts) {
    assert.equal(p.attributes.position.count % 36, 0, "no box is cut");
    p.computeBoundingBox();
    assert.ok(p.boundingBox.getSize(new T.Vector3()).length() < 1.5);
    assert.deepEqual(Object.keys(p.attributes), Object.keys(shape.attributes));
  }
});
test("what is of one piece stays so", () => {
  assert.equal(shards(stack([0, 0, 0, 4]), 6).length, 1);
});
