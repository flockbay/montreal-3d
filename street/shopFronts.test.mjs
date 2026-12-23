import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { paneDepth, plainFront, withShops, wording, lentFronts } from "./app/villeray/shopFronts.ts";
import { shopGlass } from "./app/villeray/surfaces.ts";
const asset = (name) =>
  JSON.parse(gunzipSync(readFileSync("public/district/" + name + ".bin")));
const stores = asset("shops");
const drawings = asset("facades").map((d) => withShops(d, stores));
const shops = drawings.filter((d) => d.fronts);
const face = (b) => b[2] + b[5] / 2;

test("every photographed shop front has glass, a kind and a name", () => {
  assert.ok(shops.length > 200);
  for (const d of shops)
    for (const f of d.fronts) {
      assert.ok(f.panes.length, d.name);
      assert.ok(f.name.trim(), d.name);
      const [l, r, b, t] = f.opening;
      for (const [x0, x1, y0, y1] of f.panes)
        assert.ok(x0 > l - 0.2 && x1 < r + 0.2 && y0 > b - 0.1 && y1 < t + 0.1, d.name);
    }
});
test("no board stays empty", () => {
  for (const d of shops)
    for (const box of d.boxes) {
      if (Math.abs(box[5] - 0.14) > 0.002 || box[3] < 2 || box[4] < 0.3) continue;
      const [x, y, , w, h] = box;
      assert.ok(
        d.signs.some((s) => s[1] > x - w / 2 && s[0] < x + w / 2 && s[3] > y - h / 2 && s[2] < y + h / 2),
        d.name,
      );
    }
});
test("letters stand before every board behind them", () => {
  for (const d of drawings)
    for (const [l, r, b, t, out] of d.signs ?? []) {
      const x = (l + r) / 2, y = (b + t) / 2;
      for (const box of d.boxes)
        if (!box[7] && !box[8] && Math.abs(box[0] - x) < box[3] / 2 && Math.abs(box[1] - y) < box[4] / 2 &&
          box[3] > 0.6 * (r - l) && box[4] > 0.5 * (t - b) && face(box) < 0.5)
          assert.ok(out > face(box), d.name);
    }
});
test("the glass of a shop lies in one plane and keeps the numbers of all boxes", () => {
  const whole = asset("facades");
  drawings.forEach((d, i) => assert.equal(d.boxes.length, whole[i].boxes.length));
  for (const d of shops)
    for (const b of d.boxes) if (b[9] === shopGlass) assert.ok(Math.abs(face(b) - paneDepth) < 1e-9);
});
test("a name comes from the city's survey where no sign was read", () => {
  const d = shops.find((d) => d.name.startsWith("8101") && /Saint-Denis/.test(d.name));
  assert.equal(d.fronts[0].name, "FLEURISTE BEAU-GESTE");
  assert.equal(d.fronts[0].kind, "flowers");
  assert.ok(d.signs.some((s) => s[6] === "FLEURISTE BEAU-GESTE"));
});
test("a reading cut inside a word loses that word", () => {
  assert.equal(wording("Tissus de tous genre · Confection de rideaux · Accessoires p"), "Tissus de tous genre · Confection de rideaux · Accessoires");
  assert.equal(wording("  Ogo   Sushi "), "Ogo Sushi");
});
test("an unphotographed shop still gets a door, glass and its own name", () => {
  for (const w of [2.4, 4, 7.5, 11])
    for (const name of ["Loretta", "Dépanneur Jean", "Oblic", "Maps", "Urad"]) {
      const { front, boxes, signs } = plainFront(name, w, 3.4);
      assert.ok(front.door[1] - front.door[0] > 0.6, name + w);
      assert.ok(front.panes.length >= 2);
      assert.equal(signs[0][6], name);
      for (const b of boxes) assert.ok(b[3] > 0 && b[4] > 0 && Math.abs(b[0]) <= w / 2 + 0.05);
    }
});

test("a borrowed shop front keeps its glass and boards but not its name", () => {
  const f = { kind: "bakery", name: "Chez Nom", known: true, civic: "12", seed: 3, opening: [-2, 1, 0, 2.6], panes: [[-2, -1, 0.5, 2.5], [0, 1, 0, 2.2]], door: [0, 1, 0, 2.2], frame: "#222222", signed: true, busy: [[1, 2]] };
  const sign = [-1.5, 0.5, 2.7, 3.1, 0.14, "#ffffff", "Chez Nom", "#24463e"];
  const { fronts, signs } = lentFronts({ fronts: [f], signs: [sign] }, "375–377 rue Jarry Est 0", 2, 1.5, true);
  assert.deepEqual(fronts[0].opening, [-2, 4, 0, 2.6 * 1.5]);
  assert.deepEqual(fronts[0].door.map((n) => n + 0), [-2, 0, 0, 2.2 * 1.5]);
  assert.equal(fronts[0].known, false);
  assert.equal(fronts[0].civic, "");
  assert.equal(signs[0][6], fronts[0].name);
  assert.doesNotMatch(JSON.stringify([fronts, signs]), /Chez Nom/);
  assert.deepEqual(lentFronts({}, "1", 1, 1, false), {});
});
test("shops that no photo shows do not all share one front", () => {
  const plans = new Set();
  for (const s of stores.slice(0, 60)) {
    const { front, signs, boxes } = plainFront(s.name, 6, 3.4);
    plans.add([front.panes.length, front.door[0].toFixed(1), (signs[0][1] - signs[0][0]).toFixed(1), boxes.length].join());
  }
  assert.ok(plans.size > 20, plans.size);
});
