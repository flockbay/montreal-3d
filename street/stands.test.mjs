import assert from "node:assert/strict";
import test from "node:test";
import { uprights } from "./app/villeray/streetStands.ts";
import { aroundPosts } from "./app/villeray/works/setup.ts";

const none = { lamps: [], signals: [], stops: [], bikeSigns: [], hydrants: [], post: [], buses: [] };

test("a bus shelter takes the sidewalk where it stands, behind and along from its post", () => {
  const all = uprights({ ...none, lamps: [[5, 5, 0, 0, 0]], buses: [[0, 0, 0, 4], [20, 0, 0, 0]] });
  const wide = all.filter(([, , radius]) => radius > 0.5);
  assert.equal(wide.length, 3);
  for (const [x, z] of wide) assert.ok(x < -1 && z > 2.5 && z < 5.5);
  assert.ok(all.some(([x, z]) => x === 5 && z === 5));
});

test("cones and machines of the street works stand beside a lamp, and leave where there is no room", () => {
  const works = { things: [{ kind: "cones", x: 0, z: 0, heading: 0, raised: false }, { kind: "pits", x: 0, z: 0, heading: 0, raised: false }], x: 0, z: 0, reach: 10 };
  const kinds = (w) => w.things.map((t) => t.kind);
  assert.equal(aroundPosts(works, []), works);
  const moved = aroundPosts(works, [[0, 0, 0.15]]);
  assert.deepEqual(kinds(moved), ["cones", "pits"]);
  assert.ok(Math.hypot(moved.things[0].x, moved.things[0].z) >= 0.5);
  assert.deepEqual(kinds(aroundPosts(works, [[0, 0, 2]])), ["pits"]);
});
