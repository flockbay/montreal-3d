import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import test from "node:test";

import {
  observations,
  streetEye,
  framing,
  mainFace,
} from "./app/villeray/observations.ts";
import { frontHeight, inside } from "./app/villeray/geo.ts";

const data = JSON.parse(
  gunzipSync(readFileSync("public/district/district.bin")),
);
const name = "7431–7433 avenue Henri-Julien";
const roof = data.buildings.find((b) => b.addresses.includes(name));
const face = mainFace(roof, name);
const w = Math.hypot(face.a[0] - face.b[0], face.a[1] - face.b[1]);
const sample = {
  address: name,
  color: "#ae6453",
  confidence: 0.7,
  openings: [
    { kind: "window", x: 0.1, y: 0.15, w: 0.21, h: 0.2 },
    { kind: "window", x: 0.55, y: 0.15, w: 0.21, h: 0.2 },
    { kind: "door", x: 0.1, y: 0.65, w: 0.17, h: 0.29 },
    { kind: "door", x: 0.33, y: 0.65, w: 0.17, h: 0.29 },
  ],
};
test("municipal image applies once to the projected wall fragment", () => {
  const matches = observations(data.buildings, [sample]);
  assert.equal(matches.size, 1);
  assert.ok(matches.has(face));
  assert.equal(
    w,
    Math.max(
      ...roof.faces
        .filter((f) => f.address === name)
        .map((f) => Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1])),
    ),
  );
  assert.equal(
    observations(data.buildings, [{ ...sample, address: "unknown" }]).size,
    0,
  );
});
test("a home opens on its front, even when its side wall is longer", () => {
  const front = { address: "a", a: [0, 0], b: [8, 0] };
  const side = { address: "a", a: [8, 0], b: [8, 14], side: true };
  assert.equal(mainFace({ faces: [front, side] }, "a"), front);
  assert.equal(mainFace({ faces: [side, front] }, "a"), front);
});
test("left in a photo maps towards B, lower pixels map towards the ground and adjacent doors stay separate", () => {
  const m = observations([roof], [sample]).get(face);
  assert.equal(m.color, sample.color);
  const windows = m.openings.filter((p) => p.kind === "window");
  assert.equal(windows.length, 2);
  const left = windows.find((p) => p.u > 0);
  assert.ok(Math.abs(left.u - w * (0.5 - 0.1 - 0.21 / 2)) < 1e-5);
  assert.ok(
    Math.abs(left.y - frontHeight(roof, face) * (1 - 0.15 - 0.2 / 2)) < 1e-5,
  );
  assert.ok(Math.abs(left.w - w * 0.21) < 1e-5);
  assert.equal(m.openings.filter((p) => p.kind === "door").length, 2);
});
test("reject invalid evidence and use a procedural fallback for colour-only walls", () => {
  const invalid = {
    ...sample,
    color: null,
    openings: [
      { ...sample.openings[0], x: 1 },
      { ...sample.openings[1], w: NaN },
    ],
  };
  assert.equal(observations([roof], [invalid]).size, 0);
  const color = observations([roof], [{ ...sample, openings: [] }]).get(face);
  assert.equal(color.color, sample.color);
  assert.equal(color.openings.length, 0);
});
test("street camera sees the wall centre from outside, including an obstructed first position", () => {
  const outside = (x, z) =>
    !data.buildings.some((b) => inside([x, z], b.rings));
  const eye = streetEye(face, roof.h, 0.46, data.trees, [], outside);
  assert.ok(outside(eye.x, eye.z));
  assert.ok(eye.range > 7 && eye.range < 16);
  const dx = eye.x - (face.a[0] + face.b[0]) / 2,
    dz = eye.z - (face.a[1] + face.b[1]) / 2;
  assert.ok(dx * (face.b[1] - face.a[1]) - dz * (face.b[0] - face.a[0]) > 0);
  assert.equal(eye.yaw, Math.atan2(dx, dz));
  const second = streetEye(
    face,
    roof.h,
    1.7,
    [],
    [],
    (x, z) => outside(x, z) && Math.hypot(x - eye.x, z - eye.z) > 3,
  );
  assert.ok(Math.hypot(second.x - eye.x, second.z - eye.z) > 3);
});
test("trim, handles, landings and rails register to detected centres and stay within the setback", async () => {
  const { furnish } = await import("./app/villeray/elevation.ts");
  const pieces = [];
  const entrance = { kind: "door", u: 2, y: 1.6, w: 1, h: 2.2 };
  const terrace = { kind: "balcony", u: 1, y: 4.5, w: 3.8, h: 1.2 };
  const glass = { kind: "window", u: -1.7, y: 4.9, w: 1.6, h: 1.4 };
  furnish(
    (...args) => pieces.push(args),
    [entrance, terrace, glass],
    7,
    7.2,
    3.2,
    17,
    () => 0.1,
  );
  assert.ok(
    pieces.some(
      ([u, y, v, w, h]) =>
        u === glass.u && y < glass.y - 0.6 && w > glass.w && h < 0.22,
    ),
  );
  assert.ok(
    pieces.some(
      ([u, y, v, w, h]) =>
        u === terrace.u && v > 0.5 && w >= terrace.w && h < 0.3,
    ),
  );
  assert.ok(
    pieces.some(
      ([u, y, v, w, h]) =>
        u === entrance.u && v > 0.45 && w >= entrance.w && h < 0.4,
    ),
  );
  assert.ok(
    pieces.every(
      ([u, y, v, w, h, d]) =>
        [u, y, v, w, h, d].every(Number.isFinite) &&
        w > 0 &&
        h > 0 &&
        d > 0 &&
        v + d / 2 <= 3.21,
    ),
  );
});
test("a missing storey borrows the next row without moving observed doors", () => {
  const partial = observations(
    [roof],
    [{ ...sample, openings: sample.openings.slice(2) }],
  ).get(face);
  const inferred = partial.openings.filter((p) => p.inferred);
  const observed = partial.openings.filter((p) => !p.inferred);
  assert.equal(inferred.length, 2);
  assert.equal(observed.length, 2);
  for (const [i, p] of inferred.entries()) {
    assert.equal(p.kind, "window");
    assert.equal(p.u, observed[i].u);
    assert.ok(p.y - p.h / 2 > roof.h / 2);
    assert.ok(p.y + p.h / 2 < roof.h);
  }
  const full = observations([roof], [sample]).get(face);
  assert.equal(full.openings.filter((p) => p.inferred).length, 0);
});
test("apply extracted casing colour only to the measured trim", async () => {
  const { furnish } = await import("./app/villeray/elevation.ts");
  const trimColor = "#f0c551";
  const row = observations([roof], [{ ...sample, trimColor }]).get(face);
  assert.equal(row.trimColor, trimColor);
  const boxes = [];
  furnish(
    (...args) => boxes.push(args),
    row.openings,
    w,
    roof.h,
    face.setback,
    3,
    () => 0,
    row.trimColor,
  );
  assert.ok(boxes.some(([, , , , h, , c]) => h > 1 && c === trimColor));
  assert.ok(
    !boxes.some(([, , , width, , , c]) => width === w && c === trimColor),
  );
});
test("tree detail follows measured wall segments including the ends", async () => {
  const { nearWalls } = await import("./app/villeray/observations.ts");
  const inReach = nearWalls([{ a: [-16, -40], b: [-16, 40] }], 15);
  assert.equal(inReach(-1, 30), true);
  assert.equal(inReach(-1, 41), false);
  assert.equal(inReach(-16, 55), true);
  assert.equal(inReach(-16, 55.01), false);
  assert.equal(nearWalls([], 15)(0, 0), false);
});
test("a balcony slab stays below a window sill with no adjacent access door", async () => {
  const { furnish } = await import("./app/villeray/elevation.ts");
  const glass = { kind: "window", u: 0, y: 4.9, w: 1.6, h: 1.4 };
  const rail = { kind: "balcony", u: 0, y: 5, w: 1.8, h: 1 };
  const boxes = [];
  furnish(
    (...p) => boxes.push(p),
    [glass, rail],
    7,
    7.2,
    2.4,
    14,
    () => 0,
  );
  const slab = boxes.find(
    ([, , v, , h, d]) => v > 0.4 && d > 1 && h > 0.1 && h < 0.2,
  );
  assert.ok(slab);
  assert.ok(slab[1] + slab[4] / 2 < glass.y - glass.h / 2 - 0.18);
});
test("elevated ground entrance seats thin treads on inclined strings with an open landing and two continuous rails", async () => {
  const { furnish } = await import("./app/villeray/elevation.ts");
  const pieces = [];
  const door = { kind: "door", u: 0.7, y: 2.9, w: 1.16, h: 2 };
  furnish(
    (...p) => pieces.push(p),
    [door],
    7,
    7.2,
    4.8,
    24,
    () => 0,
  );
  const diagonal = pieces.filter((p) => Number.isFinite(p[7]) && p[7] !== 0);
  assert.equal(diagonal.length, 4);
  const rails = diagonal.filter((p) => p[1] > 1.5);
  assert.equal(rails.length, 2);
  for (const r of rails) {
    assert.ok(Math.abs(r[0] - door.u) > 0.49);
    assert.ok(r[7] < 0);
    assert.ok(r[2] + (Math.cos(r[7]) * r[5]) / 2 <= 4.8);
  }
  const treads = pieces.filter(
    ([u, y, v, w, h, d]) =>
      u === door.u &&
      v > 0.8 &&
      w >= 1.05 &&
      h <= 0.1 &&
      d >= 0.25 &&
      d <= 0.42,
  );
  assert.ok(treads.length >= 9);
  assert.ok(pieces.every(([, y, v, w, h]) => v <= 0.3 || w < 0.24 || h < 0.25));
});

test("door and railing swatches never recolor a neighbour", async () => {
  const { furnish } = await import("./app/villeray/elevation.ts");
  const m = observations(
    [roof],
    [{ ...sample, doorColor: "#734321", ironColor: "#667788" }],
  ).get(face);
  assert.equal(m.doorColor, "#734321");
  assert.equal(m.ironColor, "#667788");
  const boxes = [];
  furnish(
    (...b) => boxes.push(b),
    [...m.openings, { kind: "balcony", u: 0, y: 4, w: 2, h: 1 }],
    w,
    roof.h,
    3,
    1,
    () => 0,
    null,
    m.ironColor,
  );
  assert.ok(boxes.some((b) => b[6] === m.ironColor));
  const plain = observations(
    [roof],
    [{ ...sample, doorColor: "file://local" }],
  ).get(face);
  assert.equal(plain.doorColor, null);
  assert.equal(plain.ironColor, null);
});
test("balconies require an observed opening at their level and clearance from the roof cap", () => {
  const panels = (...openings) =>
    observations([roof], [{ ...sample, openings }]).get(face).openings;
  const ledge = { kind: "balcony", x: 0.02, w: 0.38, y: 0.3, h: 0.1 };
  const sameBay = sample.openings[0],
    otherBay = sample.openings[1],
    door = sample.openings[2];
  const count = (...rows) =>
    panels(...rows).filter((p) => p.kind === "balcony").length;
  assert.equal(count(ledge, otherBay), 0);
  assert.equal(count(ledge, door), 0);
  assert.equal(count(ledge, { ...sameBay, y: 0.55 }), 0);
  assert.equal(count(ledge, sameBay), 1);
  assert.equal(count(ledge, { ...sameBay, x: 0.25, w: 0.32 }), 0);
  assert.equal(
    count({ ...ledge, y: 0.01, h: 0.09 }, { ...sameBay, y: 0.01, h: 0.08 }),
    0,
  );
});
test("a retail ground floor receives no domestic landing, posts, stairs or low platform", async () => {
  const { furnish } = await import("./app/villeray/elevation.ts");
  const pieces = [];
  const door = { kind: "door", u: -0.8, y: 2.06, w: 1, h: 2.12 };
  const upper = { kind: "window", u: 0.8, y: 5.16, w: 1.3, h: 1.72 };
  const low = { kind: "balcony", u: 0.2, y: 1.5, w: 2, h: 0.9 };
  furnish(
    (...args) => pieces.push(args),
    [door, low, upper],
    7,
    7.2,
    3.9,
    11,
    () => 0,
    null,
    null,
    3.6,
  );
  assert.ok(pieces.length > 0);
  assert.ok(pieces.every(([, y, , , h]) => y - h / 2 > 3.6));
  assert.ok(pieces.some(([u]) => u === upper.u));
});
test("an upper doorway can interrupt a single balcony detection, separate doorways stay separate", () => {
  const rail = { kind: "balcony", x: 0.08, w: 0.3, y: 0.39, h: 0.11 };
  const panels = (access) =>
    observations(
      [roof],
      [
        {
          ...sample,
          openings: [
            rail,
            { ...rail, x: 0.62 },
            ...access,
            { kind: "window", x: 0.15, w: 0.16, y: 0.24, h: 0.2 },
            { kind: "window", x: 0.7, w: 0.16, y: 0.24, h: 0.2 },
          ],
        },
      ],
    )
      .get(face)
      .openings.filter((p) => p.kind === "balcony");
  const upper = { kind: "door", x: 0.39, w: 0.22, y: 0.22, h: 0.28 };
  assert.equal(panels([]).length, 2);
  assert.equal(panels([{ ...upper, y: 0.63 }]).length, 2);
  const joined = panels([upper]);
  assert.equal(joined.length, 1);
  assert.ok(Math.abs(joined[0].w - 0.84 * w) < 1e-5);
  assert.equal(joined[0].inferred, true);
});
test("a tall front fills most of a phone picture, and the lens never opens past the walking view", () => {
  const above = Math.atan(8 / 12),
    below = Math.atan(1.7 / 12);
  const phone = framing(above, below, 7, 12, 0.46, 94);
  const share = ((above + below) * 180) / Math.PI / phone;
  assert.ok(share > 0.5 && share <= 0.69, String(share));
  assert.equal(framing(above, below, 60, 12, 0.46, 94), 94);
  assert.ok(framing(0.05, 0.05, 1, 12, 1.6, 71) >= 44);
});
