import assert from "node:assert/strict";
import test from "node:test";
import { initialLanguage, text, setLanguage, language, listen } from "./app/villeray/locale.ts";

test("French is the default and a shared link can request English", () => {
  assert.equal(text("Voler", "Fly over"), "Voler");
  assert.equal(initialLanguage("", null), "fr");
  assert.equal(initialLanguage("?area=villeray", "en"), "en");
  assert.equal(initialLanguage("?lang=en", "fr"), "en");
  assert.equal(initialLanguage("?lang=fr", "en"), "fr");
  assert.equal(initialLanguage("?lang=xx", "invalid"), "fr");
});

test("changing language updates the map in place and only once", () => {
  const seen = [];
  const stop = listen(() => seen.push(language()));
  setLanguage("en");
  setLanguage("en");
  assert.equal(text("Voler", "Fly over"), "Fly over");
  stop();
  setLanguage("fr");
  assert.deepEqual(seen, ["en"]);
});
