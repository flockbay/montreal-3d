import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { coverOf, Skyline, slack } from "./app/villeray/skyline.ts";

// Rows of houses 10 m deep and 9 m high along streets 40 m apart, broken by a cross street.
const roof = (x, z) => {
  const depth = ((z % 40) + 40) % 40;
  return depth >= 15 && depth < 25 && !(x >= 140 && x <= 152) ? 9 : -Infinity;
};
const skyline = new Skyline();
const rows = Array.from({ length: 9 }, (_, k) =>
  [[-40, 140], [152, 340]].map(([a, b]) => ({
    rings: [[[a, 40 * k + 15], [b, 40 * k + 15], [b, 40 * k + 25], [a, 40 * k + 25]]],
    top: () => 9,
  })),
).flat();
skyline.keep(0, 0, coverOf(0, 0, rows));
const eyeAt = (x, z, y = 2.4) => skyline.look(x, y, z);

/** Whether a straight line from an eye to a point stays clear of every house. */
function clear([ex, ey, ez], [x, y, z]) {
  const many = Math.ceil(Math.hypot(x - ex, z - ez) / 0.1);
  for (let k = 0; k <= many; k++) {
    const t = k / many;
    if (ey + (y - ey) * t < roof(ex + (x - ex) * t, ez + (z - ez) * t)) return false;
  }
  return true;
}

test("the next street is hidden, the own street and the way through a crossing are not", () => {
  eyeAt(60, 80);
  assert.ok(skyline.hides(60, 1, 120, 2));
  assert.ok(!skyline.hides(100, 1, 80, 2));
  assert.ok(!skyline.hides(60, 40, 120, 2), "a tower shows over the roofs");
  eyeAt(146, 80);
  assert.ok(!skyline.hides(146, 1, 120, 2));
});

test("nothing that is hidden can be seen, from anywhere within the margin", () => {
  let dice = 7;
  const chance = () => (dice = (dice * 16807) % 2147483647) / 2147483647;
  let hidden = 0;
  for (let n = 0; n < 60; n++) {
    const eye = [20 + chance() * 260, 1.5 + chance() * 6, 40 * Math.floor(1 + chance() * 6) + chance() * 12];
    skyline.look(...eye);
    for (let k = 0; k < 60; k++) {
      const [x, y, z, r] = [chance() * 300, chance() * 12, chance() * 300, chance() * 4];
      const box = new T.Box3(new T.Vector3(x - r, y - r, z - r), new T.Vector3(x + r, y + r, z + r));
      const ball = skyline.hides(x, y, z, r);
      if (!ball && !skyline.hidesBox(box)) continue;
      hidden++;
      for (let m = 0; m < 12; m++) {
        const turn = chance() * 7,
          off = chance() * slack * 0.95;
        const from = [eye[0] + Math.cos(turn) * off, eye[1], eye[2] + Math.sin(turn) * off];
        const way = new T.Vector3(chance() - 0.5, chance() - 0.5, chance() - 0.5).setLength(r);
        assert.ok(!clear(from, [x + way.x, y + way.y, z + way.z]), `${from} sees ${[x, y, z, r]}`);
      }
    }
  }
  assert.ok(hidden > 500, String(hidden));
});

test("without buildings, or before they are known, everything shows", () => {
  const empty = new Skyline();
  empty.look(0, 2, 0);
  assert.ok(!empty.hides(0, 0, 200, 1));
});

test("a crack between two houses hides as much as a wall, a lane between them does not", () => {
  const house = (a, b) => ({ rings: [[[a, 40], [b, 40], [b, 52], [a, 52]]], top: () => 9 });
  const at = (gap) => {
    const line = new Skyline();
    line.keep(0, 0, coverOf(0, 0, [house(20, 100.2), house(100.2 + gap, 180)]));
    line.look(100, 2, 30);
    return line.hides(100.2 + gap / 2, 1, 80, 0.5);
  };
  assert.ok(at(0.05));
  assert.ok(!at(4));
});

test("the roofline follows the camera across blocks and forgets streamed-out buildings", () => {
  const line = new Skyline();
  const wall = {
    rings: [[[-40, 45], [-15, 45], [-15, 100], [-40, 100]]],
    top: () => 9,
  };
  line.keep(0, 0, coverOf(0, 0, rows));
  const hidden = (x) => {
    line.look(x, 2, 80);
    return line.hides(-70, 1, 80, 1);
  };
  assert.equal(hidden(10), false);
  const west = coverOf(-1, 0, [wall]);
  line.keep(-1, 0, coverOf(-1, 0, []), "open");
  line.keep(-1, 0, west, "west");
  assert.equal(hidden(10), true);
  assert.equal(hidden(-3), true);
  assert.equal(hidden(-650), false);
  assert.equal(hidden(10), true);
  line.forget("west");
  assert.equal(hidden(10), false);
  line.keep(-1, 0, west, "west");
  line.forget("open");
  assert.equal(hidden(10), true);
  assert.equal(hidden(-650), false);
  line.forget("west");
  assert.equal(hidden(10), false);
});
