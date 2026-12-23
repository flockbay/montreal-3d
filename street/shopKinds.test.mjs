import test from "node:test";
import assert from "node:assert/strict";
import { commonTrade, kinds, nounOf, offers, tradeOf } from "./app/villeray/shopKinds.ts";

test("a trade word in a real name decides the kind of shop", () => {
  for (const [words, kind] of [
    ["DÉPANNEUR DE LA PLAZA 514 277-5926", "grocery"],
    ["DÉPANNEUR ST-HUB LIVRAISON BIÈRE - VIN - CAFÉ", "grocery"],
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
    ["Ogo Sushi bar", "restaurant"],
    ["Bicycles Quilicot", "bicycles"],
  ])
    assert.equal(tradeOf(words), kind, words);
});
test("a name without a clear trade word tells no trade", () => {
  for (const name of ["SeducZone", "ROGERS", "Claire jacques", "Fadoq", "GOODMAN", "Pisco & Nazca", "Bar à ongles", "Gaz Bar", "Barbara", "Boutique Nuance", "Ouvert", ""])
    assert.ok([undefined, "beauty"].includes(tradeOf(name)), name);
  assert.equal(tradeOf("SeducZone"), undefined);
  assert.equal(tradeOf("Gaz Bar"), undefined);
});
test("every kind has a plain French name with its accents", () => {
  for (const kind of kinds)
    for (let seed = 0; seed < 3; seed++) {
      assert.match(nounOf(kind, seed), /^\p{Lu}/u);
      assert.ok(kind === "neutral" || offers[kind].length > 1);
    }
  for (let seed = 0; seed < 30; seed++) assert.notEqual(commonTrade(seed), "neutral");
  assert.equal(nounOf("grocery", 0), "Dépanneur");
  assert.equal(nounOf("clothes", 0), "Vêtements");
});
