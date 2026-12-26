// Holds every two areas that share an edge to one city: nothing in both files, nothing that is the
// neighbour's, streets that go on, one ground. `neighbourhood/seam.py` has the rule.
import assert from "node:assert/strict";
import test from "node:test";
import { away, borders, halfWay, middle, within } from "./border.mjs";

const found = await borders();
const counts = (lists) => Object.fromEntries(Object.entries(lists).map(([kind, at]) => [kind, at.length]));

test("a place is found in its quarter, and a thing at its middle", () => {
  const square = [[0, 0], [10, 0], [10, 10], [0, 10]];
  assert.ok(within([5, 5], square) && !within([15, 5], square));
  assert.equal(away([5, 13], [[0, 10], [10, 10]]), 3);
  assert.deepEqual(halfWay([[0, 0], [2, 0], [10, 0]]), [5, 0]);
  assert.deepEqual(middle(square), { at: [5, 5], size: 100 });
});

for (const { between, twice, astray, ends, traffic, heights, pictures } of found) {
  const where = between.join(" and ");
  test(`nothing is in the files of both ${where}`, () => assert.deepEqual(counts(twice), {}));
  test(`${where} hold nothing of each other's`, () => assert.deepEqual(counts(astray), {}));
  test(`streets go on from ${where}`, () => {
    assert.deepEqual(ends.beside, []);
    // Where the edge itself ends, its street leaves both areas in two halves.
    assert.ok(ends.alone.length <= 4, `${ends.alone.length} ends stand alone`);
    assert.ok(ends.joined > ends.all / 2);
    assert.ok(traffic.twice < 0.05 * (traffic.metres[0] + traffic.metres[1]), `${traffic.twice} m of traffic twice`);
  });
  test(`${where} stand on the same ground`, () => {
    assert.equal(heights.worst, 0);
    assert.ok(pictures.ground.mean < 5, `ground ${pictures.ground.mean}`);
    assert.ok(pictures.cover.mean < 5, `cover ${pictures.cover.mean}`);
  });
}
