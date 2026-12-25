import test from "node:test";
import assert from "node:assert/strict";
import { Mesh, Vector3 } from "three";
import { daylight } from "./app/villeray/light.ts";
import skies from "./app/villeray/skies.ts";

const light = daylight(4096);
light.set("summer", 48, "#ffffff", 6, 0.6);
const suns = light.group.children.filter((o) => o.isDirectionalLight);

test("the sun shines from where it stands in the photographed sky", () => {
  for (const sky of ["summer", "winter"]) {
    const [x, , z] = skies[sky].sun;
    light.set(sky, 30, "#ffffff", 6, 0.6);
    const flat = Math.hypot(light.direction.x, light.direction.z);
    assert.ok(
      (light.direction.x * x + light.direction.z * z) /
        flat /
        Math.hypot(x, z) >
        0.999,
    );
    assert.ok(Math.abs(light.direction.y - 0.5) < 1e-6);
  }
});

test("shadow maps follow the view in steps and grow with its range", () => {
  const drawn = () => {
    for (const s of suns) s.shadow.needsUpdate = false;
    light.refresh({ shadowMap: {} });
    return suns.map((s) => s.shadow.needsUpdate);
  };
  light.follow(0, 0, 0, 100);
  // Maps that never existed are drawn together.
  assert.deepEqual(drawn(), [true, true]);
  for (const s of suns) s.shadow.map = {};
  light.follow(5, 0, 0, 100);
  assert.deepEqual(drawn(), [false, false]);
  // The small map moves long before the large one.
  light.follow(40, 0, 0, 100);
  assert.deepEqual(drawn(), [true, false]);
  assert.deepEqual(drawn(), [false, false]);
  // Never two in one frame.
  light.renew();
  assert.deepEqual(drawn(), [true, false]);
  assert.deepEqual(drawn(), [false, true]);
  assert.deepEqual(drawn(), [false, false]);
  const reach = suns.map((s) => s.shadow.camera.right);
  assert.ok(reach[1] > 4 * reach[0]);
  light.follow(40, 0, 0, 900);
  assert.ok(suns.every((s, i) => s.shadow.camera.right > reach[i]));
  for (const s of suns) {
    const way = s.position.clone().sub(s.target.position).normalize();
    assert.ok(way.distanceTo(light.direction) < 1e-6);
  }
});

test("shadows wait for what is still coming, unless their map was set down elsewhere", () => {
  const light = daylight(1024),
    render = { shadowMap: {} };
  light.follow(0, 0, 0, 100);
  assert.ok(light.refresh(render, true), "the first maps are drawn at once");
  assert.ok(!light.refresh(render, true));
  light.renew();
  assert.ok(!light.refresh(render, true), "a change waits");
  assert.ok(light.refresh(render, false), "until nothing more comes");
  assert.ok(light.refresh(render, false), "one map in each frame");
  assert.ok(!light.refresh(render, false));
  light.follow(500, 0, 500, 100);
  assert.ok(light.refresh(render, true), "a map elsewhere cannot wait");
});

test("on the move the wide map gathers what changes, and shows it soon after", (t) => {
  let now = 1000;
  t.mock.method(performance, "now", () => now);
  const light = daylight(1024),
    render = { shadowMap: {} },
    suns = light.group.children.filter((o) => o.isDirectionalLight),
    drawn = [0, 0];
  const frame = (moving) => {
    light.refresh(render, false, moving);
    suns.forEach((s, i) => {
      drawn[i] += Number(s.shadow.needsUpdate);
      s.shadow.needsUpdate = false;
    });
    now += 16;
  };
  light.follow(0, 0, 0, 20);
  frame(true);
  drawn.fill(0);
  // Something comes every 200 ms for three seconds.
  for (let i = 0; i < 188; i++) {
    if (i % 12 === 0) light.renew();
    frame(true);
  }
  assert.ok(drawn[0] >= 5 && drawn[0] <= 10, String(drawn));
  assert.ok(drawn[1] >= 1 && drawn[1] <= 2, String(drawn));
  light.renew();
  drawn.fill(0);
  for (let i = 0; i < 3; i++) frame(false);
  assert.deepEqual(drawn, [1, 1], "a view at rest gets both at once");
});
