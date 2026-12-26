import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { rewrite } from "./app/villeray/driving/patch.ts";
import { folded, placesOf, tintsOf, writePlaces, writeTints } from "./app/villeray/folded.ts";
import { chunksOf } from "./app/villeray/outfit.ts";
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

test("what stands on a roof is drawn where it stands, in its colour", () => {
  const things = Array.from({ length: 60 }, (_, i) => ({
    kind: i % 3 ? "vent" : "pipe",
    x: i * 2.7,
    y: 9,
    z: -i,
    turn: i / 9,
    size: [0.3, 1 + i / 60, 0.3],
    color: i % 2 ? "#aa8866" : "#444444",
  }));
  const chunks = structuredClone(chunksOf(things));
  assert.ok(chunks.every(({ packed }) => packed.block === chunks[0].packed.block));
  let count = 0;
  const [at, tint] = [new T.Matrix4(), new T.Color()];
  for (const { kind, packed } of chunks) {
    const places = writePlaces(packed.block, packed.from, packed.count, new Float32Array(packed.count * 16)),
      tints = writeTints(packed.block.tints, packed.from, packed.count, new Float32Array(packed.count * 3));
    for (let i = 0; i < packed.count; i++, count++) {
      at.fromArray(places, 16 * i);
      const [x, y, z] = at.elements.slice(12);
      const thing = things.find((t) => Math.hypot(t.x - x, t.y - y, t.z - z) < 1e-4);
      assert.equal(thing.kind, kind);
      const own = new T.Matrix4().compose(
        new T.Vector3(x, y, z),
        new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), thing.turn),
        new T.Vector3(...thing.size),
      );
      own.elements.forEach((v, k) => assert.ok(Math.abs(v - at.elements[k]) < 1e-6));
      assert.equal(tint.fromArray(tints, 3 * i).getHexString(), thing.color.slice(1));
    }
  }
  assert.equal(count, things.length);
});
