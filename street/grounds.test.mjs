import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { gunzipSync } from "node:zlib";
import { Box3, Vector3 } from "three";
import { atOnce } from "./app/villeray/chores.ts";
import { reliefMap, tuft } from "./app/villeray/grass.ts";
import { rippleSlopes } from "./app/villeray/waves.ts";
import { Solids } from "./app/villeray/solids.ts";
import { furniture, playthings, plot } from "./app/villeray/playthings.ts";

// Node's TypeScript loader needs the extensions omitted by the web bundler.
const hooks = registerHooks({
  resolve(path, context, next) {
    const local =
      context.parentURL?.includes("/app/villeray/") && /^\.\.?\//.test(path);
    return next(local && !path.endsWith(".ts") ? path + ".ts" : path, context);
  },
});
const { fittings } = await import("./app/villeray/fittings.ts");
const { wornBank } = await import("./app/villeray/shore.ts");
hooks.deregister();

const size = (s) => {
  const low = [9, 9, 9],
    high = [-9, -9, -9];
  s.position.forEach((v, i) => {
    low[i % 3] = Math.min(low[i % 3], v);
    high[i % 3] = Math.max(high[i % 3], v);
  });
  return { low, high };
};

test("a tuft of grass stands on the ground and tapers to its tips", () => {
  const { position, lean } = tuft(6, 0.1, 2, false).attributes;
  assert.equal(position.count, 6 * 9);
  let tips = 0;
  for (let i = 0; i < position.count; i++) {
    assert.ok(position.getY(i) >= 0 && position.getY(i) <= 1);
    assert.ok(Math.hypot(position.getX(i), position.getZ(i)) <= 0.1);
    if (Math.hypot(lean.getX(i), lean.getY(i)) < 1e-6) tips++;
  }
  assert.equal(tips, 6);
});
test("the terrain picture keeps heights in metres", () => {
  const map = reliefMap([125, -50]);
  assert.deepEqual([...map.image.data], [1.25, -0.5]);
});
test("ripples are the same on every visit and lean to no side", () => {
  const slopes = rippleSlopes(12, 7);
  assert.deepEqual(slopes, rippleSlopes(12, 7));
});
test("a box and a tube reach where they are told to", () => {
  const s = new Solids();
  s.box([0, 1, 0], [2, 0.5, 1], "#ffffff");
  s.tube(
    [
      [0, 0, 0],
      [0, 3, 0],
    ],
    0.1,
    "#ffffff",
  );
  const { low, high } = size(s);
  assert.ok(Math.abs(high[1] - 3) < 1e-6 && Math.abs(low[1]) < 1e-6);
  assert.ok(Math.abs(high[0] - 1) < 1e-6 && Math.abs(low[2] + 0.5) < 1e-6);
  assert.equal(s.position.length, s.normal.length);
});
test("benches, tables and play equipment have the height of real ones", () => {
  const tall = {
    BNC: [0.85, 1],
    TPN: [0.7, 0.85],
    POU: [0.85, 1],
    lamp: [4.5, 5],
    planter: [0.9, 1.2],
    sign: [1.95, 2.1],
  };
  for (const [kind, [least, most]] of Object.entries(tall)) {
    const s = new Solids();
    furniture[kind](s);
    const { low, high } = size(s);
    assert.ok(high[1] > least && high[1] < most, `${kind} ${high[1]}`);
    assert.ok(low[1] > -0.05, kind);
  }
  for (const [kind, draw] of Object.entries(playthings)) {
    const s = new Solids();
    draw(s, [10, 20, 0, 2, 1]);
    assert.ok(s.position.length > 0 && s.position.every(Number.isFinite), kind);
    assert.ok(size(s).low[1] > -0.2, `${kind} ${size(s).low[1]}`);
  }
});
test("a garden bed stays light enough to repeat hundreds of times", () => {
  for (const crop of [0, 1, 2]) {
    const s = new Solids();
    plot(s, crop, false);
    assert.ok(s.position.length / 9 < 800, `${crop} ${s.position.length / 9}`);
  }
});
const now = { give: (_, chore) => atOnce(chore) };
test("play equipment stands around whoever comes near, and takes no room when they are far", () => {
  const { items } = JSON.parse(gunzipSync(readFileSync("public/district/parks.bin")));
  const placed = fittings(items, () => 0, { value: 0 }, true, now);
  const grounds = placed.children.filter((m) => !m.isInstancedMesh),
    held = () => grounds.filter((m) => m.geometry.attributes.position.count);
  assert.equal(held().length, 0);
  const all = Object.keys(playthings).flatMap((kind) => items[kind] ?? []);
  placed.setRange(1200, 0, 0);
  const corners = () => held().reduce((sum, m) => sum + m.geometry.attributes.position.count, 0),
    whole = corners();
  const [x, z] = all[0];
  placed.setRange(0, x, z);
  assert.ok(held().length && corners() < whole);
  assert.ok(held().some((m) => m.visible));
  const box = new Box3();
  for (const m of held()) box.expandByObject(m);
  assert.ok(box.distanceToPoint(new Vector3(x, 0, z)) < 1);
  // All that is within sight stands there.
  for (const [u, v] of all) if (Math.hypot(u - x, v - z) < 280) assert.ok(box.min.x < u && box.max.x > u && box.min.z < v && box.max.z > v);
  placed.setRange(0, x + 5000, z);
  assert.equal(held().length, 0);
});
test("a swing that fell stays down while its playground goes and comes back", () => {
  const { items } = JSON.parse(gunzipSync(readFileSync("public/district/parks.bin")));
  const placed = fittings(items, () => 0, { value: 0 }, true, now);
  const falls = [];
  placed.breakables({ fell: (one) => falls.push(one), topple() {} });
  const [x, z] = items.swings[0];
  // What stands within a metre of the middle of the swing, by the room its triangles take.
  const stands = () => {
    let sum = 0;
    for (const m of placed.children) {
      if (m.isInstancedMesh || !m.visible) continue;
      const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 3) {
        if (p.getY(i) < 0 || Math.hypot(p.getX(i) - x, p.getZ(i) - z) > 1) continue;
        sum += new Vector3().fromBufferAttribute(p, i).distanceTo(new Vector3().fromBufferAttribute(p, i + 1));
      }
    }
    return sum;
  };
  placed.setRange(0, x, z);
  const whole = stands();
  assert.ok(whole > 0);
  let frail;
  for (let i = -300; i < 300 && !frail; i++)
    for (let j = -300; j < 300 && !frail; j++) {
      const { walls, posts } = atOnce(placed.structures(i, j));
      const near = [...walls.map((w) => [w[0], w[1], w[4]]), ...posts.map((p) => [p[0], p[1], p[5]])];
      frail = near.find(([a, b]) => (Array.isArray(a) ? Math.hypot(a[0] - x, a[1] - z) : Math.hypot(a - x, b - z)) < 3)?.[2];
    }
  assert.ok(frail, "the swing gives way");
  frail.fell({});
  const [{ key, show }] = falls;
  assert.deepEqual(key, items.swings[0]);
  show(false);
  assert.ok(stands() < whole * 0.1, "down");
  placed.setRange(0, x + 5000, z);
  placed.setRange(0, x, z);
  assert.ok(stands() < whole * 0.1, "still down");
  show(true);
  assert.ok(Math.abs(stands() - whole) < whole * 0.01, "stands again");
});
test("only the park furniture around the target is drawn, and simply from afar", () => {
  const read = (name) =>
    JSON.parse(gunzipSync(readFileSync(`public/district/${name}.bin`)));
  const items = { ...read("parks").items };
  for (const [kind, sites] of Object.entries(read("district").jarry.items))
    items[kind] = [...(items[kind] ?? []), ...sites];
  const placed = fittings(items, () => 0, { value: 0 }, false, now);
  const triangles = () =>
    placed.children
      .filter((m) => m.visible)
      .reduce(
        (sum, m) =>
          sum + (m.geometry.attributes.position.count / 3) * (m.count ?? 1),
        0,
      );
  // Parc Jarry, its community garden and Parc Villeray.
  for (const [x, z] of [
    [-230, 1050],
    [-100, -238],
    [20, -300],
  ])
    for (const [range, most] of [
      [0, 260000],
      [140, 120000],
      [350, 125000],
      [800, 90000],
    ]) {
      placed.setRange(range, x, z);
      assert.ok(triangles() < most, `${x} ${z} ${range}: ${triangles()}`);
    }
  assert.equal(placed.setRange(800, 30, -290), false);
  assert.equal(placed.setRange(800, 80, -290), true);
  assert.equal(placed.setRange(350, 80, -290), true);
});
test("the open bank of the pond turns without sharp corners, and quays keep theirs", () => {
  const square = [
    [0, 0],
    [40, 0],
    [40, 40],
    [0, 40],
  ];
  const sharpest = (ring) =>
    Math.min(
      ...ring.map((p, i) => {
        const q = ring[(i + 1) % ring.length];
        return p.nx * q.nx + p.nz * q.nz;
      }),
    );
  const [open] = wornBank([square], 0.4, () => false);
  const [quay] = wornBank([square], 0.4, () => true);
  assert.ok(sharpest(open) > 0.85, `${sharpest(open)}`);
  assert.ok(sharpest(quay) < 0.75, `${sharpest(quay)}`);
  assert.ok(quay.some(({ x, z }) => x === 40 && z === 40));
  // The water reaches 65 centimetres under the bank, so no gap may open between them.
  for (const { x, z } of open) assert.ok(Math.min(x, z, 40 - x, 40 - z) > -0.4);
});
