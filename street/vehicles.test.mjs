import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import * as T from "three";
import { lateShapes, parts, scale, stride } from "./app/villeray/carModels.ts";
import { fights, triangles } from "./seams.mjs";

const heavy = ["bus", "boxtruck", "garbage", "dump", "firetruck", "ambulance", "schoolbus"];

test("no two parts of a bus or a truck share a plane", () => {
  const seen = new Set();
  for (const file of ["more", "more-phone"]) {
    const bytes = Uint8Array.from(gunzipSync(readFileSync(`public/cars/${file}.bin`))).buffer;
    for (const { name, levels } of lateShapes(bytes)) {
      if (!heavy.includes(name)) continue;
      seen.add(name);
      levels.forEach(({ vertices, clear, rest }, level) => {
        const place = Float32Array.from({ length: (vertices.length / stride) * 3 }, (_, i) => vertices[stride * Math.floor(i / 3) + (i % 3)] / scale);
        const index = [...clear, ...rest];
        const mesh = new T.Mesh(new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(place, 3)).setIndex(index));
        const part = Object.keys(parts);
        const look = (_, t) => {
          const v = stride * index[3 * t];
          return part.find((k) => parts[k] === (vertices[v + 3] & 31)) + " " + vertices[v + 7];
        };
        const found = fights(triangles(mesh, look), { least: 2e-4 }).filter(({ a, b }) => {
          // What only some of its kind wear never meets what others wear.
          const [one, other] = [a, b].map((face) => Math.floor(Number(face.look.split(" ")[1]) / 32));
          return !one || !other || one === other;
        });
        const all = found.reduce((sum, { area }) => sum + area, 0);
        assert.ok(all < 0.002, `${file} ${name} ${level}: ${(all * 1e4).toFixed(0)} cm² ${found[0]?.a.look} ${found[0]?.b.look}`);
      });
    }
  }
  assert.deepEqual([...seen].sort(), [...heavy].sort());
});
