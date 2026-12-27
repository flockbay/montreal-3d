import test from "node:test";
import assert from "node:assert/strict";
import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from "three";
import { crossings, levelAt, shareAt, viewScale } from "./app/villeray/crossings.ts";

const limits = [10, 30, 80];
const thing = (own) => {
  const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  if (own) mesh.onBeforeRender = own;
  return mesh;
};
/** What a mesh asks of the graphics chip around its draw. */
function drawn(mesh) {
  const said = [];
  const gl = {
    SAMPLE_COVERAGE: 1,
    enable: () => said.push("on"),
    disable: () => said.push("off"),
    sampleCoverage: (share, rest) => said.push([share, rest]),
  };
  const render = { getContext: () => gl };
  mesh.onBeforeRender(render);
  mesh.onAfterRender(render);
  return said;
}

test("the nearest level reaches to the first limit", () => {
  assert.deepEqual([5, 10, 29, 30, 79, 80].map((away) => levelAt(away, limits)), [0, 1, 1, 2, 2, 3]);
});
test("a level is only left once the distance is well past its limit", () => {
  assert.equal(levelAt(10.5, limits, 0), 0);
  assert.equal(levelAt(12, limits, 0), 1);
  assert.equal(levelAt(10.5, limits, 1), 1);
  assert.equal(levelAt(9.9, limits, 1), 0);
  assert.equal(levelAt(200, limits, 0), 3);
});
test("a distance that trembles around a limit changes the level once", () => {
  let level = 1,
    changes = 0;
  for (let i = 0; i < 100; i++) {
    const next = levelAt(30 + Math.sin(i) * 1.2, limits, level);
    if (next !== level) changes++;
    level = next;
  }
  assert.ok(changes <= 1, `${changes}`);
});
test("a tall window looks further than a small one, within reason", () => {
  assert.ok(Math.abs(viewScale(900, 71) - 1) < 0.02);
  assert.ok(viewScale(1440, 71) > 1.5);
  assert.ok(viewScale(5000, 71) <= 1.6);
  assert.ok(viewScale(200, 94) >= 0.6);
});
test("the share of the coming shape grows by quarters of a pixel", () => {
  assert.deepEqual([0, 0.3, 0.5, 0.9, 1, 2].map((age) => shareAt(age)), [0.25, 0.25, 0.5, 0.75, 1, 1]);
});
test("the two shapes of a crossing split the samples of each pixel, and one is left at the end", () => {
  const all = crossings(300);
  const [before, after] = [thing(), thing()];
  after.visible = false;
  let ended = 0;
  const crossing = all.start([before], [after], () => ended++);
  all.step(1000);
  assert.ok(before.visible && after.visible);
  assert.deepEqual(drawn(before), ["on", [0.25, true], "off"]);
  assert.deepEqual(drawn(after), ["on", [0.25, false], "off"]);
  all.step(1150);
  assert.deepEqual(drawn(after)[1], [0.5, false]);
  assert.equal(all.step(1310), false);
  assert.ok(crossing.over && !before.visible && after.visible);
  assert.equal(ended, 1);
  assert.deepEqual([...drawn(before), ...drawn(after)], []);
});
test("what a mesh does before it is drawn still happens, and is all that is left afterwards", () => {
  const all = crossings(300);
  let calls = 0;
  const own = () => calls++;
  const mesh = thing(own),
    group = new Group().add(mesh);
  const crossing = all.start([], [group]);
  all.step(0);
  drawn(mesh);
  assert.equal(calls, 1);
  crossing.finish();
  assert.equal(mesh.onBeforeRender, own);
  assert.ok(!Object.hasOwn(mesh, "onAfterRender") || mesh.onAfterRender === Mesh.prototype.onAfterRender);
});
test("a crossing that is cut short ends once", () => {
  const all = crossings(300);
  let ended = 0;
  const crossing = all.start([thing()], [thing()], () => ended++);
  all.step(0);
  crossing.finish();
  crossing.finish();
  all.step(1000);
  assert.equal(ended, 1);
});
test("a page that slept does not hold a crossing up", () => {
  const all = crossings(300);
  all.start([thing()], [thing()]);
  all.step(0);
  assert.equal(all.step(60000), false);
});

test("the detail of other cars follows resolution without losing nearby models", () => {
  const normal = viewScale(900, 71);
  assert.equal(viewScale(900, 71, 1), normal);
  assert.ok(viewScale(900, 71, 0.76) < normal * 0.8);
  assert.ok(viewScale(900, 71, 0.55) >= normal * 0.7);
  assert.equal(viewScale(390, 90, 0.55), 0.6);
});
