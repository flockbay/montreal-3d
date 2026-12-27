import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "three";
import { chainOf } from "./app/villeray/chains.ts";
import { emblems, emblemOf } from "./app/villeray/emblems.ts";
import { plainFront } from "./app/villeray/shopFronts.ts";
import { prints } from "./app/villeray/shopNotices.ts";

const list = JSON.parse(readFileSync("public/signs/emblems.json"));

test("a well-known shop is found by its name and its number, and no other shop is taken for it", () => {
  assert.ok(emblemOf("FRUITERIE MILANO INC", "6896 boulevard Saint-Laurent", 11, 4.2));
  assert.ok(emblemOf("CINÉMA BEAUBIEN", "2396 rue Beaubien E", 11, 4.2));
  assert.equal(emblemOf("Milano Coiffure", "12 rue Dante", 6, 4.2), undefined);
  assert.equal(emblemOf("Dentiste", "6896 boulevard Saint-Laurent", 6, 4.2), undefined);
});
test("the front of a well-known shop fills its wall, whatever its size", () => {
  for (const e of emblems)
    for (const w of [2.6, e.wide * 0.8, e.wide, e.wide * 1.4, 15])
      for (const most of [2.9, 3.6, 4.4, 5]) {
        const p = e.front(w, most);
        const what = [e.name, w, most].join(" ");
        p.bays.reduce((at, b) => (assert.ok(Math.abs(b.at[0] - at) < 0.002, what), assert.ok(b.at[1] > b.at[0], what), b.at[1]), 0);
        assert.ok(Math.abs(p.bays.at(-1).at[1] - w) < 0.002, what);
        assert.ok(p.bays.some((b) => b.kind.includes("door")), what);
        for (const { at: [l, r, b, t] } of [...p.bays, ...(p.signs ?? []), ...(p.awning ? [p.awning] : [])])
          assert.ok(l > -0.01 && r < w + 0.01 && r > l && t > b && t <= most + 0.001, what + JSON.stringify([l, r, b, t]));
      }
});
test("a door keeps its width when the windows beside it grow", () => {
  const e = emblems.find((e) => e.name === "cafe italia");
  const door = (w) => e.front(w, 5).bays.filter((b) => b.kind === "door").map((b) => b.at[1] - b.at[0]);
  door(e.wide + 3).forEach((d, i) => assert.ok(Math.abs(d - door(e.wide)[i]) < 0.002));
});
test("every drawn sign lies on the sheet, and every drawing hangs somewhere", () => {
  const used = new Set(emblems.flatMap((e) => (e.front(e.wide, 5).signs ?? []).filter((s) => s.font.startsWith("drawn:")).map((s) => s.font.slice(6))));
  assert.deepEqual([...used].sort(), Object.keys(list.logos).sort());
});
test("a well-known shop shows its own drawn sign once the sheet is here, and letters before", () => {
  const w = 7.6;
  const made = plainFront("LE ROI DU SMOKED MEAT", w, 3.3, "6705 rue Saint-Hubert", undefined, 4.4);
  const shop = { ...made, frame: new T.Matrix4() };
  const drawn = [];
  const ink = { fillRect() {}, drawImage: (...part) => drawn.push(part.slice(1, 5)) };
  for (const p of prints(shop, 20, false, [], () => 0, undefined, { image: {}, scale: 1, logos: list.logos }).slice(0, 1)) p.draw(ink, p.w * 100, p.h * 100);
  assert.deepEqual(drawn, [list.logos["roi-smoked-meat"].sign]);
});
test("no well-known shop is one of a chain", () => {
  for (const e of emblems) assert.equal(chainOf(e.name), undefined, e.name);
});
