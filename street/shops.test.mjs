import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { shopPlaces, frontKey } from "./app/villeray/shops.ts";
import { search } from "./app/villeray/geo.ts";
const path = "public/district/shops.bin";
test(
  "street address lookup and sign face use the same building",
  { skip: !existsSync(path) },
  () => {
    const stores = JSON.parse(gunzipSync(readFileSync(path)));
    const roofs = JSON.parse(
      gunzipSync(readFileSync("public/district/district.bin")),
    ).buildings;
    const rows = shopPlaces(stores, roofs);
    assert.equal(rows.length, stores.length);
    const signed = search(rows, "Postes Canada 7468")[0];
    assert.equal(signed.roof.id, 44);
    assert.equal(signed.shop.style, "plaque");
    assert.equal(
      search(rows, "huis clos")[0].shop.address,
      "7659 rue Saint-Denis",
    );
    for (const r of rows) {
      assert.ok(r.roof);
      assert.equal(frontKey(r.shop.faceA, r.shop.faceB), r.shop.edge);
    }
  },
);
test("missing frontage geometry uses the signed wall without duplicating neighbours", async () => {
  const { attachFronts } = await import("./app/villeray/shops.ts");
  const r = { id: 1, faces: [{ a: [1, 0], b: [2, 0] }] };
  const s = {
    roof: 1,
    faceA: [0, 0],
    faceB: [1, 0],
    address: "7468 rue Drolet",
    fallback: true,
  };
  attachFronts([s, s], [r]);
  assert.equal(r.faces.length, 2);
  assert.equal(r.faces[1].address, s.address);
});
test("narrow screens frame the vertical blade at the end of the wall", async () => {
  const { signTarget } = await import("./app/villeray/shops.ts");
  const site = { a: [0, 1], b: [10, 1], style: "vertical" };
  assert.deepEqual(signTarget(site, 0.46), [9, 1]);
  assert.deepEqual(signTarget(site, 1.6), [5, 1]);
  assert.deepEqual(signTarget({ ...site, style: "raised" }, 0.46), [5, 1]);
});
test("restaurants, offices and shops use separate displays", async () => {
  const { display } = await import("./app/villeray/shops.ts");
  assert.equal(display("D"), "dining");
  assert.equal(display("G"), "blinds");
  assert.equal(display("A"), "shelves");
  assert.equal(display("H"), "clear");
});
