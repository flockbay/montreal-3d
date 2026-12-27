import assert from "node:assert/strict";
import test from "node:test";
import { frequencyOf, stations } from "./app/villeray/driving/radio/stations.ts";
import { setLanguage } from "./app/villeray/locale.ts";

test("switching language changes the dial and station descriptions in place", (t) => {
  t.after(() => setLanguage("fr"));
  const ckoi = stations.find(({ id }) => id === "ckoi");
  const ckac = stations.find(({ id }) => id === "ckac");
  const descriptions = stations.map((station) => station.kind);
  assert.equal(frequencyOf(ckoi), "96,9 FM");
  assert.equal(frequencyOf(ckac), "730 AM");
  assert.equal(ckoi.kind, "Succès du moment");
  setLanguage("en");
  assert.equal(frequencyOf(ckoi), "96.9 FM");
  assert.equal(frequencyOf(ckac), "730 AM");
  assert.equal(ckoi.kind, "Hits");
  for (const [i, station] of stations.entries()) {
    assert.notEqual(station.kind, descriptions[i], station.name);
  }
  setLanguage("fr");
  assert.deepEqual(stations.map((station) => station.kind), descriptions);
});
