// What several parts of the city that stand at once have in common.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import * as T from "three";

const root = new URL("./app/villeray/", import.meta.url).href;
const hooks = registerHooks({
  resolve: (path, context, next) =>
    context.parentURL?.startsWith(root) && /^\.\.?\//.test(path) && !/\.(ts|json)$/.test(path) ? next(path + ".ts", context) : next(path, context),
});
const { together } = await import("./app/villeray/works/passing.ts");
const { streets } = await import("./app/villeray/bustle/streets.ts");
const { across, Skyline } = await import("./app/villeray/skyline.ts");
const { wholeGround } = await import("./app/villeray/wholeGround.ts");
const { letGoOf } = await import("./app/villeray/discard.ts");
hooks.deregister();

test("works keep to the streets of their own map when several maps are listed as one", () => {
  const works = (axis, x) => ({ takes: (u) => u === x, at: (n) => n === axis, shut: (n, way) => n === axis && way > 0, barred: (n, side) => n === axis && side < 0 });
  const both = together([{ works: works(1, 5), streets: 3 }, { works: works(0, 9), streets: 2 }]);
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => both.at(n)), [false, true, false, true, false]);
  assert.ok(both.shut(3, 1) && !both.shut(3, -1) && both.barred(1, -1) && !both.barred(0, -1));
  assert.ok(both.takes(5) && both.takes(9) && !both.takes(7));
});

test("streets of two maps meet at one crossing though their ends differ by centimetres", () => {
  const axis = (...points) => [points, 5, 5, undefined, undefined, 1, 0];
  const plan = (gap) => ({ axes: [axis([0, 0], [80.049, 0]), axis([80.049 + gap, 0], [160, 0])], signals: [], stops: [] });
  const joined = streets(plan(0.02));
  assert.equal(joined.nodes.length, 3);
  assert.ok(joined.turnings.some(({ from, into }) => from.from === 0 && into.to === 2), "cars go on from one map onto the other");
  assert.equal(streets(plan(1)).nodes.length, 4);
});

test("a block on the edge hides what the houses of either map hide, until one map goes", () => {
  const line = new Skyline(),
    cover = (high) => new Int16Array(across * across).fill(high);
  const steepest = () => {
    line.look(-20, 0, 20);
    return Math.max(...line.slopes);
  };
  line.keep(0, -1, cover(100), "a");
  line.keep(0, 0, cover(100), "a");
  const low = steepest();
  line.keep(0, 0, cover(300), "b");
  assert.ok(steepest() > low * 2);
  line.forget("b");
  assert.equal(steepest(), low);
  line.forget("a");
  line.look(-20, 0, 20);
  assert.equal(line.on, false);
});

test("the ground is that of the map one is on, and the plain city's elsewhere", () => {
  const land = (x, high) => Object.assign(Array(25 * 25).fill(high * 100), { middle: [x, 0], cells: [24, 24] });
  const ground = wholeGround();
  assert.equal(ground.at(0, 0), 0);
  ground.join(land(0, 3));
  const leave = ground.join(land(192, 5));
  assert.deepEqual([ground.at(0, 0), ground.at(192, 0), ground.at(900, 0)], [3, 5, 3]);
  ground.surround(() => 7);
  assert.equal(ground.at(900, 0), 7);
  assert.deepEqual([ground.known(192, 0), ground.known(900, 0)], [5, undefined], "the plain city asks for this one, so it may not ask back");
  leave();
  assert.equal(ground.at(192, 0), 7);
});

test("a part that goes gives back what nothing else is drawn with", () => {
  const gone = [];
  const named = (name, one) => (one.addEventListener("dispose", () => gone.push(name)), one);
  const render = { properties: new Map() };
  render.properties.get = () => ({});
  const [own, shared, album] = ["own", "shared", "album"].map((name) => named(name, new T.Texture()));
  const shape = named("shape", new T.BufferGeometry()),
    common = named("common", new T.BufferGeometry());
  const brick = named("brick", new T.MeshBasicMaterial({ map: shared })),
    paint = named("paint", new T.MeshBasicMaterial({ map: own, alphaMap: album })),
    stone = named("stone", new T.MeshBasicMaterial({ map: shared }));
  const world = new T.Group().add(new T.Mesh(common, stone));
  letGoOf(render, new T.Group().add(new T.Mesh(shape, paint), new T.Mesh(common, brick)), world, [album]);
  assert.deepEqual(gone.sort(), ["brick", "own", "paint", "shape"]);
});

test("numbers that shapes of two parts share stay on the chip while one of them stands", () => {
  const corners = new T.BufferAttribute(new Float32Array(9), 3),
    order = new T.BufferAttribute(new Uint16Array(3), 1);
  const shape = (own) => new T.BufferGeometry().setAttribute("position", corners).setAttribute("own", own).setIndex(order);
  const [a, b] = [1, 2].map(() => shape(new T.BufferAttribute(new Float32Array(3), 1)));
  const gone = [];
  a.addEventListener("dispose", () => gone.push(...Object.keys(a.attributes), a.index));
  const paint = new T.MeshBasicMaterial(),
    render = { properties: { get: () => ({}) } };
  letGoOf(render, new T.Group().add(new T.Mesh(a, paint)), new T.Group().add(new T.Mesh(b, paint)));
  assert.deepEqual(gone, ["own", null]);
  assert.ok(b.attributes.position && b.index);
});
