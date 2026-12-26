import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { trimmed } from "./app/villeray/lean.ts";

const knot = (around = 200) => {
  const g = new T.TorusKnotGeometry(3, 1, around, 40);
  g.setIndex(new T.BufferAttribute(Uint32Array.from(g.index.array), 1));
  return g;
};

test("a shape that is written shorter faces the same way everywhere", () => {
  const before = knot(),
    after = trimmed(knot());
  assert.ok(after.index.array instanceof Uint16Array);
  assert.deepEqual([...after.index.array], [...before.index.array]);
  const { normal } = after.attributes;
  assert.equal(normal.array.byteLength, normal.count * 8);
  const [a, b] = [new T.Vector3(), new T.Vector3()];
  for (let i = 0; i < normal.count; i++) {
    a.fromBufferAttribute(before.attributes.normal, i);
    b.fromBufferAttribute(normal, i);
    assert.ok(a.distanceTo(b) < 1e-4);
  }
});

test("a shape with too many corners for two bytes keeps its long list", () => {
  const g = trimmed(knot(2000));
  assert.ok(g.index.array instanceof Uint32Array);
});

test("what changes from picture to picture stays as it is", () => {
  const g = knot();
  g.index.usage = g.attributes.normal.usage = T.DynamicDrawUsage;
  trimmed(g);
  assert.ok(g.index.array instanceof Uint32Array);
  assert.ok(g.attributes.normal.array instanceof Float32Array);
});

test("shapes that share their numbers still do", () => {
  const g = knot(),
    other = new T.BufferGeometry().setIndex(g.index);
  other.setAttribute("position", g.attributes.position);
  other.setAttribute("normal", g.attributes.normal);
  trimmed(g);
  trimmed(other);
  assert.equal(other.attributes.normal, g.attributes.normal);
  assert.equal(other.attributes.normal.itemSize, 4);
});

test("what the graphics chip has already stays as it was sent", () => {
  const g = knot();
  g.index.onUploadCallback();
  g.attributes.normal.onUploadCallback();
  trimmed(g);
  assert.ok(g.index.array instanceof Uint32Array);
  assert.equal(g.attributes.normal.itemSize, 3);
});
