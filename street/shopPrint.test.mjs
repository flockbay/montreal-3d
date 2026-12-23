import test from "node:test";
import assert from "node:assert/strict";
import { pack, splitWords, wrap } from "./app/villeray/shopPrint.ts";

test("a telephone number and long lists go below the name", () => {
  assert.deepEqual(splitWords("CLINIQUE DENTAIRE 514 270-7416"), ["CLINIQUE DENTAIRE", "514 270-7416"]);
  assert.deepEqual(splitWords("514 270-7416"), ["514 270-7416", ""]);
  const [main, small] = splitWords("DÉPANNEUR ST-HUB OUVERT 7 JOURS LIVRAISON BIÈRE - VIN - CAFÉ");
  assert.match(main, /^DÉPANNEUR ST-HUB/);
  assert.match(small, /CAFÉ$/);
  assert.equal(splitWords("Ogo Sushi")[0], "Ogo Sushi");
  assert.deepEqual(splitWords("Boulangerie Le pain dans les voiles"), ["Le pain dans les voiles", "Boulangerie"]);
});
test("words wrap into even lines and none is lost", () => {
  assert.deepEqual(wrap("Coiffure Elle & Lui".split(" "), 2), ["Coiffure", "Elle & Lui"]);
  assert.equal(wrap("un deux trois quatre cinq".split(" "), 3).join(" "), "un deux trois quatre cinq");
});
test("prints never overlap on their sheet", () => {
  const sizes = Array.from({ length: 60 }, (_, i) => [20 + ((i * 37) % 90), 10 + ((i * 23) % 60)]);
  const { places, height } = pack(sizes, 256);
  places.forEach(([x, y], i) => {
    assert.ok(x + sizes[i][0] <= 256 && y + sizes[i][1] <= height);
    places.forEach(([u, v], j) => {
      if (i < j) assert.ok(x + sizes[i][0] <= u || u + sizes[j][0] <= x || y + sizes[i][1] <= v || v + sizes[j][1] <= y);
    });
  });
});
