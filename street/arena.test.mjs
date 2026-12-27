import assert from "node:assert/strict";
import test from "node:test";
import { models } from "./app/villeray/landmarks/villeray.ts";
import { startOf, areas } from "./app/villeray/place.ts";

test("Parc Jarry's arena waits for a nearby street or the aerial map", () => {
  const [x, z] = startOf(areas[0]);
  assert.equal(models.arena.needed(x, z, 0), false);
  assert.equal(models.arena.needed(x, z, 365), true);
  assert.equal(models.arena.needed(-430, 1321, 0), true);
  assert.equal(models.arena.needed(-255, 1019, 0), true);
});
