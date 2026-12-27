import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (name) => JSON.parse(readFileSync(new URL(`app/villeray/${name}.json`, import.meta.url)));
const people = read("contributors"),
  places = new Set(read("areas").map((area) => area.name));

test("everyone who is thanked has a name and a GitHub account, once", () => {
  for (const { name, github } of people) {
    assert.ok(name?.trim(), `${github} has no name`);
    assert.match(github, /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i, name);
  }
  const accounts = people.map((p) => p.github.toLowerCase());
  assert.equal(new Set(accounts).size, accounts.length);
});

test("a neighbourhood that somebody built is one of the map", () => {
  for (const { name, built = [] } of people) for (const place of built) assert.ok(places.has(place), `${name}: ${place}`);
});
