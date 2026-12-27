import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { projectedLayouts } from "./block-layout.mjs";
const study = new URL("../runs/blocks-dense/", import.meta.url);
const json = (url) => JSON.parse(readFileSync(url, "utf8"));
const { trial, features } = existsSync(new URL("trial.json", study))
  ? { trial: json(new URL("trial.json", study)), features: json(new URL("features.json", study)) }
  : json(new URL("fixtures/block-layout.json", import.meta.url));

test("evaluate measured and filled bays in the viewer coordinate frame and preserve fallback streets", () => {
  const layouts = projectedLayouts(trial, features);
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
