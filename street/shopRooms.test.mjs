import test from "node:test";
import assert from "node:assert/strict";
import { plainFront } from "./app/villeray/shopFronts.ts";
import { bays, furnish, shapes } from "./app/villeray/shopRooms.ts";
import { kinds } from "./app/villeray/shopKinds.ts";
import { shapeOf } from "./app/villeray/shopShapes.ts";

const triangles = Object.fromEntries(shapes.map((s) => [s, shapeOf(s).attributes.position.count / 3]));
test("every kind of shop has a full room that stays behind the glass", () => {
  for (const kind of kinds)
    for (const w of [2.6, 5, 9]) {
      const { front } = plainFront("Essai " + w, "A", w, 3.4);
      let parts = 0, cost = 0;
      const room = furnish({ ...front, kind }, (shape, u, v, z, a, h, d, color) => {
        parts++;
        cost += triangles[shape];
        assert.ok([u, v, z, a, h, d].every(Number.isFinite), kind);
        assert.ok(a > 0 && h > 0 && d > 0, kind);
        assert.match(color, /^#[0-9a-f]{6}$/i);
        assert.ok(z < 0.01, kind + " " + shape + " at " + z);
      });
      assert.ok(parts > 25, kind + parts);
      assert.ok(cost < 30000, kind + " " + w + " m: " + cost);
      assert.ok(room.depth > 3);
    }
});
test("nothing is displayed in the way of the door", () => {
  const door = [1, 2, 0, 2.1];
  for (const [a, b] of bays({ left: -3, right: 4, door })) assert.ok(b < 1 || a > 2);
  assert.equal(bays({ left: -3, right: 4 }).length, 1);
});
