import assert from "node:assert/strict";
import test from "node:test";
import { watchOver as watch } from "./app/villeray/survival.ts";

const watchOver = (...all) => watch(...all).frail;
const shelf = () => {
  const kept = new Map();
  return {
    getItem: (k) => kept.get(k) ?? null,
    setItem: (k, v) => kept.set(k, String(v)),
    removeItem: (k) => kept.delete(k),
  };
};
const page = () => {
  const target = new EventTarget();
  return Object.assign(target, { visibilityState: "visible" });
};
const go = (doc, state) => {
  doc.visibilityState = state;
  doc.dispatchEvent(new Event("visibilitychange"));
};
const { signal } = new AbortController();

test("a page that died in view comes back lighter, and stays so", () => {
  const store = shelf();
  assert.equal(watchOver(store, page(), page(), signal), false);
  assert.equal(watchOver(store, page(), page(), signal), true);
  const left = page();
  assert.equal(watchOver(store, page(), left, signal), true);
  left.dispatchEvent(new Event("pagehide"));
  assert.equal(watchOver(store, page(), page(), signal), true);
});

test("a page that was left, or put away, comes back in full", () => {
  const store = shelf();
  const left = page();
  watchOver(store, page(), left, signal);
  left.dispatchEvent(new Event("pagehide"));
  const hidden = page();
  assert.equal(watchOver(store, hidden, page(), signal), false);
  go(hidden, "hidden");
  assert.equal(watchOver(store, page(), page(), signal), false);
});

test("a page brought back into view is watched again", () => {
  const store = shelf();
  const doc = page();
  watchOver(store, doc, page(), signal);
  go(doc, "hidden");
  go(doc, "visible");
  assert.equal(watchOver(store, page(), page(), signal), true);
});

test("losing the graphics chip in view makes the next page lighter", () => {
  const store = shelf(),
    doc = page(),
    win = page();
  const life = watch(store, doc, win, signal);
  life.falter();
  win.dispatchEvent(new Event("pagehide"));
  assert.equal(watchOver(store, page(), page(), signal), true);
});
