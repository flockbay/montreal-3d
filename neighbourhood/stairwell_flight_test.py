import itertools
import json
import subprocess
import unittest
from pathlib import Path

import numpy as np

from neighbourhood import block_architect, stairwell_flight

ROOT = Path(__file__).resolve().parents[1]


def model_for(key):
    item = json.loads((ROOT / "neighbourhood/block_avenue.json").read_text())[key]
    plan = item["first"] | item["changes"]
    return {"flight": block_architect.flight(plan["flight"])}


class StairwellFlightTest(unittest.TestCase):
    def test_both_edges_advance_through_turn_and_land_on_platforms(self):
        for key in ("7416", "7426", "7434"):
            with self.subTest(key=key):
                model = model_for(key)
                source = np.array(model["flight"])
                result = stairwell_flight.prepare(model)
                self.assertIs(result, model)
                run = np.array(result["flight"])
                np.testing.assert_allclose(run[[0, -1]], source[[0, -1]])
                np.testing.assert_allclose(run[:, :, 1], source[:, :, 1])
                np.testing.assert_allclose(
                    np.linalg.norm(run[:, 1] - run[:, 0], axis=1),
                    np.linalg.norm(source[:, 1] - source[:, 0], axis=1),
                    atol=0.01,
                )
                travel = np.diff(run[:, :, [0, 2]], axis=0)
                heading = travel / np.linalg.norm(travel, axis=2, keepdims=True)
                self.assertTrue(
                    np.all(np.sum(heading[1:] * heading[:-1], axis=2) > 0.79)
                )
                for a, b in itertools.pairwise(run):
                    for edge in b - a:
                        for section in (a, b):
                            x, _, z = section[1] - section[0]
                            self.assertGreater(edge[2] * x - edge[0] * z, 0.03)

    def test_mirrored_half_turn_lands_in_reversed_order(self):
        theta = np.linspace(0, np.pi, 16)
        y = np.linspace(4.6, 1.6, len(theta))
        run = np.stack(
            [
                np.column_stack((r * np.cos(theta), y, 0.3 + r * np.sin(theta)))
                for r in [1.65, 0.65]
            ],
            axis=1,
        )
        result = stairwell_flight.prepare({"flight": run}, closed=False)
        np.testing.assert_allclose(result["flight"], run)
        self.assertFalse(result["stairwellFlight"]["closed"])

    def test_malformed_runs(self):
        for run in ([], [[[0, 1, 0], [1, 1, 0]], [[0, 1, 1], [1, 1, 1]]]):
            with self.assertRaises(ValueError):
                stairwell_flight.prepare({"flight": run})
        with self.assertRaises(ValueError):
            stairwell_flight.inject("")

    def test_three_geometry(self):
        # Use the actual study's mesh and instance builders without its canvas texture.
        source = stairwell_flight.inject(
            (ROOT / "street/study-geometry.js").read_text()
        )
        geometry = (
            source[: source.index("const base =")]
            + source[source.index("if (m.stairwellFlight ||") :]
        )
        script = (
            """
import * as T from 'three';
import {strict as assert} from 'node:assert';
const vec = (...p) => new T.Vector3(...p);
function render(m, w) {
  const model = new T.Group();
"""
            + geometry
            + """
  for (const obj of model.children) {
    assert(obj.geometry.attributes.position.array.every(Number.isFinite));
    assert(obj.geometry.attributes.normal.array.every(Number.isFinite));
  }
  const risers = model.children.filter(obj =>
    obj.geometry.type === 'BufferGeometry' &&
    obj.material.color.getHexString() === '8b8070'
  );
  const expected = (m.stairwellFlights ?? [m]).filter(f => f.stairwellFlight.closed);
  assert.equal(risers.length, expected.reduce((total,f)=>total+f.flight.length-1,0));
  if (expected.length) {
    const flight = expected[0].flight;
    const top = risers[1].geometry.attributes.position.getY(0);
    assert(Math.abs(top - (flight[1][0][1]-0.045)) < 1e-5);
  }
  const rails = model.children.filter(obj=>obj.geometry.type === 'TubeGeometry');
  const flights = m.stairwellFlights ?? [m];
  assert.equal(rails.length, 2 * flights.length);
  rails.forEach((obj, i) => {
    const path = obj.geometry.parameters.path;
    for (const t of [0, 1]) {
      const [x,y,z] = flights[Math.floor(i/2)].flight.at(t ? -1 : 0)[i%2];
      assert(path.getPoint(t).distanceTo(vec(x-w/2,y+0.98,z)) < 1e-5);
    }
  });
  assert(model.children.at(-1).count >= 40);
  return model.children.reduce((n,obj)=>n+obj.geometry.attributes.position.count, 0);
}
const [closed, open] = JSON.parse(process.argv[2]);
const joined = {stairwellFlights: [closed, open]};
const closedCount = render(closed, 8);
const openCount = render(open, 8);
assert(closedCount > openCount);
assert.equal(render(joined,8), closedCount + openCount - new T.BoxGeometry().attributes.position.count);
"""
        )
        data = [
            stairwell_flight.prepare(model_for("7434"), closed=c) for c in (True, False)
        ]
        p = subprocess.run(
            ["node", "--input-type=module", "-", json.dumps(data)],
            check=False,
            input=script,
            cwd=ROOT,
            capture_output=True,
            text=True,
        )
        self.assertEqual(p.returncode, 0, p.stderr)
        self.assertFalse(p.stderr)
