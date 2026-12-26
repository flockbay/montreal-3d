import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { gunzipSync } from "node:zlib";

const hooks = registerHooks({
  resolve(path, context, next) {
    return next(path === "./geo" ? "./geo.ts" : path, context);
  },
});
const { allowed, characters, permits, series, serials, serialTable, tileOf } =
  await import("./app/villeray/plates.ts");
const { carModels, lateShapes, parts, scale, stride } = await import("./app/villeray/carModels.ts");
hooks.deregister();

const lists = serials();

test("every series has the form that the SAAQ gives it", () => {
  assert.deepEqual(lists.map((l) => l.length), Array(4).fill(series));
  const [own, green, trade, greenTrade] = lists;
  for (const s of own)
    assert.match(s, /^((?:[AB][A-Z]|C[A-D])[A-Z] \d\d[A-Z]|[BDEGHJKMNPQSWXYZ]\d\d [A-Z]{3}|\d{3} [A-Z]{3})$/);
  for (const s of green) assert.match(s, /^[E-Z]\d\d V[E-Z][A-Z]$/);
  for (const s of trade) assert.match(s, /^F[A-W][A-Z]\d{4}$/);
  for (const s of greenTrade) assert.match(s, /^FV[E-M]\d{4}$/);
  for (const s of lists.flat()) assert.doesNotMatch(s, /[IOU]/);
  // Q appears in no commercial series, and V there is for electric ones.
  for (const s of trade) assert.doesNotMatch(s, /Q|^FV/);
  // Blue plates leave the series of green ones and of veterans alone.
  for (const s of own) assert.doesNotMatch(s, /^\w\d\d V[E-Z]| P[A-C][A-Z]$/);
  // Most are of the two latest forms.
  assert.ok(own.filter((s) => /^[ABC][A-Z]{2} /.test(s)).length > series * 0.3);
});

test("no two plates of the table are the same, and none says a rude word", () => {
  const all = lists.flat();
  assert.equal(new Set(all).size, all.length);
  assert.ok(all.every(allowed));
  for (const s of ["ASS 12B", "B12 SEX", "FAG1234", "123 KKK", "A5S 455"]) assert.equal(allowed(s), s === "A5S 455", s);
});

test("the table holds the place of every character in the picture", () => {
  const table = serialTable(lists);
  assert.equal(table.length, series * 4 * 8);
  lists.flat().forEach((serial, row) => {
    const read = Array.from({ length: 7 }, (_, k) => {
      const tile = table[row * 8 + k];
      return tile ? [...characters].find((c) => tileOf(c) === tile) : " ";
    }).join("");
    assert.equal(read, serial);
    assert.equal(table[row * 8 + 7], Number(row % (2 * series) >= series));
  });
  const tiles = [...characters].map(tileOf);
  assert.equal(new Set(tiles).size, characters.length);
  // The left half of the first two rows is the plate itself.
  for (const t of tiles) assert.ok(t < 64 && (t >= 32 || t % 16 >= 8));
});

for (const file of ["models", "models-phone"])
  test(`plates of ${file} measure 12 by 6 inches, at the back only`, () => {
    const packed = (name) => {
      const pack = gunzipSync(readFileSync(new URL(`./public/cars/${name}.bin`, import.meta.url)));
      return pack.buffer.slice(pack.byteOffset, pack.byteOffset + pack.byteLength);
    };
    const late = new Map([...lateShapes(packed(file.replace("models", "more")))].map(({ name, levels }) => [name, levels]));
    for (const { name, grow = 1, levels = late.get(name) } of carModels(packed(file))) {
      assert.ok(permits(name).every((share) => share >= 0 && share <= 1), name);
      levels.slice(0, 3).forEach(({ vertices }) => {
        const corners = [];
        for (let i = 0; i < vertices.length; i += stride)
          if (vertices[i + 3] === parts.plate) corners.push([...vertices.subarray(i, i + 3)].map((v) => (v * grow) / scale));
        assert.equal(corners.length, 4, name);
        assert.ok(corners.every(([x]) => x < 0), name);
        const side = (a, b) => Math.hypot(...corners[a].map((v, k) => v - corners[b][k]));
        assert.ok(Math.abs(side(0, 1) - 0.3048) < 0.0006, `${name} ${side(0, 1)}`);
        assert.ok(Math.abs(side(1, 2) - 0.1524) < 0.0006, `${name} ${side(1, 2)}`);
      });
    }
  });

test("vans of companies wear commercial plates and electric cars green ones", () => {
  assert.ok(permits("van")[0] > 0.9);
  assert.ok(permits("pickup")[0] > permits("hatch")[0]);
  assert.equal(permits("tesla")[1], 1);
  assert.ok(permits("hatch")[1] < 0.15);
});
