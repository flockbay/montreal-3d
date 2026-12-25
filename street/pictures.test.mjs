import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { easel } from "./app/villeray/pictures.ts";

test("a picture painted again keeps its room on the chip until its size changes", () => {
  const texture = new T.CanvasTexture({ width: 0, height: 0 });
  let released = 0;
  texture.addEventListener("dispose", () => released++);
  const paint = easel(texture, () => ({}));
  const first = paint.begin(64, 32);
  assert.notEqual(texture.image, first, "the former picture shows until the next is done");
  paint.hang();
  assert.deepEqual([texture.image, first.width, first.height, released], [first, 64, 32, 1]);
  const { version } = texture;
  texture.onUpdate(texture);
  assert.deepEqual([first.width, first.height], [0, 0], "the page lets go of what the chip has");
  paint.begin(64, 32);
  paint.hang();
  assert.equal(released, 1);
  assert.ok(texture.version > version);
  paint.begin(64, 64);
  paint.hang();
  assert.equal(released, 2);
});
