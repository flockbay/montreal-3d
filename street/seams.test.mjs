import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as T from "three";
import { joinery, size } from "./app/villeray/joinery.ts";
import { fights, triangles } from "./seams.mjs";

const area = (found) => found.reduce((sum, f) => sum + f.area, 0);

test("two plates in one plane are found, with the area they share", () => {
  const plate = (w, x, name) => Object.assign(new T.Mesh(new T.PlaneGeometry(w, 1).translate(x, 0, 0)), { name });
  const both = [plate(2, 0, "a"), plate(1, 1, "b")].flatMap((m) => triangles(m, () => m.name));
  assert.ok(Math.abs(area(fights(both)) - 0.5) < 1e-6);
  const behind = plate(1, 0, "c");
  behind.position.z = 0.002;
  assert.equal(fights([...both.slice(0, 2), ...triangles(behind, () => "c")]).length, 0);
});

test("no two parts of a front lie in one plane", () => {
  const drawings = JSON.parse(readFileSync("fixtures/fronts.json"));
  const join = joinery(drawings, () => 0, { walk: [], road: [] });
  const squares = new Set(drawings.map((d) => d.a.map((n) => Math.floor(n / size)).join("/")));
  let shared = 0;
  for (const key of squares) {
    const { full } = join.full(...key.split("/").map(Number)),
      color = new T.Color();
    const all = full.children
      .filter((m) => m.isInstancedMesh)
      .flatMap((m) => triangles(m, (i) => (m.getColorAt(i, color), color.getHexString() + (m.geometry.attributes.surface?.getX(i) ?? ""))));
    shared += area(fights(all, { least: 4e-4 }));
  }
  // Slivers of a millimetre or two remain where a part that came out passes the next.
  assert.ok(shared / drawings.length < 0.04, `${shared.toFixed(3)} m² on ${drawings.length} fronts`);
});
