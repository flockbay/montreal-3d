import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import {
  cutting,
  fineness,
  hideUnseen,
  pieces,
  sides,
} from "./app/villeray/pieces.ts";

/** Squares lying flat, each [x, z, side, height, what shows it]. */
function squares(list) {
  const position = [],
    index = [];
  for (const [x, z, s, y = 0] of list) {
    const k = position.length / 3;
    position.push(x, y, z, x + s, y, z, x + s, y, z + s, x, y, z + s);
    index.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  return g;
}
const camera = new T.PerspectiveCamera(48, 1, 0.1, 5000);
const render = { getRenderTarget: () => ({ height: 1000 }) };
function drawn(mesh, x, y, z) {
  camera.position.set(x, y, z);
  camera.updateMatrixWorld();
  mesh.onBeforeRender(render, null, camera);
  const { start, count } = mesh.geometry.drawRange;
  return [...mesh.geometry.index.array.slice(start, start + count)].map((i) =>
    Math.floor(i / 4),
  );
}

test("far away only the large parts are drawn, close by all of them", () => {
  const list = [
    [0, 0, 0.05],
    [2, 2, 5],
    [9, 9, 0.4],
  ];
  const [mesh] = pieces(squares(list), new T.Material(), {
    cell: 100,
    size: (t) => list[t >> 1][2],
  });
  fineness.share = 0.5;
  assert.deepEqual(new Set(drawn(mesh, 5, 3, 5)), new Set([0, 1, 2]));
  assert.deepEqual(new Set(drawn(mesh, 5, 700, 5)), new Set([1, 2]));
  assert.deepEqual(new Set(drawn(mesh, 5, 4000, 5)), new Set([1]));
});

test("what faces the sky is left out below it", () => {
  const list = [
    [0, 0, 3, 8],
    [4, 0, 2, 9],
    [0, 4, 1, 5],
  ];
  const [mesh] = pieces(squares(list), new T.Material(), {
    cell: 100,
    size: (t) => list[t >> 1][2],
    skyward: (t) => t < 4,
  });
  assert.deepEqual(new Set(drawn(mesh, 1, 2, 20)), new Set([2]));
  assert.deepEqual(new Set(drawn(mesh, 1, 12, 20)), new Set([0, 1, 2]));
});

test("pieces share one shape, know their own place, and keep every triangle and owner", () => {
  const list = Array.from({ length: 40 }, (_, i) => [i * 10, 0, 1 + (i % 3)]);
  const shape = squares(list);
  const owners = list.flatMap((_, i) => [i, i]);
  const made = pieces(shape, new T.Material(), {
    cell: 100,
    size: (t) => list[t >> 1][2],
    owners,
  });
  assert.equal(made.length, 4);
  assert.ok(
    made.every((m) => m.geometry === shape && m.boundingSphere.radius < 60),
  );
  const all = made.flatMap((m) => drawn(m, m.boundingSphere.center.x, 5, 0));
  assert.equal(all.length, 240);
  // A tap finds the owner of the triangle it hits, whatever was drawn last.
  drawn(made[3], 1e4, 5, 0);
  for (const m of made) m.updateMatrixWorld();
  const ray = new T.Raycaster(
    new T.Vector3(250.4, 9, 0.3),
    new T.Vector3(0, -1, 0),
  );
  for (const m of made) m.material.side = T.DoubleSide;
  const hits = ray.intersectObjects(made);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].object.userData.owners[hits[0].faceIndex], 25);
});

test("a shadow map skips what is finer than its grid", () => {
  const list = [
    [0, 0, 0.1],
    [2, 2, 5],
  ];
  const [mesh] = pieces(squares(list), new T.Material(), {
    cell: 100,
    size: (t) => list[t >> 1][2],
  });
  const light = new T.OrthographicCamera();
  light.userData.texel = 1;
  mesh.onBeforeShadow(null, mesh, camera, light);
  assert.equal(mesh.geometry.drawRange.count, 6);
});

test("the width of a part is its shorter side", () => {
  assert.ok(
    Math.abs(cutting([0, 0, 0], [10, 0, 0], [10, 0.2, 0]) - 0.2) < 0.01,
  );
});

test("a coarser set stands in from afar, and every part stays whole in the square of its place", () => {
  const shape = squares([0, 1, 2, 3].map((x) => [x * 60, 0, 60]));
  const quads = shape.attributes.position.array;
  // One long square over the four.
  const wide = squares([[0, 0, 240]]).attributes.position.array;
  shape.setAttribute(
    "position",
    new T.Float32BufferAttribute([...quads, ...wide], 3),
  );
  const made = pieces(shape, new T.Material(), {
    cell: 100,
    size: () => 1,
    place: () => [1, 1],
    afar: {
      from: 150,
      index: [16, 18, 17, 16, 19, 18],
      size: () => 1,
      place: () => [1, 1],
    },
  });
  assert.equal(made.length, 1);
  assert.deepEqual(new Set(drawn(made[0], 0, 100, 0)), new Set([0, 1, 2, 3]));
  assert.deepEqual(new Set(drawn(made[0], 0, 300, 0)), new Set([4]));
});

test("walls that look away are left out, wherever the eye stands", () => {
  // A house of four walls, turned a little, and another far from it.
  const position = [],
    normal = [],
    index = [];
  for (const [x, z] of [
    [0, 0],
    [400, 0],
  ])
    for (let k = 0; k < 4; k++) {
      const a = 0.3 + (k * Math.PI) / 2,
        [nx, nz] = [Math.cos(a), Math.sin(a)];
      const at = position.length / 3;
      for (const [u, y] of [
        [-5, 0],
        [5, 0],
        [5, 8],
        [-5, 8],
      ]) {
        position.push(x + nx * 5 - nz * u, y, z + nz * 5 + nx * u);
        normal.push(nx, 0, nz);
      }
      index.push(at, at + 1, at + 2, at, at + 2, at + 3);
    }
  const shape = new T.BufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  shape.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  shape.setIndex(index);
  const made = sides(shape, new T.Material(), {
    cell: 100,
    owners: Array.from({ length: 16 }, (_, t) => t >> 1),
  });
  for (let turn = 0; turn < 6.3; turn += 0.11)
    for (const away of [2, 9, 60, 900]) {
      const [x, z] = [away * Math.cos(turn), away * Math.sin(turn)];
      const seen = new Set(made.flatMap((m) => drawn(m, x, 2, z)));
      const wanted = [];
      for (let w = 0; w < 8; w++) {
        const [i, n] = [w * 12, w * 12];
        const facing =
          (x - position[i]) * normal[n] + (z - position[i + 2]) * normal[n + 2];
        if (facing > 1e-6) wanted.push(w);
      }
      for (const w of wanted) assert.ok(seen.has(w), `${turn} ${away} ${w}`);
      if (away === 900) assert.ok(seen.size <= 5, String(seen.size));
    }
});

test("what a hidden group holds stays hidden, since its meshes show themselves again one by one", () => {
  const world = new T.Group(),
    camera = new T.PerspectiveCamera();
  const mesh = () => Object.assign(new T.Mesh(), { shows: () => true });
  const near = mesh(),
    afar = mesh(),
    stand = new T.Group();
  near.visible = false;
  stand.add(afar);
  stand.visible = false;
  world.add(near, stand);
  hideUnseen(world, camera, false);
  const drawn = [];
  world.traverseVisible((o) => drawn.push(o));
  assert.ok(drawn.includes(near));
  assert.ok(!drawn.includes(afar));
});
