import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import * as T from "three";
import { aimBeams, carLights } from "./app/villeray/carLights.ts";
import { carModels, lateShapes, parts, scale, stride } from "./app/villeray/carModels.ts";
import { lampsOf } from "./app/villeray/carLamps.ts";
import { cityLights } from "./app/villeray/cityLights.ts";

/** Every model of a file, with its name, its measures and its finest shape. */
function modelsOf(file) {
  const bytes = Uint8Array.from(gunzipSync(readFileSync(`public/cars/${file}.bin`))).buffer;
  if (!file.startsWith("more"))
    return carModels(bytes)
      .filter((m) => m.levels)
      .map((m) => ({ ...m, mesh: m.levels[0] }));
  const told = carModels(Uint8Array.from(gunzipSync(readFileSync(`public/cars/${file.replace("more", "models")}.bin`))).buffer);
  return [...lateShapes(bytes)].map(({ name, levels }) => ({ ...told.find((m) => m.name === name), mesh: levels[0] }));
}
const files = ["models", "models-phone", "more", "more-phone"];
const shining = { front: [parts.lamp, parts.glow], rear: [parts.red, parts.bulb] };

/** The triangles of a model in metres, each with what it is made of. */
function facesOf({ mesh: { vertices, clear, rest }, grow = 1 }) {
  const faces = [];
  for (const index of [clear, rest])
    for (let i = 0; i < index.length; i += 3) {
      const corners = [0, 1, 2].map((k) => {
        const v = index[i + k] * stride;
        return new T.Vector3(...[0, 1, 2].map((n) => (vertices[v + n] / scale) * grow));
      });
      const face = new T.Triangle(...corners);
      if (face.getArea() > 1e-9) faces.push({ part: vertices[index[i] * stride + 3], only: vertices[index[i] * stride + 7] >> 5, face });
    }
  return faces;
}

for (const file of files)
  test(`every lamp of ${file} glows on its own surface, where one sees it`, () => {
    const models = modelsOf(file);
    assert.ok(models.length > 10);
    for (const model of models) {
      const faces = facesOf(model);
      const lamps = lampsOf(model.mesh, model);
      for (const end of ["front", "rear"]) {
        const [x, y, z] = lamps[end],
          at = new T.Vector3(x, y, z),
          way = end === "front" ? 1 : -1,
          name = `${file} ${model.name} ${end} ${lamps[end].map((v) => v.toFixed(2))}`;
        assert.ok(x * way > 0 && z > 0.2 && y > 0.4 && y < 1.7, `${name} is at the right corner`);
        // A model without bright bowls shows the covers of its lamps, or lamps all of chrome.
        const of = (kinds) => faces.filter(({ part, face }) => kinds.includes(part) && face.a.x * way > 0 && face.a.z > 0 && face.a.y > 0.4);
        const made = [shining[end], [parts.lens], [parts.chrome]].map(of).find((some) => some.length);
        const near = new T.Vector3();
        const off = Math.min(...made.map(({ face }) => face.closestPointToPoint(at, near).distanceTo(at)));
        assert.ok(off < 0.03, `${name} is ${(off * 100).toFixed(0)} cm from its lamp`);
        // Nothing but clear covers lies between the lamp and whoever stands before it.
        const ray = new T.Ray(new T.Vector3(way * 20, y, z), new T.Vector3(-way, 0, 0));
        for (const { part, only, face } of faces) {
          if (only || made.some((own) => own.face === face) || part === parts.lens || part === parts.glass || shining[end].includes(part)) continue;
          const hit = ray.intersectTriangle(face.a, face.b, face.c, false, near);
          assert.ok(!hit || hit.x * way < x * way + 0.03, `${name} is hidden`);
        }
      }
    }
  });

test("phones and larger screens see the lamps of a model in the same places", () => {
  for (const file of ["models", "more"]) {
    const large = modelsOf(file);
    for (const model of modelsOf(`${file}-phone`)) {
      const one = lampsOf(model.mesh, model),
        other = lampsOf(large.find((m) => m.name === model.name).mesh, model);
      for (const end of ["front", "rear"]) {
        const off = Math.hypot(...[0, 1, 2].map((k) => one[end][k] - other[end][k]));
        assert.ok(off < 0.1, `${model.name} ${end} ${off.toFixed(2)}`);
      }
    }
  }
});

test("the glow and the beams start from the lamps that a car is drawn with", () => {
  const model = modelsOf("models").find((m) => m.name === "hatch"),
    lamps = lampsOf(model.mesh, model);
  const { nightNow, beamFrom, beamAim } = cityLights;
  nightNow.value[0] = 1;
  const lights = carLights(2, { value: 0 });
  const car = { x: 10, y: 1, z: 5, heading: 0, slope: 0, lean: 0, lamps, braking: false };
  lights.draw([car]);
  const { front, rear } = lights.children.find((m) => m.name === "car lamps").geometry.attributes;
  assert.deepEqual([...front.array.slice(0, 4)], [...Float32Array.from(lamps.front)]);
  assert.deepEqual([...rear.array.slice(0, 4)], [...Float32Array.from(lamps.rear)]);
  aimBeams(car);
  const [x, y, z] = beamFrom.value;
  assert.ok(Math.hypot(x - 10 - lamps.front[0], y - 1 - lamps.front[1], z - 5) < 1e-5);
  assert.ok(Math.abs(beamAim.value[3] - lamps.front[2]) < 1e-6);
  aimBeams();
  nightNow.value[0] = 0;
  lights.dispose();
});
