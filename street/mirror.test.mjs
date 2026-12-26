import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { mirror } from "./app/villeray/mirror.ts";
import { screenOff } from "./app/villeray/screened.ts";

/** Draws nothing, but hands every shape in sight to the chip as three does. */
function fakeRender() {
  const pictures = [];
  return {
    pictures,
    shadowMap: { needsUpdate: false },
    capabilities: { reversedDepthBuffer: false },
    getDrawingBufferSize: (size) => size.set(400, 800),
    getRenderTarget: () => null,
    setRenderTarget() {},
    render(world, eye) {
      const drawn = [];
      world.traverseVisible((o) => {
        if (!o.isMesh || o.name === "behind" || !o.layers.test(eye.layers)) return;
        drawn.push(o.name);
        for (const a of [o.geometry.index, ...Object.values(o.geometry.attributes)]) a?.onUploadCallback();
        if (o.isInstancedMesh) o.instanceMatrix.onUploadCallback();
      });
      pictures.push(drawn);
    },
  };
}
function banks() {
  const world = new T.Scene();
  for (let i = 0; i < 12; i++) {
    const m = new T.Mesh(new T.PlaneGeometry(4, 4, 60, 60));
    m.name = "house " + i;
    m.position.set(i * 4 - 22, 6, -60);
    world.add(m);
  }
  const row = new T.InstancedMesh(new T.BoxGeometry(), undefined, 2000);
  row.name = "row";
  row.position.set(0, 6, -50);
  const behind = new T.Mesh(new T.PlaneGeometry(4, 4, 60, 60));
  behind.name = "behind";
  behind.position.set(0, 6, 80);
  world.add(row, behind);
  world.updateMatrixWorld(true);
  const camera = new T.PerspectiveCamera(50, 0.5, 0.5, 3000);
  camera.position.set(0, 3, 0);
  camera.lookAt(0, 3, -60);
  return { world, camera };
}

test("a reflection met on the way takes its shapes to the chip a few at a time", () => {
  const { world, camera } = banks(),
    render = fakeRender(),
    glass = mirror(true);
  let whole = false,
    frames = 0;
  while (!whole && frames++ < 60) whole = glass.draw(render, world, camera, 0, [], 3e5);
  assert.ok(frames > 3 && frames < 20, frames + " frames");
  render.pictures.reduce((before, now) => {
    assert.ok(now.length > before.length && now.length - before.length < 5, now.length - before.length + " at once");
    return now;
  }, []);
  assert.equal(render.pictures.at(-1).length, 13);
  assert.ok(world.children.every((o) => o.visible));
  // Afterwards everything is there at once.
  assert.equal(glass.draw(render, world, camera, 0, [], 3e5), true);
});
test("a still picture reflects all there is", () => {
  const { world, camera } = banks(),
    render = fakeRender();
  assert.equal(mirror(false).draw(render, world, camera, 0, []), true);
  assert.equal(render.pictures[0].length, 13);
});

test("water mirrors houses that stand above the top of the picture", () => {
  const { world, camera } = banks(),
    render = fakeRender();
  const houses = world.children.filter((o) => o.name.startsWith("house"));
  for (const o of houses) o.geometry.computeBoundingBox();
  screenOff(houses, { reaches: () => false, skyline: { on: false, hidesBox: () => false } });
  const glass = mirror(false);
  for (const picture of [0, 1]) {
    glass.draw(render, world, camera, 0, []);
    assert.equal(render.pictures[picture].length, 13);
  }
});
