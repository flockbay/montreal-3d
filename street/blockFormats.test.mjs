import assert from "node:assert/strict";
import test from "node:test";
import { endCodes, endValues, tritCodes } from "./app/villeray/blockFormats.ts";

test("every five numbers from 0 to 2 have their own eight bits", () => {
  const codes = tritCodes();
  assert.equal(codes.length, 243);
  assert.equal(new Set(codes).size, 243);
  assert.ok(codes.every((c) => c >= 0 && c < 256));
});

test("three numbers followed by nothing fit in five bits", () => {
  assert.ok(tritCodes().slice(0, 27).every((c) => c < 32));
});

test("the ends of a line reach black and white and miss no level by more than one", () => {
  const values = endValues();
  assert.equal(new Set(values).size, 192);
  assert.ok(values.includes(0) && values.includes(255));
  endCodes().forEach((entry, level) => {
    assert.equal(values[entry & 255], entry >> 8);
    assert.ok(Math.abs((entry >> 8) - level) <= 1);
  });
});
