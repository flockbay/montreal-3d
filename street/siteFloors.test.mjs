import { pilot } from "./here.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { obstacles } from "./app/villeray/driving/obstacles.ts";
import { siteSolids } from "./app/villeray/driving/siteSolids.ts";
import { sites } from "./app/villeray/landmarks/sites.ts";
import { floors } from "./app/villeray/onfoot/floors.ts";
import { pavementHeight } from "./app/villeray/slabs.ts";
const { heights } = JSON.parse(gunzipSync(readFileSync("public/district/district.bin")));
const level = (x, z) => pavementHeight(heights, x, z);

/** How high someone gets who walks straight towards the front of a building, in small steps. */
function climb({ origin: [ox, oz], degrees }, u, from) {
  const t = (degrees * Math.PI) / 180,
    [c, s] = [Math.cos(t), Math.sin(t)],
    place = (v) => [ox + u * c - v * s, oz + u * s + v * c];
  const [i, j] = [ox, oz].map((v) => Math.floor(v / 80));
  const near = [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => siteSolids(i + a, j + b, 80, heights)));
  const town = obstacles(),
    treads = floors(level);
  for (const { walls, posts, floors } of near) {
    for (const w of walls) town.wall(w);
    for (const p of posts) town.post(p);
    treads.lay(floors);
  }
  let y = level(...place(from)),
    best = 0;
  for (let v = from; v > -10; v -= 0.05) {
    const [x, z] = place(v),
      [hx, hz] = town.hold(x, z, 0.25);
    if (Math.hypot(hx - x, hz - z) > 0.3 || treads.blocked(x, z, y)) break;
    y = treads.under(x, z, y);
    best = Math.max(best, y - level(x, z));
  }
  return best;
}
test("someone on foot climbs the steps before a church", { skip: !pilot }, () => {
  for (const [name, high] of [["Saint-Vincent-Ferrier", 1.7], ["St. George", 1.9], ["Bellarmin", 2.1]]) {
    const best = Math.max(...[-1, 0, 1].map((u) => climb(sites.find((s) => s.name.includes(name)), u, 40)));
    assert.ok(best > high && best < 6, name + " " + best);
  }
});
test("the floors of a square are few enough to be handed over", { skip: !pilot }, () => {
  let most = 0;
  for (const { origin } of sites) most = Math.max(most, siteSolids(...origin.map((v) => Math.floor(v / 80)), 80, heights).floors.length);
  assert.ok(most > 50 && most < 4000, String(most));
});
