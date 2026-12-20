import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { projectedLayouts } from "./block-layout.mjs";
const json = (file) =>
  JSON.parse(
    readFileSync(new URL("../runs/blocks-dense/" + file, import.meta.url)),
  );
test("evaluate measured and filled bays in the viewer coordinate frame and preserve fallback streets", () => {
  const trial = json("trial.json");
  const layouts = projectedLayouts(trial, json("features.json"));
  const observations = new Map(trial.observations.map((r) => [r.address, r]));
  assert.equal(layouts.length, observations.size);
  assert.ok(layouts.some((l) => l.openings.some((p) => p.inferred)));
  for (const l of layouts) {
    const row = observations.get(l.address);
    assert.ok(l.views.includes(trial.sources[l.address]));
    if (l.address.endsWith("rue Berri")) assert.equal(l.openings.length, 0);
    for (const p of l.openings) {
      if (p.inferred) continue;
      assert.ok(
        row.openings.some(
          (o) =>
            p.kind === o.kind &&
            ["x", "y", "w", "h"].every((k) => Math.abs(p[k] - o[k]) < 1e-6),
        ),
      );
    }
  }
});
