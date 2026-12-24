import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import {
  area,
  heart,
  heights,
  layers,
  layRoof,
  region,
  rounded,
  shared,
  Sheets,
  stained,
} from "./app/villeray/roofs.ts";

const square = (x, z, w, d) => [
  [x, z],
  [x + w, z],
  [x + w, z + d],
  [x, z + d],
];
const building = (id, x, ring) => ({
  id,
  center: [x + 5, 10],
  rings: [ring],
  faces: [],
  h: 9,
  use: "residential",
  year: 1925,
});
const volume = (b, owner, h = 9) => ({
  roof: b,
  owner,
  base: 50,
  h,
  rings: b.rings,
  layer: "always",
});
// Outlines are kept in units of 5 cm around the middle of the building.
const whole = [-100, -200, 100, -200, 100, 200, -100, 200];
const record = {
  a: 0,
  u: [
    {
      r: whole,
      c: "#d0d0cc",
      m: 1,
      seen: 1,
      o: [
        [1, 20, 40, 9, 9],
        [0, 400, 0, 2, 2],
      ],
    },
  ],
};
const pointsUp = (sheet) => {
  const normals = sheet.corners.shape().attributes.normal.array;
  const flat = [];
  for (let i = 0; i < normals.length; i += 4) flat.push(normals[i + 1] > 100);
  return flat;
};

test("a region knows its courtyard from its rooms", () => {
  const holds = region([square(0, 0, 20, 20), square(5, 5, 10, 10)]);
  assert.equal(holds(2, 2), true);
  assert.equal(holds(10, 10), false);
  assert.equal(holds(30, 10), false);
});

test("two overlapping squares share their overlap, whichever way they turn", () => {
  const a = square(0, 0, 4, 4),
    b = square(2, 2, 4, 4);
  assert.equal(Math.abs(area(shared(a, b))), 4);
  assert.equal(Math.abs(area(shared(a, b.toReversed()))), 4);
  assert.deepEqual(shared(a, square(9, 9, 1, 1)), []);
});

test("three corners in one line share nothing with a roof", () => {
  const roof = square(0, 0, 4, 4);
  for (const line of [
    [
      [0, 0],
      [2, 0],
      [4, 0],
    ],
    [
      [1, 1],
      [2, 2],
      [3, 3],
    ],
  ])
    assert.deepEqual(shared(roof, line), []);
});

test("rounding an outline keeps it inside itself", () => {
  const ring = square(0, 0, 8, 8);
  const soft = rounded(ring);
  assert.equal(soft.length, 8);
  assert.ok(Math.abs(area(soft)) < 64 && Math.abs(area(soft)) > 50);
});

test("a roof covers its building once and keeps its photographed colour", () => {
  const b = building(1, 0, square(0, 0, 10, 20));
  const sheet = new Sheets();
  layRoof(volume(b, 7), record, sheet);
  const p = sheet.corners.shape().attributes.position.array,
    index = sheet.index;
  let covered = 0;
  for (let i = 0; i < index.length; i += 3) {
    const t = [0, 1, 2].map((k) => [
      p[index[i + k] * 3],
      p[index[i + k] * 3 + 2],
    ]);
    covered += Math.abs(area(t));
  }
  assert.ok(Math.abs(covered - 200) < 0.1);
  assert.ok(pointsUp(sheet).every(Boolean));
  assert.ok(sheet.owners.every((o) => o === 7));
  const red = (sheet.corners.tones[0] / 255) ** 2;
  assert.ok(Math.abs(red - new T.Color("#d0d0cc").r) < 0.01);
});

test("the rim is left out beside a taller neighbour, and clutter stays on the roof", () => {
  const low = building(1, 0, square(0, 0, 10, 20)),
    tall = building(2, 10, square(10, 0, 10, 20));
  const dressed = (list) => {
    const sheet = new Sheets(),
      things = [];
    layRoof(list[0], record, sheet, { above: heights(list), things });
    return { sheet, things };
  };
  const alone = dressed([volume(low, 0)]),
    beside = dressed([volume(low, 0), volume(tall, 1, 14)]);
  assert.ok(beside.sheet.owners.length < alone.sheet.owners.length);
  const holds = region(low.rings);
  assert.ok(alone.things.some((t) => t.kind === "hood"));
  assert.ok(alone.things.every((t) => holds(t.x, t.z)));
});

test("roofs, clutter and walls draw the same on every visit", () => {
  const b = building(5, 0, square(0, 0, 10, 20));
  const lay = () => {
    const things = [],
      sheet = new Sheets();
    layRoof(volume(b, 0), undefined, sheet, {
      above: heights([volume(b, 0)]),
      things,
    });
    return [things, [...sheet.corners.shape().attributes.position.array]];
  };
  assert.deepEqual(lay(), lay());
});

test("a stain stays faint, however dark the photograph shows it", () => {
  const roof = new T.Color(0.3, 0.3, 0.3);
  assert.ok(Math.abs(stained(roof, new T.Color(0, 0, 0)).r - 0.264) < 1e-6);
  assert.ok(Math.abs(stained(roof, new T.Color(1, 1, 1)).r - 0.336) < 1e-6);
});

test("each patch lies above those it covers, and low where the roof is free", () => {
  const above = layers(([x, , z]) => [x, z]);
  const first = above(square(0, 0, 4, 4)),
    second = above(square(2, 2, 4, 4)),
    third = above(square(3, 3, 1, 1)),
    apart = above(square(20, 0, 4, 4));
  assert.ok(second - first >= 0.0015 && third - second >= 0.0015);
  assert.equal(apart, first);
});

test("the heart of a narrow or notched stain never folds over its rim", () => {
  for (const ring of [
    square(0, 0, 8, 8),
    square(0, 0, 8, 0.7),
    [
      [0, 0],
      [6, 0],
      [6, 5],
      [3.4, 5],
      [3.4, 0.6],
      [2.8, 5],
      [0, 5],
    ],
  ]) {
    const inner = heart(ring, 0.6);
    assert.equal(Math.sign(area(inner)), Math.sign(area(ring)));
    const sheet = new Sheets();
    const look = { color: new T.Color("#888888"), material: 0 };
    sheet.stain(ring, inner, 0, look, look.color, ([x, , z]) => [x, z], 0);
    const p = sheet.corners.shape().attributes.position.array,
      index = [...sheet.index];
    let covered = 0;
    for (let i = 0; i < index.length; i += 3)
      covered += Math.abs(
        area(index.slice(i, i + 3).map((k) => [p[k * 3], p[k * 3 + 2]])),
      );
    assert.ok(Math.abs(covered - Math.abs(area(ring))) < 0.01, `${covered}`);
  }
  assert.ok(Math.abs(area(heart(square(0, 0, 8, 8), 0.6))) < 47);
});

test("a stain faces the sky and fades out at its edge", () => {
  const sheet = new Sheets(),
    ring = square(0, 0, 6, 6),
    heart = square(1, 1, 4, 4);
  const roof = { color: new T.Color(0.3, 0.3, 0.3), material: 0 };
  sheet.stain(
    ring,
    heart,
    5,
    roof,
    new T.Color(0.26, 0.26, 0.26),
    ([x, , z]) => [x, z],
    3,
  );
  const p = sheet.corners.shape().attributes.position.array,
    index = sheet.index;
  let covered = 0;
  for (let i = 0; i < index.length; i += 3) {
    const signed = area(
      [0, 1, 2].map((k) => [p[index[i + k] * 3], p[index[i + k] * 3 + 2]]),
    );
    assert.ok(signed < 0);
    covered -= signed;
  }
  assert.ok(Math.abs(covered - 36) < 1e-6);
  assert.ok(sheet.corners.tones[0] > sheet.corners.tones[4 * 4]);
});

test("the seams of a wide roof stay on the level that carries them", () => {
  const b = building(1, 0, square(0, 0, 40, 30));
  const wide = {
    a: 0,
    u: [{ r: b.rings[0].flatMap(([x, z]) => [(x - b.center[0]) / 0.05, (z - b.center[1]) / 0.05]) }],
  };
  const level = { ...volume(b, 0), rings: [square(0, 0, 25, 30)] };
  const sheet = new Sheets();
  layRoof(level, wide, sheet, { above: heights([level]), things: [] });
  const east = sheet.corners.shape().attributes.position.array.filter((_, i) => i % 3 === 0);
  assert.ok(Math.max(...east) < 25.2, `${Math.max(...east)}`);
});
