import test from "node:test";
import assert from "node:assert/strict";
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, Vector3 } from "three";
import { frontages } from "./app/villeray/facades.ts";
import { crossings } from "./app/villeray/crossings.ts";

const solid = Object.assign(new MeshBasicMaterial(), { name: "solid" });
const part = () => {
  const mesh = new Mesh(new BoxGeometry(), solid);
  mesh.geometry.computeBoundingSphere();
  return mesh;
};
/** One square of homes, x 0 to 80 and z 0 to 80, in a region whose outlines can go and come back. */
function street(takeovers) {
  const join = {
    // Its neighbours are empty.
    full: (x, z) => ({ full: x || z ? new Group() : new Group().add(part()), plants: new Group() }),
    plain: () => new Group().add(part()),
    outline: () => {
      const made = new Group().add(part());
      made.userData.note = { place: [0, 0] };
      return new Group().add(made);
    },
  };
  const all = frontages(new Group(), join, [], new MeshLambertMaterial(), () => true, { value: 0 }, () => {}, ["0/0"], undefined, takeovers);
  const run = () => {
    for (let i = 0; i < 30 && all.advance(); i++);
  };
  return {
    all,
    run,
    /** Goes so many metres west of the square. */
    from(away, near = 60, middle = 160) {
      all.horizon(-away, 40, 520);
      all.focus(-away, 40, near, middle);
      run();
    },
    drawn: () => all.children.filter((o) => o.visible && o.children.some((m) => m.isMesh)).map((o) => o.name || "outline"),
  };
}
const sight = { eye: new Vector3(), sees: () => true };

test("a square is drawn in one form at a time, and comes back from afar in one", () => {
  const { from, drawn } = street();
  from(200);
  assert.deepEqual(drawn(), ["outline"]);
  from(100);
  assert.deepEqual(drawn(), ["plain"]);
  // The outlines of its region go, and come back with the next visit.
  from(3000);
  from(400);
  assert.deepEqual(drawn(), ["outline"]);
  from(100);
  assert.deepEqual(drawn(), ["plain"]);
});
test("a square keeps its details for some metres beyond where they came", () => {
  const { from, drawn } = street();
  from(59);
  assert.deepEqual(drawn(), ["full"]);
  from(75);
  assert.deepEqual(drawn(), ["full"]);
  from(100);
  assert.deepEqual(drawn(), ["plain"]);
  from(75);
  assert.deepEqual(drawn(), ["plain"]);
});
test("in sight, both forms are drawn while one takes over from the other, and one is left", () => {
  const takeovers = crossings(300),
    { all, from, run, drawn } = street(takeovers);
  from(100);
  takeovers.step(0);
  takeovers.step(1000);
  run();
  all.look(sight, 0.001);
  from(50);
  assert.deepEqual(drawn().sort(), ["full", "plain"]);
  assert.equal(all.whole("0/0"), "coming");
  takeovers.step(2000);
  assert.equal(all.passing().share, 0.25);
  takeovers.step(2400);
  run();
  assert.deepEqual(drawn(), ["full"]);
  assert.equal(all.whole("0/0"), "yes");
});
test("out of sight a square changes at once", () => {
  const { all, from, drawn } = street(crossings(300));
  from(200);
  all.look({ ...sight, sees: () => false }, 0.001);
  from(50);
  assert.deepEqual(drawn(), ["full"]);
});
