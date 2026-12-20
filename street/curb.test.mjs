import { test } from "node:test";
import assert from "node:assert/strict";
import { label, arrow, nearestPole } from "./app/villeray/curb.ts";
test("current Drolet schedule preserves April despite old artwork", () => {
  const lines = label("\\P 13h30-15h30 JEUDI 1 AVRIL AU 1 DEC");
  assert.deepEqual(lines, ["13h30-15h30", "JEUDI", "1 AVRIL AU 1 DEC"]);
});
test("no invented permit ID or arrow direction", () => {
  assert.deepEqual(label("\\P 9h-21h LUN A VEN EXCEPTE S3R"), [
    "9h-21h",
    "LUN A VEN",
    "EXCEPTE S3R",
  ]);
  assert.deepEqual([0, 2, 3, 8, 9].map(arrow), ["", "←", "→", "↔", "?"]);
});
test("choose the nearest pole in local metres", () => {
  const poles = [
    { x: 9, z: 2 },
    { x: 4, z: 5 },
  ];
  assert.equal(nearestPole(poles, 4, 5), poles[1]);
});
test("route focus follows the rendered line at half its length", async () => {
  const { routeCenter } = await import("./app/villeray/curb.ts");
  assert.deepEqual(
    routeCenter({
      points: [
        [0, 0],
        [100, 0],
      ],
      displayPoints: [
        [0, 2],
        [30, 2],
        [100, 2],
      ],
    }),
    [50, 2],
  );
});
test("select a line segment within the tap tolerance and reject empty space", async () => {
  const { pickRoute } = await import("./app/villeray/curb.ts");
  const r = {
    points: [
      [0, 0],
      [18, 0],
    ],
  };
  const projection = ([x, z]) => [x * 10, z * 10];
  assert.equal(pickRoute([65, 5], [r], projection)?.route, r);
  assert.equal(pickRoute([65, 55], [r], projection), undefined);
});
