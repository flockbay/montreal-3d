import test from "node:test";
import assert from "node:assert/strict";
import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { buildings } from "./app/villeray/blocks.ts";
import { masonry } from "./app/villeray/masonry.ts";
import { chunksOf } from "./app/villeray/outfit.ts";
import { pack } from "./app/villeray/freight.ts";
import { Skyline } from "./app/villeray/skyline.ts";
import { block } from "./app/villeray/geo.ts";
import { areas } from "./app/villeray/place.ts";

// Keep a real building on each occupied block, and send its geometry straight to the scene.
function street(phone, begun, missing = new Set()) {
  const data = JSON.parse(gunzipSync(readFileSync("public/district/district.bin")));
  const distinct = new Map(data.buildings.map((b) => [b.center.map((v) => Math.floor(v / block)).join(" "), b]));
  data.buildings = [...distinct.values()];
  const walls = masonry(data, {}, new Map(), new Map(), new Map(), phone);
  const plain = [], full = [];
  const mason = {
    opened: Promise.resolve({ places: walls.places }),
    async plain(key) {
      plain.push(key);
      if (missing.has(key)) throw Error("Missing walls " + key);
      return pack(walls.plain(key)).load;
    },
    async full(key) {
      full.push(key);
      if (missing.has(key)) throw Error("Missing detail " + key);
      const { group, things, cover } = walls.full(key);
      return { load: pack(group).load, chunks: chunksOf(things), cover };
    },
  };
  const skyline = new Skyline();
  const scene = buildings(mason, { value: 0 }, undefined, phone, { moving: false }, () => {}, async () => {}, skyline, new AbortController().signal, "", begun);
  const see = async (x, z, range = 0) => {
    scene.approach(x, z, range);
    await scene.first();
    await new Promise((done) => setImmediate(done));
    assert.equal(scene.waiting(60), false);
  };
  return { scene, see, skyline, plain, full, places: walls.places };
}

for (const phone of [true, false]) {
  const device = phone ? "phone" : "desktop";
  test(device + " starts with nearby buildings and sees all the plain blocks from above", async () => {
    const { scene, see, plain, full, places } = street(phone);
    await see(...areas[0].start);
    assert.ok(full.length > 0 && plain.length > 0);
    assert.equal(new Set([...plain, ...full]).size, plain.length + full.length, "build each block once");
    assert.ok(full.length <= (phone ? 9 : 12), String(full.length));
    assert.ok(scene.children.length < places.length * 0.75);
    await see(...areas[0].start, 600);
    assert.equal(scene.children.filter((g) => g.visible).length, places.length);
    scene.dispose();
  });

  test(device + " releases shapes even when there is nothing to build, then draws them on return", async () => {
    const { scene, see, skyline } = street(phone);
    await see(...areas[0].start);
    const count = scene.children.length;
    const version = skyline.version;
    let released = 0;
    scene.traverse((part) => part.geometry?.addEventListener("dispose", () => released++));
    await see(5000, 5000);
    assert.equal(scene.children.length, 0);
    assert.ok(released >= count);
    assert.ok(skyline.version > version);
    await see(...areas[0].start);
    assert.equal(scene.children.length, count);
    scene.dispose();
  });
}


test("the street is ready before the rest of the neighbourhood starts", async () => {
  const { promise, resolve } = Promise.withResolvers();
  const { scene, see, full, plain } = street(true, promise);
  const [x, z] = areas[0].start;
  await see(x, z);
  const first = full.length;
  const distance = (key) => {
    const [i, j] = key.split(" ").map(Number);
    const gap = (a, n) => Math.max(0, n * block - a, a - (n + 1) * block);
    return Math.hypot(gap(x, i), gap(z, j));
  };
  assert.ok(first > 0 && full.every((k) => distance(k) < 160));
  assert.ok(plain.length > 0 && plain.every((k) => distance(k) < 500));
  const skyline = scene.children.filter((g) => g.visible).length;
  resolve();
  await new Promise((done) => setImmediate(done));
  assert.ok(full.length > first);
  assert.ok(scene.children.filter((g) => g.visible).length > skyline);
  scene.dispose();
});


test("missing walls at the wheel report the failure and leave room for a return", async (t) => {
  const missing = new Set(["0 1"]);
  const { scene, see, full } = street(true, undefined, missing);
  const errors = [];
  t.mock.method(console, "error", (message, error) => errors.push([message, error.message]));
  scene.approach(...areas[0].start, 0);
  await new Promise((done) => setImmediate(done));
  assert.throws(() => scene.check(60), /Missing detail 0 1/);
  assert.deepEqual(errors, [
    ["Buildings unavailable", "Missing detail 0 1"],
    ["Buildings unavailable", "Missing walls 0 1"],
  ]);
  assert.ok(full.length > 2, "other blocks still arrive");
  missing.clear();
  await see(5000, 5000);
  await see(...areas[0].start);
  assert.equal(scene.check(60), false);
  scene.dispose();
});

test("an area without mapped buildings has nothing to wait for", async () => {
  const scene = buildings(
    { opened: Promise.resolve({ places: [] }) },
    { value: 0 }, undefined, true, { moving: false }, () => {}, async () => {},
    new Skyline(), new AbortController().signal,
  );
  scene.approach(0, 0, 0);
  await new Promise((done) => setImmediate(done));
  assert.equal(scene.check(60), false);
  await scene.first();
  scene.dispose();
});

test("climbing above the street on a phone fills the skyline without building distant balconies", async () => {
  const { scene, see, full, places } = street(true);
  await see(...areas[0].start);
  await see(...areas[0].start, 365);
  assert.equal(scene.children.filter((g) => g.visible).length, places.length);
  assert.ok(full.length <= 16, String(full.length));
  scene.dispose();
});
