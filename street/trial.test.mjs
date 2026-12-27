import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setLanguage } from "./app/villeray/locale.ts";
import { trialLink, trialIndex, trialStops } from "./app/villeray/trial.ts";
const targets = JSON.parse(readFileSync(new URL("fixtures/fronts.json", import.meta.url)))
  .map(({ name, roof }) => ({ address: name, roof }));
const examples = targets.filter((_, i) => i % 10 === 0).map((t) => t.address);
test("route follows curated stops and skips missing walls and businesses", () => {
  const rows = targets.map((t) => ({
    name: t.address,
    face: t,
    roof: { id: t.roof },
    x: 0,
    z: 0,
  }));
  const stops = trialStops(
    [{ name: examples[0], shop: {} }, ...rows],
    [...examples, "no match"],
  );
  assert.deepEqual(
    stops.map((s) => s.name),
    examples,
  );
  assert.ok(stops.every((s) => s.roof && s.face && !s.shop));
});
test("comparison routes keep the model and address in shared links", () => {
  const url = trialLink("https://example.com/villeray.html?trial=1", 3, false);
  assert.equal(trialIndex(url.searchParams, 4), 3);
  assert.equal(url.searchParams.get("model"), "base");
  assert.equal(trialIndex(new URLSearchParams("trial=9"), 4), 0);
  assert.equal(trialIndex(new URLSearchParams("trial=1.4"), 4), 0);
  assert.equal(trialLink(url.href, 0, true).searchParams.has("model"), false);
});
test("the study labels what the image actually supports", async (t) => {
  const { evidenceLabel } = await import("./app/villeray/trial.ts");
  t.after(() => setLanguage("fr"));
  assert.equal(evidenceLabel(false, true, 2), "Modèle de base");
  assert.equal(evidenceLabel(true, false, 0), "Couleur seulement");
  assert.equal(evidenceLabel(true, true, 2), "Disposition mixte");
  assert.equal(evidenceLabel(true, true, 0), "Disposition d’après les photos");
  setLanguage("en");
  assert.equal(evidenceLabel(false, true, 2), "Base model");
  assert.equal(evidenceLabel(true, false, 0), "Colour only");
  assert.equal(evidenceLabel(true, true, 2), "Mixed layout");
  assert.equal(evidenceLabel(true, true, 0), "Photo layout");
});
test("the district drawing tour keeps its address when switching models", () => {
  const params = new URLSearchParams("facades=39");
  assert.equal(trialIndex(params, 46), 38);
  const url = trialLink(
    "https://example.com/villeray.html?facades=39",
    40,
    false,
  );
  assert.equal(url.search, "?facades=41&model=base");
});
test("a multi-plane front has a single tour stop framing both walls", async () => {
  const { tourFrames } = await import("./app/villeray/trial.ts");
  const { gunzipSync } = await import("node:zlib");
  const district = JSON.parse(
    gunzipSync(readFileSync("public/district/district.bin")),
  );
  const segments = district.buildings
    .flatMap((r) => r.faces)
    .filter((f) => f.address === "7359–7363 avenue De Chateaubriand")
    .map((f, i) => ({ ...f, name: f.address, height: 7 + i }));
  assert.equal(segments.length, 2);
  const frames = tourFrames(segments.toReversed());
  assert.equal(frames.size, 1);
  const frame = frames.get(segments[0].name);
  assert.equal(frame.height, 8);
  assert.deepEqual(frame.a, segments[0].a);
  assert.deepEqual(frame.b, segments[1].b);
});
