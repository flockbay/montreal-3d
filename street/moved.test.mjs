import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { movedBy } from "./moved.mjs";
import { areas, shiftOf } from "./app/villeray/place.ts";

const read = (name) => {
  const file = `public/${name}.${name.startsWith("place/") ? "json" : "bin"}`;
  if (!existsSync(file)) return;
  const bytes = readFileSync(file);
  return JSON.parse(name.startsWith("place/") ? bytes : gunzipSync(bytes));
};
/** Every number of a file with the way to it. */
function* numbers(value, way = "") {
  if (typeof value === "number") yield [way, value];
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) yield* numbers(v, `${way}/${k}`);
}
const names = Object.keys(movedBy(0, 0));
for (const name of names) {
  const whole = read(name),
    // A few hundred records of a list show how it moves.
    file = Array.isArray(whole) ? whole.slice(0, 300) : whole;
  test(`${name}: every place moves, and nothing else`, { skip: !file && "not here" }, () => {
    const far = movedBy(100000, 7000000)[name](file);
    const before = new Map(numbers(file));
    for (const [way, now] of numbers(far)) {
      const was = before.get(way);
      if (was === undefined) {
        assert.match(way, /^\/middle\//, way);
        continue;
      }
      const by = Math.abs(now - was);
      // In metres, tenths or hundredths of them.
      const moves = [1, 10, 100].some((unit) => [100000, 7000000].some((far) => Math.abs(by - far * unit) < 0.01));
      assert.ok(by === 0 || moves, `${way} went from ${was} to ${now}`);
      // Nothing but a place lies this far from the origin with a part of a metre.
      if (by === 0 && Math.abs(was) > 700 && !Number.isInteger(was)) assert.fail(`${way} stays at ${was}`);
    }
    if (name !== "district/roofs") assert.notDeepEqual(far, file);
  });
}
test("the way back leads to the same file", () => {
  const file = read("place/zone");
  assert.deepEqual(movedBy(-1856, -656)["place/zone"](movedBy(1856, 656)["place/zone"](file)), file);
});
test("areas lie apart by whole cells of the grid of heights", () => {
  for (const area of areas) for (const by of shiftOf(area, areas[0])) assert.equal(Math.abs(by) % 8, 0, area.slug);
});
