import { pilot } from "./here.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Group, Mesh, Material } from "three";
import { breaker } from "./app/villeray/driving/breaking.ts";
import { body } from "./app/villeray/driving/car.ts";
import { obstacles } from "./app/villeray/driving/obstacles.ts";
import { siteFences } from "./app/villeray/driving/siteFences.ts";
import { siteSolids } from "./app/villeray/driving/siteSolids.ts";
import { carve } from "./app/villeray/landmarks/index.ts";
import { sites } from "./app/villeray/landmarks/sites.ts";
const { heights } = JSON.parse(gunzipSync(readFileSync("public/district/district.bin")));
const site = sites.findIndex((s) => s.name.includes("Holy Family"));
const { origin, degrees } = sites[site];
const [i, j] = origin.map((v) => Math.floor(v / 80));
const around = [-1, 0, 1].flatMap((u) => [-1, 0, 1].map((v) => siteSolids(i + u, j + v, 80, heights)));
const all = around.flatMap((s) => s.fences);

test("the iron fence of a church gives way between two posts and comes back", { skip: !pilot }, () => {
  assert.ok(all.length >= 6, String(all.length));
  const spot = new Group();
  spot.position.set(origin[0], 0, origin[1]);
  spot.rotation.y = (-degrees * Math.PI) / 180;
  const mesh = new Mesh(carve(sites[site], 0, heights).geometry(), new Material());
  spot.add(mesh);
  mesh.updateWorldMatrix(true, false);
  const fences = siteFences();
  fences.watch(site, mesh);
  assert.ok(fences.breakables().samples.length);
  const flung = [];
  const breaks = breaker({ fling: (part) => flung.push(part), put: () => ({}), lean: () => ({}), drop() {}, clear() {} });
  const town = obstacles();
  const mine = fences.walls(all.filter(({ key }) => key.startsWith(site * 100 + ",")), breaks);
  for (const wall of mine) town.wall(wall);
  const [ax, az, bx, bz] = mine[2],
    before = [...mesh.geometry.attributes.position.array];
  const [x, z] = [(ax + bx) / 2, (az + bz) / 2],
    l = Math.hypot(bx - ax, bz - az),
    [u, v] = [-(bz - az) / l, (bx - ax) / l];
  const car = Object.assign(body(x - u * 2.2, z - v * 2.2, -Math.atan2(v, u), 2.2, 0.9), { vx: u * 12, vz: v * 12, mass: 1.5 });
  for (let k = 0; k < 40; k++) {
    car.x += car.vx / 60;
    car.z += car.vz / 60;
    town.meet(car);
  }
  const broken = town.broken();
  assert.ok(broken.length > 0 && Math.hypot(car.vx, car.vz) > 8);
  for (const one of broken) one.frail.fell(one);
  assert.ok(flung.length > 0);
  const middle = flung[0].shape.attributes.position;
  assert.ok(Math.hypot(middle.getX(0) - x, middle.getZ(0) - z) < 4, "its pieces start where it stood");
  assert.notDeepEqual([...mesh.geometry.attributes.position.array], before);
  breaks.mend();
  assert.deepEqual([...mesh.geometry.attributes.position.array], before);
});

test("unloading a landmark releases its fence while another copy can still break", { skip: !pilot }, () => {
  const fences = siteFences();
  const build = () => new Mesh(carve(sites[site], 0, heights).geometry(), new Material());
  const first = build(), second = build();
  fences.watch(site, first);
  fences.watch(site, second);
  assert.equal(fences.breakables().samples[0].material, first.material);
  first.geometry.dispose();
  assert.equal(fences.breakables().samples[0].material, second.material);
  second.geometry.dispose();
  assert.equal(fences.breakables(), undefined);
});
