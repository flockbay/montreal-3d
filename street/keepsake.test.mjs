import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { live, openingScript, recall } from "./app/villeray/keepsake.ts";

const shelfOf = (items = {}) => {
  const held = new Map(Object.entries(items));
  return {
    held,
    getItem: (k) => held.get(k) ?? null,
    setItem: (k, v) => void held.set(k, v),
    removeItem: (k) => void held.delete(k),
  };
};
const kept = JSON.stringify({ address: "/?season=winter", picture: "data:x" });
/** What the page opens on, run as the browser runs it: on its own. */
function opening(search, type, items) {
  const style = new Map(),
    dataset = {};
  vm.runInNewContext(openingScript, {
    document: { documentElement: { dataset, style: { setProperty: (k, v) => style.set(k, v) } } },
    location: { pathname: "/", search, hash: "" },
    performance: { getEntriesByType: () => [{ type }] },
    sessionStorage: shelfOf(items),
  });
  return [dataset.opening, style.get("--kept")];
}

test("a first visit opens on the front picture, a link on none of its own", () => {
  assert.deepEqual(opening("", "navigate", {}), ["front", undefined]);
  assert.deepEqual(opening("?at=1,2,3", "navigate", {}), ["linked", undefined]);
});

test("a reloaded tab, or one the phone closed, opens on its last view", () => {
  const items = { "villeray-keepsake": kept };
  const back = ["kept", "url(data:x)"];
  assert.deepEqual(opening("?season=winter", "reload", items), back);
  assert.deepEqual(
    opening("?season=winter", "navigate", { ...items, "villeray-alive": "1" }),
    back,
  );
  // Following the same link again starts afresh, and so does another address.
  assert.equal(opening("?season=winter", "navigate", items)[0], "linked");
  assert.equal(opening("", "reload", items)[0], "front");
  assert.equal(opening("", "reload", { "villeray-keepsake": "{" })[0], "front");
});

test("a tab counts as alive until it is left", () => {
  const shelf = shelfOf(),
    window = new EventTarget(),
    stop = new AbortController();
  live(shelf, window, stop.signal);
  assert.equal(shelf.held.get("villeray-alive"), "1");
  window.dispatchEvent(new Event("pagehide"));
  assert.ok(!shelf.held.has("villeray-alive"));
  window.dispatchEvent(new Event("pageshow"));
  assert.ok(shelf.held.has("villeray-alive"));
  stop.abort();
  assert.equal(recall(shelf), undefined);
});
