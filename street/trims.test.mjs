import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { InstancedMesh, Material } from "three";
import { breaker } from "./app/villeray/driving/breaking.ts";
import { body } from "./app/villeray/driving/car.ts";
import { frontSolids } from "./app/villeray/driving/frontSolids.ts";
import { frontTrims } from "./app/villeray/driving/frontTrims.ts";
import { joinery, size } from "./app/villeray/joinery.ts";
const drawings = JSON.parse(gunzipSync(readFileSync("public/district/facades.bin"))).filter((d) => d.parts?.length);
const streets = { walk: [], road: [] },
  flat = () => 0;
const square = (d) => d.a.map((n) => Math.floor(n / size));
const [x, z] = square(drawings.find((d) => ["window", "door", "rail", "post"].every((k) => d.parts.some((p) => p[0] === k)) && d.flight?.length));
const join = joinery(drawings, flat, streets);
const trims = join.trims(x, z);
const { full } = join.full(x, z);
const meshes = full.children.filter((m) => m instanceof InstancedMesh && m.userData.note?.bars);
const placesOf = (mesh, stretches) => {
  const all = [];
  for (let i = 0; i < stretches.length; i += 2) all.push(...mesh.instanceMatrix.array.subarray(stretches[i] * 16, (stretches[i] + stretches[i + 1]) * 16));
  return all;
};
/** A heap that only counts what is thrown. */
const heap = () => ({ flung: [], fling(part, _, one) { this.flung.push({ part, one }); }, put: () => ({}), drop() {}, clear() {} });
const town = () => {
  const rubble = heap(),
    fronts = frontTrims(new Material());
  for (const m of meshes) fronts.watch(m, m.userData.note.bars);
  return { rubble, fronts, breaks: breaker(rubble) };
};
const ready = async (fronts) => {
  fronts.follow((x + 0.5) * size, (z + 0.5) * size, size, async () => trims);
  await new Promise((done) => setTimeout(done));
};
const { bends } = await import("./app/villeray/driving/bends.ts");
const middle = ({ a, b }) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const blow = (trim, hard, mass = 1.5) => ({ at: middle(trim), floor: 0, out: [0, 1], hard, by: { ...body(...middle(trim), 0, 2, 1, 1.4, mass), vx: 0, vz: 0 } });

test("each trim lists the bars that the front is drawn with, in the same order", () => {
  const kinds = new Set(trims.list.map((t) => t.kind));
  assert.deepEqual([...kinds].sort(), ["door", "hand", "post", "rail", "window"]);
  for (const { key, from, bars, panes } of trims.list) {
    const at = (i, n) => [...trims.places.subarray(i * 16, (i + n) * 16)];
    const drawn = (glass) => meshes.filter((m) => m.userData.note.bars[key] && Boolean(m.geometry.attributes.surface) === glass).flatMap((m) => placesOf(m, m.userData.note.bars[key]));
    assert.deepEqual(drawn(false), at(from, bars), key);
    assert.deepEqual(drawn(true), at(from + bars, panes), key);
  }
  assert.ok(trims.list.every((t) => t.foot < 1.7), "only what a car reaches");
});
test("a hard blow takes the glass out of a window until a new game", async () => {
  const { rubble, fronts, breaks } = town();
  await ready(fronts);
  const pane = trims.list.find((t) => t.kind === "window" && t.panes === 1 && t.bars > 3);
  const mesh = meshes.find((m) => m.userData.note.bars[pane.key] && !m.geometry.attributes.surface),
    glass = meshes.find((m) => m.userData.note.bars[pane.key] && m.geometry.attributes.surface);
  const look = () => [mesh, glass].flatMap((m) => placesOf(m, m.userData.note.bars[pane.key]));
  const colors = () => [...glass.instanceColor.array];
  const [before, bright] = [look(), colors()];
  assert.deepEqual(fronts.smash(blow(pane, 1), breaks), [], "a nudge does nothing");
  assert.ok(fronts.smash(blow(pane, 9), breaks).some((one) => one.frail.stuff === "pane"));
  assert.ok(rubble.flung.length > 0);
  assert.notDeepEqual(look(), before);
  assert.notDeepEqual(colors(), bright, "it is dark behind the opening");
  assert.ok(!fronts.strike(pane.key, blow(pane, 9), breaks), "it breaks once");
  breaks.mend();
  assert.deepEqual(look(), before);
  assert.deepEqual(colors(), bright);
});
test("a door dents before it gives way", async () => {
  const { rubble, fronts, breaks } = town();
  await ready(fronts);
  const door = trims.list.find((t) => t.kind === "door");
  assert.equal(fronts.strike(door.key, blow(door, 6), breaks)?.dented, true);
  assert.equal(rubble.flung.length, 0);
  assert.equal(fronts.strike(door.key, blow(door, 12), breaks)?.dented, false);
  assert.ok(rubble.flung.length > 0);
  const front = fronts.front(middle(door), [0, 1]) ?? fronts.front(middle(door), [0, -1]) ?? fronts.front(middle(door), [1, 0]) ?? fronts.front(middle(door), [-1, 0]);
  assert.ok(front, "the wall around it is known");
});
test("a railing that stands on the ground gives way under a car", async () => {
  const { fronts, breaks } = town();
  await ready(fronts);
  const { low } = frontSolids(drawings.filter((d) => square(d).join() === [x, z].join()), flat, streets, flat);
  const { walls, posts } = fronts.low(low, breaks);
  assert.equal(walls.length + posts.length, low.length);
  const known = new Set(trims.list.map((t) => t.key));
  assert.ok(low.length && low.every((one) => known.has(one.key)));
  const post = posts[0]?.[5] ?? walls[0][4];
  assert.ok(post.standing());
  post.fell({ ...blow(trims.list[0], 9), frail: post });
  assert.ok(!post.standing());
});
test("a hard blow bends a stair, which stays and is straight again in a new game", async () => {
  const stairs = bends(),
    fronts = frontTrims(new Material(), stairs),
    breaks = breaker(heap());
  await ready(fronts);
  const hand = trims.list.find((t) => t.kind === "hand");
  fronts.smash(blow(hand, 5), breaks);
  assert.equal(stairs.count.value, 0, "a light one leaves it");
  fronts.smash(blow(hand, 11), breaks);
  assert.equal(stairs.count.value, 1);
  assert.ok(stairs.pushes[0].z < -0.1 && stairs.pushes[0].z > -0.31, "away from the car, not far");
  breaks.mend();
  assert.equal(stairs.count.value, 0);
});
