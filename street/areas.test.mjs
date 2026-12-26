import assert from "node:assert/strict";
import test from "node:test";
import { heldMeanwhile, motionOf } from "./app/villeray/arrival.ts";
import { bring, bringAhead, fileOf, filesIn, kitOf, letGo } from "./app/villeray/files.ts";
import { fuelStations, onForecourt } from "./app/villeray/fuelPlan.ts";
import { models, siteSpruces } from "./app/villeray/landmarks/index.ts";
import { entered, goesOn, nearest, neighboursOf } from "./app/villeray/neighbours.ts";
import { areaOf, areas, factsOf, settleIn, shiftOf } from "./app/villeray/place.ts";
import { askEarly } from "./app/villeray/opening.ts";
import { stations } from "./app/villeray/stationPlan.ts";
import { zone, zoneOf } from "./app/villeray/zone.ts";

const [villeray, patrie] = areas;
const box = (x, z, w, h) => [[x, z], [x + w, z], [x + w, z + h], [x, z + h]];

test("a link says which area it shows, and shows the first without one", () => {
  assert.equal(areaOf("").slug, "villeray");
  assert.equal(areaOf("?area=petite-patrie&hour=14:00").slug, "petite-patrie");
  assert.equal(areaOf("?area=atlantis").slug, "villeray");
});

test("every area has a map of the size that the ground, its pictures and shaders count on", () => {
  for (const { size, slug } of areas) assert.deepEqual(size, [4096, 3584], slug);
  assert.equal(new Set(areas.map((a) => a.base)).size, areas.length);
});

test("a place keeps its spot in the city on the map of another area", () => {
  const [x, z] = shiftOf(villeray, patrie),
    [u, v] = shiftOf(patrie, villeray);
  assert.deepEqual([x + u, z + v], [0, 0]);
  // The middle of the second map lies east and south of that of the first.
  assert.ok(u > 0 && v > 0);
  assert.equal(villeray.origin[0] + 100, patrie.origin[0] + 100 + x);
  assert.equal(villeray.origin[1] - 50, patrie.origin[1] - (50 + z));
});

test("an area without anything written down about it has an outline and nothing else", async () => {
  await settleIn(await factsOf(patrie, async () => undefined));
  assert.equal(zone.name, "La Petite-Patrie");
  assert.ok(zone.away(0, 0) < -1700 && zone.away(2100, 0) > 0);
  assert.deepEqual([stations.length, fuelStations.length, models.sites.length, siteSpruces().length], [0, 0, 0, 0]);
  assert.ok(!onForecourt(509, -709));
  await settleIn(await factsOf(patrie, async () => Promise.reject(Error("offline"))));
  assert.equal(stations.length, 0);
});

test("the files of an area lie in its own folder", () => {
  filesIn(patrie.base);
  assert.equal(fileOf("/district/district.bin"), "/areas/petite-patrie/district/district.bin");
  filesIn(villeray.base);
  assert.equal(fileOf("/district/district.bin"), "/district/district.bin");
});

test("a file that was brought ahead is given out once, and one that failed is asked for again", async () => {
  const asked = [];
  const get = async (address) => (asked.push(address), new Response(address, { status: address === "/bad" ? 500 : 200 }));
  const { signal } = new AbortController();
  await bringAhead(["/good", "/bad"], signal, get);
  await bringAhead(["/good"], signal, get);
  assert.deepEqual(asked, ["/good", "/bad"]);
  const kept = globalThis.fetch;
  globalThis.fetch = async (address) => new Response("again " + address);
  try {
    assert.equal(await (await bring("/good")).text(), "/good");
    assert.equal(await (await bring("/good")).text(), "again /good");
    assert.equal(await (await bring("/bad")).text(), "again /bad");
    await bringAhead(["/spare"], signal, get);
    letGo();
    assert.equal(await (await bring("/spare")).text(), "again /spare");
  } finally {
    globalThis.fetch = kept;
  }
});

const own = zoneOf({ name: "West", outline: box(-500, -500, 500, 1000) });
const places = [
  { ...patrie, slug: "west", origin: [0, 0], base: "/west" },
  { ...patrie, slug: "east", origin: [1000, 200], base: "/east" },
  { ...patrie, slug: "bare", origin: [0, 1500], base: "/bare" },
  { ...patrie, slug: "far", origin: [9000, 0], base: "/far" },
];
const written = async (path) => {
  // On its own map: from the border street, which both have, eastwards.
  if (path === "/east/place/zone.json") return { name: "East", outline: box(-1015, -300, 800, 1000) };
  if (path === "/bare/place/zone.json") return undefined;
  throw Error("not asked for " + path);
};

test("the neighbours of an area are those whose maps overlap and that are built", async () => {
  const beside = await neighboursOf(places[0], written, places);
  assert.deepEqual(beside.map((n) => n.area.slug), ["east"]);
  const [x0, z0] = beside[0].zone.outline[0];
  // 15 m of street west of the border, and z runs south.
  assert.deepEqual([x0, z0], [-15, -500]);
  assert.deepEqual([x0 + beside[0].shift[0], z0 + beside[0].shift[1]], [-1015, -300]);
});

test("someone comes into the other area behind the border street, and back only behind its other side", async () => {
  const [east] = await neighboursOf(places[0], written, places);
  const seen = (x) => entered(own, [east], x, 0)?.area.slug;
  assert.equal(seen(-8), undefined);
  assert.equal(seen(1), "east");
  const back = { area: places[0], zone: own, shift: [0, 0] };
  const returned = (x) => entered(east.zone, [back], x, 0)?.area.slug;
  for (let x = -14.9; x < 20; x++) assert.equal(returned(x), undefined, `${x}`);
  assert.equal(returned(-16), "west");
  // Beyond either zone nobody goes anywhere.
  assert.equal(entered(own, [east], -520, 0), undefined);
  assert.equal(nearest([east], -115, 0).away, 100);
  assert.equal(nearest([], 0, 0), undefined);
});

test("the light stands where the detail ends, and not between two areas", async () => {
  const beside = await neighboursOf(places[0], written, places);
  assert.ok(goesOn(beside, 0, 0));
  assert.ok(!goesOn(beside, -500, 0));
  assert.ok(!goesOn(beside, -250, -500));
});

test("a car goes on as it moved, on the map it comes to", () => {
  const car = { x: 700, z: 200, yaw: 1, vx: 9, wheels: [{ spin: 3 }], build: { mass: 1 }, limp: {}, crush: [], long: 2, wide: 1, mass: 9, base: 2 };
  const motion = motionOf(car, [-1856, -656]);
  assert.deepEqual(motion, { x: -1156, z: -456, yaw: 1, vx: 9, wheels: [{ spin: 3 }] });
  car.wheels[0].spin = 4;
  assert.equal(motion.wheels[0].spin, 3);
});

test("keys pressed and let go of under the veil count behind it", () => {
  const window = new EventTarget(),
    done = new AbortController(),
    keys = new Set(["w", "a"]);
  const press = (type, key, more) => window.dispatchEvent(Object.assign(new Event(type), { key, ...more }));
  heldMeanwhile(keys, window, done.signal);
  press("keyup", "A");
  press("keydown", "D");
  press("keydown", "r", { metaKey: true });
  assert.deepEqual([...keys], ["w", "d"]);
  done.abort();
  press("keyup", "w");
  assert.ok(keys.has("w"));
});

test("what is brought ahead for an area lies in its folder and holds all that the page asks for early", () => {
  const kit = kitOf("/areas/petite-patrie", true);
  assert.ok(kit.every((path) => path.startsWith("/areas/petite-patrie/")));
  const asked = [];
  const old = [globalThis.location, globalThis.document];
  const root = { dataset: {} };
  globalThis.location = { search: "?area=petite-patrie" };
  globalThis.document = { documentElement: root, createElement: () => ({}), head: { append: (link) => asked.push(link.href) } };
  try {
    askEarly({ "petite-patrie": "/areas/petite-patrie" }, ["/district/district.bin", "/place/zone.json"]);
    assert.equal(root.dataset.elsewhere, "");
    globalThis.location = { search: "?area=atlantis" };
    delete root.dataset.elsewhere;
    askEarly({ "petite-patrie": "/areas/petite-patrie" }, ["/district/homes.bin"]);
    assert.equal(root.dataset.elsewhere, undefined);
  } finally {
    [globalThis.location, globalThis.document] = old;
  }
  assert.equal(asked.pop(), "/district/homes.bin");
  assert.ok(asked.length === 2 && asked.every((path) => kit.includes(path)));
});
