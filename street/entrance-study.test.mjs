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

const rails = existsSync(
  new URL("../runs/assemblies/rails/photos.json", import.meta.url),
);
test(
  "whole-block stairs touch the slab, preserve the previous four and exclude marked absences",
  { skip: !rails },
  () => {
    const rows = study(true);
    assert.equal(rows.length, 193);
    const added = rows.filter((r) => r.models[2].flight && !r.models[1].flight);
    assert.ok(added.some((r) => r.models[2].shape === "landing"));
    assert.ok(added.some((r) => r.models[2].shape === "curve"));
    assert.equal(rows.filter((r) => r.models[1].flight).length, 4);
    for (const { models, width } of rows) {
      const m = models[2];
      if (models[1].flight) assert.deepEqual(models[1].flight, m.flight);
      if (!m.flight) continue;
      assert.equal(m.joint, true);
      assert.ok(
        m.flight
          .flat()
          .every(([x, y, z]) => x >= 0 && x <= width && y >= 0 && z >= 0),
      );
      const deck = m.panels.find((p) => p.accessSide);
      assert.ok(deck);
      assert.ok(
        m.panels.some(
          (p) =>
            p.kind === "door" &&
            Math.abs(p.y - p.h / 2 - m.flight[0][0][1]) < 0.001 &&
            Math.abs(deck.u - p.u) + p.w / 2 < deck.w / 2,
        ),
      );
    }
  },
);
test(
  "rail study shows the photographed side, before and after, with a separate overlay",
  { skip: !rails },
  async () => {
    const { page } = await import("./entrance-study.mjs");
    const markup = page(study(true), true);
    for (const name of ["Before", "After", "Next photo", "Trace"])
      assert.ok(markup.includes(name), name);
    assert.ok(!markup.includes("runs/blocks"));
  },
);

test(
  "default framing keeps stair feet inside the mobile viewport",
  { skip: rails === false },
  async () => {
    const { fitDistance } = await import("./entrance-study.mjs");
    for (const r of study(true)) {
      const m = r.models[2];
      if (!m.flight) continue;
      for (const aspect of [0.86, 1.61]) {
        const d = fitDistance(r, aspect, -0.29, 0.09);
        for (const [x, y, z] of m.flight.at(-1)) {
          const horizontal =
            (x - r.width / 2) * Math.sin(-0.29) + (z - 0.75) * Math.cos(-0.29);
          const front =
            horizontal * Math.cos(0.09) +
            (y - r.height * 0.48) * Math.sin(0.09);
          const vertical =
            (y - r.height * 0.48) * Math.cos(0.09) -
            horizontal * Math.sin(0.09);
          assert.ok(
            Math.abs(vertical) <
              0.97 * (d - front) * Math.tan((31 * Math.PI) / 360),
          );
        }
      }
    }
  },
);
