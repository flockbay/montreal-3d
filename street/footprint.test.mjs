import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import * as geo from "./app/villeray/geo.ts";

test("the fast outline check matches the survey along edges, within holes and across strips", () => {
  const park = JSON.parse(gunzipSync(readFileSync("public/district/parks.bin")));
  const box = (d) => [[-d, -d], [d, -d], [d, d], [-d, d]];
  for (const rings of [[], [box(32), box(8)], ...park.outlines.asphalt]) {
    const contains = geo.footprint(rings);
    for (const ring of rings) {
      for (const [x, z] of ring) {
        for (const [u, v] of [[x, z], [x - 0.5, z + 0.5], [x + 1, z - 1], [x, Math.floor(z / 8) * 8]]) {
          assert.equal(contains(u, v), geo.inside([u, v], rings));
        }
      }
    }
    assert.equal(contains(0, 0), geo.inside([0, 0], rings));
  }
});
