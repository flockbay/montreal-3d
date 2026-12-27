import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { areas } from "./here.mjs";
import { carve, clearSites, modelsOf, placed } from "./app/villeray/landmarks/index.ts";

const limits = [180_000, 70_000, 14_500];

// Villeray has checks of its own in landmarks.test.mjs.
for (const { slug, base } of areas.slice(1)) {
  const { sites } = await modelsOf(slug),
    file = `public${base}/district/district.bin`;
  if (!sites.length || !existsSync(file)) continue;
  const read = () => JSON.parse(gunzipSync(readFileSync(file)));
  const mapped = read();

  for (const site of sites)
    test(`${site.name} builds at each distance`, () => {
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

  test(`the landmarks of ${slug} stand for their own mapped roofs`, () => {
    const known = new Set(mapped.buildings.map((b) => b.id)),
      roofs = sites.flatMap((s) => s.roofs);
    assert.equal(new Set(roofs).size, roofs.length);
    for (const id of roofs) assert.ok(known.has(id), "no mapped roof " + id);
    const data = read();
    clearSites(data, { sites });
    const whole = new Set(sites.filter((s) => !s.party).flatMap((s) => s.roofs));
    for (const b of data.buildings) if (whole.has(b.id)) assert.ok(b.modelled && !b.faces.length);
  });

  test(`the neighbours of the landmarks of ${slug} on a shared roof stay`, () => {
    const data = read();
    clearSites(data, { sites });
    const area = (ring) => Math.abs(ring.reduce((sum, [x, z], i) => sum + x * ring[(i + 1) % ring.length][1] - z * ring[(i + 1) % ring.length][0], 0)) / 2;
    for (const site of sites.filter((s) => s.party)) {
      const [o, right, out] = [[0, 0], [1, 0], [0, 1]].map(([u, v]) => placed(site)(u, v));
      const own = ([x, z]) => [right, out].map(([a, b]) => (x - o[0]) * (a - o[0]) + (z - o[1]) * (b - o[1]));
      // How far a place lies beyond the furthest of the walls.
      const beyond = (p) => Math.max(...[site.party].flat().map(({ side, at }) => (side === "rear" ? at - own(p)[1] : (side === "left" ? -1 : 1) * (own(p)[0] - at))));
      const was = mapped.buildings.find((b) => b.id === site.roofs[0]),
        b = data.buildings.find((b) => b.id === site.roofs[0]);
      assert.ok(!b.modelled && b.rings.length > 0);
      assert.equal(b.front.length, b.rings.flat().length);
      for (const p of b.rings.flat()) assert.ok(beyond(p) > -0.01);
      for (const f of b.faces) for (const p of [f.a, f.b]) assert.ok(beyond(p) > -0.01, f.address + " runs across the landmark");
      const whole = was.rings.reduce((sum, r) => sum + area(r), 0),
        rest = b.rings.reduce((sum, r) => sum + area(r), 0);
      assert.ok(rest > 20 && rest < whole, `${rest} of ${whole} square metres stay`);
      const middle = (f) => [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2];
      for (const f of was.faces) assert.equal(b.replaced(middle(f)), beyond(middle(f)) < 0, f.address);
      assert.equal(b.faces.length, was.faces.filter((f) => beyond(middle(f)) > 0).length);
    }
  });

  test(`what stands on the sidewalks of ${slug} keeps off the roadway`, () => {
    const inside = ([x, z], ring) => ring.reduce((odd, [a, b], i) => {
      const [c, d] = ring[(i + 1) % ring.length];
      return b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a ? !odd : odd;
    }, false);
    for (const site of sites.filter((s) => !s.roofs.length)) {
      const p = carve(site, 1, mapped.heights).geometry().attributes.position.array,
        at = placed(site),
        near = mapped.road.filter(([ring]) => ring.some(([x, z]) => Math.hypot(x - site.origin[0], z - site.origin[1]) < site.radius + 60));
      for (let i = 0; i < p.length; i += 3) {
        if (p[i + 1] > 2.5) continue;
        const foot = at(p[i], p[i + 2]);
        for (const [ring, ...holes] of near) assert.ok(!inside(foot, ring) || holes.some((h) => inside(foot, h)), `${site.name} stands on the road at ${foot}`);
      }
    }
  });

  for (const site of sites.filter((s) => s.closed))
    test(`${site.name} is open to walk through outside its walls`, () => {
      const data = read();
      clearSites(data, { sites });
      const b = data.buildings.find((b) => b.id === site.roofs[0]),
        was = mapped.buildings.find((b) => b.id === site.roofs[0]);
      assert.equal(b.rings.length, site.closed.length);
      assert.equal(b.front.length, b.rings.flat().length);
      const span = (rings, k) => [Math.min, Math.max].map((f) => f(...rings.flat().map((p) => p[k])));
      for (const k of [0, 1]) {
        const [now, then] = [span(b.rings, k), span(was.rings, k)];
        assert.ok(now[0] > then[0] - 1 && now[1] < then[1] + 1, "a wall stands outside the mapped roof");
      }
    });
}
