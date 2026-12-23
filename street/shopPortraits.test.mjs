import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import * as T from "three";
import { paneDepth, plainFront, withShops } from "./app/villeray/shopFronts.ts";
import { portraitFront, replaced, withoutBoxes } from "./app/villeray/shopPortraits.ts";
import { furnish } from "./app/villeray/shopRooms.ts";
import { setOut } from "./app/villeray/terraces.ts";
import { prints } from "./app/villeray/shopNotices.ts";
import { shopGlass } from "./app/villeray/surfaces.ts";

const open = (name) => JSON.parse(gunzipSync(readFileSync(name)));
const portraits = open("shop-portraits.bin");
const stores = open("public/district/shops.bin");
const raw = open("public/district/facades.bin");
const drawings = raw.map((d) => withShops(d, stores, portraits.drawn));

const example = {
  seen: "2026-08",
  frame: ["#224466"],
  bays: [
    { kind: "pier", at: [0, 0.4, 0, 2.9] },
    { kind: "window", at: [0.4, 2.4, 0.5, 2.9], panes: 2, rail: 2.4, base: "#882222" },
    { kind: "door", at: [2.4, 3.4, 0, 2.9], back: 1, leaf: "#113355", rail: 2.2 },
    { kind: "window", at: [3.4, 5, 0.5, 2.9], cover: ["posters", 0.4, "#eeeeee"] },
  ],
  cladding: ["brick", "#8a4a3a"],
  fascia: [2.9, 3.5, "#224466", "wood"],
  signs: [
    { type: "letters", at: [1, 3, 3, 3.4], ink: "#ffffff", font: "serif", text: "Chez Nous" },
    { type: "window", at: [0.6, 1.2, 1, 1.4], ink: "#ffffff", font: "script", text: "Café" },
    { type: "blade", at: [4.6, 4.9, 3, 3.6], ink: "#ffffff", font: "sans", text: "Nous", board: "#224466" },
  ],
  awning: { at: [0.4, 5, 2.6, 3.1], out: 1, shape: "sloped", color: "#cc2222", stripe: "#ffffff" },
  outside: [["bench", 0.5, 1.5, "#5a4a3a"]],
};
const place = { left: -2.5, foot: 0, width: 5, face: 0.05, back: -0.2, most: 4 };
const base = { kind: "cafe", name: "Chez Nous", known: true, civic: "12", seed: 4 };
const near = (a, b) => Math.abs(a - b) < 0.011;

test("a portrait puts its windows, its door and its signs where the photo has them", () => {
  const { front, boxes, signs } = portraitFront(example, place, base);
  assert.ok(near(front.door[0], 0) && near(front.door[1], 0.81), front.door.join());
  assert.equal(front.panes.length, 5, "two panes under two small ones, then one window");
  assert.equal(front.frame, "#224466");
  const [letters, window] = signs;
  assert.deepEqual(letters.slice(0, 4), [-1.5, 0.5, 3, 3.4]);
  assert.equal(letters[7], undefined, "separate letters have no board");
  assert.deepEqual(letters[8], ["serif", "", ""]);
  assert.ok(window[4] < 0, "letters on the glass stay behind the wall");
  assert.deepEqual(front.closer.blades.map((b) => b.text), ["Nous"]);
  assert.ok(boxes.some((b) => b[6] === "#882222"), "the base under the window has its own colour");
  for (const b of boxes) if (b[9] === shopGlass) assert.ok(near(b[2] + b[5] / 2, paneDepth));
});
test("cloth falls from the wall to the street in stripes of both colours", () => {
  const { boxes } = portraitFront(example, place, base);
  const sheets = boxes.filter((b) => b[7]);
  assert.deepEqual([...new Set(sheets.map((b) => b[6]))].sort(), ["#cc2222", "#ffffff"]);
  for (const b of sheets) assert.ok(b[7] < 0 && b[2] > 0.3);
});
test("masonry close to the wall above takes its colour, other masonry keeps its own", () => {
  const piers = (wall) => portraitFront(example, { ...place, wall }, base).boxes.filter((b) => b[9] !== undefined && b[9] !== shopGlass).map((b) => b[6]);
  assert.ok(piers({ color: "#90503c", surface: 3 }).includes("#90503c"));
  assert.ok(piers({ color: "#e8e0d0", surface: 3 }).includes("#8a4a3a"));
});
test("an entrance that stands back stays free of furniture and blinds", () => {
  for (const kind of ["cafe", "clinic", "clothes", "neutral", "grocery"]) {
    const { front } = portraitFront(example, place, { ...base, kind });
    const [{ at: [l, r, , top], deep }] = front.closer.recesses;
    const own = [];
    furnish({ ...front, closer: { ...front.closer, recesses: [], covers: [] } }, (...p) => own.push(p));
    const put = [];
    furnish(front, (...p) => put.push(p));
    const before = put.filter(([, u, v, z, w, , d, , more]) => more?.finish !== "mirror" && v > 0.2 && v < top - 0.3 && z + d / 2 > -deep + 0.1 && u - w / 2 < l - 0.05 && u + w / 2 > r + 0.05 && !(d > 2 && w > 2));
    assert.deepEqual(before, [], kind);
  }
});
test("a photographed shop shows only what its photo shows", () => {
  const { front, signs } = portraitFront(example, place, base);
  const words = [];
  const ink = new Proxy({}, {
    get: (o, key) => (key in o ? o[key] : key === "measureText" ? (t) => ({ width: t.length * 50 }) : key === "createLinearGradient" ? () => ({ addColorStop() {} }) : key === "fillText" ? (t) => words.push(t) : () => undefined),
    set: (o, key, value) => ((o[key] = value), true),
  });
  for (const p of prints({ front, signs, frame: new T.Matrix4() }, 3, true, [], () => 0)) p.draw(ink, 200, 100);
  assert.ok(!words.some((w) => /ouvert/i.test(w)));
  const things = [];
  setOut(front, { width: 5, taken: () => false, winter: false }, (...p) => things.push(p));
  assert.equal(things.length, 4, "one bench: a seat, a back and two feet");
});
test("boxes that leave a drawing keep the numbers of its steps, paths and parts right", () => {
  const box = (n) => [n, 0, 0, 1, 1, 1, "#000000"];
  const d = { boxes: [0, 1, 2, 3, 4].map(box), path: 3, paths: [4], parts: [["stairs", 2, 4, 9]] };
  const kept = withoutBoxes(d, new Set([0, 1]));
  assert.equal(kept.boxes[kept.path][0], 3);
  assert.equal(kept.boxes[kept.paths[0]][0], 4);
  assert.deepEqual(kept.parts, [["stairs", 0, 2, 9]]);
});
test("the old lettering of a front makes way for the one in the photo", () => {
  const sign = (b, t) => [0.5, 1.5, b, t, 0.1, "#ffffff", "Ancien"];
  const d = { boxes: [], rods: [], signs: [sign(1, 1.4), sign(3, 3.4), sign(6, 6.4)] };
  assert.deepEqual(replaced(d, [0, 5, 0, 2.9], example).signs, [d.signs[2]]);
});
test("an old sign goes too where a new one covers part of it", () => {
  const beside = [2.5, 9, 3, 3.4, 0.1, "#ffffff", "Ancien"];
  const d = { boxes: [], rods: [], signs: [beside] };
  assert.deepEqual(replaced(d, [0, 5, 0, 2.9], example).signs, []);
});
test("every portrait builds sound fronts on its own wall", () => {
  let drawn = 0;
  drawings.forEach((d, i) => {
    for (const f of d.fronts ?? []) {
      if (!f.closer) continue;
      drawn++;
      for (const [l, r, b, t] of f.panes) assert.ok(r > l && t > b, d.name);
    }
    if ((d.fronts ?? []).some((f) => f.closer))
      for (const s of d.signs ?? []) assert.ok(s[6].trim() && s[1] > s[0] && s[3] > s[2], d.name);
    for (const b of d.boxes) assert.ok(b[3] > 0 && b[4] > 0 && b[5] > 0 && b.slice(0, 6).every(Number.isFinite), d.name);
    assert.equal((d.parts ?? []).length, (raw[i].parts ?? []).length);
  });
  assert.ok(drawn > 100);
  for (const s of stores) {
    const portrait = portraits.plain[s.key];
    if (!portrait) continue;
    const w = Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]) - 0.1;
    const { front, boxes } = plainFront(s.name, w, 3.4, s.address, portrait, 4.5);
    assert.ok(front.panes.length || front.closer.recesses.length || portrait.bays.every((b) => b.kind !== "window"), s.name);
    for (const b of boxes) assert.ok(Math.abs(b[0]) < w / 2 + 1.2 && b[1] + b[4] / 2 < 4.7 && b[3] > 0 && b[4] > 0, s.name);
  }
});
