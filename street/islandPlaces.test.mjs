import assert from "node:assert/strict";
import test from "node:test";
import { namedStreets, signName } from "./app/villeray/island/names.ts";
import { boroughs, gazetteer, houseAt } from "./app/villeray/island/places.ts";

test("a place tells its borough, and water has none", () => {
  const at = boroughs({ names: ["Anjou", "Verdun"], corner: [-128, -64], step: 64, wide: 4, runs: [2, 0, 1, 1, 1, 2, 4, 2] });
  assert.equal(at(-100, -10), undefined);
  assert.equal(at(10, -10), "Anjou");
  assert.equal(at(100, -10), "Verdun");
  assert.equal(at(-100, 10), "Verdun");
  assert.equal(at(-500, 10), undefined);
  assert.equal(at(500, -10), undefined);
  assert.equal(at(0, 5000), undefined);
});

// Two streets of one name in two boroughs, and one that crosses the first.
const rows = [
  ["Rue de l'Église", 1, 0, [[0, 0, 100, 0, 100, 0]], [100, 0, 10, 100, 200, 0]],
  ["Rue de l'Église", 2, 0, [[5000, 0, 100, 0]], [100, 5000, 0, 100, 100, 0]],
  ["100e Avenue", 1, 5, [[50, -100, 0, 200]], [10, 50, -100]],
];
const find = gazetteer(rows, ["Anjou", "Verdun"]);

test("a street is found in every borough that has one, the nearest first", () => {
  assert.deepEqual(find("eglise", [5000, 0]).map(({ where }) => where), ["Verdun", "Anjou"]);
  const [one] = find("rue de l'eglise", [0, 0]);
  assert.deepEqual([one.where, one.x, one.z], ["Anjou", 100, 0]);
});

test("a house number lies between the numbers that are known, on the street itself", () => {
  const [house] = find("150 rue de l'eglise", [0, 0]);
  assert.deepEqual([house.name, house.where, house.x, house.z], ["150 Rue de l'Église", "Anjou", 100, 0]);
  assert.deepEqual(find("9999 rue de l'eglise", [0, 0]), []);
  assert.deepEqual(houseAt([100, 0, 10], 105), [0, 10]);
  assert.equal(houseAt([], 5), undefined);
});

test("a street whose name begins with a number is no house", () => {
  assert.deepEqual(find("100e avenue", [0, 0]).map(({ name }) => name), ["100e Avenue"]);
});

test("a corner is found, and what a detailed map knows is left to it", () => {
  const [corner] = find("eglise et 100e avenue", [0, 0]);
  assert.deepEqual([corner.x, corner.z, corner.where], [50, 0, "Anjou"]);
  assert.deepEqual(find("eglise", [0, 0], (x) => x < 1000).map(({ where }) => where), ["Verdun"]);
});

test("the letters on the map name each street once, by the tile that holds its middle", () => {
  const names = ["Avenue du Parc", "Voie Non-nommée", "Boulevard Rosemont", ""];
  const tile = {
    names: new TextEncoder().encode(names.join("\n")),
    axisPoints: Uint16Array.of(2, 2, 2, 2, 2),
    axisX: Int16Array.of(0, 1000, 2000, 1000, 0, 5, 0, 7, 0, 9),
    axisZ: Int16Array.of(0, 0, 0, 0, 5, 5, 6, 6, 7, 7),
    axisClass: Uint8Array.of(6, 0, 0, 128 + 6, 0),
    axisName: Uint16Array.of(0, 0, 1, 2, 3),
  };
  assert.deepEqual(namedStreets(tile, { unit: 0.1 }), [{ name: "Av. du Parc", rank: 2, lines: [[[200, 0], [100, 0], [0, 0]]] }]);
  assert.equal(signName("Boulevard Saint-Laurent"), "Boul. Saint-Laurent");
});
