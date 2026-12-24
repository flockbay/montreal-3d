import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { fromColumns, toColumns } from "./app/villeray/columns.ts";

const same = (value) => assert.deepEqual(fromColumns(toColumns(value)), value);

test("values of every kind come back as they were", () => {
  for (const value of [
    null, true, false, 0, -1.5, 1e-7, 12345678901, 1 / 3, "", "é\n\"", [], {}, [[]], [null],
    [1, 2, 3], [1, "a", null, true], { a: 1, b: { c: [] } }, [{ a: 1 }, { b: 2 }, { a: 2 }, 7],
    [[1.25, 3], [1.3, 4], [1, 2, 3]], Array.from({ length: 40 }, (_, i) => i * 0.1),
  ])
    same(value);
});
test("the order of the keys is kept, and a table by number stays one", () => {
  const table = Object.fromEntries(Array.from({ length: 90 }, (_, i) => ["b" + ((i * 37) % 90), { r: [i, i / 4] }]));
  same(table);
  assert.equal(JSON.stringify(fromColumns(toColumns(table))), JSON.stringify(table));
});
test("text from outside cannot reach what every object shares", () => {
  const odd = JSON.parse('{"__proto__":{"x":1},"a":2}');
  const back = fromColumns(toColumns(odd));
  assert.equal(JSON.stringify(back), JSON.stringify(odd));
  assert.equal({}.x, undefined);
});
test("the map comes back number for number in far fewer bytes", () => {
  for (const name of ["district", "homes", "roofs", "parks", "streetlife"]) {
    const file = `public/district/${name}.bin`;
    if (!existsSync(file)) continue;
    const packed = readFileSync(file),
      value = JSON.parse(gunzipSync(packed));
    const columns = toColumns(value);
    assert.equal(JSON.stringify(fromColumns(columns)), JSON.stringify(value), name);
    const share = gzipSync(columns, { level: 9 }).length / packed.length;
    assert.ok(share < 0.85, `${name} ${share}`);
  }
});
