import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { gunzipSync } from "node:zlib";

// Node's TypeScript loader needs the extensions omitted by the web bundler.
const root = new URL("./app/villeray/", import.meta.url).href;
const hooks = registerHooks({
  resolve(path, context, next) {
    if (
      context.parentURL?.startsWith(root) &&
      path.startsWith(".") &&
      !/\.\w+$/.test(path)
    )
      path += ".ts";
    return next(path, context);
  },
});
const { heights, footprint, layRoof, overhung, Sheets } =
  await import("./app/villeray/roofs.ts");
const { Dresser } = await import("./app/villeray/walls.ts");
const { sites } = await import("./app/villeray/landmarks/sites.ts");
const { Color } = await import("three");
hooks.deregister();

const files = ["district", "roofs"].map((n) => `public/district/${n}.bin`);

/** Metres from a point to the nearest edge of the rings, negative outside them. */
function depth([x, z], rings) {
  let least = Infinity,
    within = false;
  for (const ring of rings)
    ring.forEach(([a, b], i) => {
      const [c, d] = ring[(i + 1) % ring.length];
      const run = (c - a) ** 2 + (d - b) ** 2 || 1;
      const t = Math.min(
        1,
        Math.max(0, ((x - a) * (c - a) + (z - b) * (d - b)) / run),
      );
      least = Math.min(
        least,
        Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z),
      );
      if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a)
        within = !within;
    });
  return within ? least : -least;
}

test(
  "Everything on every roof stands within its own level, clear of the parapet and of modelled buildings",
  { skip: !files.every(existsSync) },
  () => {
    const [data, records] = files.map((f) =>
      JSON.parse(gunzipSync(readFileSync(f))),
    );
    const drawn = new Set(
      sites.filter((s) => !s.party).flatMap((s) => s.roofs),
    );
    const closed = overhung(data.buildings.filter((b) => drawn.has(b.id)));
    const volumes = data.buildings
      .filter((b) => !drawn.has(b.id))
      .flatMap((b, owner) =>
        (b.homes ?? [{ h: b.h, rings: b.rings }]).map(({ h, rings }) => ({
          roof: b,
          owner,
          base: 0,
          h,
          rings,
          layer: "always",
        })),
      );
    const above = heights(volumes);
    const wrong = [];
    let count = 0;
    const kinds = new Set();
    for (const v of volumes) {
      const things = [];
      layRoof(v, records[v.roof.id], new Sheets(), { above, things, closed });
      for (const t of things) {
        count++;
        kinds.add(t.kind);
        const least = t.kind === "chimney" ? -0.03 : 0.34;
        const corners = footprint(t);
        if (
          corners.some((p) => depth(p, v.rings) < least || closed(...p)) ||
          closed(t.x, t.z)
        )
          wrong.push([
            v.roof.id,
            t.kind,
            t.x,
            t.z,
            Math.min(...corners.map((p) => depth(p, v.rings))),
          ]);
      }
    }
    assert.ok(count > 10000, `${count} things`);
    for (const kind of ["plant", "skylight", "duct", "drain", "vent"])
      assert.ok(kinds.has(kind), kind);
    assert.deepEqual(wrong.slice(0, 12), [], `${wrong.length} of ${count}`);
  },
);

test("Every rear stair starts on a deck and ends on a deck or on the ground", () => {
  let flights = 0;
  for (let seed = 1; seed < 400; seed++) {
    const things = [];
    const turned = seed % 2 ? 1 : -1;
    const run = 4 + (seed % 9);
    new Dresser({ add() {} }, things).rear(
      {
        a: [0, 0],
        b: [run, 0],
        out: [0, turned],
        foot: 20,
        top: 20 + 6 + (seed % 7),
        clear: -Infinity,
        color: new Color("#884433"),
        surface: 1,
        owner: 0,
        seed: seed * 31,
        room: 10,
      },
      true,
    );
    const decks = things.filter((t) => t.kind === "deck");
    for (const t of things.filter((t) => t.kind === "flight")) {
      flights++;
      const [, rise, long] = t.size;
      const end = (side) => [
        t.x + side * Math.sin(t.turn) * (long / 2 + 0.15),
        t.z + side * Math.cos(t.turn) * (long / 2 + 0.15),
      ];
      const lands = ([x, z], y) =>
        decks.some(
          (d) =>
            Math.abs(d.y + d.size[1] - y) < 0.06 &&
            Math.abs(x - d.x) < d.size[0] / 2 &&
            Math.abs(z - d.z) < d.size[2] / 2,
        );
      assert.ok(lands(end(-1), t.y + rise), `top of a stair, seed ${seed}`);
      assert.ok(
        t.y <= 20.001 || lands(end(1), t.y),
        `foot of a stair, seed ${seed}`,
      );
      assert.ok(end(1)[0] > 0 && end(1)[0] < run, "within its own yard");
    }
  }
  assert.ok(flights > 200, `${flights} stairs`);
});
