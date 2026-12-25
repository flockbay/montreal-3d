import assert from "node:assert/strict";
import test from "node:test";
import { frontDoor, startSpot } from "./app/villeray/landing.ts";
import { forget, recall } from "./app/villeray/keepsake.ts";

const door = (search, hash = "") => frontDoor({ search, hash });

test("a visit without a place starts at the wheel", () => {
  assert.ok(door(""));
  assert.ok(door("?season=winter"));
  assert.equal(startSpot.length, 2);
});

test("a link to a place opens on that place", () => {
  for (const search of ["?q=7462+henri-julien", "?at=1,2,3", "?at=1,2,3&view=street", "?shop=a", "?tree=1,2", "?facades=3"])
    assert.ok(!door(search), search);
  assert.ok(!door("", "#overview"));
});

test("who drove away does not come back to an older view", () => {
  const held = new Map([["villeray-keepsake", JSON.stringify({ address: "/" })]]);
  const shelf = {
    getItem: (k) => held.get(k) ?? null,
    setItem: (k, v) => void held.set(k, v),
    removeItem: (k) => void held.delete(k),
  };
  assert.equal(recall(shelf).address, "/");
  forget(shelf);
  assert.equal(recall(shelf), undefined);
});
