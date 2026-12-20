import test from "node:test";
import { existsSync } from "node:fs";

const hasStudy = existsSync(
  new URL("../runs/assemblies/study-hashes.json", import.meta.url),
);
import assert from "node:assert/strict";
import { flightMesh, study } from "./entrance-study.mjs";

test("steps turn toward street, span the open landing and descend to grade", () => {
  for (const side of [-1, 1]) {
    const mesh = flightMesh([side, 3, 4, 1, 1.2, 0.35, 0.8, 4.3]);
    assert.equal(mesh[0][0][1], 4);
    assert.equal(mesh[0][0][0], 3);
    assert.equal(mesh[0][1][0], 3);
    assert.ok(Math.abs(mesh[0][1][2] - mesh[0][0][2] - 1) < 1e-6);
    assert.ok(Math.abs(mesh.at(-1)[1][2] - 4.3) < 1e-6);
    assert.ok(mesh.at(-1)[0][1] === 0);
    assert.ok((mesh.at(-1)[0][0] - 3) * side > 1);
    for (const pair of mesh)
      assert.ok(
        Math.abs(Math.hypot(...pair[0].map((v, i) => v - pair[1][i])) - 1) <
          1e-6,
      );
  }
});
test("rejects inverted inner stringers and incomplete turns", () => {
  assert.throws(() => flightMesh([-1, 3, 4, 1, 0.4, 0.4, 0.8, 4]));
  assert.throws(() => flightMesh([1, 3, 4, 1, 1.2, 0.4, 0.8, 1.5]));
});
test(
  "study preserves the 193 faces and all accepted top joints after layout",
  { skip: !hasStudy },
  () => {
    const data = study();
    assert.equal(data.length, 193);
    const fitted = data.filter((d) => d.models[2].flight);
    assert.ok(fitted.length > 0);
    for (const r of fitted) {
      const m = r.models[2];
      assert.equal(m.joint, true);
      assert.ok(
        m.boxes.every(
          (b) =>
            b.slice(0, 6).every(Number.isFinite) &&
            b.slice(3, 6).every((x) => x > 0),
        ),
      );
    }
  },
);

import { furnish } from "./app/villeray/elevation.ts";
test("landing side facing stairs stays clear while the other end is guarded", () => {
  const boxes = [];
  furnish(
    (...args) => boxes.push(args),
    [
      { kind: "balcony", w: 3, y: 4.5, h: 1, u: 0, accessSide: 1, depth: 1.73 },
      { kind: "door", w: 1, y: 5, h: 2, u: 0 },
    ],
    7,
    8,
    5,
    2,
    () => 0,
  );
  const rail = boxes.filter(([u, y, v, w, h, d]) => y > 4 && y < 5.1 && d > 1);
  assert.equal(rail.length, 2);
  assert.ok(rail.every((b) => b[0] === -1.5));
  assert.ok(boxes.some((b) => b[5] === 1.73));
});
test(
  "offline comparison includes only approved façades and no remote scripts",
  { skip: !hasStudy },
  async () => {
    const { page } = await import("./entrance-study.mjs");
    const markup = page(study());
    assert.ok(!markup.includes("ENTRANCE_ROWS"));
    assert.ok(
      markup.includes("three.js authors") && markup.includes("The MIT License"),
    );
    assert.ok(markup.includes("data:image/jpeg;base64,"));
    assert.ok(!markup.includes("script src="));
    assert.ok(!markup.includes("runs/blocks"));
  },
);
