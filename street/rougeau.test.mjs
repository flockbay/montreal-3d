import assert from "node:assert/strict";
import test from "node:test";
import { sites } from "./app/villeray/landmarks/sites.ts";
import { Kit } from "./app/villeray/landmarks/kit.ts";

test("Jean-Rougeau keeps its two roof slopes, the valley and the low park wing at every distance", () => {
  const site = sites.find((s) => s.roofs.includes(57));
  assert.ok(site);
  assert.deepEqual(site.roofs, [57]);
  for (const level of [0, 1, 2]) {
    const kit = new Kit(level);
    site.build(kit);
    const vertices = kit.geometry().attributes.position;
    const reaches = (z, height) => {
      for (let i = 0; i < vertices.count; i++)
        if (Math.abs(vertices.getZ(i) - z) < 0.5 && Math.abs(vertices.getY(i) - height) < 0.25) return true;
      return false;
    };
    for (const [z, y] of [[0, 6.8], [10, 5.3], [36, 8.6], [49, 4]]) assert.ok(reaches(z, y), `level ${level}, roof ${z} m from entrance`);
    assert.ok(kit.triangles < [14000, 4500, 1000][level], String(kit.triangles));
  }
});

test("the centre rail reaches the sloping pavement outside the sports hall", () => {
  const site = sites.find((s) => s.roofs.includes(57));
  const kit = new Kit(0, (_x, z) => Math.min(z * 0.18, 0));
  site.build(kit);
  const vertices = kit.geometry().attributes.position;
  let end = 0;
  for (let i = 0; i < vertices.count; i++)
    if (Math.abs(vertices.getX(i)) < 0.04 && vertices.getZ(i) < end) end = vertices.getZ(i);
  assert.ok(end < -3.5);
  let foot = Infinity;
  for (let i = 0; i < vertices.count; i++)
    if (Math.abs(vertices.getX(i)) < 0.04 && Math.abs(vertices.getZ(i) - end) < 0.08)
      foot = Math.min(foot, vertices.getY(i));
  assert.ok(Math.abs(foot - kit.ground(0, end)) < 0.15);
});
