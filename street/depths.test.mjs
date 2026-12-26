import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { WebGLRenderLists } from "./node_modules/three/src/renderers/webgl/WebGLRenderLists.js";
import { cutBy, facing, leaning, lensDepths, turns } from "./app/villeray/depths.ts";

const eye = (down) => {
  const camera = facing(new T.PerspectiveCamera(54, 1.6, 0.07, 4000), down);
  camera.updateProjectionMatrix();
  return camera;
};
/** The depth that is kept for a point so many metres ahead. */
const kept = (camera, down, x, y, z) => {
  const v = new T.Vector4(x, y, z, 1).applyMatrix4(camera.projectionMatrix);
  const depth = v.z / v.w;
  return down ? depth : depth / 2 + 0.5;
};

test("the picture knows how far away a depth is, counted up or down", () => {
  for (const down of [false, true]) {
    const camera = eye(down),
      { x, y, none } = lensDepths(camera, down);
    for (const away of [0.1, 3, 150, 3000])
      assert.ok(Math.abs(1 / (kept(camera, down, 0, 0, -away) * x + y) / away - 1) < 1e-6, `${down} ${away}`);
    assert.ok(Math.abs(kept(camera, down, 0, 0, -3999.9) - none) < 1e-4);
  }
});

test("a millimetre stays a millimetre at the end of the street", () => {
  const steps = (away) => {
    const camera = eye(true);
    const [a, b] = [away, away + 0.001].map((z) => Math.fround(kept(camera, true, 0, 0, -z)));
    return a > b;
  };
  for (const away of [1, 10, 100, 300, 1000]) assert.ok(steps(away), String(away));
});

test("what lies on something leans towards the eye, counted up or down", () => {
  const told = [];
  const gl = { polygonOffset: (...a) => told.push(a) };
  const own = gl.polygonOffset,
    undo = leaning(gl, true);
  // three.js has turned the slope around already.
  gl.polygonOffset(2, -8);
  assert.ok(told[0][0] === 2 && told[0][1] > 1000);
  undo();
  assert.equal(gl.polygonOffset, own);
  const plain = { polygonOffset: (...a) => told.push(a) };
  leaning(plain, false);
  plain.polygonOffset(-2, -8);
  assert.deepEqual(told[1], [-2, -8]);
});

test("a reflection shows nothing from below the water, counted up or down", () => {
  for (const down of [false, true]) {
    const camera = eye(down);
    // The water lies two metres above this eye, which looks up a little.
    const plane = new T.Plane(new T.Vector3(0, 0.98, -0.2).normalize(), -2);
    cutBy(camera.projectionMatrix, plane, down);
    const shows = (p) => {
      const v = new T.Vector4(...p, 1).applyMatrix4(camera.projectionMatrix);
      return down ? v.z >= 0 && v.z <= v.w : v.z >= -v.w && v.z <= v.w;
    };
    const at = (away, off) => {
      // A point ahead that lies `off` metres above the water.
      const y = (2 + off + plane.normal.z * away) / plane.normal.y;
      return [0, y, -away];
    };
    for (const away of [3, 20, 200]) {
      assert.ok(shows(at(away, 0.5)), `above ${down} ${away}`);
      assert.ok(!shows(at(away, -1.5)), `below ${down} ${away}`);
    }
    // What is nearer along a ray still wins.
    const [a, b] = [1, 1.1].map((t) => kept(camera, down, ...at(10, 1).map((v) => v * t)));
    assert.ok(down ? a > b : a < b, `order ${down}`);
  }
});

test("shadows keep their bias whichever way depths are counted", async () => {
  await import("./app/villeray/light.ts");
  const chunk = T.ShaderChunk.shadowmap_pars_fragment;
  const pcf = chunk.slice(chunk.indexOf("float getShadow("), chunk.indexOf("SHADOWMAP_TYPE_VSM"));
  assert.match(pcf, /#ifdef USE_REVERSED_DEPTH_BUFFER\s+shadowCoord\.z -= shadowBias/);
});

test("things are drawn in the order they ask for whichever way depths are counted", () => {
  for (const down of [false, true]) {
    const camera = eye(down);
    const depth = (away) => new T.Vector4(0, 0, -away, 1).applyMatrix4(camera.projectionMatrix).z;
    const drawn = (transparent) => {
      const list = new WebGLRenderLists().get(new T.Scene(), 0);
      const materials = [0, 1].map(() => Object.assign(new T.MeshBasicMaterial({ transparent })));
      list.init();
      for (const [id, renderOrder, away, m] of [[1, 0, 5, 0], [2, 0, 5, 0], [3, 0, 50, 0], [4, -1, 9, 0], [5, 4, 9, 0], [6, 0, 1, 1]])
        list.push({ id, renderOrder }, {}, materials[m], 0, depth(away), null);
      const { opaque, clear } = turns(down) ?? {};
      list.sort(opaque, clear, camera.reversedDepth);
      return list[transparent ? "transparent" : "opaque"].map((i) => i.id).join(" ");
    };
    // From far to near, and things at one place in the order they were made.
    assert.equal(drawn(true), "4 3 1 2 6 5", `clear ${down}`);
    // One material after the other, and what is near first.
    assert.equal(drawn(false), "4 1 2 3 6 5", `opaque ${down}`);
  }
});
