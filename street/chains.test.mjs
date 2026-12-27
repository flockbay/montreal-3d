import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import * as T from "three";
import { chainFront, chainOf, drawnPrint, chains, signedChain } from "./app/villeray/chains.ts";
import { plainFront } from "./app/villeray/shopFronts.ts";
import { prints } from "./app/villeray/shopNotices.ts";
import { areas } from "./app/villeray/place.ts";
import { settle } from "./app/villeray/town.ts";

const list = JSON.parse(readFileSync("public/signs/chains.json"));

test("a chain is known by the ways its name is written, and by nothing else", () => {
  const key = (name) => chainOf(name)?.key;
  assert.equal(key("Tim Hortons #2291"), "tim-hortons");
  assert.equal(key("COUCHE-TARD"), "couche-tard");
  assert.equal(key("Dépanneur Couche-Tard no 214"), "couche-tard");
  assert.equal(key("McDonald’s"), "mcdonalds");
  assert.equal(key("Banque TD"), "td");
  assert.equal(key("Caisse Desjardins"), "desjardins");
  assert.equal(key("Pharmacie Jean Coutu"), "jean-coutu");
  assert.equal(key("La belle province"), "belle-province");
  assert.equal(key("Metro Plus"), "metro");
  assert.equal(key("A & W"), "aw");
  for (const other of ["PNEUS TD", "Proximed", "Institut De Beauté Renaissance Inc.", "FRUITERIE ROYALE GALA", "Royale Photo", "Métropolitain", "Syndicat des employé(e)s Vidéotron Ltee", "Sagaie", "Tdah Montréal", "Maxime Coiffure"])
    assert.equal(key(other), undefined, other);
});
test("a sign for the metro station is not one of the supermarket", () => {
  assert.equal(signedChain("METRO", "Couche-Tard"), undefined);
  assert.equal(signedChain("METRO", "Metro")?.key, "metro");
  assert.equal(signedChain("Tim Hortons", "")?.key, "tim-hortons");
});
test("every chain has its two drawings on the sheet, and none lies over another", () => {
  assert.ok(chains.length >= 25);
  assert.deepEqual(Object.keys(list.logos).sort(), chains.map((c) => c.key).sort());
  const all = Object.values(list.logos).flatMap((l) => [l.sign, l.mark]);
  for (const [i, [x, y, w, h]] of all.entries()) {
    assert.ok(x >= 0 && x + w <= list.wide && w > 30 && h > 15);
    for (const [a, b, c, d] of all.slice(i + 1)) assert.ok(x + w <= a + 4 || a + c <= x + 4 || y + h <= b + 4 || b + d <= y + 4);
  }
});
test("the front of a chain fills its wall from end to end, whatever its size", () => {
  for (const c of chains)
    for (const w of [2.1, 3.5, 4.5, 6, 7.6, 9.5, 11, 16])
      for (const h of [2.36, 2.8, 3.3, 3.9])
        for (const seed of [0, 1, 2, 3, 4, 5]) {
          const p = chainFront(c, "x", w, h, h + 0.9, seed);
          const what = [c.key, w, h, seed].join(" ");
          p.bays.reduce((at, b) => (assert.ok(Math.abs(b.at[0] - at) < 0.001, what), b.at[1]), 0);
          assert.ok(Math.abs(p.bays.at(-1).at[1] - w) < 0.001, what);
          assert.equal(p.bays.filter((b) => b.kind.includes("door")).length, 1, what);
          assert.ok(p.bays.every((b) => b.at[3] <= p.fascia[0] && (b.kind !== "window" || b.at[1] - b.at[0] > 0.3)), what);
          assert.ok(p.fascia[1] <= h + 0.9 + 0.001 && p.fascia[1] - p.fascia[0] > 0.3, what);
          for (const s of p.signs) assert.ok(s.at[0] >= 0 && s.at[1] <= w + 0.001 && s.at[1] - s.at[0] > 0.3, what);
        }
});
test("a chain shop that no photo shows gets the front, the trade and the drawn signs of its chain", () => {
  const made = plainFront("Tim Hortons", 7.8, 3.3, "6775 rue Saint-Hubert", undefined, 4.3);
  assert.equal(made.front.kind, "cafe");
  assert.ok(made.front.door && made.front.panes.length > 2);
  const shop = { ...made, frame: new T.Matrix4() };
  const drawn = [];
  const ink = { fillRect() {}, drawImage: (...part) => drawn.push(part.slice(1)) };
  const sheet = { image: {}, scale: 1, logos: list.logos };
  const all = prints(shop, 20, false, [], () => 0, sheet);
  assert.equal(all.length, 3, "one over the windows and two sides over the sidewalk");
  for (const p of all) p.draw(ink, p.w * 100, p.h * 100);
  assert.deepEqual(drawn.map((d) => d.slice(0, 4)), [list.logos["tim-hortons"].sign, list.logos["tim-hortons"].mark, list.logos["tim-hortons"].mark]);
  // Without the sheet the same signs are lettered.
  assert.equal(prints(shop, 20, false, [], () => 0).length, 3);
});
test("a drawing stays within its board and keeps its shape", () => {
  const sheet = { image: {}, scale: 0.5, logos: list.logos };
  for (const c of chains)
    for (const [w, h] of [[600, 100], [100, 100], [80, 200]]) {
      let at;
      drawnPrint({ fillRect() {}, drawImage: (...part) => (at = part) }, w, h, c.key, sheet, "#ffffff");
      const [, , , a, b, x, y, wide, tall] = at;
      assert.ok(x >= 0 && y >= 0 && x + wide <= w + 0.01 && y + tall <= h + 0.01, c.key);
      assert.ok(Math.abs(a / b - wide / tall) < 0.01);
    }
});
test("the shops of the city's survey count many chains", () => {
  let found = 0;
  for (const area of areas) {
    const file = `public${area.base}/district/shops.bin`;
    if (existsSync(file)) for (const s of JSON.parse(gunzipSync(readFileSync(file)))) if (chainOf(s.name)) found++;
  }
  assert.ok(found > 40, `${found} shops of a chain`);
});
test("the wall behind a surveyed shop is known as such, so that no roof hangs before its board", () => {
  const file = "public/areas/petite-patrie/district/";
  const read = (name) => JSON.parse(gunzipSync(readFileSync(file + name + ".bin")));
  const { data, shops } = settle(read("district"), read("shops"));
  const bank = shops.find((s) => s.shop.name === "Banque TD");
  assert.ok(bank.roof.faces.some((f) => f.shop));
  assert.ok(data.buildings.some((b) => b.faces.some((f) => !f.shop)));
});
