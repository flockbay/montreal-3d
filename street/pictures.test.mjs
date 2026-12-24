import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { drawAgain } from "./app/villeray/pictures.ts";

test("a picture painted again keeps its room on the chip until its size changes", () => {
  const canvas = { width: 0, height: 0 };
  const texture = new T.CanvasTexture(canvas);
  let released = 0;
  texture.addEventListener("dispose", () => released++);
  drawAgain(texture, canvas, [64, 32]);
  assert.deepEqual([canvas.width, canvas.height, released], [64, 32, 1]);
  const { version } = texture;
  drawAgain(texture, canvas, [64, 32]);
  assert.equal(released, 1);
  assert.ok(texture.version > version);
  assert.equal(texture.image, canvas);
  drawAgain(texture, canvas, [64, 64]);
  assert.equal(released, 2);
});
