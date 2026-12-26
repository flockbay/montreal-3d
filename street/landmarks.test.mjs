import { pilot } from "./here.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { carve, clearDrawings, clearSites, placed, siteSpruces, spent } from "./app/villeray/landmarks/index.ts";
import { welded } from "./app/villeray/lean.ts";
import { sites } from "./app/villeray/landmarks/sites.ts";

const read = () => JSON.parse(gunzipSync(readFileSync("public/district/district.bin")));
const mapped = read();
const limits = [180_000, 70_000, 14_500];

/** Metres to the right along a building's front, from a spot on the map. */
const along = ({ origin, degrees }, [x, z]) => {
  const t = (degrees * Math.PI) / 180;
  return (x - origin[0]) * Math.cos(t) + (z - origin[1]) * Math.sin(t);
};

for (const site of sites)
  test(site.name + " builds at each distance", () => {
    let before = Infinity;
    for (const level of [0, 1, 2]) {
      const kit = carve(site, level, mapped.heights);
      const p = kit.geometry().attributes.position.array;
      let far = 0;
      for (let i = 0; i < p.length; i += 3) {
        assert.ok(Number.isFinite(p[i] + p[i + 1] + p[i + 2]), "a corner has no place");
        far = Math.max(far, Math.hypot(p[i], p[i + 2]));
      }
      assert.ok(far < site.radius + 0.5, `level ${level} reaches ${far.toFixed(1)} m`);
      assert.ok(kit.triangles > 0 && kit.triangles < before);
      assert.ok(kit.triangles < limits[level], `level ${level} has ${kit.triangles} triangles`);
      before = kit.triangles;
    }
  });

test("each landmark stands for its own mapped roofs", () => {
  const known = new Set(mapped.buildings.map((b) => b.id));
  const roofs = sites.flatMap((s) => s.roofs);
  assert.equal(new Set(roofs).size, roofs.length);
  for (const id of roofs) assert.ok(known.has(id), "no mapped roof " + id);
});

test("mapped blocks give way to the landmarks and neighbours stay", { skip: !pilot }, () => {
  const data = read();
  clearSites(data);
  const roofs = new Map(data.buildings.map((b) => [b.id, b]));
  for (const site of sites)
    for (const id of site.roofs) {
      const b = roofs.get(id);
      if (!site.party) {
        assert.ok(b.modelled);
        assert.equal(b.faces.length, 0);
        assert.ok(b.front.every((f) => f === -1));
        continue;
      }
      const way = site.party.side === "left" ? -1 : 1;
      assert.ok(!b.modelled && b.faces.length > 0 && b.rings.length > 0);
      assert.equal(b.front.length, b.rings.flat().length);
      for (const p of b.rings.flat())
        assert.ok(way * (along(site, p) - site.party.at) > -0.01);
      for (const f of b.faces)
        for (const p of [f.a, f.b])
          assert.ok(way * (along(site, p) - site.party.at) > -0.01, f.address + " runs across the landmark");
    }
  const own = new Set(sites.flatMap((s) => s.roofs));
  const others = (d) => d.buildings.filter((b) => !own.has(b.id));
  assert.deepEqual(others(data), others(mapped));
});

test("a neighbour's drawing loses the roof over the landmark", { skip: !pilot }, () => {
  const site = sites.find((s) => s.party?.next);
  const { side, at, next } = site.party;
  const way = side === "left" ? -1 : 1;
  const plan = placed(site);
  const square = (u) => [[u - 2, 0], [u + 2, 0], [u + 2, 4], [u - 2, 4]].map(([a, b]) => plan(a, b));
  const drawing = {
    roof: site.roofs[0],
    remaining: [[square(at - way * 5)], [square(at)], [square(at + way * 5)]],
    levels: [10.5, 10.5, 7],
  };
  const other = { roof: -1, remaining: [[square(at - way * 5)]], levels: [10.5] };
  clearDrawings([drawing, other]);
  assert.deepEqual(drawing.levels, [next.h, 7]);
  assert.equal(drawing.remaining.length, 2);
  for (const p of drawing.remaining.flat(2))
    assert.ok(way * (along(site, p) - at) > -0.01);
  assert.equal(other.remaining.length, 1);
});

test("a shop in a landmark on a shared roof leaves its front to the landmark", { skip: !pilot }, () => {
  const data = read();
  clearSites(data);
  const stores = JSON.parse(gunzipSync(readFileSync("public/district/shops.bin")));
  for (const site of sites.filter((s) => s.party)) {
    const way = site.party.side === "left" ? -1 : 1;
    const roof = data.buildings.find((b) => b.id === site.roofs[0]);
    for (const s of stores.filter((s) => s.roof === roof.id)) {
      const middle = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
      const own = way * (along(site, middle) - site.party.at) < 0;
      assert.equal(roof.replaced(middle), own, s.address);
    }
  }
});

test("the spruces of a modelled lot stand on its lawn, clear of its walls", { skip: !pilot }, () => {
  const bellarmin = sites.find((s) => s.name === "Maison Bellarmin");
  const trees = siteSpruces();
  assert.equal(trees.length, sites.flatMap((s) => s.spruces ?? []).length);
  const mine = trees.filter(({ x, z }) => Math.hypot(x - bellarmin.origin[0], z - bellarmin.origin[1]) < bellarmin.radius);
  assert.equal(mine.length, bellarmin.spruces.length);
  // Jarry runs along the south-east side of the lawn.
  assert.ok(mine.every(({ x }) => x > bellarmin.origin[0]));
});

test("a fine model goes once its building lies well behind, and only then", () => {
  const reach = [75, 320];
  assert.ok(!spent(0, 75 * 1.4, reach), "it is asked for from here on");
  assert.ok(!spent(1, 320 * 1.2, reach), "it is asked for from here on");
  assert.ok(spent(0, 200, reach));
  assert.ok(!spent(1, 200, reach));
  assert.ok(spent(1, 600, reach));
  assert.ok(!spent(2, 5000, reach), "something always stands there");
});

test("a landmark keeps each corner once and looks the same", () => {
  const soup = carve(sites.find((s) => s.name.startsWith("Caserne")), 1, mapped.heights).geometry();
  const names = Object.keys(soup.attributes);
  const before = names.map((name) => soup.attributes[name].array.slice());
  const { count } = soup.attributes.position;
  const g = welded(soup);
  assert.equal(g.index.count, count);
  assert.ok(g.attributes.position.count < 0.7 * count);
  assert.ok(g.index.array instanceof Uint16Array);
  names.forEach((name, n) => {
    const { array, itemSize } = g.attributes[name];
    for (let i = 0; i < count; i++)
      for (let k = 0; k < itemSize; k++)
        if (array[g.index.array[i] * itemSize + k] !== before[n][i * itemSize + k]) assert.fail(`${name} of corner ${i} changed`);
  });
});
