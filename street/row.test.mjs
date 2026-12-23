import assert from "node:assert/strict";
import test from "node:test";
import { Row } from "./app/villeray/row.ts";

test("a row keeps its numbers while it grows, and hands out no empty room", () => {
  const row = new Row();
  for (let i = 0; i < 500; i++) row.push(i, i / 2, -i);
  assert.equal(row.length, 1500);
  assert.equal(row.at(1498), 249.5);
  const numbers = row.numbers();
  assert.equal(numbers.length, 1500);
  assert.equal(numbers[1499], -499);
});
