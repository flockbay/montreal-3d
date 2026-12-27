import assert from "node:assert/strict";
import test from "node:test";
import { publicPage, visibleTime } from "./app/villeray/visits.ts";

test("only published pages count, without camera, search or hash", () => {
  assert.equal(publicPage("https://montreal3d.org/?at=1,2&hour=12#here"), "https://montreal3d.org/");
  assert.equal(publicPage("https://montreal3d.org/villeray?lang=en"), "https://montreal3d.org/villeray");
  assert.equal(publicPage("https://montreal3d.org.example.org/"), undefined);
  assert.equal(publicPage("http://localhost:3000/"), undefined);
});

test("foreground time pauses in the background and counts each second once across pagehide and restore", () => {
  const tick = visibleTime(0, true);
  assert.equal(tick(60_010, true), undefined);
  assert.deepEqual(tick(62_700, false), { seconds: 62, duration: "1 to 5 min" });
  assert.equal(tick(62_810, false), undefined);
  assert.equal(tick(500_000, true), undefined);
  assert.deepEqual(tick(500_400, false), { seconds: 1, duration: "Under 10 s" });
});

test("a hidden opening waits for the first visible interval and sends one interval", () => {
  const tick = visibleTime(100, false);
  assert.equal(tick(80_100, true), undefined);
  assert.equal(tick(139_100, true), undefined);
  assert.equal(tick(140_100, true), undefined);
  assert.equal(tick(200_100, true), undefined);
  assert.deepEqual(tick(380_100, false), { seconds: 300, duration: "5 min or more" });
});

test("a short visit reports on departure and long stays checkpoint every five visible minutes", () => {
  const tick = visibleTime(0, true);
  assert.equal(tick(60_000, true), undefined);
  assert.equal(tick(241_000, true), undefined);
  assert.deepEqual(tick(300_000, true), { seconds: 300, duration: "5 min or more" });
  assert.deepEqual(tick(308_100, false), { seconds: 8, duration: "Under 10 s" });
  assert.equal(tick(308_200, false), undefined);
});
