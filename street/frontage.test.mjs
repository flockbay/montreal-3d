import "./here.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { carve } from "./app/villeray/landmarks/index.ts";
import { Kit, facing, rect } from "./app/villeray/landmarks/kit.ts";
import { facade, holes } from "./app/villeray/landmarks/frontage.ts";
import { sites } from "./app/villeray/landmarks/sites.ts";

const brick = ["brick", "#6a4638"];

test("a wall seen from the air keeps its windows as flat panes", () => {
  const built = (level) => {
    const kit = new Kit(level);
    facade(kit, facing(0, 0), rect(0, 0, 20, 10), brick, holes([2, 5, 8], 2, 1, 2));
    return kit;
  };
  assert.equal(built(2).triangles, 2 + 3 * 2);
  assert.ok(built(1).triangles > built(2).triangles);
});

test("a row of openings is centred on the places given", () => {
  const loops = holes([2, 5], 1, 1.2, 2).map((o) => o.loop);
  assert.deepEqual(loops.map((l) => (Math.min(...l.map((p) => p[0])) + Math.max(...l.map((p) => p[0]))) / 2), [2, 5]);
  assert.equal(Math.max(...loops[0].map((p) => p[1])), 3);
});

const small = ["Former bank at Villeray", "House with the copper parapet", "Centre Lajeunesse", "Carrefour Villeray", "Aux Écuries", "École Marie-Favery", "L'Escargot Futé"];
const budget = [25_000, 6_000, 1_000];
const { heights } = JSON.parse(gunzipSync(readFileSync("public/district/district.bin")));
for (const name of small)
  test(name + " stays within the budget of a small landmark", () => {
    const site = sites.find((s) => s.name === name);
    assert.ok(site, "not on the map");
    const counts = budget.map((_, level) => carve(site, level, heights).triangles);
    counts.forEach((n, i) => assert.ok(n < budget[i], `${name} has ${counts.join(", ")} triangles`));
  });
