import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { MeshLambertMaterial } from "three";
import { archParts, craft, hangings } from "./app/villeray/craft.ts";
import { bindDrawings, facadeMeshes } from "./app/villeray/facades.ts";
import { fitted, flush, typicals } from "./app/villeray/typical.ts";
import { glazed, surfaces } from "./app/villeray/surfaces.ts";
const asset = (name) =>
  JSON.parse(gunzipSync(readFileSync("public/district/" + name + ".bin")));
const drawings = asset("facades");
const named = drawings.filter((d) => d.parts?.length);

test("every home read from photos names its parts", () => {
  assert.ok(named.length > 400);
  assert.ok(named.every((d) => d.parts.every((p) => p[2] <= d.boxes.length && p[4] <= d.rods.length)));
});

test("a full drawing keeps sound shapes and known surfaces", () => {
  for (const d of named) {
    const full = craft(d);
    for (const [x, y, z, w, h, depth, color, , , surface] of full.boxes) {
      assert.ok([x, y, z, w, h, depth].every(Number.isFinite), d.name);
      assert.ok(Math.min(w, h, depth) > 0, d.name);
      assert.match(color, /^#[0-9a-f]{6}$/i);
      assert.ok(
        surface == null ||
          surfaces[surface] ||
          hangings[surface - glazed],
        `${d.name} surface ${surface}`,
      );
    }
    for (const [a, b, size, color] of full.rods) {
      assert.ok([...a, ...b, size].every(Number.isFinite), d.name);
      assert.match(color, /^#[0-9a-f]{6}$/i);
    }
  }
});

test("the same home is drawn the same way every time", () => {
  assert.deepEqual(craft(named[7]), craft(named[7]));
});

test("a full drawing keeps its paths and its openings in place", () => {
  for (const d of named) {
    const full = craft(d);
    for (const [i, j] of [
      [d.path, full.path],
      ...(d.paths ?? []).map((v, k) => [v, full.paths[k]]),
    ])
      if (i !== undefined) assert.deepEqual(full.boxes[j].slice(0, 6), d.boxes[i].slice(0, 6));
  }
});

test("only the homes near the viewer are drawn in full", () => {
  const facing = new MeshLambertMaterial();
  const group = facadeMeshes(named, () => 0, facing, asset("district"));
  const visible = (name) =>
    group.children.filter((m) => m.name === name && m.visible && m.children.length).length;
  const all = visible("plain");
  const [x, z] = named[100].a;
  group.focus(x, z);
  const full = visible("full");
  assert.ok(full > 0 && full <= 16);
  assert.ok(visible("plain") < all);
  group.focus(9000, 9000);
  assert.equal(visible("full"), 0);
  assert.equal(visible("plain"), all);
});

test("homes nobody has read borrow a similar one that fits before the sidewalk", () => {
  const district = asset("district");
  const bound = bindDrawings(district.buildings, drawings);
  const plans = typicals(district, bound);
  assert.ok(plans.size > 6000);
  for (const [face, plan] of plans) {
    assert.ok(!bound.has(face));
    for (const { model } of plan.sections)
      assert.ok(!model || model.reach <= face.setback + 0.5, face.address);
  }
  assert.deepEqual(
    [...typicals(district, bound).values()].map((p) => p.sections[0].model?.drawing.name),
    [...plans.values()].map((p) => p.sections[0].model?.drawing.name),
  );
});

test("a turned and stretched home keeps its parts on its boxes", () => {
  const d = named.find((d) => d.flight.length && d.path !== undefined);
  const width = Math.hypot(d.a[0] - d.b[0], d.a[1] - d.b[1]);
  const model = { drawing: d, width, year: 1920, reach: 3, middle: [0, 0] };
  const same = fitted(model, false, d.name, d.a, d.b, d.height);
  assert.deepEqual(same.boxes.map((b) => b.slice(0, 6)), d.boxes.map((b) => b.slice(0, 6)));
  const turned = fitted(model, true, d.name, [0, 0], [width * 1.1, 0], d.height);
  for (const [i, b] of d.boxes.entries())
    assert.ok(Math.abs(turned.boxes[i][0] + b[0] * 1.1) < 1e-9);
  assert.ok(craft(turned).boxes.length > 50);
});

test("a home on the sidewalk has no stairs, balconies or doors in the air", () => {
  let count = 0;
  for (const d of named) {
    const m = flush({ drawing: d, width: 7, year: 1920, reach: 3, middle: [0, 0] });
    if (!m) continue;
    count++;
    assert.equal(m.drawing.flight.length + m.drawing.rods.length, 0);
    for (const [kind, b0, b1, , , , y, , , h] of m.drawing.parts) {
      assert.ok(b1 >= b0 && b1 <= m.drawing.boxes.length);
      if (kind === "door") assert.ok(y - h / 2 < 0.45);
    }
    assert.ok(craft(m.drawing).boxes.every((b) => b[2] + b[5] / 2 < 0.6));
  }
  assert.ok(count > 50);
});

test("the bricks of an arch follow its curve and meet the wall", () => {
  const pieces = [];
  const put = (u, v, out, w, h, depth, color, surface, roll = 0) => pieces.push({ u, v, w, h, color, surface, roll });
  archParts(put, 1.2, 0.3, "round", "#884433", 1, "#ffffff", "#775544", () => 0.5);
  const wall = pieces.filter((p) => p.surface === 1),
    crown = pieces.filter((p) => p.h === 0.2);
  assert.ok(wall.every((p) => Math.abs(p.v + p.h / 2 - 0.15) < 1e-9));
  assert.ok(crown.length > 10);
  const left = crown[0],
    right = crown.at(-1);
  assert.ok(left.roll > 0.6 && Math.abs(left.roll + right.roll) < 1e-6);
  assert.ok(crown.every((p) => p.v > -0.2 && p.v < 0.3));
});
