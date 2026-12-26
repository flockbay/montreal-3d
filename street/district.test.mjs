import test from "node:test";
import assert from "node:assert/strict";
import { backWall, height, inside, search, atStreet, roofY } from "./app/villeray/geo.ts";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
const path = "public/district/district.bin";
const point = [4, 3],
  square = [
    [0, 0],
    [5, 0],
    [5, 5],
    [0, 5],
  ];
test("bilinear heights in metres, safe on boundary", () => {
  const a = Array(513 * 449).fill(0);
  a[0] = 400;
  assert.equal(height(a, -2044, -1788), 1);
  assert.equal(height(a, 2048, 1792), 0);
});
test("footprint collision including courtyards", () => {
  assert.equal(inside(point, [square]), true);
  assert.equal(
    inside(point, [
      square,
      [
        [3, 2],
        [5, 2],
        [5, 4],
        [3, 4],
      ],
    ]),
    false,
  );
});
test("street side follows winding", () => {
  const [x, z] = atStreet([0, 0], [10, 0], 5);
  assert.deepEqual([x, z], [5, -5]);
});
test("pitch evaluated at ridge and both sides", () => {
  const b = {
    h: 8,
    pitch: { ridge: 10, eave: 6, axis: [1, 0], center: [1, 2], slope: 0.5 },
  };
  assert.equal(roofY(b, [1, 2]), 10);
  assert.equal(roofY(b, [-3, 2]), 8);
  assert.equal(roofY(b, [11, 2]), 6);
});
test("local address finder matches accents and civic ranges", () => {
  const rows = [
    { name: "7473–7477 rue Drolet" },
    { name: "2200 rue Bélanger" },
  ];
  assert.equal(search(rows, "7475 drolet")[0], rows[0]);
  assert.equal(search(rows, "belanger")[0], rows[1]);
});
test("a street is found by its kind in full or short, as labels and people write it", () => {
  const rows = [{ name: "17e Av." }, { name: "Boul. Pie-IX" }, { name: "6500 17e avenue" }];
  assert.equal(search(rows, "17e avenue")[0], rows[0]);
  assert.equal(search(rows, "boulevard pie-ix")[0], rows[1]);
  assert.equal(search(rows, "6500 17e av.")[0], rows[2]);
});
test(
  "district bundle includes the street pilot when generated",
  { skip: !process.getBuiltinModule("fs").existsSync(path) },
  () => {
    const data = JSON.parse(gunzipSync(readFileSync(path)));
    const b = data.buildings.find((r) =>
      r.addresses.some((a) => a.startsWith("7473–7477 rue Drolet")),
    );
    assert.equal(b.id, 50);
    assert.ok(
      data.buildings.every((r) =>
        Number.isFinite(height(data.heights, ...r.center)),
      ),
    );
  },
);
test("a sloping yard meets both the footprint and the sidewalk", async () => {
  const { pathHeight } = await import("./app/villeray/geo.ts");
  assert.equal(pathHeight(9, 8, 1), 8);
  assert.equal(pathHeight(9, 8, 0), 9);
  assert.equal(pathHeight(9, 8, 0.5), 8.5);
});
test("Parc Jarry goes to the park instead of the Crémazie median", async () => {
  const { places } = await import("./app/villeray/geo.ts");
  const rows = places({
    buildings: [],
    parks: [
      ["Crémazie / Jarry", 455, -1285, 2243],
      ["Jarry", -402, 1283, 84312],
      ["Jarry", -563, 1039, 351292],
    ],
  });
  assert.equal(search(rows, "parc jarry")[0].x, -563);
});
test("a missing parcel link never borrows a neighbour's measurements", async () => {
  const { places } = await import("./app/villeray/geo.ts");
  const b = {
    addresses: ["100 rue Test", "102 rue Test"],
    sites: [
      [2, 2],
      [7, 2],
    ],
    faces: [{ address: "100 rue Test", a: [0, 0], b: [4, 0] }],
  };
  assert.equal(places({ buildings: [b], parks: [] })[1].face, undefined);
});
test("an exact civic number wins over a partial match", () => {
  const rows = [{ name: "1256 rue Villeray" }, { name: "256 rue Villeray" }];
  assert.equal(search(rows, "256 villeray")[0], rows[1]);
});
test("roof UVs point to the same world metre as the terrain", async () => {
  const { aerialUV } = await import("./app/villeray/geo.ts");
  assert.deepEqual(aerialUV([-2048, -1792]), [0, 1]);
  assert.deepEqual(aerialUV([2048, 1792]), [1, 0]);
  assert.deepEqual(aerialUV([0, 0]), [0.5, 0.5]);
});
test("rear bays go on the opposite edge and skip party walls", async () => {
  const { rear } = await import("./app/villeray/geo.ts");
  const face = { a: [0, 0], b: [10, 0] };
  assert.ok(rear([10, 15], [0, 15], [face]));
  assert.equal(rear([10, 0], [10, 15], [face]), false);
  assert.equal(rear([0, 0], [10, 0], [face]), false);
  assert.equal(rear([10, 1], [0, 1], [face]), false);
});

test("a wall beside a front is a flank, though another street's homes turn their back to it", () => {
  const front = { address: "1", a: [0, 0], b: [8, 0] },
    far = { address: "2", a: [-12, 14], b: [-12, 0] };
  assert.equal(backWall([8, 0], [8, 6], [1, 0], [front, far]), false);
  assert.equal(backWall([8, 9], [8, 14], [1, 0], [front, far]), true);
  const lane = { address: "1", a: [0, 9], b: [0, 0], side: true };
  assert.equal(backWall([8, 0], [8, 6], [1, 0], [front, lane]), false);
});

test("the back of a corner home is a back even where it meets the side street", () => {
  const main = { address: "1", a: [0, 9], b: [0, 0] },
    side = { address: "1", a: [0, 0], b: [12, 0] };
  assert.equal(backWall([12, 0], [12, 9], [1, 0], [main, side]), true);
});
