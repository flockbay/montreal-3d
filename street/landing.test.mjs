import assert from "node:assert/strict";
import test from "node:test";
import { frontDoor, linkTo } from "./app/villeray/landing.ts";
import { areas } from "./app/villeray/place.ts";
import { forget, recall } from "./app/villeray/keepsake.ts";

const door = (search, hash = "") => frontDoor({ search, hash });

test("a visit without a place starts at the wheel", () => {
  assert.ok(door(""));
  assert.ok(door("?season=winter"));
});

test("a link to a place opens on that place", () => {
  for (const search of ["?q=7462+henri-julien", "?at=1,2,3", "?at=1,2,3&view=street", "?shop=a", "?tree=1,2", "?facades=3"])
    assert.ok(!door(search), search);
  assert.ok(!door("", "#overview"));
});

test("the address of another area keeps how it looks, and leaves behind what was asked for", () => {
  const [villeray, patrie] = areas;
  const there = linkTo(patrie, "https://a.ca/?at=1,2,3&view=street&season=winter#overview");
  assert.equal(there, "https://a.ca/?season=winter&area=petite-patrie");
  assert.equal(linkTo(villeray, there), "https://a.ca/?season=winter");
  assert.ok(door(new URL(there).search));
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
