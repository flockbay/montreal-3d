import assert from "node:assert/strict";
import test from "node:test";
import { Kit, facing } from "./app/villeray/landmarks/kit.ts";
import { hedge, hipped, lean, masonry, rect } from "./app/villeray/landmarks/parts.ts";

const grey = ["paint", "#808080"];

/** Every triangle of a model with its corners and the way it faces. */
function faces(kit) {
  const g = kit.geometry(),
    p = g.attributes.position,
    n = g.attributes.normal;
  return Array.from({ length: p.count / 3 }, (_, t) => {
    const at = (i) => [p.getX(3 * t + i), p.getY(3 * t + i), p.getZ(3 * t + i)];
    const corners = [0, 1, 2].map(at);
    const [a, b, c] = corners;
    const [e, f] = [b, c].map((q) => q.map((x, i) => x - a[i]));
    const wound = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const normal = [n.getX(3 * t), n.getY(3 * t), n.getZ(3 * t)];
    return { corners, normal, turned: wound[0] * normal[0] + wound[1] * normal[1] + wound[2] * normal[2] };
  });
}

test("a hipped roof rises to its ridge from boxed eaves", () => {
  const kit = new Kit(1);
  const top = hipped(kit, [-5, -8, 5, 0], 8, 0.6, grey, grey, { over: 0.5, fascia: 0.2 });
  assert.ok(Math.abs(top - (8 + 4.5 * 0.6)) < 1e-9);
  const all = faces(kit).filter(({ corners }) => corners.every(([, y]) => y <= top + 1e-4));
  assert.ok(all.some(({ normal }) => normal[1] < -0.9), "the eaves are open below");
  for (const side of [[1, 0], [-1, 0], [0, 1], [0, -1]])
    assert.ok(all.some(({ normal }) => normal[1] > 0.5 && normal[0] * side[0] + normal[2] * side[1] > 0.3), "a slope is missing");
  assert.ok(all.every(({ turned }) => turned > -1e-6));
});

test("a gable keeps the ridge up to the end wall", () => {
  const reach = (gable) => {
    const kit = new Kit(2);
    const top = hipped(kit, [0, 0, 12, 4], 5, 0.5, grey, grey, { over: 0, gable });
    return Math.min(...faces(kit).flatMap(({ corners }) => corners).filter(([, y]) => y > top - 1e-4).map(([x]) => x));
  };
  assert.equal(reach(["left"]), 0);
  assert.equal(reach([]), 2);
});

test("windows leave holes in a wall and doors fill theirs", () => {
  const wall = facing(0, 0);
  const area = (list) => {
    const kit = new Kit(0);
    masonry(kit, wall, rect(0, 0, 6, 3), grey, list);
    return faces(kit)
      .filter(({ corners, normal }) => normal[2] > 0.9 && corners.every(([, , z]) => Math.abs(z) < 1e-6))
      .reduce((sum, { corners: [a, b, c] }) => sum + Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2, 0);
  };
  assert.ok(Math.abs(area([]) - 18) < 1e-3);
  assert.ok(Math.abs(area([{ at: [2, 1, 1, 1.5], transom: 0.4, leaves: 2 }, { at: [4.5, 0.1, 1, 2.2], door: {} }]) - 14.3) < 1e-3);
});

test("a hedge and a lean-to face outwards and follow the ground", () => {
  const kit = new Kit(0, (u) => u / 10);
  hedge(kit, [[0, 0], [10, 0]], 0.6, 0.9, grey);
  const low = (x) => Math.min(...faces(kit).flatMap((f) => f.corners).filter((p) => Math.abs(p[0] - x) < 0.3).map((p) => p[1]));
  assert.ok(Math.abs(low(0)) < 0.05 && Math.abs(low(10) - 1) < 0.05);
  const across = (list) => list.filter(({ normal, corners }) => normal[2] > 0.5 && corners.every((p) => p[2] < 0)).length;
  assert.equal(across(faces(kit)), 0);
  const roof = new Kit(1);
  lean(roof, facing(0, 0), 0, 5, 3, 2, 2, grey, grey, { hips: [0.5, 0.5] });
  assert.ok(faces(roof).some(({ normal }) => normal[1] > 0.3 && normal[0] < -0.3));
  assert.ok(faces(roof).every(({ turned }) => turned > -1e-6));
});

test("windows seen from afar lie flat on their wall and cost little", () => {
  const cost = (level, list) => {
    const kit = new Kit(level);
    masonry(kit, facing(0, 0), rect(0, 0, 6, 3), grey, list, { sill: grey, lintel: grey });
    return kit.triangles;
  };
  const sash = [{ at: [2, 1, 1, 1.5], leaves: 2, rows: 2 }];
  assert.ok(cost(1, sash) - cost(1, []) <= 14);
  assert.ok(cost(2, sash) - cost(2, []) <= 4);
  assert.ok(cost(0, sash) - cost(0, []) > 40);
});
