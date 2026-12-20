import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { frustum, baselines } from "./facade-review.mjs";

test("off-axis camera sees the surveyed wall edge to edge", () => {
  const [left, right, top, bottom] = frustum(8, 10, [1, 2, 12], 0.1);
  assert.deepEqual(
    [left, right, top, bottom].map((v) => Math.round(v * 120)),
    [-1, 7, 8, -2],
  );
  assert.throws(() => frustum(8, 10, [1, 2, -1], 0.1));
});

test(
  "historical baseline has both known defects before the review",
  {
    skip: !existsSync(
      new URL("../runs/assemblies/windows/model.json", import.meta.url),
    ),
  },
  () => {
    const houses = baselines();
    const house = houses.find((r) => r.name.startsWith("7353–7357 avenue De"));
    const doors = house.before.panels.filter(
      (p) => p.kind === "door" && p.y > 4,
    );
    assert.ok(Math.abs(doors[0].h - doors[1].h) > 0.2);
    assert.equal(
      house.before.panels.filter((p) => p.kind === "window" && p.y > 4).length,
      3,
    );
    assert.equal(
      house.current.panels.filter((p) => p.kind === "window" && p.y > 4).length,
      2,
    );
    assert.equal(houses.length, 193);
  },
);
