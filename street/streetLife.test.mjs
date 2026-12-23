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
      path.startsWith(".") &&
      !path.endsWith(".ts")
    )
      return next(path + ".ts", context);
    return next(path, context);
  },
});
const { carModels, parts, scale, stride } =
  await import("./app/villeray/carModels.ts");
const { across, bankDepth, bankEnd } =
  await import("./app/villeray/winterStreets.ts");
const { axisPoint, lanesOf, lengthOf } = await import("./app/villeray/axes.ts");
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

const pack = gunzipSync(
  readFileSync(new URL("./public/cars/models.bin", import.meta.url)),
);
const models = carModels(
  pack.buffer.slice(pack.byteOffset, pack.byteOffset + pack.byteLength),
);
/** Every vertex of one level as [x, y, z, part, a, b, u, v]. */
function vertices({ glass, rest }) {
  const out = [];
  for (const list of [glass, rest])
    for (let i = 0; i < list.length; i += stride)
      out.push([...list.subarray(i, i + stride)]);
  return out;
}

test("cars stand on the ground and keep their size at every level", () => {
  assert.equal(models.length, 9);
  for (const { name, size, levels } of models) {
    assert.equal(levels.length, models[0].levels.length);
    let finer = Infinity;
    for (const level of levels) {
      const list = vertices(level);
      assert.equal(level.glass.length % (3 * stride), 0, name);
      assert.equal(level.rest.length % (3 * stride), 0, name);
      assert.ok(list.length < finer, `${name} gets lighter with distance`);
      finer = list.length;
      const ends = [0, 1, 2].map((k) => {
        let low = Infinity,
          high = -Infinity;
        for (const v of list) {
          low = Math.min(low, v[k] / scale);
          high = Math.max(high, v[k] / scale);
        }
        return [low, high];
      });
      assert.ok(
        Math.abs(ends[0][1] - ends[0][0] - size[0]) < size[0] * 0.05,
        name,
      );
      assert.ok(Math.abs(ends[1][1] - size[2]) < size[2] * 0.08, name);
      assert.ok(ends[1][0] > -0.03 && ends[1][0] < 0.2, name);
      assert.ok(ends[2][1] - ends[2][0] < size[1] + 0.5, name);
    }
    assert.ok(finer <= 30 * 3, name);
  }
});

test("near cars have glass, lamps, wheels, a plate and an inside", () => {
  for (const { name, levels } of models) {
    const seen = new Set(vertices(levels[0]).map((v) => v[3]));
    for (const part of ["body", "glass", "lamp", "wheel", "plate", "inside"])
      assert.ok(seen.has(parts[part]), `${name} ${part}`);
  }
});

test("plain faces of a far car look outwards", () => {
  for (const { name, levels, size } of models) {
    const list = vertices(levels.at(-1)).map((v) => v.slice(0, 3));
    const middle = [0, (size[2] / 2) * scale, 0];
    for (let i = 0; i < list.length; i += 3) {
      const [a, b, c] = list.slice(i, i + 3);
      const u = b.map((v, k) => v - a[k]),
        v = c.map((w, k) => w - a[k]);
      const n = [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ];
      // A side faces away from the middle of the car, a top faces up.
      const out = n[0] * a[0] + n[2] * a[2] + Math.max(0, n[1]) * middle[1];
      assert.ok(out > 0, `${name} ${i / 3}`);
    }
  }
});

test("snowbanks are deep in the middle, thin at the rims and never even", () => {
  const crests = [];
  for (let s = 0; s < 200; s += 0.5) {
    const depths = across.map((v) => bankDepth(s, v, 3, 0));
    assert.ok(depths.every((d) => Number.isFinite(d) && d < 1.6));
    assert.ok(depths[0] < 0.08 && depths.at(-1) < 0.08);
    crests.push(Math.max(...depths));
  }
  const mean = crests.reduce((a, b) => a + b) / crests.length;
  assert.ok(mean > 0.2 && mean < 0.9, `${mean}`);
  assert.ok(Math.max(...crests) - Math.min(...crests) > 0.2);
});

test("a snowbank sinks to nothing where it stops", () => {
  assert.equal(bankEnd(-0.2), 0);
  let before = 0;
  for (let far = 0; far < 3; far += 0.1) {
    const full = bankEnd(far);
    assert.ok(full >= before && full - before < 0.08);
    before = full;
  }
  assert.equal(before, 1);
  for (const v of across) assert.equal(bankDepth(12, v, 3, 1, 0), 0);
});

test("lanes stay on the road and axes are walked at true distance", () => {
  for (const [right, left, main, oneway] of [
    [4.5, 4.5, 0, 0],
    [4, 4, 0, 1],
    [8, 8, 1, 0],
    [6.5, 6.5, 1, 1],
  ])
    for (const lane of lanesOf(right, left, main, oneway))
      assert.ok(lane < right && lane > -left);
  const line = [
    [0, 0],
    [3, 0],
    [3, 4],
  ];
  assert.equal(lengthOf(line), 7);
  assert.deepEqual(axisPoint(line, 5, 0), [3, 2]);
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
  for (const car of life.cars) assert.ok(models[car[3]]);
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

test("cycle lanes move the traffic lanes, and no car stands in one", () => {
  assert.deepEqual(lanesOf(7, 7, 1, 0, [-2, 1]), [-2, 1]);
  let paths = 0;
  for (const [points, right, left, a, b, , , , bikes] of life.axes) {
    if (!bikes || a === null) continue;
    for (const [side, half, wide] of [
      [1, right, bikes[0]],
      [-1, left, bikes[1]],
    ]) {
      if (!wide) continue;
      paths++;
      for (let s = a + 3; s < b - 3; s += 1.5) {
        const [x, z] = axisPoint(points, s, side * (half - wide / 2));
        const near = life.cars.find(
          ([u, v]) => Math.hypot(u - x, v - z) < wide / 2,
        );
        assert.ok(!near, `a car stands on the path at ${x}, ${z}`);
      }
    }
  }
  assert.ok(paths > 60);
});
