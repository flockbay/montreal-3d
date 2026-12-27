import { test } from "node:test";
import assert from "node:assert/strict";
import { setLanguage } from "./app/villeray/locale.ts";
import { tell } from "./app/villeray/works/tell.ts";

test("an open roadwork card follows the language without changing the permit", (t) => {
  t.after(() => setLanguage("fr"));
  const permit = { id: "A", reason: "Trottoirs", by: "Ville de Montréal", start: "2026-03-05", end: "2026-03-09" };
  const impact = { street: "Rue Jarry", from: "", to: "", walk: "closed", far: "", lane: "closed", bike: true };
  const site = { site: { permits: [{ permit, impact }] } };
  const card = tell({ site, date: permit.start, live: true });
  assert.equal(card.what, "Réfection du trottoir");
  assert.equal(card.when, "Du 5 mars au 9 mars 2026");
  assert.equal(card.closes, "Rue fermée, un trottoir fermé, piste cyclable touchée");
  assert.match(card.source, /5 mars 2026/);
  setLanguage("en");
  assert.equal(card.what, "Rebuilding the sidewalk");
  assert.equal(card.when, "March 5 to March 9, 2026");
  assert.equal(card.closes, "Street closed, one sidewalk closed, bike lane affected");
  assert.match(card.source, /March 5, 2026/);
  assert.equal(card.street, "Rue Jarry");
  assert.equal(card.by, permit.by);
  assert.deepEqual(card.permits, ["A"]);
});

test("cycle route dividers keep unfamiliar municipal labels", async (t) => {
  t.after(() => setLanguage("fr"));
  const { separator } = await import("./app/villeray/curb.ts");
  assert.equal(separator("Marquage au sol"), "Marquage au sol");
  setLanguage("en");
  assert.equal(separator("Marquage au sol"), "Pavement markings");
  assert.equal(separator("Autre aménagement"), "Autre aménagement");
});

test("the frame meter uses local units and decimals without changing the sample", async (t) => {
  t.after(() => setLanguage("fr"));
  const { frameLabel } = await import("./app/villeray/cadence.ts");
  const sample = { fps: 59.88, p95: 18.1 };
  assert.equal(frameLabel(sample), "59,9 ips · p95 18 ms");
  setLanguage("en");
  assert.equal(frameLabel(sample), "59.9 fps · p95 18 ms");
});
