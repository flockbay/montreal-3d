import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { grain } from "./app/villeray/roofSurface.ts";

test("each area owns its roof texture but shares the same grain", () => {
  const first = grain();
  const other = grain();
  assert.notEqual(first, other);
  assert.equal(first.image.data === other.image.data, true);
  assert.equal(
    createHash("sha256").update(first.image.data).digest("hex"),
    "e5e308b2b2cb5a2a2a8fc6b9b42fed490ebf1d9eea1f97a165ce11c1f232b50f",
  );
  first.dispose();
  other.dispose();
});
