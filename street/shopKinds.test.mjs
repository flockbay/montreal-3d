import test from "node:test";
import assert from "node:assert/strict";
import { kindOf, kinds, nounOf, offers } from "./app/villeray/shopKinds.ts";

test("the words of a sign decide the kind of shop", () => {
  for (const [words, kind] of [
    ["DÉPANNEUR DE LA PLAZA 514 277-5926", "grocery"],
    ["Coiffure Elle & Lui", "hair"],
    ["4 Saisons NETTOYEUR - TAILLEUR", "cleaner"],
    ["FLEURISTE BEAU-GESTE", "flowers"],
    ["Pascal le boucher", "butcher"],
    ["FRUITERIE TSIKINIS", "fruit"],
    ["BOULANGERIE PATISSERIE CHARCUTERIE", "bakery"],
    ["CLINIQUE DENTAIRE", "clinic"],
    ["TEXTILES Riatex", "fabric"],
    ["Phở ÔNG RÂU RESTAURANT VIETNAMIEN", "restaurant"],
    ["Café Néo", "cafe"],
    ["ROGERS", "electronics"],
    ["Bicycles Quilicot", "bicycles"],
  ])
    assert.equal(kindOf(words, undefined, 3), kind, words);
});
test("a silent name falls back on the city's class of use", () => {
  for (let seed = 0; seed < 9; seed++) {
    assert.ok(["restaurant", "cafe"].includes(kindOf("Loretta", "D", seed)));
    assert.ok(["hair", "beauty"].includes(kindOf("Oblic", "H", seed)));
    assert.ok(kinds.includes(kindOf("", undefined, seed)));
  }
});
test("every kind has a plain French name with its accents", () => {
  for (const kind of kinds)
    for (let seed = 0; seed < 3; seed++) {
      assert.match(nounOf(kind, seed), /^\p{Lu}/u);
      assert.ok(offers[kind].length > 1);
    }
  assert.equal(nounOf("grocery", 0), "Dépanneur");
  assert.equal(nounOf("clothes", 0), "Vêtements");
});
