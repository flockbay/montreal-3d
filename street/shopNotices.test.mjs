import "./here.mjs";
import { emblemOf } from "./app/villeray/emblems.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import * as T from "three";
import { chainOf } from "./app/villeray/chains.ts";
import { lentFronts, plainFront, withShops } from "./app/villeray/shopFronts.ts";
import { tradeOf } from "./app/villeray/shopKinds.ts";
import { prints } from "./app/villeray/shopNotices.ts";
import { bikeStands } from "./app/villeray/streetStands.ts";
import { layout, stations } from "./app/villeray/stationPlan.ts";

const asset = (name) => JSON.parse(gunzipSync(readFileSync("public/district/" + name + ".bin")));
const stores = asset("shops");
const drawings = asset("facades").map((d) => withShops(d, stores));
const boards = [{ u: 0, z: 1, yaw: 0 }];

/** Every word that the prints of a shop put on their sheet. */
function written(front, signs) {
  const words = [];
  const ink = new Proxy({}, {
    get: (o, key) =>
      key in o ? o[key]
      : key === "measureText" ? (t) => ({ width: t.length * 50 })
      : key === "createLinearGradient" ? () => ({ addColorStop() {} })
      : key === "fillText" || key === "strokeText" ? (t) => words.push(t)
      : () => undefined,
    set: (o, key, value) => ((o[key] = value), true),
  });
  for (const p of prints({ front, signs, frame: new T.Matrix4() }, 3, true, boards, () => 0)) p.draw(ink, 200, 100);
  return words;
}
const tokens = (text) => text.toLocaleUpperCase("fr-CA").match(/[\p{L}\p{N}]+/gu) ?? [];
const plainWords = ["OUVERT", "ENTREZ", "BIENVENUE", "POUSSEZ", "TIREZ"];

function onlyTheName(front, source, civic) {
  // Runs of letters are joined because a line may break or space out a word.
  const allowed = new Set([...source.flatMap(tokens), ...plainWords, ...tokens(civic)]);
  for (const text of written(front, []))
    for (const word of tokens(text)) assert.ok(allowed.has(word), `« ${word} » on ${front.name}`);
}

test("a shop with a real name carries that name and nothing invented", () => {
  let seen = 0;
  for (const d of drawings)
    for (const f of d.fronts ?? [])
      if (f.known) {
        seen++;
        onlyTheName(f, [f.name], f.civic);
        // Signs added to its boards and valances repeat the name too.
        for (const s of d.signs ?? [])
          if (s[0] >= f.opening[0] && s[1] <= f.opening[1])
            for (const word of tokens(s[6])) assert.doesNotMatch(word, /^\d+H$/);
        assert.ok(f.kind === "neutral" || chainOf(f.name) || tradeOf([f.name, ...(d.signs ?? []).map((s) => s[6])].join(" ")), f.name);
      }
  assert.ok(seen > 100);
  for (const s of stores) {
    const { front, signs } = plainFront(s.name, 6, 3.4, s.address);
    onlyTheName(front, [s.name], s.address);
    assert.equal(front.kind, chainOf(s.name)?.kind ?? tradeOf(s.name) ?? "neutral");
    // The sign of a well-known shop has the words that photos show on it.
    if (!emblemOf(s.name, s.address, 6, 3.4)) assert.equal(signs[0][6].split(" ")[0], s.name.trim().split(/\s+/)[0]);
  }
});
test("the boards of a named shop never add a trade it does not state", () => {
  const raw = asset("facades");
  drawings.forEach((d, i) => {
    const fronts = d.fronts ?? [];
    if (!fronts.length || !fronts.every((f) => f.known)) return;
    const real = new Set([...(raw[i].signs ?? []).map((s) => s[6]), ...fronts.map((f) => f.name), d.name].flatMap(tokens));
    for (const s of d.signs ?? []) for (const word of tokens(s[6])) assert.ok(real.has(word), `« ${word} » at ${d.name}`);
  });
});
test("a shop without a name shows no price", () => {
  let hours = 0;
  for (const d of drawings)
    for (const [i, f] of (lentFronts(d, d.name, 1, 1, false).fronts ?? []).entries()) {
      const words = written(f, []).join(" ");
      assert.doesNotMatch(words, /\$|%|solde/i, d.name + i);
      if (/OUVERTURE/.test(words)) hours++;
    }
  assert.ok(hours > 100);
});
test("racks and rows of rented bicycles are known along their whole length", () => {
  const all = bikeStands({ racks: [[5, 6, 1]] });
  assert.deepEqual(all[0], [5, 6]);
  for (const s of stations)
    for (const [x, z] of layout(s).docks)
      assert.ok(all.some(([u, v]) => Math.hypot(u - x, v - z) < 1.6), s.name);
});
