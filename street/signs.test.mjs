import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { longestName, nameLines, plate, plateStrips } from "./app/villeray/nameplates.ts";
import { allWayStops, crossingsOf, oneWayAt } from "./app/villeray/crossroads.ts";

const life = JSON.parse(gunzipSync(readFileSync("public/district/streetlife.bin")));

test("a plate says the kind of way, its particle and its side above the name", () => {
  const said = {
    "Rue Boyer": [["Rue"], "Boyer"],
    "Avenue des Belges": [["Avenue des"], "Belges"],
    "Rue de Liège Ouest": [["Rue de", "ouest"], "Liège"],
    "Rue De Castelnau Est": [["Rue", "est"], "De Castelnau"],
    "Avenue de l'Esplanade": [["Avenue de l'"], "Esplanade"],
    "Rue du Mile End": [["Rue du"], "Mile End"],
    "Rue Le Gardeur": [["Rue"], "Le Gardeur"],
    "Rue D'Iberville": [["Rue"], "D'Iberville"],
  };
  for (const [name, lines] of Object.entries(said)) assert.deepEqual(nameLines(name), lines);
  for (const name of life.names) {
    const [small, large] = nameLines(name);
    assert.equal([small[0], large, ...small.slice(1)].join(" ").toLowerCase().replace("' ", "'"), name.toLowerCase());
  }
});

test("the parts of a plate fill it, with the emblem beside the post", () => {
  for (const wide of [0.2, longestName])
    for (const left of [true, false]) {
      const strips = plateStrips(wide, left);
      assert.equal(strips[0].from, 0);
      strips.slice(1).forEach((s, i) => assert.equal(s.from, strips[i].to));
      assert.ok(Math.abs(strips.at(-1).to - plate.width) < 1e-9);
      assert.equal(strips.at(left ? 0 : -1).part, "emblem");
    }
});

// Streets that meet at 0, 0: x runs east and z south.
const road = (from, to, oneway = 0) => [[from, to], 5, 5, 0, 0, 0, oneway];
const cross = [road([-50, 0], [0, 0]), road([0, 0], [50, 0]), road([0, 50], [0, 0], 1), road([0, 0], [0, -50], 1)];

test("a tab shows who else stops, only where all do", () => {
  const crossings = crossingsOf(cross);
  assert.equal(crossings.length, 1);
  // Facing the west, the east and the south, where traffic comes from.
  const west = [-8, 5, Math.PI],
    east = [8, -5, 0],
    south = [5, 8, -Math.PI / 2];
  // From the west one sees the way out to the north on the left and the way in on the right.
  assert.deepEqual(allWayStops([west, east, south], crossings), ["oss", "sso", "sos"]);
  assert.deepEqual(allWayStops([west, east], crossings), [undefined, undefined]);
});

test("arrows follow one-way streets only", () => {
  const [crossing] = crossingsOf(cross);
  assert.equal(oneWayAt(crossing, 0), undefined);
  assert.ok(Math.abs(oneWayAt(crossing, -Math.PI / 2) - Math.PI / 2) < 1e-9);
});

test("the district has crossings where everyone stops and one-way streets", () => {
  const crossings = crossingsOf(life.axes);
  const tabs = allWayStops(life.stops, crossings);
  const kinds = {};
  for (const t of tabs) kinds[t] = (kinds[t] ?? 0) + 1;
  console.log(kinds);
  assert.ok(tabs.filter(Boolean).length > 100);
});
