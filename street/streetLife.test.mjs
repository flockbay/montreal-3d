import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { gunzipSync } from "node:zlib";

// Node's TypeScript loader needs the extensions omitted by the web bundler.
const root = new URL("./app/villeray/", import.meta.url).href;
const hooks = registerHooks({
  resolve(path, context, next) {
    if (
      context.parentURL?.startsWith(root) &&
      path.startsWith("./") &&
      !path.endsWith(".ts")
    )
      return next(path + ".ts", context);
    return next(path, context);
  },
});
const { carDetails, carMesh, carModels, views } =
  await import("./app/villeray/carShapes.ts");
const { Kit } = await import("./app/villeray/kit.ts");
const { clearing } = await import("./app/villeray/clearing.ts");
const make = await import("./app/villeray/furniture.ts");
hooks.deregister();

const read = (name) =>
  JSON.parse(
    gunzipSync(
      readFileSync(new URL(`./public/district/${name}.bin`, import.meta.url)),
    ),
  );
const life = read("streetlife");

test("every car model shares the vertex order of its level", () => {
  for (let level = 0; level < carDetails; level++) {
    const [first, ...others] = carModels.map((m) => carMesh(m, level));
    for (const mesh of others) {
      assert.equal(mesh.positions.length, first.positions.length);
      assert.deepEqual(mesh.indices, first.indices);
    }
  }
});

test("cars stand on the ground and keep their size at every level", () => {
  for (const model of carModels)
    for (let level = 0; level < carDetails; level++) {
      const { positions, normals, indices } = carMesh(model, level);
      const count = positions.length / 4;
      assert.ok(indices.every((i) => i >= 0 && i < count));
      assert.ok([...positions, ...normals].every(Number.isFinite));
      const axis = (k) => positions.filter((_, i) => i % 4 === k);
      const span = (k) => Math.max(...axis(k)) - Math.min(...axis(k));
      assert.ok(Math.abs(span(0) - model.length) < 0.12, model.name);
      assert.ok(Math.max(...axis(1)) < model.height + 0.15, model.name);
      assert.ok(Math.min(...axis(1)) > -0.02, model.name);
      assert.ok(span(2) < model.width + 0.5, model.name);
    }
  assert.ok(carMesh(carModels[0], carDetails - 1).indices.length <= 60);
});

test("blocks of a far car face outwards", () => {
  const { positions, normals, indices } = carMesh(carModels[1], carDetails - 1);
  const at = (i) => positions.slice(i * 4, i * 4 + 3);
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = indices.slice(i, i + 3).map(at);
    const u = b.map((v, k) => v - a[k]),
      v = c.map((w, k) => w - a[k]);
    const n = normals.slice(indices[i] * 3, indices[i] * 3 + 3);
    const facing =
      (u[1] * v[2] - u[2] * v[1]) * n[0] +
      (u[2] * v[0] - u[0] * v[2]) * n[1] +
      (u[0] * v[1] - u[1] * v[0]) * n[2];
    assert.ok(facing > 0);
  }
});

test("no two cars overlap", () => {
  const near = new Map();
  for (const [x, z, h] of life.cars) {
    const cell = [Math.floor(x / 6), Math.floor(z / 6)];
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++)
        for (const [u, v] of near.get(`${cell[0] + i},${cell[1] + j}`) ?? [])
          assert.ok(Math.hypot(u - x, v - z) > 1.7, `${x}, ${z}`);
    const key = cell.join();
    near.set(key, [...(near.get(key) ?? []), [x, z, h]]);
  }
});

test("street data points at things that exist", () => {
  assert.ok(life.cars.length > 15000);
  for (const car of life.cars) assert.ok(carModels[car[3]]);
  for (const wire of life.wires) {
    assert.ok(life.poles[wire[0]]);
    if (wire.length === 2) assert.ok(life.poles[wire[1]]);
  }
  for (const [, , a, , b] of life.plates)
    assert.ok(life.names[a] && life.names[b]);
});

test("furniture is sound and rises from the ground", () => {
  const steel = { colour: "#888" };
  const things = {
    lamp: (k) => make.lamp(k, true, true, true),
    pole: (k) => make.hydroPole(k, true, 0.4, true),
    signal: (k) => make.trafficLight(k, true, true),
    hydrant: (k) => make.hydrant(k),
    bin: (k) => make.bin(k, 1, 0.3),
    mailbox: (k) => make.mailbox(k),
    shelter: (k) => make.shelter(k),
    bicycle: (k) => make.bicycle(k, steel, false),
    snow: (k) => make.snowbank(k, 7, (u, v) => [u, 0, v], 0.5),
  };
  for (const [name, draw] of Object.entries(things)) {
    const kit = new Kit();
    draw(kit.stand(0, 0, 0));
    const count = kit.positions.length / 3;
    assert.ok(kit.indices.length > 0, name);
    assert.ok(
      kit.indices.every((i) => i < count),
      name,
    );
    assert.ok([...kit.positions, ...kit.normals].every(Number.isFinite), name);
    const low = Math.min(...kit.positions.filter((_, i) => i % 3 === 1));
    assert.ok(low > -0.12 && low < 0.1, `${name} ${low}`);
  }
});

test("lamp housings face away from the car and wrap its corners", () => {
  for (const model of carModels)
    for (const level of [0, 1]) {
      const { positions, normals, indices } = carMesh(model, level);
      let seen = 0,
        folded = 0;
      for (let i = 0; i < indices.length; i += 3) {
        const view = positions[indices[i] * 4 + 3];
        if (view !== views.headLamp && view !== views.tailLamp) continue;
        const [a, b, c] = indices
          .slice(i, i + 3)
          .map((k) => positions.slice(k * 4, k * 4 + 3));
        const u = b.map((v, k) => v - a[k]),
          v = c.map((w, k) => w - a[k]);
        const face = [
          u[1] * v[2] - u[2] * v[1],
          u[2] * v[0] - u[0] * v[2],
          u[0] * v[1] - u[1] * v[0],
        ];
        const n = normals.slice(indices[i] * 3, indices[i] * 3 + 3);
        const ahead = view === views.headLamp ? 1 : -1;
        if (Math.hypot(...face) > 1e-7) {
          const facing = face[0] * n[0] + face[1] * n[1] + face[2] * n[2];
          if (facing <= 0) folded++;
          assert.ok(n[0] * ahead + n[2] * Math.sign(a[2]) > -0.2, model.name);
          seen++;
        }
      }
      assert.ok(seen > 60);
      assert.ok(folded < seen * 0.02, `${model.name} ${folded}`);
    }
});

test("a visitor set down before a front sees it past the parked cars", () => {
  const view = clearing(
    [0, 0],
    [
      [-5, -12],
      [5, -12],
    ],
  );
  assert.ok(view.car(0, -6, 0), "between the eye and the front");
  assert.ok(view.car(3, 1, 0), "beside the eye");
  assert.ok(!view.car(12, -6, 0), "farther along the kerb");
  assert.ok(view.thing(1, -3));
  assert.ok(!view.thing(9, -3));
  assert.ok(!view.left(5, 5));
  assert.ok(view.left(12, 12));
});

test("islands are outlines with area, and gaps never overlap them", () => {
  assert.ok(life.islands.length > 10 && life.gaps.length > 50);
  const area = (ring) =>
    Math.abs(
      ring.reduce((sum, [x, z], i) => {
        const [u, v] = ring[(i + 1) % ring.length];
        return sum + x * v - u * z;
      }, 0) / 2,
    );
  for (const [outer, ...beds] of life.islands) {
    assert.ok(area(outer) > 1);
    assert.ok(beds.reduce((sum, b) => sum + area(b), 0) < area(outer));
  }
});
