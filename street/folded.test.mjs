import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { rewrite } from "./app/villeray/driving/patch.ts";
import { folded, placesOf, tintsOf } from "./app/villeray/folded.ts";
import { once } from "./app/villeray/uploads.ts";

const turn = new T.Matrix4();
const boxes = (lean) =>
  Float32Array.from(
    Array.from({ length: 50 }, (_, i) =>
      turn
        .makeRotationFromEuler(new T.Euler(lean, i / 7, 0, "YXZ"))
        .scale(new T.Vector3(0.1 + i, 2.3, 0.04))
        .setPosition(i * 3.3, 4, -i)
        .toArray(),
    ).flat(),
  );
const colours = Float32Array.from({ length: 150 }, (_, k) => ((Math.floor(k / 3) % 4) + (k % 3) / 5) / 7);

test("places and tints open as they were, and take less room until then", () => {
  for (const [lean, numbers] of [[0, 8], [0.3, 12]]) {
    const places = boxes(lean),
      small = folded(places, colours);
    assert.equal(small.places.length, 50 * numbers);
    assert.equal(small.tints.which.byteLength, 50);
    const [a, b] = [placesOf(small), tintsOf(small.tints)];
    assert.equal(a.count, 50);
    assert.equal(b.count, 50);
    assert.ok(a.isInstancedBufferAttribute);
    assert.deepEqual([...a.array].map((v) => v + 0), [...places].map((v) => v + 0));
    assert.deepEqual(b.array, colours);
  }
});

test("a place that is no plain move keeps all its numbers", () => {
  const places = boxes(0);
  places[16 * 3 + 15] = 2;
  assert.deepEqual([...placesOf(folded(places)).array].map((v) => v + 0), [...places].map((v) => v + 0));
});

test("opened places can be changed, and leave once the graphics chip has them", () => {
  const places = placesOf(folded(boxes(0)));
  rewrite(places, 2, new Float32Array(16).fill(5));
  assert.equal(places.array[2 * 16 + 3], 5);
  assert.equal(places.array.length, 800);
  const other = placesOf(folded(boxes(0)));
  once(other);
  assert.equal(other.array.length, 800);
  other.onUploadCallback();
  assert.equal(other.array, null);
});
