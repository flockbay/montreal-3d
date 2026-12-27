import test from "node:test";
import assert from "node:assert/strict";
import { BoxGeometry, Mesh, PerspectiveCamera, Scene, SphericalHarmonics3, Vector3 } from "three";
import { evening } from "./app/villeray/evening.ts";
import { daylight, turned } from "./app/villeray/light.ts";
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

const box = (name, x = 0) => {
  const mesh = new Mesh(new BoxGeometry());
  mesh.name = name;
  mesh.position.x = x;
  mesh.castShadow = true;
  mesh.updateMatrixWorld();
  return mesh;
};
/** A light on the move over a world, and which maps were set to work or shown so far. */
function onTheMove(t, things) {
  let now = 1000;
  t.mock.method(performance, "now", () => now);
  const light = daylight(1024),
    render = { shadowMap: {}, clear() {}, initRenderTarget() {} },
    suns = light.group.children.filter((o) => o.isDirectionalLight),
    world = new Scene().add(...things),
    camera = new PerspectiveCamera(),
    drawn = [0, 0],
    parts = [];
  return {
    light, suns, drawn, parts,
    frame(moving) {
      const before = suns.map((s) => s.shadow.map);
      light.refresh(render, false, moving);
      const whole = suns.map((s) => s.shadow.needsUpdate);
      light.cast(render, (lights, part) => parts.push(part.children.map((o) => o.name)), suns, world, camera);
      render.shadowMap.needsUpdate = false;
      suns.forEach((s, i) => {
        drawn[i] += Number(whole[i] || (before[i] && s.shadow.map !== before[i]));
        s.shadow.needsUpdate = false;
      });
      now += 16;
    },
  };
}

test("on the move the wide map gathers what changes, and shows it soon after", (t) => {
  const { light, frame, drawn } = onTheMove(t, [box("house")]);
  light.follow(0, 0, 0, 20);
  frame(true);
  drawn.fill(0);
  // Something comes every 200 ms for four seconds.
  for (let i = 0; i < 250; i++) {
    if (i % 12 === 0) light.renew();
    frame(true);
  }
  assert.ok(drawn[0] >= 6 && drawn[0] <= 13, String(drawn));
  assert.ok(drawn[1] >= 1 && drawn[1] <= 2, String(drawn));
  light.renew();
  drawn.fill(0);
  for (let i = 0; i < 3; i++) frame(false);
  assert.deepEqual(drawn, [1, 1], "a view at rest gets both at once");
});

test("on the move a map is drawn in parts out of sight, all cars in one of them", (t) => {
  const houses = Array.from({ length: 100 }, (_, i) => box("house " + i, i % 9)),
    things = [box("cars 0"), ...houses, box("cars 1 glass"), box("far", 5000)];
  const { light, suns, frame, parts } = onTheMove(t, things);
  light.follow(0, 0, 0, 20);
  frame(true);
  parts.length = 0;
  light.follow(12, 0, 0, 20);
  const old = suns[0].shadow.map,
    spot = suns[0].shadow.matrix.clone();
  frame(true);
  assert.equal(suns[0].shadow.map, old, "the old map stays until the other is whole");
  assert.deepEqual(suns[0].shadow.matrix, spot);
  let frames = 1;
  while (suns[0].shadow.map === old && frames < 20) frame(true), frames++;
  assert.ok(frames >= 3 && frames < 20, String(frames));
  assert.equal(parts.length, frames);
  assert.deepEqual(parts.at(-1), ["cars 0", "cars 1 glass"]);
  assert.deepEqual(parts.flat().filter((n) => n.startsWith("house")).sort(), houses.map((h) => h.name).sort());
  assert.ok(!parts.flat().includes("far"));
});

test("who comes to rest or arrives elsewhere does not wait for the parts", (t) => {
  const { light, frame, drawn } = onTheMove(t, Array.from({ length: 100 }, (_, i) => box("house " + i)));
  light.follow(0, 0, 0, 20);
  frame(true);
  light.follow(12, 0, 0, 20);
  frame(true);
  drawn.fill(0);
  frame(false);
  assert.deepEqual(drawn, [1, 0]);
  light.follow(24, 0, 0, 20);
  frame(true);
  light.follow(900, 0, 0, 20);
  drawn.fill(0);
  frame(true);
  frame(true);
  assert.deepEqual(drawn, [1, 1]);
});

test("shadows follow the sun of the hour, and the light goes with it", (t) => {
  const { light, frame, drawn } = onTheMove(t, [box("house")]);
  const at = (hour) => light.shine(evening("summer", hour), 0);
  light.set("summer", 48, "#ffffff", 8, 0.4);
  at(15);
  light.follow(0, 0, 0, 20);
  frame(true);
  drawn.fill(0);
  // Two seconds are two minutes on the clock.
  for (let i = 0; i < 125; i++) {
    at(15 + (i * 0.016) / 60);
    light.follow(0, 0, 0, 20);
    frame(true);
  }
  assert.ok(drawn[0] >= 1 && drawn[0] <= 6, String(drawn));
  const noon = light.group.children.at(-1).intensity;
  assert.ok(light.share > 0.95, "by day shadows drawn by hand are as dark as ever");
  at(1);
  assert.ok(light.share < 0.35, `moonlight among lamps hardly draws any: ${light.share}`);
  assert.ok(light.group.children.at(-1).intensity < noon * 0.08);
  assert.ok(light.direction.y > 0, "the moon stands over the streets");
});

test("light from all around turns with the sky", () => {
  const { light } = skies.summer,
    from = light.map((c) => new Vector3(...c)),
    to = from.map(() => new Vector3());
  const seen = (sh, way) => {
    const probe = new SphericalHarmonics3();
    probe.coefficients.forEach((c, i) => c.copy(sh[i]));
    return probe.getAt(way, new Vector3());
  };
  for (const angle of [0.4, 2, -1.3]) {
    turned(from, angle, to);
    for (const [heading, y] of [[0, 0.2], [1.1, 0.7], [4, -0.5]]) {
      const way = (h) => new Vector3(Math.sin(h), y, -Math.cos(h)).normalize();
      assert.ok(seen(to, way(heading + angle)).distanceTo(seen(from, way(heading))) < 0.02, `${angle} ${heading}`);
    }
  }
});

test("a streamed block can compile against the city lights without walking the city", () => {
  const world = new Scene();
  const daylightOnly = daylight(1024).group;
  world.add(daylightOnly, new Mesh(new BoxGeometry()));
  assert.ok(daylightOnly.isScene);
  const lights = (root) => {
    const found = [];
    root.traverseVisible((item) => { if (item.isLight) found.push(item); });
    return found;
  };
  assert.equal(lights(daylightOnly).length, 3);
  assert.deepEqual(lights(daylightOnly), lights(world));
  assert.equal(daylightOnly.getObjectByProperty("isMesh", true), undefined);
});
